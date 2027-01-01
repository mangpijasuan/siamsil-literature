from __future__ import annotations

from typing import Iterator, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from api_schemas import (
    ApiErrorResponse,
    ExperimentalTranslationResponse,
    ExperimentalTranslationStatus,
    ExperimentalTranslationSystem,
    TranslationResponse,
    TranslationSearchResponse,
)
from database import get_session_factory
from rate_limit import rate_limited, refuse_partners
from services import result_ranking, source_rights, user_suggestions
from services.bible_lookup import BibleLookup
from services.bible_versions import get_bible_versions
from services.data_loader import get_store
from services.language_catalog import canonical_code, direction_for
from services import experimental_mt, hosted_mt, owner_phrases
from services.language_engine import DIRECTION_PATTERN, canonical_direction, entry_zomi, get_engine
from services.translation import active_system

router = APIRouter(prefix="/translate", tags=["translate"], dependencies=[Depends(rate_limited("translate"))])


class TranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    direction: str = Field(default="en-ctd", pattern=DIRECTION_PATTERN)

    @field_validator("direction")
    @classmethod
    def _canonical(cls, value: str) -> str:
        return canonical_direction(value)


class ExperimentalTranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)
    direction: str = Field(default="en-ctd", pattern=DIRECTION_PATTERN)
    # Optional when several cleared models are mounted under SIAMSIL_EXPERIMENTAL_MT_DIR.
    system: str | None = Field(default=None, max_length=200)

    @field_validator("direction")
    @classmethod
    def _canonical(cls, value: str) -> str:
        return canonical_direction(value)


def _overlay_matches(query: str, limit: int, direction: str | None) -> list[dict]:
    store = get_store()
    return store.search_translate(query, limit, direction)


@router.get("/search", response_model=TranslationSearchResponse)
def search_matches(
    q: str = Query(..., min_length=1, max_length=500),
    limit: int = Query(20, ge=1, le=50),
    direction: str | None = Query(
        None,
        pattern=DIRECTION_PATTERN,
        description="Search only the side translated from: English for en-ctd, Zomi for ctd-en. Omit to search both."
        " The older names en-zom and zom-en are still accepted.",
    ),
    source_language: str | None = Query(None, max_length=8, description="With target_language, instead of direction: "
                                        "en or ctd (zom is read as ctd). See GET /api/v1/languages."),
    target_language: str | None = Query(None, max_length=8, description="With source_language."),
):
    direction = canonical_direction(direction)
    pair: tuple[str, str] | None = None
    if (source_language is None) != (target_language is None):
        raise HTTPException(status_code=422, detail="Give both source_language and target_language, or neither.")
    if source_language is not None and target_language is not None:
        pair = (canonical_code(source_language) or "", canonical_code(target_language) or "")
        pair_direction = direction_for(*pair)
        if pair_direction is None:
            raise HTTPException(status_code=409, detail=f"Translation from {pair[0]} to {pair[1]} is not available. "
                                                        "See GET /api/v1/languages for the pairs Siamsil can search.")
        if direction is not None and direction != pair_direction:
            raise HTTPException(status_code=422, detail="direction and the language pair disagree; give one of them.")
        direction = pair_direction
    engine = get_engine()
    if not engine.available:
        raise HTTPException(status_code=503, detail="Language database is not built yet.")

    dictionary = engine.search_dictionary(q, direction=direction or "en-ctd", limit=min(8, limit))
    corpus = engine.search_parallel(q, limit=limit, direction=direction)
    overlay = _overlay_matches(q, limit=8, direction=direction)

    # The owner's own wording for the whole text comes before every other result.
    results: list[dict] = [
        {**pair, "source": owner_phrases.SOURCE, "label": owner_phrases.LABEL, "verified": True, "exact": True,
         "permissions": source_rights.for_result(owner_phrases.SOURCE)}
        for pair in owner_phrases.matches(q, direction)
    ]

    for entry in dictionary:
        results.append(
            {
                "source": "dictionary",
                "english": entry["english"],
                "zomi": entry_zomi(entry),
                "verified": entry["verified"],
                "verification_status": entry["verification_status"],
                "flagged": entry["flagged"],
                "label": "Verified dictionary" if entry["verified"] else "Dictionary (unreviewed)",
                "id": entry["id"],
                "part_of_speech": entry["part_of_speech"],
                "permissions": entry["permissions"],
            }
        )

    for item in overlay:
        source = item.get("source")
        # The workbook's Bible column is an edited text of unknown authorship (data/rights.json,
        # bible_iso_improved); Bible matches come from the cleared versions below instead.
        if source in ("dictionary", "bible"):
            continue
        label = {
            "daily_use": "Teacher-verified phrase",
            "translation_pair": "Workbook translation pair",
        }.get(source, source)
        # The workbook numbers its pairs with text codes; the API's id is a whole number, so a code is left out.
        record = str(item.get("id") or "")
        results.append({**item, "id": int(record) if record.isdecimal() else None, "label": label,
                        "verified": bool(item.get("verified")), "permissions": source_rights.for_result(source)})

    side = "ctd" if direction == "ctd-en" else "eng"
    verses = [
        {
            "source": "bible",
            "english": verse["english"],
            "zomi": verse["zomi"],
            "reference": verse["reference"],
            "label": f"Bible: {verse['source']}",
            "verified": False,
            "permissions": verse["permissions"],
        }
        for verse in BibleLookup(get_bible_versions()).search_side(q, side, limit=3)
        if verse["english"] and verse["zomi"]
    ]
    # Sentences and verses together, closest first: exact matches, then the shortest text searched.
    searched = "zomi" if direction == "ctd-en" else "english"
    results.extend(sorted([*corpus, *verses], key=lambda item: (not item.get("exact"), len(item[searched] or ""))))
    # Human-approved first, then reference text, then unreviewed machine-translated sentences (stable within each).
    results = result_ranking.approved_first(results)

    return {
        "query": q,
        "count": len(results[:limit]),
        "results": results[:limit],
        "note": "Parallel corpus matches are machine-translated; only those marked verified were approved by Zomi reviewers.",
        "source_language": pair[0] if pair else ({"en-ctd": "en", "ctd-en": "ctd"}.get(direction or "")),
        "target_language": pair[1] if pair else ({"en-ctd": "ctd", "ctd-en": "en"}.get(direction or "")),
    }


@router.post("", response_model=TranslationResponse)
def translate(request: TranslateRequest):
    payload = search_matches(request.text, limit=8, direction=request.direction, source_language=None,
                             target_language=None)
    exact = next((item for item in payload["results"] if item.get("exact") or item.get("source") == "dictionary"), None)
    system = active_system()
    return {
        "input": request.text,
        "direction": request.direction,
        "mode": "retrieval",
        "note": "No neural translation model is enabled. Showing retrieved Siamsil data only.",
        "system": system.name,
        "system_version": system.version,
        "language_release": get_engine().release(),
        "primary": exact or (payload["results"][0] if payload["results"] else None),
        "matches": payload["results"],
    }


@router.get("/experimental", response_model=ExperimentalTranslationStatus)
def experimental_status():
    """Whether the opt-in experimental model is available, so the page can offer it."""
    hosted = hosted_mt.status()
    if hosted is not None:
        return {
            "available": hosted.available,
            "note": hosted.reason,
            "system": hosted.name,
            "system_version": hosted.version,
            "systems": (
                [ExperimentalTranslationSystem(name=hosted.name, version=hosted.version)]
                if hosted.available and hosted.name and hosted.version
                else []
            ),
        }
    current = experimental_mt.status()
    return {
        "available": current.available,
        "note": current.reason,
        "system": current.name,
        "system_version": current.version,
        "systems": [ExperimentalTranslationSystem(name=s.name, version=s.version) for s in current.systems],
    }


# The models served here are for Siamsil's own free page: NLLB-200 is CC BY-NC and most training sources are not cleared for
# commercial use (docs/DATA_RIGHTS.md, "Non-profit use"). Partner applications can be paid products.
@router.post(
    "/experimental",
    response_model=ExperimentalTranslationResponse,
    dependencies=[Depends(refuse_partners("Experimental translation is not licensed for partner applications."))],
    responses={403: {"model": ApiErrorResponse, "description": "Partner applications may not use this route"}},
)
def translate_experimental(request: ExperimentalTranslateRequest):
    """Opt-in machine translation, labelled experimental (docs/ROADMAP.md, Phase 2). A whole phrase the project owner approved
    is returned instead of machine output, with `experimental: false` (docs/OWNER_PHRASES.md)."""
    if not request.text.strip():
        raise HTTPException(status_code=422, detail="Enter text to translate.")

    approved = owner_phrases.matches(request.text, request.direction)
    if approved:
        return {
            "input": request.text,
            "direction": request.direction,
            "translation": approved[0]["english" if request.direction == "ctd-en" else "zomi"],
            "experimental": False,
            "label": owner_phrases.LABEL,
            "note": "This wording was given and approved by Siamsil's project owner. It is not machine translation.",
            "system": owner_phrases.SOURCE,
            "system_version": "1",
        }

    if hosted_mt.status() is not None:
        if request.system and request.system != hosted_mt.SYSTEM:
            raise HTTPException(status_code=404, detail=f"Unknown experimental model: {request.system}")
        try:
            translation, model = hosted_mt.translate(request.text, request.direction)
        except hosted_mt.ProviderError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        return {
            "input": request.text,
            "direction": request.direction,
            "translation": translation,
            "label": experimental_mt.LABEL,
            "note": hosted_mt.RESULT_NOTE,
            "system": hosted_mt.SYSTEM,
            "system_version": model,
        }

    translator = experimental_mt.get_translator(request.system)
    if translator is None:
        current = experimental_mt.status()
        if request.system and current.available:
            raise HTTPException(status_code=404, detail=f"Unknown experimental model: {request.system}")
        raise HTTPException(status_code=503, detail=current.reason)
    return {
        "input": request.text,
        "direction": request.direction,
        "translation": translator.translate(request.text, request.direction),
        "label": experimental_mt.LABEL,
        "note": experimental_mt.NOTE,
        "system": translator.name,
        "system_version": translator.version,
    }


class FeedbackRequest(BaseModel):
    """A reader's mark on an experimental translation. Stored as a pending, user_submitted proposal for the owner."""

    model_config = ConfigDict(extra="forbid")

    kind: Literal["good", "edit"]
    direction: str = Field(default="en-ctd", pattern=DIRECTION_PATTERN)
    source_text: str = Field(..., min_length=1, max_length=user_suggestions.MAX_SOURCE)
    output_text: str = Field(..., min_length=1, max_length=user_suggestions.MAX_TEXT, description="The machine translation that was shown.")
    proposed_text: str | None = Field(default=None, max_length=user_suggestions.MAX_TEXT, description="The reader's corrected Zomi or English; required for kind=edit.")
    system: str | None = Field(default=None, max_length=200)
    system_version: str | None = Field(default=None, max_length=80)

    @field_validator("direction")
    @classmethod
    def _canonical(cls, value: str) -> str:
        return canonical_direction(value)


class FeedbackResponse(BaseModel):
    status: Literal["recorded"] = "recorded"
    duplicate: bool = Field(description="True when this exact feedback was already in the queue; nothing new was added.")
    origin: Literal["user_submitted"] = "user_submitted"
    review_status: Literal["pending"] = "pending"


def get_feedback_session() -> Iterator[Session]:
    factory = get_session_factory()
    if factory is None:
        raise HTTPException(status_code=503, detail="Feedback is not available right now.")
    with factory.begin() as session:
        yield session


@router.post(
    "/feedback",
    response_model=FeedbackResponse,
    dependencies=[Depends(rate_limited("feedback", 10))],
    summary="Send feedback on an experimental translation (Good, or a suggested edit)",
)
def send_feedback(body: FeedbackRequest, session: Session = Depends(get_feedback_session)) -> FeedbackResponse:
    """Adds one pending, `user_submitted` row to the owner's review queue. It is a proposal, not a Siamsil translation:
    it is never shown to other readers, never added to the dictionary or corpus, and never used for training. No account,
    address or device identifier is stored. The submitted text is not returned or logged."""
    try:
        stored = user_suggestions.record(
            session, kind=body.kind, direction=body.direction, source_text=body.source_text, output_text=body.output_text,
            proposed_text=body.proposed_text, system=body.system, system_version=body.system_version,
        )
    except user_suggestions.SuggestionRejected as error:
        raise HTTPException(status_code=422, detail=str(error)) from None
    except user_suggestions.QueueFull:
        raise HTTPException(status_code=503, detail="Feedback is not available right now.") from None
    return FeedbackResponse(duplicate=stored.duplicate)
