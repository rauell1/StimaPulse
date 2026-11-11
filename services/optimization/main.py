from fastapi import FastAPI, HTTPException
from models import OptimizationRequest, OptimizationResponse
from solver import optimize_dispatch

from security import ServiceSecurity

app = FastAPI(title="StimaPulse Optimization Engine")
app.add_middleware(ServiceSecurity)

@app.post("/api/v1/optimize", response_model=OptimizationResponse)
def optimize(request: OptimizationRequest):
    try:
        response = optimize_dispatch(request)
        if response.status == "error":
            raise HTTPException(status_code=400, detail=response.message)
        return response
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=500, detail="Optimization could not be completed")

@app.get("/health")
async def health():
    return {"status": "ok", "version": "0.3.0", "model": "dispatch-lp-0.3.0"}

@app.post("/api/v1/decision-optimize")
def decision_optimize():
    # Dispatch reference is not the sizing/candidate contract used by the web app.
    return {"status": "unavailable", "reasonCode": "not-configured",
            "message": "External sizing optimization is not implemented; use the local model."}
