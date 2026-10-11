import asyncio
import hmac
import os
from starlette.responses import JSONResponse

MAX_BODY_BYTES = 8_000_000

class ServiceSecurity:
    """Authenticate, bound bytes/read time, and limit in-flight work per process."""
    def __init__(self, app):
        self.app = app
        self.slots = asyncio.Semaphore(2)

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"] == "/health":
            return await self.app(scope, receive, send)
        token = os.environ.get("DECISION_SERVICE_TOKEN", "")
        headers = dict(scope["headers"])
        supplied = headers.get(b"authorization", b"")
        if len(token) < 16:
            return await JSONResponse({"detail": "Service authentication is not configured"}, 503)(scope, receive, send)
        if not hmac.compare_digest(supplied, ("Bearer " + token).encode("utf-8")):
            return await JSONResponse({"detail": "Unauthorized"}, 401)(scope, receive, send)
        try:
            await asyncio.wait_for(self.slots.acquire(), timeout=0.01)
        except asyncio.TimeoutError:
            return await JSONResponse({"detail": "Service busy"}, 503, headers={"Retry-After": "1"})(scope, receive, send)
        try:
            chunks = []
            size = 0
            try:
                async with asyncio.timeout(10):
                    while True:
                        message = await receive()
                        if message["type"] == "http.disconnect":
                            return
                        body = message.get("body", b"")
                        size += len(body)
                        if size > MAX_BODY_BYTES:
                            return await JSONResponse({"detail": "Request too large"}, 413)(scope, receive, send)
                        chunks.append(body)
                        if not message.get("more_body", False):
                            break
            except asyncio.TimeoutError:
                return await JSONResponse({"detail": "Request body timed out"}, 408)(scope, receive, send)
            delivered = False
            async def bounded_receive():
                nonlocal delivered
                if not delivered:
                    delivered = True
                    return {"type": "http.request", "body": b"".join(chunks), "more_body": False}
                return await receive()
            await self.app(scope, bounded_receive, send)
        finally:
            self.slots.release()
