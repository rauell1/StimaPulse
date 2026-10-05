import asyncio
import json
import pytest
from main import app


def request(path, body=b"{}", token=None):
    async def run():
        sent = []
        headers = [(b"content-type", b"application/json")]
        if token:
            headers.append((b"authorization", ("Bearer " + token).encode()))
        scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST",
                 "path": path, "raw_path": path.encode(), "query_string": b"", "headers": headers,
                 "scheme": "http", "server": ("test", 80), "client": ("127.0.0.1", 1)}
        delivered = False
        async def receive():
            nonlocal delivered
            if delivered:
                await asyncio.Event().wait()
            delivered = True
            return {"type": "http.request", "body": body, "more_body": False}
        async def send(message):
            sent.append(message)
        await app(scope, receive, send)
        return next(m["status"] for m in sent if m["type"] == "http.response.start"), b"".join(m.get("body", b"") for m in sent)
    return asyncio.run(run())


def test_authentication_is_required_and_fails_closed(monkeypatch):
    monkeypatch.delenv("DECISION_SERVICE_TOKEN", raising=False)
    assert request("/api/v1/optimize")[0] == 503
    monkeypatch.setenv("DECISION_SERVICE_TOKEN", "test-service-token-long-enough")
    assert request("/api/v1/optimize")[0] == 401
    assert request("/api/v1/optimize", token="wrong")[0] == 401


def test_chunked_size_is_bounded_without_content_length(monkeypatch):
    monkeypatch.setenv("DECISION_SERVICE_TOKEN", "test-service-token-long-enough")
    assert request("/api/v1/optimize", b"x" * 2000001, "test-service-token-long-enough")[0] == 413


def test_unimplemented_contract_is_explicitly_unavailable(monkeypatch):
    monkeypatch.setenv("DECISION_SERVICE_TOKEN", "test-service-token-long-enough")
    status, body = request("/api/v1/decision-optimize", token="test-service-token-long-enough")
    assert status == 200
    assert json.loads(body)["status"] == "unavailable"


def test_rejects_unbounded_series_and_nonfinite_parameters():
    from models import Series, Battery
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        Series(solar_kw=[0] * 8761, load_kw=[0] * 8761)
    with pytest.raises(ValidationError):
        Battery(usable_kwh=float("inf"), max_charge_kw=1, max_discharge_kw=1, round_trip_eff_frac=1, initial_soc_frac=0)


def test_overload_is_bounded_and_health_remains_responsive(monkeypatch):
    from security import ServiceSecurity
    monkeypatch.setenv("DECISION_SERVICE_TOKEN", "test-service-token-long-enough")
    async def run():
        release = asyncio.Event()
        entered = asyncio.Event()
        count = 0
        async def fake_app(scope, receive, send):
            nonlocal count
            if scope["path"] != "/health":
                count += 1
                if count == 2:
                    entered.set()
                await release.wait()
            await send({"type": "http.response.start", "status": 200, "headers": []})
            await send({"type": "http.response.body", "body": b"ok"})
        secured = ServiceSecurity(fake_app)
        async def call(path):
            messages = []
            scope = {"type": "http", "path": path, "headers": [(b"authorization", b"Bearer test-service-token-long-enough")]}
            async def receive():
                return {"type": "http.request", "body": b"{}", "more_body": False}
            async def send(message):
                messages.append(message)
            await secured(scope, receive, send)
            return next(m["status"] for m in messages if m["type"] == "http.response.start")
        active = [asyncio.create_task(call("/compute")) for _ in range(2)]
        await asyncio.wait_for(entered.wait(), timeout=2)
        assert await call("/compute") == 503
        assert await call("/health") == 200
        release.set()
        assert await asyncio.gather(*active) == [200, 200]
    asyncio.run(run())
