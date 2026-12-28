from __future__ import annotations

import contextvars
import json
import logging
import re
import sqlite3
import time
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from owner_review import PRIVACY_HEADERS, is_owner_path
from settings import get_settings

logger = logging.getLogger("siamsil.api")

REQUEST_ID_HEADER = "X-Request-ID"
REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")
request_id_var: contextvars.ContextVar[str | None] = contextvars.ContextVar("siamsil_request_id", default=None)

BASELINE_SECURITY_HEADERS: dict[str, str] = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Resource-Policy": "cross-origin",
}


class _BodyTooLarge(Exception):
    pass


class RequestBodyLimitMiddleware:
    """ASGI middleware enforcing a hard byte cap on incoming request bodies, including chunked streams."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        max_bytes = max(get_settings().max_request_bytes, 262_144) if is_owner_path(scope.get("path", "")) else get_settings().max_request_bytes
        raw_headers = dict(scope.get("headers") or [])
        content_length = raw_headers.get(b"content-length")
        if content_length is not None:
            try:
                declared = int(content_length.decode("ascii"))
            except (UnicodeDecodeError, ValueError):
                await self._send_error(scope, send, 400, "invalid_content_length", "Invalid Content-Length header.")
                return
            if declared < 0:
                await self._send_error(scope, send, 400, "invalid_content_length", "Invalid Content-Length header.")
                return
            if declared > max_bytes:
                await self._send_error(scope, send, 413, "http_413", "The request body is too large.")
                return

        received = 0
        response_started = False

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                body = message.get("body", b"")
                received += len(body)
                if received > max_bytes:
                    raise _BodyTooLarge()
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracking_send)
        except _BodyTooLarge:
            if not response_started:
                await self._send_error(scope, send, 413, "http_413", "The request body is too large.")

    async def _send_error(self, scope: Scope, send: Send, status_code: int, code: str, message: str) -> None:
        path = scope.get("path", "")
        request_id = None
        for key, val in scope.get("headers") or []:
            if key.lower() == b"x-request-id":
                candidate = val.decode("latin-1").strip()
                if REQUEST_ID_RE.fullmatch(candidate):
                    request_id = candidate
                break
        if request_id is None:
            request_id = str(uuid4())
        payload = json.dumps({"error": {"code": code, "message": message, "request_id": request_id}}).encode("utf-8")
        headers: list[tuple[bytes, bytes]] = [
            (b"content-type", b"application/json"),
            (b"content-length", str(len(payload)).encode("ascii")),
            (REQUEST_ID_HEADER.lower().encode("ascii"), request_id.encode("ascii")),
        ]
        merged = dict(BASELINE_SECURITY_HEADERS)
        if is_owner_path(path):
            merged.update(PRIVACY_HEADERS)
        for name, value in merged.items():
            headers.append((name.lower().encode("ascii"), value.encode("latin-1")))
        await send({"type": "http.response.start", "status": status_code, "headers": headers})
        await send({"type": "http.response.body", "body": payload})


def request_id_for(request: Request) -> str:
    value = request.headers.get(REQUEST_ID_HEADER, "").strip()
    return value if REQUEST_ID_RE.fullmatch(value) else str(uuid4())


def error_payload(
    request: Request,
    *,
    code: str,
    message: str,
    details: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    error: dict[str, Any] = {
        "code": code,
        "message": message,
        "request_id": getattr(request.state, "request_id", None),
    }
    if details:
        error["details"] = details
    return {"error": error}


def apply_security_headers(request: Request, response):
    """Apply baseline security headers to all API responses, and stricter privacy headers on owner routes."""
    for name, value in BASELINE_SECURITY_HEADERS.items():
        if name not in response.headers:
            response.headers[name] = value
    if is_owner_path(request.url.path):
        for name, value in PRIVACY_HEADERS.items():
            response.headers[name] = value
    return response


def private_if_owner(request: Request, response):
    """Owner Review Center responses are never cached, indexed or referred, whatever their status."""
    return apply_security_headers(request, response)


def access_logger() -> logging.Logger:
    log = logging.getLogger("siamsil.access")
    if not log.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
        log.addHandler(handler)
        log.setLevel(logging.INFO)
        log.propagate = False
    return log


def route_template(request: Request) -> str:
    """The matched route pattern, e.g. /api/v1/dictionary/{entry_id}.

    Never the raw path or query string: those can carry what a user typed.
    """
    route = request.scope.get("route")
    pattern = getattr(route, "path", None)
    if not pattern:
        return "<unmatched>"
    # The matched route's pattern lacks its include_router prefix (e.g. /api/v1).
    # Recover the static prefix by removing the filled-in pattern from the end of the path.
    path = request.scope.get("path", "")
    try:
        filled = getattr(route, "path_format", pattern).format(**request.scope.get("path_params", {}))
    except (KeyError, IndexError, ValueError):
        return pattern
    if filled and path.endswith(filled):
        return path[: len(path) - len(filled)] + pattern
    return pattern


def install_http_contract(app: FastAPI) -> None:
    log = access_logger()
    app.add_middleware(RequestBodyLimitMiddleware)

    @app.middleware("http")
    async def attach_request_id(request: Request, call_next):
        rid = request_id_for(request)
        request.state.request_id = rid
        token = request_id_var.set(rid)
        started = time.perf_counter()
        status = 500
        try:
            try:
                response = await call_next(request)
            except Exception as exc:
                if not is_owner_path(request.url.path):
                    raise
                # Owner routes handle their own failures: only the class and request id are logged, never the
                # message or traceback, which can carry dictionary text. Nothing is re-raised to the server's logger.
                logger.error("Unhandled owner API error request_id=%s type=%s", rid, type(exc).__name__)
                response = JSONResponse(
                    status_code=500,
                    content=error_payload(request, code="internal_error", message="An unexpected error occurred."),
                )
            status = response.status_code
            response.headers[REQUEST_ID_HEADER] = rid
            return apply_security_headers(request, response)
        finally:
            request_id_var.reset(token)
            # Privacy: log the route pattern only, never query strings or bodies.
            partner_name = getattr(request.state, "partner", None)
            partner_field = f" partner={partner_name}" if partner_name else ""
            log.info(
                "request_id=%s method=%s route=%s status=%s duration_ms=%.1f%s",
                rid,
                request.method,
                route_template(request),
                status,
                (time.perf_counter() - started) * 1000,
                partner_field,
            )

    @app.exception_handler(sqlite3.Error)
    async def handle_sqlite_error(request: Request, exc: sqlite3.Error):
        request_id = getattr(request.state, "request_id", None)
        logger.error("SQLite database error request_id=%s type=%s", request_id, type(exc).__name__)
        return apply_security_headers(request, JSONResponse(
            status_code=503,
            content=error_payload(
                request,
                code="database_unavailable",
                message="The language database is temporarily unavailable.",
            ),
        ))

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(request: Request, exc: StarletteHTTPException):
        message = exc.detail if isinstance(exc.detail, str) else "The request could not be completed."
        return apply_security_headers(request, JSONResponse(
            status_code=exc.status_code,
            content=error_payload(
                request,
                code=f"http_{exc.status_code}",
                message=message,
            ),
            headers=exc.headers,
        ))

    @app.exception_handler(RequestValidationError)
    async def handle_validation_exception(request: Request, exc: RequestValidationError):
        details = [
            {
                "location": [str(item) for item in error["loc"]],
                "message": error["msg"],
                "type": error["type"],
            }
            for error in exc.errors()
        ]
        return apply_security_headers(request, JSONResponse(
            status_code=422,
            content=error_payload(
                request,
                code="validation_error",
                message="The request contains invalid or missing values.",
                details=details,
            ),
        ))

    @app.exception_handler(Exception)
    async def handle_unexpected_exception(request: Request, exc: Exception):
        request_id = getattr(request.state, "request_id", None)
        if is_owner_path(request.url.path):
            logger.error("Unhandled owner API error request_id=%s type=%s", request_id, type(exc).__name__)
        else:
            logger.error("Unhandled API error request_id=%s type=%s", request_id, type(exc).__name__)
        return apply_security_headers(request, JSONResponse(
            status_code=500,
            content=error_payload(
                request,
                code="internal_error",
                message="An unexpected error occurred.",
            ),
        ))
