from __future__ import annotations

import sqlite3
import threading
import time
from collections.abc import Iterator
from contextlib import closing, contextmanager
from functools import lru_cache
from pathlib import Path
from typing import Any

from settings import get_settings

try:
    from services import source_rights
except ModuleNotFoundError:  # scripts that put backend/services itself on sys.path
    import source_rights  # type: ignore[no-redef]

# Only versions whose display right is cleared in data/rights.json are served.
VISIBLE_DISPLAY_STATUSES = {"cleared"}
# Zomi is ctd; databases imported before 2026-10-27 label it zom until they are rebuilt.
LEGACY_LANGUAGE_ISO = {"zom": "ctd"}
SQLITE_QUERY_TIMEOUT_SECONDS = 2.5


class BibleVersions:
    """Read-only access to bible_versions.sqlite, built by ml_pipeline/scripts/import_usx_bibles.py."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self._cache_lock = threading.Lock()
        self._schema_identity: tuple[int, int] | None = None
        self._has_rights: bool | None = None
        self._books_cache: dict[str, list[dict[str, Any]]] = {}

    @property
    def available(self) -> bool:
        try:
            return self.db_path.is_file()
        except OSError:
            return False

    def _file_identity(self) -> tuple[int, int] | None:
        try:
            stat = self.db_path.stat()
            return stat.st_ino, stat.st_mtime_ns
        except OSError:
            return None

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        if not self.available:
            raise FileNotFoundError("Bible versions database is not available.")
        uri = self.db_path.absolute().as_uri() + "?mode=ro"
        deadline = time.monotonic() + SQLITE_QUERY_TIMEOUT_SECONDS
        # Idle handles would prevent the importer from replacing the file on Windows.
        with closing(sqlite3.connect(uri, uri=True)) as con:
            con.row_factory = sqlite3.Row
            con.execute("PRAGMA query_only=ON")
            con.set_progress_handler(lambda: 1 if time.monotonic() > deadline else 0, 10_000)
            yield con

    def _has_rights_column(self, con: sqlite3.Connection) -> bool:
        identity = self._file_identity()
        with self._cache_lock:
            if identity is not None and identity == self._schema_identity and self._has_rights is not None:
                return self._has_rights
        has_rights = any(col[1] == "rights_source" for col in con.execute("PRAGMA table_info(versions)"))
        with self._cache_lock:
            if identity != self._schema_identity:
                self._schema_identity = identity
                self._books_cache.clear()
            self._has_rights = has_rights
        return has_rights

    def versions(self) -> list[dict[str, Any]]:
        with self.connect() as con:
            # rights_source links a version to data/rights.json; databases built before it existed have none.
            has_rights = self._has_rights_column(con)
            rows = con.execute(
                f"""
                SELECT id, abbreviation, name, name_local, description, language_iso, language_name,
                       copyright, source_name, source_language_iso, display_status, book_count, verse_count,
                       {"rights_source" if has_rights else "NULL AS rights_source"}
                FROM versions ORDER BY sort_order
                """
            ).fetchall()
        return [
            {**row, "language_iso": LEGACY_LANGUAGE_ISO.get(row["language_iso"], row["language_iso"]),
             "permissions": source_rights.permissions(row["rights_source"])}
            for row in map(dict, rows)
            if row["display_status"] in VISIBLE_DISPLAY_STATUSES
        ]

    def version(self, version_id: str) -> dict[str, Any] | None:
        return next((v for v in self.versions() if v["id"] == version_id), None)

    def _local_book_names(self, con: sqlite3.Connection, version_id: str) -> dict[int, str]:
        """The version's own book names; databases built before book_names existed have none."""
        if not con.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'book_names'").fetchone():
            return {}
        rows = con.execute("SELECT book_id, name FROM book_names WHERE version_id = ?", (version_id,))
        return {row["book_id"]: row["name"] for row in rows}

    def books(self, version_id: str) -> list[dict[str, Any]]:
        identity = self._file_identity()
        with self._cache_lock:
            if identity is not None and identity == self._schema_identity and version_id in self._books_cache:
                return [dict(b) for b in self._books_cache[version_id]]
        with self.connect() as con:
            rows = con.execute(
                """
                SELECT b.book_id, b.code, b.name, b.testament, GROUP_CONCAT(c.chapter) AS chapters
                FROM (SELECT DISTINCT book_id, chapter FROM verses WHERE version_id = ? ORDER BY book_id, chapter) c
                JOIN books b ON b.book_id = c.book_id
                GROUP BY b.book_id ORDER BY b.book_id
                """,
                (version_id,),
            ).fetchall()
            local_names = self._local_book_names(con, version_id)
        books = []
        for row in rows:
            chapters = sorted(int(number) for number in row["chapters"].split(","))
            books.append({
                "book_id": row["book_id"], "code": row["code"], "name": row["name"],
                "name_local": local_names.get(row["book_id"]), "testament": row["testament"],
                "chapter_count": len(chapters), "chapters": chapters,
            })
        if identity is not None:
            with self._cache_lock:
                if identity != self._schema_identity:
                    self._schema_identity = identity
                    self._has_rights = None
                    self._books_cache.clear()
                self._books_cache[version_id] = books
        return [dict(b) for b in books]

    def chapter(self, version_id: str, book_id: int, chapter: int) -> list[dict[str, Any]]:
        with self.connect() as con:
            rows = con.execute(
                "SELECT verse, label, text FROM verses WHERE version_id = ? AND book_id = ? AND chapter = ? ORDER BY verse",
                (version_id, book_id, chapter),
            )
            return [dict(row) for row in rows]

    def verse_text(self, version_id: str, book_id: int, chapter: int, verse: int) -> str | None:
        with self.connect() as con:
            row = con.execute(
                "SELECT text FROM verses WHERE version_id = ? AND book_id = ? AND chapter = ? AND verse = ? LIMIT 1",
                (version_id, book_id, chapter, verse),
            ).fetchone()
            return row["text"] if row else None

    def search(
        self, version_id: str, query: str, *, book_id: int | None = None, phrase: bool = False,
        limit: int = 20, offset: int = 0,
    ) -> tuple[int, list[dict[str, Any]]]:
        """Verses containing every word of `query` (or the exact phrase), in canonical order.

        Matching is a case-insensitive substring match on the stored text; nothing is rewritten.
        Returns (total matches, one page of results).
        """
        terms = [query.strip()] if phrase else query.split()
        terms = [term for term in terms if term][:MAX_SEARCH_TERMS]
        if not terms:
            return 0, []
        # Fixed SQL text: every term slot is a bound LIKE pattern; unused slots match anything ("%").
        patterns = [f"%{_escape_like(term)}%" for term in terms] + ["%"] * (MAX_SEARCH_TERMS - len(terms))
        params: list[Any] = [version_id, book_id, book_id, *patterns]
        with self.connect() as con:
            total = con.execute(SEARCH_COUNT_SQL, params).fetchone()[0]
            rows = con.execute(SEARCH_PAGE_SQL, [*params, limit, offset])
            local_names = self._local_book_names(con, version_id)
            results = [{**dict(row), "name_local": local_names.get(row["book_id"])} for row in rows]
        return total, results


MAX_SEARCH_TERMS = 8

# One LIKE per term slot (MAX_SEARCH_TERMS of them); the query text never contains user input.
_SEARCH_WHERE = """
    v.version_id = ?
    AND (? IS NULL OR v.book_id = ?)
    AND v.text LIKE ? ESCAPE '\\' AND v.text LIKE ? ESCAPE '\\'
    AND v.text LIKE ? ESCAPE '\\' AND v.text LIKE ? ESCAPE '\\'
    AND v.text LIKE ? ESCAPE '\\' AND v.text LIKE ? ESCAPE '\\'
    AND v.text LIKE ? ESCAPE '\\' AND v.text LIKE ? ESCAPE '\\'
"""
SEARCH_COUNT_SQL = "SELECT COUNT(*) FROM verses v WHERE" + _SEARCH_WHERE
SEARCH_PAGE_SQL = (
    "SELECT v.book_id, b.code, b.name, v.chapter, v.verse, v.label, v.text"
    " FROM verses v JOIN books b ON b.book_id = v.book_id WHERE"
    + _SEARCH_WHERE
    + " ORDER BY v.book_id, v.chapter, v.verse LIMIT ? OFFSET ?"
)


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@lru_cache(maxsize=1)
def get_bible_versions() -> BibleVersions:
    return BibleVersions(get_settings().bible_versions_db)
