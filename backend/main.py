from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api_schemas import HealthResponse, LivenessResponse
from database import check_application_database, dispose_database_engine
from http_contract import install_http_contract
from identity import router as identity
from speech import router as speech
from routers import ai, bible, dictionary, languages, learning, search, translate, words
from services.data_loader import get_store
from services.language_engine import get_engine
from services.word_suggest import get_zomi_words
from settings import get_settings

logger = logging.getLogger("siamsil.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Construct the read-only language adapter without forcing a database query.
    # Readiness performs dependency checks and reports a degraded state instead
    # of preventing the process from exposing its liveness endpoint.
    settings = get_settings()
    if settings.environment in {"staging", "production"} and settings.rate_limit_per_minute == 0:
        logger.warning("Rate limiting is explicitly disabled in %s environment", settings.environment)
    get_engine()
    if settings.owner_review_enabled:
        # Refuse to start when the owner role is held by anyone but the pinned owner (zero holders is fine).
        from identity.service import get_identity_service

        get_identity_service().verify_owner_holders()
    # Zomi word completion counts the Bible text once (about two seconds); do it off the request path.
    def _warm_words() -> None:
        try:
            get_zomi_words().warm()
        except Exception as exc:
            logger.warning("Word suggestion warm-up failed type=%s", type(exc).__name__)

    threading.Thread(target=_warm_words, name="zomi-words", daemon=True).start()
    try:
        yield
    finally:
        dispose_database_engine()


app = FastAPI(
    title="Siamsil API",
    description="Zomi language platform — dictionary, translation retrieval, Bible, and learning.",
    version="0.4.0",
    lifespan=lifespan,
)

install_http_contract(app)

settings = get_settings()

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID", "X-Siamsil-Key"],
    expose_headers=["X-Request-ID", "Retry-After"],
    max_age=600,
)

for module in (dictionary, bible, translate, learning, search, ai, words, languages, identity, speech):
    app.include_router(module.router, prefix="/api/v1")

if settings.owner_review_enabled:
    from owner_review.router import router as owner_review_router
    from owner_review.suggestions import router as owner_suggestions_router

    app.include_router(owner_review_router, prefix="/api/v1")
    app.include_router(owner_suggestions_router, prefix="/api/v1")


def public_content_counts(store: Any) -> dict[str, int]:
    """Row counts from the content metadata and nothing else. The file name and import time beside them stay private;
    the home page's "Bible verses" figure reads these counts."""
    metadata = getattr(store, "metadata", None)
    counts = metadata.get("counts") if isinstance(metadata, dict) else None
    if not isinstance(counts, dict):
        return {}
    return {str(name): value for name, value in counts.items() if isinstance(value, int) and not isinstance(value, bool)}


def readiness_payload() -> tuple[dict[str, Any], bool]:
    checks: dict[str, Any] = {}
    metadata: dict[str, Any] = {}
    ready = True

    engine = get_engine()
    try:
        language = engine.counts()
        language_ready = engine.available
        checks["language_database"] = {
            "status": "ok" if language_ready else "unavailable",
        }
        ready = ready and language_ready
    except Exception as exc:  # readiness must report failure without crashing
        language = {"dictionary_entries": 0, "parallel_sentences": 0, "verified_dictionary": 0}
        checks["language_database"] = {"status": "error", "error": type(exc).__name__}
        ready = False

    try:
        counts = public_content_counts(get_store())
        metadata = {"counts": counts} if counts else {}
        checks["content_data"] = {"status": "ok"}
    except Exception as exc:  # readiness must report failure without crashing
        checks["content_data"] = {"status": "error", "error": type(exc).__name__}
        ready = False

    database = check_application_database()
    checks["application_database"] = database.detail
    ready = ready and database.ready

    payload = {
        "status": "ok" if ready else "degraded",
        "version": app.version,
        "metadata": metadata,
        "language": {
            "database": engine.available,
            **language,
        },
        "checks": checks,
    }
    return payload, ready


@app.get("/health/live", response_model=LivenessResponse)
def liveness():
    return {"status": "ok", "version": app.version}


@app.get("/health/ready", response_model=HealthResponse)
def readiness():
    payload, ready = readiness_payload()
    return JSONResponse(status_code=200 if ready else 503, content=payload)


@app.get("/health", response_model=HealthResponse)
def health():
    """Backward-compatible health summary; use /health/ready for probes."""
    payload, ready = readiness_payload()
    return JSONResponse(status_code=200 if ready else 503, content=payload)
