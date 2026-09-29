// Unit tests must never reach a real (or placeholder) Upstash endpoint: with
// CI's placeholder URL, any route whose rate limiter is not mocked made network
// calls with retry/backoff and intermittently exceeded the 5 s test timeout.
// Tests that exercise the distributed limiter configure it explicitly.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
