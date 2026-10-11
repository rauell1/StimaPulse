from fastapi import FastAPI, Request
from security import ServiceSecurity
from solar import SolarRequest, run_solar, unavailable
from monitoring import MonitoringRequest, analyse
import re
from pydantic import BaseModel, Field, FiniteFloat
from typing import Literal

class ValidationMetric(BaseModel):
    name: Literal["annualSolarKwh"]
    actual: FiniteFloat = Field(ge=0)
    toleranceFrac: FiniteFloat = Field(ge=0, le=1)

class ValidationRequest(BaseModel):
    contractVersion: Literal["1"]
    inputs: dict
    metrics: list[ValidationMetric] = Field(min_length=1, max_length=32)

app = FastAPI(title="StimaPulse Solar Science", version="1.0.0")
app.add_middleware(ServiceSecurity)

def request_hash(request):
    value = request.headers.get("x-stimapulse-input-hash", "")
    if not re.fullmatch(r"[a-f0-9]{64}", value):
        raise ValueError("Input fingerprint is required")
    return value

@app.post("/api/v1/solar")
def solar(req: SolarRequest, request: Request):
    try:
        return run_solar(req.inputs, request_hash(request))
    except Exception:
        return unavailable("upstream-error", "Hourly solar data could not be checked. The simpler planning estimate remains available.")

@app.post("/api/v1/monitoring")
def monitoring(req: MonitoringRequest, request: Request):
    try:
        return analyse(req, request_hash(request))
    except (ValueError, KeyError, TypeError):
        return unavailable("validation-failed", "Check the readings, time zone and equipment details, then try again.")
    except Exception:
        return unavailable("upstream-error", "The performance check could not be completed.")

@app.post("/api/v1/validate")
def validate(payload: ValidationRequest, request: Request):
    try:
        result = run_solar(payload.inputs, request_hash(request))
        annual = sum(result["monthlySolarKwh"])
        metrics = []
        for entry in payload.metrics:
            metric = entry.model_dump()
            metrics.append({**metric, "reference":annual, "passed":abs(metric["actual"]-annual) <= max(1e-6, annual*metric["toleranceFrac"])})
        return {"status":"available","provenance":result["provenance"],"referenceEngine":"pvlib","metrics":metrics}
    except Exception:
        return unavailable()

@app.post("/api/v1/forecast")
@app.post("/api/v1/optimize")
def unavailable_contract():
    return unavailable("not-configured", "This versioned decision contract is not implemented.")

@app.get("/health")
def health():
    return {"status": "ok", "version":"1.0.0"}
