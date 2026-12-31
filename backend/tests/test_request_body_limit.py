"""The request body cap (http_contract.RequestBodyLimitMiddleware), driven as raw ASGI so a body really arrives in
several messages, as a chunked upload does: oversized bodies get the 413 envelope whether or not a length is declared,
a body under the cap reaches the route byte for byte, and the owner routes keep their larger cap."""
from __future__ import annotations

import asyncio
import hashlib
import json
import sys
import unittest
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from fastapi import FastAPI, Request  # noqa: E402
from pydantic import BaseModel  # noqa: E402

from http_contract import install_http_contract  # type: ignore  # noqa: E402
from owner_review import PRIVACY_HEADERS  # type: ignore  # noqa: E402

PUBLIC_CAP = 65_536
OWNER_CAP = 262_144

mini = FastAPI()
install_http_contract(mini)


async def echo(request: Request) -> dict:
    body = await request.body()
    return {"length": len(body), "sha256": hashlib.sha256(body).hexdigest()}




class Item(BaseModel):
    text: str


async def parsed(item: Item) -> dict:
    """A body FastAPI parses itself, like every real route. This is where an error raised while the body is being read
    used to be turned into a generic 400 before it could become a 413."""
    return {"length": len(item.text)}


mini.add_api_route("/echo", echo, methods=["POST"])
mini.add_api_route("/api/v1/owner/echo", echo, methods=["POST"])
mini.add_api_route("/parsed", parsed, methods=["POST"])
mini.add_api_route("/api/v1/owner/parsed", parsed, methods=["POST"])


@mini.get("/ping")
def ping() -> dict:
    return {"ok": True}


def payload(size: int) -> bytes:
    """Deterministic, non-repeating bytes, so a dropped, duplicated or reordered chunk changes the digest."""
    return b"".join(hashlib.sha256(str(i).encode()).digest() for i in range(size // 32 + 1))[:size]


def json_body(total: int) -> bytes:
    """A valid {"text": "..."} document of exactly `total` bytes."""
    wrapper = len(b'{"text":""}')
    return b'{"text":"' + b"a" * (total - wrapper) + b'"}'


def pieces(data: bytes, size: int = 7_001) -> list[bytes]:
    return [data[i:i + size] for i in range(0, len(data), size)] or [b""]


async def call(method: str, path: str, chunks: list[bytes] | None = None, headers: list[tuple[bytes, bytes]] | None = None,
               declare_length: bool = False, then_disconnect: bool = False):
    """Run one request through `mini` and return (status, headers, json body)."""
    chunks = chunks or []
    request_headers = [(b"content-type", b"application/json"), *(headers or [])]
    if declare_length:
        request_headers.append((b"content-length", str(sum(len(c) for c in chunks)).encode()))
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": method, "scheme": "http",
        "path": path, "raw_path": path.encode(), "query_string": b"", "root_path": "", "headers": request_headers,
        "client": ("203.0.113.9", 5000), "server": ("testserver", 80),
    }
    messages = [{"type": "http.request", "body": c, "more_body": i < len(chunks) - 1} for i, c in enumerate(chunks)]
    if then_disconnect:
        messages = messages[:-1] or messages
    queue = list(messages)
    sent: list[dict] = []

    async def receive():
        if queue:
            return queue.pop(0)
        if then_disconnect:
            return {"type": "http.disconnect"}
        await asyncio.sleep(3600)  # a finished request: the next message would be a disconnect, later

    async def send(message):
        sent.append(message)

    await asyncio.wait_for(mini(scope, receive, send), timeout=10)
    start = next(m for m in sent if m["type"] == "http.response.start")
    body = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
    response_headers = {k.decode().lower(): v.decode() for k, v in start["headers"]}
    return start["status"], response_headers, (json.loads(body) if body else None)


def run(*args, **kwargs):
    return asyncio.run(call(*args, **kwargs))


class BodyLimitTests(unittest.TestCase):
    def test_a_streamed_body_under_the_cap_reaches_the_route_byte_for_byte(self) -> None:
        data = payload(40_000)
        status, _, body = run("POST", "/echo", pieces(data))
        self.assertEqual(status, 200)
        self.assertEqual(body, {"length": 40_000, "sha256": hashlib.sha256(data).hexdigest()})

    def test_the_cap_is_exact_for_streamed_and_declared_bodies(self) -> None:
        for declare in (False, True):
            with self.subTest(declared_length=declare):
                at_cap = run("POST", "/echo", pieces(payload(PUBLIC_CAP)), declare_length=declare)
                self.assertEqual(at_cap[0], 200)
                self.assertEqual(at_cap[2]["length"], PUBLIC_CAP)
                over = run("POST", "/echo", pieces(payload(PUBLIC_CAP + 1)), declare_length=declare)
                self.assertEqual(over[0], 413)
                self.assertEqual(over[2]["error"]["code"], "http_413")

    def test_an_oversized_streamed_body_gets_the_envelope_the_headers_and_the_callers_request_id(self) -> None:
        status, headers, body = run("POST", "/echo", pieces(payload(200_000)), headers=[(b"x-request-id", b"chunk-413-test")])
        self.assertEqual(status, 413)
        self.assertEqual(body["error"], {"code": "http_413", "message": "The request body is too large.", "request_id": "chunk-413-test"})
        self.assertEqual(headers["x-request-id"], "chunk-413-test")
        self.assertEqual(headers["x-content-type-options"], "nosniff")
        self.assertEqual(headers["content-type"], "application/json")

    def test_the_owner_routes_keep_their_larger_cap_and_their_privacy_headers(self) -> None:
        inside = run("POST", "/api/v1/owner/echo", pieces(payload(200_000)))
        self.assertEqual(inside[0], 200)
        at_cap = run("POST", "/api/v1/owner/echo", pieces(payload(OWNER_CAP)))
        self.assertEqual(at_cap[0], 200)
        status, headers, body = run("POST", "/api/v1/owner/echo", pieces(payload(OWNER_CAP + 1)))
        self.assertEqual(status, 413)
        self.assertEqual(body["error"]["code"], "http_413")
        for name, value in PRIVACY_HEADERS.items():
            self.assertEqual(headers[name.lower()], value, name)

    def test_a_body_that_fits_the_owner_cap_is_still_too_big_for_a_public_route(self) -> None:
        self.assertEqual(run("POST", "/echo", pieces(payload(200_000)))[0], 413)

    def test_a_bad_content_length_is_a_400_not_a_crash(self) -> None:
        for value in (b"abc", b"-5"):
            with self.subTest(value=value):
                status, _, body = run("POST", "/echo", [b"{}"], headers=[(b"content-length", value)])
                self.assertEqual(status, 400)
                self.assertEqual(body["error"]["code"], "invalid_content_length")

    def test_a_request_without_a_body_is_left_alone(self) -> None:
        status, _, body = run("GET", "/ping")
        self.assertEqual((status, body), (200, {"ok": True}))

    def test_a_parsed_json_body_over_the_cap_is_a_413_not_a_generic_400(self) -> None:
        """The bug this pins: for a route with a body model, an oversized streamed body came back as 400 http_400."""
        for declare in (False, True):
            with self.subTest(declared_length=declare):
                status, _, body = run("POST", "/parsed", pieces(json_body(PUBLIC_CAP + 1)), declare_length=declare)
                self.assertEqual(status, 413)
                self.assertEqual(body["error"]["code"], "http_413")

    def test_a_parsed_json_body_at_the_cap_is_accepted_and_parsed(self) -> None:
        status, _, body = run("POST", "/parsed", pieces(json_body(PUBLIC_CAP)))
        self.assertEqual((status, body), (200, {"length": PUBLIC_CAP - len(b'{"text":""}')}))

    def test_a_parsed_owner_body_keeps_the_owner_cap(self) -> None:
        self.assertEqual(run("POST", "/api/v1/owner/parsed", pieces(json_body(OWNER_CAP)))[0], 200)
        self.assertEqual(run("POST", "/api/v1/owner/parsed", pieces(json_body(OWNER_CAP + 1)))[0], 413)

    def test_a_client_that_disconnects_mid_body_does_not_hang_the_server(self) -> None:
        """The call finishes (call() enforces a 10 s limit); an abandoned upload is never reported as too large."""
        status, _, _ = run("POST", "/parsed", pieces(json_body(20_000)), then_disconnect=True)
        self.assertNotEqual(status, 413)


if __name__ == "__main__":
    unittest.main()
