"""Owner-only read access to the queue of reader feedback on experimental translations (user_submitted).

Read-only here: deciding a suggestion is a linguistic judgement for the Review Center and is not built yet. Same privacy
rules as the rest of the owner API: behind require_owner, not in OpenAPI, no-store, no text in the URL or logs."""

from __future__ import annotations

from datetime import datetime
from typing import Iterator

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from database import get_session_factory
from identity.dependencies import require_owner
from models import UserTranslationSuggestion

router = APIRouter(prefix="/owner/translation-suggestions", tags=["owner"], dependencies=[Depends(require_owner)], include_in_schema=False)
STATUSES = ("pending", "accepted", "rejected", "deferred")


class SuggestionItem(BaseModel):
    id: str
    created_at: datetime
    origin: str
    kind: str
    direction: str
    system: str | None
    system_version: str | None
    source_text: str
    output_text: str
    proposed_text: str | None
    review_status: str
    excluded_from_training: bool


class SuggestionPage(BaseModel):
    items: list[SuggestionItem]
    counts: dict[str, int]


def get_session() -> Iterator[Session]:
    factory = get_session_factory()
    if factory is None:
        raise HTTPException(status_code=503, detail="The database is unavailable.")
    with factory() as session:
        session.connection().exec_driver_sql("SET TRANSACTION READ ONLY")
        yield session


@router.get("", response_model=SuggestionPage)
def list_suggestions(
    review_status: str = Query("pending", max_length=16),
    kind: str | None = Query(None, pattern="^(good|edit)$"),
    limit: int = Query(50, ge=1, le=100),
    before: datetime | None = Query(None, description="Only items older than this time, for the next page."),
    session: Session = Depends(get_session),
) -> SuggestionPage:
    if review_status not in STATUSES:
        raise HTTPException(status_code=422, detail="A filter value is not valid.")
    query = select(UserTranslationSuggestion).where(UserTranslationSuggestion.review_status == review_status)
    if kind:
        query = query.where(UserTranslationSuggestion.kind == kind)
    if before is not None:
        query = query.where(UserTranslationSuggestion.created_at < before)
    rows = session.scalars(query.order_by(UserTranslationSuggestion.created_at.desc(), UserTranslationSuggestion.id).limit(limit)).all()
    counts = dict(session.execute(select(UserTranslationSuggestion.review_status, func.count()).group_by(UserTranslationSuggestion.review_status)).all())
    return SuggestionPage(
        items=[SuggestionItem(
            id=str(r.id), created_at=r.created_at, origin=r.origin, kind=r.kind, direction=r.direction, system=r.system,
            system_version=r.system_version, source_text=r.source_text, output_text=r.output_text, proposed_text=r.proposed_text,
            review_status=r.review_status, excluded_from_training=r.excluded_from_training) for r in rows],
        counts={name: int(counts.get(name, 0)) for name in STATUSES},
    )
