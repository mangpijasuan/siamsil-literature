"""Whole phrases the project owner gave and approved (docs/OWNER_PHRASES.md), shown before any other translation.

The list is backend/phrases/owner_approved.json, so a phrase goes live with the app and needs no data release. Only a
text that is the whole phrase matches; case, spacing and end punctuation do not matter.
"""
from __future__ import annotations

import json
import logging
import re
import unicodedata
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Any

PATH = Path(__file__).resolve().parents[1] / "phrases" / "owner_approved.json"
SOURCE = "owner_phrase"
LABEL = "Approved by the project owner"
logger = logging.getLogger("siamsil.phrases")
OWNER_CODE = re.compile(r"^O\d{2}$")
APOSTROPHES = str.maketrans({"’": "'", "‘": "'", "ʼ": "'"})


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text).translate(APOSTROPHES).casefold()
    # Only marks around the phrase are ignored; one inside it can change what it says.
    return " ".join(text.split()).strip(" .,!?;:\"“”…")


def read(path: Path = PATH) -> list[dict[str, Any]]:
    """The phrases in the file, or ValueError: one without the owner's approval must never be shown as approved."""
    phrases = json.loads(path.read_text(encoding="utf-8"))["phrases"]
    seen: set[str] = set()
    for phrase in phrases:
        name = phrase.get("id") or "a phrase"
        if not OWNER_CODE.match(str(phrase.get("approved_by", ""))):
            raise ValueError(f"{name}: needs approved_by, the owner's code")
        try:
            date.fromisoformat(str(phrase.get("approved_on", "")))
        except ValueError:
            raise ValueError(f"{name}: needs approved_on, a real date (YYYY-MM-DD)") from None
        for side in ("english", "zomi"):
            texts = phrase.get(side)
            if not isinstance(texts, list) or not texts or not all(isinstance(text, str) and normalize(text) for text in texts):
                raise ValueError(f"{name}: {side} must list at least one text")
        for text in phrase["english"]:
            if normalize(text) in seen:
                raise ValueError(f"{name}: {text!r} is already in the list; add the Zomi text to that phrase")
            seen.add(normalize(text))
    return phrases


@lru_cache(maxsize=1)
def phrases() -> tuple[dict[str, Any], ...]:
    """The list, or none of it when the file is not valid: Translate then works as it does without the list."""
    try:
        return tuple(read())
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        logger.error("Approved phrases are off; the list is not valid: %s", error)
        return ()


def matches(text: str, direction: str | None) -> list[dict[str, str]]:
    """English-Zomi pairs for a text that is exactly an approved phrase, preferred wording first."""
    wanted = normalize(text)
    if not wanted:
        return []
    found = []
    for phrase in phrases():
        if direction != "ctd-en" and any(normalize(item) == wanted for item in phrase["english"]):
            english = next(item for item in phrase["english"] if normalize(item) == wanted)
            found += [{"english": english, "zomi": zomi} for zomi in phrase["zomi"]]
        elif direction != "en-ctd":
            found += [{"english": phrase["english"][0], "zomi": zomi} for zomi in phrase["zomi"] if normalize(zomi) == wanted]
    return found
