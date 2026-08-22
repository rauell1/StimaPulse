# SafariCharge Optimization Service

This service provides a bounded linear-programming reference for battery dispatch. It currently implements interval feed-in settlement at 15, 30, or 60-minute resolution. It does not implement monthly net metering, probabilistic forecasting, or capacity sizing.

Every successful response includes the interval dispatch, model version, interval resolution, and SHA-256 hash of the canonical request. These fields make reference comparisons reproducible; they do not by themselves constitute pvlib or SAM validation.

## Development

Make sure you have `uv` installed.

```bash
uv run uvicorn main:app --reload
uv run pytest
```
