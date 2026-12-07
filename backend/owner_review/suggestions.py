"""Owner-only read access to the queue of reader feedback on experimental translations (user_submitted).

Read-only here (SR-2): the list with grouping, one item's detail and history, the stored matches for its source text, and the
Good-mark aggregates. Deciding is a linguistic judgement for the owner and lives in the decision route (SR-4). Same privacy
rules as the rest of the owner API: behind require_owner, not in OpenAPI, no-store, no text in the URL or logs."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Iterator

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select, tuple_
from sqlalchemy.orm import Session

from database import get_session_factory
from identity.dependencies import require_owner
from models import UserSuggestionDecision, UserTranslationSuggestion

router = APIRouter(prefix="/owner/translation-suggestions", tags=["owner"], dependencies=[Depends(require_owner)], include_in_schema=False)
STATUSES = ("pending", "accepted", "rejected", "deferred")
# One source text with this many proposals waiting is flagged, so abuse or a campaign is visible (plan section 5).
CROWDED_AT = 10
NOT_FOUND = "That suggestion was not found."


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
    row_version: int = 1
    decided_at: datetime | None = None
    decision_reason_code: str | None = None
    decision_note: str | None = None
    same_source: int = 1
    crowded: bool = False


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
    system: str | None = Query(None, max_length=200, description="Only feedback on this model."),
    limit: int = Query(50, ge=1, le=100),
    before: datetime | None = Query(None, description="Only items older than this time, for the next page."),
    session: Session = Depends(get_session),
) -> SuggestionPage:
    if review_status not in STATUSES:
        raise HTTPException(status_code=422, detail="A filter value is not valid.")
    query = select(UserTranslationSuggestion).where(UserTranslationSuggestion.review_status == review_status)
    if kind:
        query = query.where(UserTranslationSuggestion.kind == kind)
    if system:
        query = query.where(UserTranslationSuggestion.system == system)
    if before is not None:
        query = query.where(UserTranslationSuggestion.created_at < before)
    rows = session.scalars(query.order_by(UserTranslationSuggestion.created_at.desc(), UserTranslationSuggestion.id).limit(limit)).all()
    counts = dict(session.execute(select(UserTranslationSuggestion.review_status, func.count()).group_by(UserTranslationSuggestion.review_status)).all())
    sizes = _group_sizes(session, rows)
    return SuggestionPage(items=[_item(r, sizes) for r in rows], counts=_counts(session))


def _counts(session: Session) -> dict[str, int]:
    counts = dict(session.execute(select(UserTranslationSuggestion.review_status, func.count()).group_by(UserTranslationSuggestion.review_status)).all())
    return {name: int(counts.get(name, 0)) for name in STATUSES}


def _group_sizes(session: Session, rows) -> dict[tuple[str, str], int]:
    """Waiting proposals per (direction, source text) for the sources on this page, in one query."""
    keys = {(r.direction, r.source_text) for r in rows}
    if not keys:
        return {}
    found = session.execute(
        select(UserTranslationSuggestion.direction, UserTranslationSuggestion.source_text, func.count())
        .where(UserTranslationSuggestion.review_status == "pending")
        .where(tuple_(UserTranslationSuggestion.direction, UserTranslationSuggestion.source_text).in_(list(keys)))
        .group_by(UserTranslationSuggestion.direction, UserTranslationSuggestion.source_text)).all()
    return {(d, s): int(n) for d, s, n in found}


def _item(r: UserTranslationSuggestion, sizes: dict[tuple[str, str], int]) -> SuggestionItem:
    waiting = sizes.get((r.direction, r.source_text), 0)
    return SuggestionItem(
        id=str(r.id), created_at=r.created_at, origin=r.origin, kind=r.kind, direction=r.direction, system=r.system,
        system_version=r.system_version, source_text=r.source_text, output_text=r.output_text, proposed_text=r.proposed_text,
        review_status=r.review_status, excluded_from_training=r.excluded_from_training, row_version=r.row_version,
        decided_at=r.decided_at, decision_reason_code=r.decision_reason_code, decision_note=r.decision_note,
        same_source=waiting, crowded=waiting >= CROWDED_AT)


class SourceGroup(BaseModel):
    direction: str
    source_text: str
    waiting: int
    edits: int
    goods: int
    latest: datetime
    crowded: bool


class GroupPage(BaseModel):
    groups: list[SourceGroup]
    counts: dict[str, int]


@router.get("/groups", response_model=GroupPage)
def list_groups(
    review_status: str = Query("pending", max_length=16),
    limit: int = Query(50, ge=1, le=100),
    session: Session = Depends(get_session),
) -> GroupPage:
    """The queue grouped by source text, busiest first, so many proposals for one sentence are reviewed together."""
    if review_status not in STATUSES:
        raise HTTPException(status_code=422, detail="A filter value is not valid.")
    row = UserTranslationSuggestion
    found = session.execute(
        select(row.direction, row.source_text, func.count(), func.count().filter(row.kind == "edit"), func.count().filter(row.kind == "good"),
               func.max(row.created_at))
        .where(row.review_status == review_status).group_by(row.direction, row.source_text)
        .order_by(func.count().desc(), func.max(row.created_at).desc(), row.source_text).limit(limit)).all()
    return GroupPage(
        groups=[SourceGroup(direction=d, source_text=s, waiting=int(n), edits=int(e), goods=int(g), latest=latest, crowded=review_status == "pending" and n >= CROWDED_AT)
                for d, s, n, e, g, latest in found],
        counts=_counts(session))


class SystemSummary(BaseModel):
    system: str | None
    good: int
    edit: int


class Summary(BaseModel):
    note: str
    by_system: list[SystemSummary]
    good_total: int
    edit_total: int
    waiting: int
    oldest_waiting: datetime | None


@router.get("/summary", response_model=Summary)
def summary(session: Session = Depends(get_session)) -> Summary:
    """Good-mark aggregates only (D19): never an individual review task."""
    row = UserTranslationSuggestion
    found = session.execute(select(row.system, func.count().filter(row.kind == "good"), func.count().filter(row.kind == "edit")).group_by(row.system).order_by(row.system)).all()
    waiting, oldest = session.execute(select(func.count(), func.min(row.created_at)).where(row.review_status == "pending")).one()
    by_system = [SystemSummary(system=s, good=int(g), edit=int(e)) for s, g, e in found]
    return Summary(
        note="Self-selected readers: these counts show what some readers chose to send, not how good a model is.",
        by_system=by_system, good_total=sum(i.good for i in by_system), edit_total=sum(i.edit for i in by_system),
        waiting=int(waiting), oldest_waiting=oldest)


class OtherProposal(BaseModel):
    id: str
    created_at: datetime
    kind: str
    review_status: str
    system: str | None
    proposed_text: str | None


class HistoryLine(BaseModel):
    action: str
    from_status: str
    to_status: str
    reason_code: str | None
    note: str | None
    row_version_before: int
    actor_code: str
    created_at: datetime


class SuggestionDetail(BaseModel):
    item: SuggestionItem
    others: list[OtherProposal]
    history: list[HistoryLine]


def _load(session: Session, suggestion_id: uuid.UUID) -> UserTranslationSuggestion:
    row = session.get(UserTranslationSuggestion, suggestion_id)
    if row is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return row


@router.get("/{suggestion_id}", response_model=SuggestionDetail)
def detail(suggestion_id: uuid.UUID, session: Session = Depends(get_session)) -> SuggestionDetail:
    row = _load(session, suggestion_id)
    same = UserTranslationSuggestion.direction == row.direction, UserTranslationSuggestion.source_text == row.source_text
    others = session.scalars(select(UserTranslationSuggestion).where(*same, UserTranslationSuggestion.id != row.id)
                             .order_by(UserTranslationSuggestion.created_at.desc(), UserTranslationSuggestion.id).limit(50)).all()
    history = session.scalars(select(UserSuggestionDecision).where(UserSuggestionDecision.suggestion_id == row.id).order_by(UserSuggestionDecision.id)).all()
    return SuggestionDetail(
        item=_item(row, _group_sizes(session, [row])),
        others=[OtherProposal(id=str(o.id), created_at=o.created_at, kind=o.kind, review_status=o.review_status, system=o.system, proposed_text=o.proposed_text) for o in others],
        history=[HistoryLine(action=h.action, from_status=h.from_status, to_status=h.to_status, reason_code=h.reason_code, note=h.note,
                             row_version_before=h.row_version_before, actor_code=h.actor_code, created_at=h.created_at) for h in history])


class StoredMatch(BaseModel):
    source: str
    label: str | None = None
    english: str | None = None
    zomi: str | None = None
    reference: str | None = None
    verified: bool = False


class MatchList(BaseModel):
    matches: list[StoredMatch]


@router.get("/{suggestion_id}/matches", response_model=MatchList)
def matches(suggestion_id: uuid.UUID, session: Session = Depends(get_session)) -> MatchList:
    """What Siamsil already stores for this source text (dictionary, phrases, corpus, cleared Bible). Local lookup only:
    the reader's text goes to no outside service, and nothing is written."""
    from routers.translate import search_matches

    row = _load(session, suggestion_id)
    found = search_matches(q=row.source_text, limit=8, direction=row.direction, source_language=None, target_language=None)
    return MatchList(matches=[
        StoredMatch(source=str(m.get("source") or ""), label=m.get("label"), english=m.get("english"), zomi=m.get("zomi"),
                    reference=m.get("reference"), verified=bool(m.get("verified"))) for m in found["results"]])
