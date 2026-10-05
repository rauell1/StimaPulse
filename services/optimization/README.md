# StimaPulse Optimization Service

This service provides a bounded linear-programming reference for battery dispatch. It currently implements interval feed-in settlement at 15, 30, or 60-minute resolution. It does not implement monthly net metering, probabilistic forecasting, or capacity sizing.

Every successful response includes the interval dispatch, model version, interval resolution, and SHA-256 hash of the canonical request. These fields make reference comparisons reproducible; they do not by themselves constitute pvlib or SAM validation.

## Development

Make sure you have `uv` installed. Configure `DECISION_SERVICE_TOKEN` securely (at least 16 characters) and send it as `Authorization: Bearer ...` for all routes except `/health`. Missing configuration fails closed. Use HTTPS/private ingress for deployment.

```bash
uv run uvicorn main:app --reload
uv run pytest
```

The service admits two in-flight requests per process, limits bodies to 2 MB and reads to ten seconds, and caps series at 8,760 intervals. Compute routes run in the thread pool, preserving health responsiveness. The 30-second solver bound does not replace ingress/process resource limits.

`/api/v1/optimize` implements the dispatch reference contract, not the web application's sizing contract. `/api/v1/decision-optimize` returns an explicit `unavailable` response until a sizing adapter is implemented. Do not point a production sizing client at the dispatch endpoint.
