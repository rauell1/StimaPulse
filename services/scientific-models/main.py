from fastapi import FastAPI, Request, HTTPException
from pydantic import BaseModel, Field
import hashlib
import uvicorn
from typing import Dict, Any, Optional

app = FastAPI(title="StimaPulse Scientific Models Proxy")

def compute_hash(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()

class PVSimulationRequest(BaseModel):
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    capacity_kw: float = Field(..., gt=0)
    tilt: float = Field(default=20.0, ge=0, le=90)
    azimuth: float = Field(default=180.0, ge=0, le=360) # 180 is South

@app.post("/api/v1/forecast")
async def forecast(request: Request):
    body = await request.body()
    input_hash = compute_hash(body)
    
    return {
        "status": "success",
        "provenance": {
            "input_hash": input_hash,
            "model_version": "v1.0.0-placeholder"
        },
        "results": {
            "forecast_yield": 1000.0,
            "confidence": "low"
        }
    }

@app.post("/api/v1/optimize")
async def optimize(request: Request):
    body = await request.body()
    input_hash = compute_hash(body)
    
    return {
        "status": "success",
        "provenance": {
            "input_hash": input_hash,
            "model_version": "v1.0.0-placeholder"
        },
        "results": {
            "optimal_size": 50,
            "npv": 15000.0
        }
    }

@app.post("/api/v1/simulate_yield")
async def simulate_yield(req: PVSimulationRequest):
    import pvlib
    from pvlib import pvsystem, iotools, location, irradiance, temperature

    try:
        # Fetch TMY from PVGIS
        weather, metadata = iotools.get_pvgis_tmy(req.latitude, req.longitude, map_variables=True)
        # In newer pvlib versions, metadata['inputs'] contains tz, but let's just use 'UTC' or location tz if missing
        tz = metadata.get('inputs', {}).get('location', {}).get('timezone', 'UTC') if isinstance(metadata, dict) else 'UTC'
        if isinstance(metadata, dict) and 'tz' in metadata: # Some wrapper versions might put it at top level
            tz = metadata['tz']
        
        loc = location.Location(req.latitude, req.longitude, tz=tz)
        solar_position = loc.get_solarposition(weather.index)

        # Calculate Plane of Array (POA) irradiance
        poa = irradiance.get_total_irradiance(
            surface_tilt=req.tilt,
            surface_azimuth=req.azimuth,
            solar_zenith=solar_position['apparent_zenith'],
            solar_azimuth=solar_position['azimuth'],
            dni=weather['dni'],
            ghi=weather['ghi'],
            dhi=weather['dhi']
        )

        # Cell temperature (Faiman model)
        temp_cell = temperature.faiman(poa['poa_global'], weather['temp_air'], weather['wind_speed'])

        # PVWatts DC and AC models
        # assume gamma_pdc = -0.004 (typical for crystalline silicon)
        dc = pvsystem.pvwatts_dc(poa['poa_global'], temp_cell, req.capacity_kw * 1000, -0.004, 25.0)
        
        # Inverter sizing: assuming 1.0 DC/AC ratio for simplicity
        from pvlib import inverter
        ac = inverter.pvwatts(dc, req.capacity_kw * 1000)

        annual_energy_kwh = ac.sum() / 1000.0
        
        # Group by month (1 to 12)
        monthly_energy = ac.groupby(ac.index.month).sum() / 1000.0

        return {
            "status": "success",
            "provenance": {
                "source": "PVGIS TMY",
                "model": "pvlib pvwatts",
                "latitude": req.latitude,
                "longitude": req.longitude
            },
            "results": {
                "annual_energy_kwh": round(annual_energy_kwh, 2),
                "monthly_energy_kwh": [round(val, 2) for val in monthly_energy.tolist()]
            }
        }
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.get("/health")
def health():
    return {"status": "ok"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
