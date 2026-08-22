from fastapi import FastAPI, HTTPException
from models import OptimizationRequest, OptimizationResponse
from solver import optimize_dispatch

app = FastAPI(title="SafariCharge Optimization Engine")

@app.post("/api/v1/optimize", response_model=OptimizationResponse)
async def optimize(request: OptimizationRequest):
    try:
        response = optimize_dispatch(request)
        if response.status == "error":
            raise HTTPException(status_code=400, detail=response.message)
        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def health():
    return {"status": "ok", "version": "0.2.0", "model": "dispatch-lp-0.2.0"}
