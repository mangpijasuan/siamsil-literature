"""What a client may do with each API result, from the rights register (docs/RIGHTS_POLICY.md).

Results carry a `permissions` object so that applications built on the Siamsil API (for example ZomiGPT) can follow
Siamsil's recorded rights decisions without keeping their own copy:

    {"rights_source": "essential_3000", "external_llm": true, "commercial_inference": false}

- `external_llm`: the text may be sent to a third-party AI provider (an LLM or embedding API).
- `commercial_inference`: the text may be served through a paid product or API.

Both come from `services/rights.py`, so a decision recorded in data/rights.json applies at once. Anything that cannot be
traced to one register entry (an unknown source label, a dictionary layer mixing several sources) gets `false`:
default deny, as everywhere else in the policy. Displaying results is governed by what the API serves at all.
"""
from __future__ import annotations

from typing import Any, Iterable

try:
    from services import rights
except ModuleNotFoundError:  # scripts that put backend/services itself on sys.path
    import rights  # type: ignore[no-redef]

USES = ("external_llm", "commercial_inference")

# Dictionary rows name their source in the `source` column (ml_pipeline/scripts/build_language_db.py).
DICTIONARY_SOURCE_RIGHTS: dict[str, str] = {
    "Zomi Standard Dictionary": "zomi_standard_dictionary",
    "English–Zomi–Burmese Translation Master": "translation_master_50k",
    "Siamsil owner's Zomi headwords": "owner_zomi_headwords",
    # SZSD rows come from several workbook layers with different rights (szsd_release.SOURCE_LAYER_RIGHTS). Databases
    # built since 2026-12-18 record each row's layer source in `rights_source`; older v4 databases do not, so their
    # rows are judged by the v4 release as a whole.
    "Siamsil Zomi Standard Dictionary (SZSD v4)": "szsd_75k_v4",
}

# Other result sources (`source` on translation matches and Siamsil AI sources).
RESULT_SOURCE_RIGHTS: dict[str, str] = {
    "parallel_corpus": "parallel_corpus",
    "daily_use": "daily_use_phrases",
}


def _denied(source: str | None) -> dict[str, Any]:
    return {"rights_source": source, **{use: False for use in USES}}


def _subset_ids(source: str, use: str) -> frozenset[str] | None:
    """Ids of verified subsets cleared for a use (None = the whole source is cleared). Cached per register version."""
    register = rights.sources()
    key = (id(register), source, use)
    if _subset_cache.get("register") is not register:
        _subset_cache.clear()
        _subset_cache["register"] = register
    if key not in _subset_cache:
        _subset_cache[key] = rights.usable_ids(source, use)
    return _subset_cache[key]  # type: ignore[return-value]


_subset_cache: dict[Any, Any] = {}


def permissions(source: str | None, record_id: object = None) -> dict[str, Any]:
    """Permissions for one result from a register source; with `record_id`, a verified subset can clear it too."""
    if not source:
        return _denied(None)
    result: dict[str, Any] = {"rights_source": source}
    for use in USES:
        if rights.allowed(source, use):
            result[use] = True
        elif record_id is not None:
            ids = _subset_ids(source, use)
            result[use] = ids is None or str(record_id) in ids
        else:
            result[use] = False
    return result


def for_dictionary(label: str | None, rights_source: str | None = None) -> dict[str, Any]:
    """A dictionary row's permissions: from its own `rights_source` when the build recorded one (SZSD rows, per
    workbook layer), else from its source label. Unknown labels are denied."""
    if rights_source:
        return permissions(rights_source)
    return permissions(DICTIONARY_SOURCE_RIGHTS.get(label or "")) if label in DICTIONARY_SOURCE_RIGHTS else _denied(None)


def for_result(source: str | None, record_id: object = None) -> dict[str, Any]:
    rights_source = RESULT_SOURCE_RIGHTS.get(source or "")
    return permissions(rights_source, record_id) if rights_source else _denied(None)


def combined(parts: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """A result built from several sources (a verse in two versions) is allowed only if every part is."""
    parts = list(parts)
    if not parts:
        return _denied(None)
    sources = sorted({part["rights_source"] for part in parts if part.get("rights_source")})
    return {"rights_source": "+".join(sources) or None, **{use: all(part.get(use) is True for part in parts) for use in USES}}
