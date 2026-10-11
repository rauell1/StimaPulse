"""Versioned weather-based PV modelling. No regional tariff or financial logic."""
import hashlib
import json
from functools import lru_cache
from datetime import datetime, timezone
import numpy as np
import pandas as pd
import pvlib
from pydantic import BaseModel, ConfigDict, Field, model_validator

MODEL_VERSION = "solar-science-1/pvlib-" + pvlib.__version__

class Geometry(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    mode: str = Field(default="standard", pattern="^(standard|bifacial|carport)$")
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    locationConfirmed: bool = False
    tiltDeg: float = Field(default=15, ge=0, le=90)
    azimuthDeg: float = Field(default=0, ge=0, le=360)
    rowHeightM: float = Field(default=2.5, ge=0.5, le=10)
    rowWidthM: float = Field(default=2, ge=0.5, le=10)
    rowPitchM: float = Field(default=5, ge=1, le=30)
    albedo: float = Field(default=0.2, ge=0, le=0.9)
    bifaciality: float = Field(default=0.7, ge=0, le=1)

    @model_validator(mode="after")
    def valid_pitch(self):
        if self.rowPitchM <= self.rowWidthM:
            raise ValueError("Row spacing must exceed row width")
        return self

class SolarRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    contractVersion: str = Field(pattern="^1$")
    inputs: dict

def unavailable(reason="upstream-error", message="Solar study could not be completed."):
    return {"status": "unavailable", "reasonCode": reason, "message": message}

def provenance(input_hash):
    return {"service": "solar-science", "modelVersion": MODEL_VERSION,
            "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"), "inputHash": input_hash}

@lru_cache(maxsize=32)
def weather_for(latitude, longitude):
    # pvlib 0.13+ returns two values; the deployment lock pins that contract.
    weather, meta = pvlib.iotools.get_pvgis_tmy(latitude, longitude, map_variables=True, timeout=8)
    required = ["ghi", "dni", "dhi", "temp_air", "wind_speed"]
    if len(weather) != 8760 or not all(k in weather for k in required):
        raise ValueError("Incomplete weather year")
    weather = weather[required].copy()
    if not np.isfinite(weather.to_numpy()).all():
        raise ValueError("Non-finite weather")
    if (weather[["ghi", "dni", "dhi", "wind_speed"]] < 0).any().any():
        raise ValueError("Negative weather values")
    # TMY is a typical year, not observations or a forecast of the project year.
    # Normalize provider's selected years and sub-hour timestamp to a fixed UTC
    # calendar, keeping the ordered hourly samples and snapshot hash.
    weather.index = pd.date_range("2025-01-01", periods=8760, freq="h", tz="UTC")
    dataset_hash = hashlib.sha256(weather.to_csv(float_format="%.9g").encode()).hexdigest()
    return weather, dataset_hash, meta

def calculate(inputs, weather, geometry):
    position = pvlib.solarposition.get_solarposition(weather.index, geometry.latitude, geometry.longitude)
    poa = pvlib.irradiance.get_total_irradiance(
        geometry.tiltDeg, geometry.azimuthDeg, position.apparent_zenith, position.azimuth,
        weather.dni, weather.ghi, weather.dhi, albedo=geometry.albedo)["poa_global"].clip(lower=0)
    front = poa.copy()
    rear = pd.Series(0.0, index=weather.index)
    if geometry.mode in ("bifacial", "carport"):
        bifi = pvlib.bifacial.infinite_sheds.get_irradiance(
            geometry.tiltDeg, geometry.azimuthDeg, position.apparent_zenith, position.azimuth,
            geometry.rowWidthM / geometry.rowPitchM, geometry.rowHeightM, geometry.rowPitchM,
            weather.ghi, weather.dhi, weather.dni, geometry.albedo,
            bifaciality=geometry.bifaciality)
        front = bifi["poa_front"].clip(lower=0)
        rear = bifi["poa_back"].clip(lower=0) * geometry.bifaciality
    effective = front + rear
    local_index = weather.index.tz_convert(inputs["site"]["timezone"])
    shade = inputs["solarResource"].get("shadeFactorByMonthHour")
    shade_factors = np.array([shade[t.month-1][t.hour] if shade else 1 for t in local_index])
    snow = inputs["pv"].get("snowLossFrac", 0)
    snow_months = inputs["pv"].get("snowLossMonths", [])
    shade_factors *= np.array([1-snow if t.month in snow_months else 1 for t in local_index])
    shaded = effective * shade_factors
    pv, inv = inputs["pv"], inputs["inverter"]
    capacity = float(pv["dcKwp"]) * 1000
    gamma = float(pv["gammaFracPerC"])
    if not 0 <= capacity <= 100_000_000 or not 0 < inv["acKw"] <= 100_000 or not -0.02 <= gamma <= 0:
        raise ValueError("Invalid system capacities")
    temperature = pvlib.temperature.faiman(shaded, weather.temp_air, weather.wind_speed)
    ideal = effective / 1000 * capacity
    shade_dc = shaded / 1000 * capacity
    temp_dc = pvlib.pvsystem.pvwatts_dc(shaded, temperature, capacity, gamma).clip(lower=0)
    dirt_dc = temp_dc * (1 - pv.get("soilingLossFrac", 0.03))
    dc = dirt_dc * (1 - pv.get("otherLossFrac", 0.08))
    # pdc0 is the inverter's input rating, not array capacity. eta_inv_nom
    # uses the saved equipment efficiency and avoids implicit double clipping.
    efficiency = float(inv["efficiencyFrac"])
    if not 0.5 <= efficiency <= 1 or any(not 0 <= pv.get(k, 0) <= 1 for k in ["soilingLossFrac", "otherLossFrac", "snowLossFrac"]):
        raise ValueError("Invalid loss fractions")
    ac = pvlib.inverter.pvwatts(dc, float(inv["acKw"]) * 1000 / efficiency, eta_inv_nom=efficiency).clip(lower=0)
    losses = [{"label": label, "kwh": float(values.sum()/1000)} for label, values in [
        ("Potential sunlight", ideal), ("Shading and snow", ideal-shade_dc),
        ("Temperature effect", shade_dc-temp_dc), ("Dirt", temp_dc-dirt_dc),
        ("Other panel losses", dirt_dc-dc), ("Inverter conversion and limits", dc-ac), ("Usable solar generation", ac)]]
    # Negative temperature losses are legitimate cold-weather gains.
    clipped = (dc*efficiency - float(inv["acKw"])*1000).clip(lower=0)/1000
    return shaded, ac / 1000, losses, float((rear/1000*capacity).sum()/1000), clipped

def run_solar(inputs, input_hash):
    geometry = Geometry.model_validate(inputs["solarResource"]["study"])
    if not geometry.locationConfirmed:
        raise ValueError("Confirm the site location before requesting weather")
    weather, dataset_hash, meta = weather_for(geometry.latitude, geometry.longitude)
    poa, ac, losses, rear_gain, clipped = calculate(inputs, weather, geometry)
    monthly = ac.groupby(ac.index.tz_convert(inputs["site"]["timezone"]).month).sum()
    radiance = unavailable("not-configured", "A detailed 3D study was not requested.")
    if geometry.mode == "carport":
        from raytrace import run_carport
        radiance = run_carport(geometry)
    angle = np.radians(geometry.tiltDeg)
    illustration = [{"x": n*geometry.rowPitchM + side*geometry.rowWidthM*np.cos(angle),
                     "y": geometry.rowHeightM + side*geometry.rowWidthM*np.sin(angle)} for n in range(3) for side in (-0.5, 0.5)]
    return {"status": "available", "provenance": provenance(input_hash),
            "weather": {"startAt": "2025-01-01T00:00:00Z", "timezone": inputs["site"]["timezone"],
                        "source": "PVGIS typical meteorological year (TMY)",
                        "datasetVersion": "pvgis-tmy/" + str(meta.get("inputs", {}).get("meteo_data", {}).get("radiation_db", "provider-selected")),
                        "datasetHash": dataset_hash, "poaWm2": poa.tolist(),
                        "ambientTempC": weather.temp_air.tolist(), "solarAcKw": ac.tolist(), "clippedKw":clipped.tolist()},
            "monthlySolarKwh": monthly.tolist(), "losses": losses,
            "study": {"mode": geometry.mode, "geometry": geometry.model_dump(), "rearGainKwh": rear_gain,
                      "illustration": illustration, "radiance": radiance}}
