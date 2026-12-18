"""Order merged results so human-approved content comes first (docs/IMPLEMENTATION_ROADMAP.md, Release 1: "Rank
human-approved and editorial content above unreviewed corpus results everywhere results are merged").

Three tiers; within a tier the existing order (exact match first, then closest) is kept, because the sort is stable:

0. Human-approved: any result marked verified and not flagged (verified dictionary entries, teacher-verified phrases,
   corpus pairs approved by Zomi reviewers).
1. Reference and editorial text that is not individually verified: other dictionary entries, published Bible verses,
   workbook phrases.
2. Unreviewed machine-translated corpus sentences.

Ranking never hides or relabels a result; every result keeps its own verification label.
"""
from __future__ import annotations

from typing import Any, Iterable

MACHINE_TRANSLATED = {"parallel_corpus"}


def review_tier(item: dict[str, Any], *, source_key: str = "source") -> int:
    if item.get("verified") is True and not item.get("flagged"):
        return 0
    if item.get(source_key) in MACHINE_TRANSLATED:
        return 2
    return 1


def approved_first(items: Iterable[dict[str, Any]], *, source_key: str = "source") -> list[dict[str, Any]]:
    """The items in tier order, keeping the incoming order within each tier."""
    return sorted(items, key=lambda item: review_tier(item, source_key=source_key))
