"""Synthetic reader suggestions for LOCAL Owner Studio verification only: placeholder text, no language data.

Refuses unless the database is named siamsil_studio and the suggestion table is empty. Creates a spread of kinds, states and models, one
source text with many proposals (so the crowd warning shows), and decision history written through the real repository.
Run from backend/ with SIAMSIL_DATABASE_URL set, after seed_synthetic_review_data.py."""
from __future__ import annotations

import hashlib
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import func, select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from database import get_database_engine  # noqa: E402
from models import UserTranslationSuggestion  # noqa: E402
from owner_review.suggestion_repository import SuggestionReviewRepository  # noqa: E402

DATABASE = "siamsil_studio"


def add(session: Session, index: int, **fields) -> UserTranslationSuggestion:
    base = dict(kind="edit", direction="en-ctd", system="everyday-synthetic", system_version="v1")
    base.update(fields)
    digest = hashlib.sha256(f"synthetic-{index}".encode()).hexdigest()
    row = UserTranslationSuggestion(content_hash=digest, created_at=datetime.now(timezone.utc) - timedelta(minutes=index * 7), **base)
    session.add(row)
    session.flush()
    return row


def seed(session: Session) -> None:
    n = 0
    for kind, system in (("good", "everyday-synthetic"), ("good", "everyday-synthetic"), ("good", "other-synthetic")):
        n += 1
        add(session, n, kind=kind, system=system, source_text=f"Synthetic source sentence {n}", output_text=f"ZOMI_PLACEHOLDER_OUT_{n}")
    for i in range(1, 5):
        n += 1
        add(session, n, source_text=f"Synthetic source sentence {i}", output_text=f"ZOMI_PLACEHOLDER_OUT_{i} one two three",
            proposed_text=f"ZOMI_PLACEHOLDER_OUT_{i} one TWO three four")
    for i in range(12):  # a crowd on one source text
        n += 1
        add(session, n, source_text="Synthetic crowded sentence", output_text="ZOMI_PLACEHOLDER_CROWD alpha beta",
            proposed_text=f"ZOMI_PLACEHOLDER_CROWD alpha gamma {i}")
    n += 1
    add(session, n, direction="ctd-en", source_text="ZOMI_PLACEHOLDER_SOURCE_X", output_text="synthetic english output",
        proposed_text="synthetic english better output")
    n += 1
    add(session, n, source_text="Text with <b>markup</b> & \"quotes\" <script>alert(1)</script>", output_text="ZOMI_PLACEHOLDER_HTML",
        proposed_text="<img src=x onerror=alert(1)> ZOMI_PLACEHOLDER_HTML")
    repo = SuggestionReviewRepository(session, owner_code="O01")
    rows = list(session.scalars(select(UserTranslationSuggestion).where(UserTranslationSuggestion.kind == "edit").order_by(UserTranslationSuggestion.created_at.desc())))
    for row, action, reason in ((rows[0], "reject", "wrong"), (rows[1], "defer", "needs_source"), (rows[2], "accept", None)):
        repo.decide(row.id, action, expected_row_version=row.row_version, reason_code=reason, note=None)


def main() -> int:
    engine = get_database_engine()
    if engine is None or engine.url.database != DATABASE:
        print(f"refused: this script only seeds a database named {DATABASE}")
        return 2
    with Session(engine) as session, session.begin():
        if session.scalar(select(func.count()).select_from(UserTranslationSuggestion)):
            print("refused: the suggestion table is not empty")
            return 2
        seed(session)
    print("seeded synthetic reader suggestions")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
