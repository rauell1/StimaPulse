"""Quality checks preserve original readings; bad readings never become zeros."""
import numpy as np
import pandas as pd
import pvanalytics
import pvlib
from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime
from solar import provenance, unavailable

class Reading(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    timestamp: datetime
    solarKw: float | None = Field(ge=0, le=1_000_000)
    poaWm2: float | None = Field(default=None, ge=0, le=2500)
    ambientTempC: float | None = Field(default=None, ge=-50, le=70)
    windMps: float | None = Field(default=None, ge=0, le=100)

class MonitoringRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    contractVersion: str = Field(pattern="^1$")
    inputs: dict
    readings: list[Reading] = Field(min_length=2, max_length=35136)
    sourceHash: str = Field(pattern="^[a-f0-9]{64}$")
    reference: dict | None = None
    advanced: bool = False

def analyse(req, input_hash):
    frame = pd.DataFrame([r.model_dump() for r in req.readings])
    if any(t.tzinfo is None for t in frame.timestamp):
        raise ValueError("Timestamps need explicit time zones")
    frame.index = pd.DatetimeIndex(pd.to_datetime(frame.timestamp, utc=True))
    duplicate = frame.index.duplicated(keep=False)
    duplicate_count = int(duplicate.sum())
    frame = frame[~duplicate].sort_index()
    if len(frame) < 2 or frame.index[-1]-frame.index[0] > pd.Timedelta(days=1461):
        raise ValueError("Provide a valid period no longer than four years")
    delta = frame.index.to_series().diff().dropna()
    interval = float(delta.dt.total_seconds().median()/3600)
    if interval not in (0.25, 0.5, 1):
        raise ValueError("Use 15, 30 or 60 minute readings")
    if not (delta.dt.total_seconds() % (interval*3600) == 0).all():
        raise ValueError("Inconsistent timestamp spacing")
    expected_index = pd.date_range(frame.index[0], frame.index[-1], freq=pd.Timedelta(hours=interval))
    if len(expected_index) > 35136:
        raise ValueError("Period exceeds supported sample count")
    frame = frame.reindex(expected_index)
    values = frame.solarKw.astype(float)
    rated = float(req.inputs["inverter"]["acKw"])
    implausible = values > rated*1.25
    daylight = values > max(0.01, rated*0.01)
    # Long unchanged *daytime* values can indicate a stuck sensor. Night zeros
    # and genuine clipping at inverter capacity are kept separate.
    stale = pvanalytics.quality.gaps.stale_values_diff(values, window=8) & daylight & (values < rated*0.98)
    outliers = pvanalytics.quality.outliers.hampel(values, window=11) & daylight
    valid = values.notna() & ~implausible & ~stale
    expected = pd.Series(np.nan, index=frame.index)
    measured_weather = frame[["poaWm2", "ambientTempC", "windMps"]].notna().all(axis=1)
    pv, inv = req.inputs["pv"], req.inputs["inverter"]
    if measured_weather.all():
        cell = pvlib.temperature.faiman(frame.poaWm2, frame.ambientTempC, frame.windMps)
        dc = pvlib.pvsystem.pvwatts_dc(frame.poaWm2, cell, pv["dcKwp"]*1000, pv["gammaFracPerC"])
        dc *= (1-pv.get("soilingLossFrac", 0.03))*(1-pv.get("otherLossFrac", 0.08))
        expected = pvlib.inverter.pvwatts(dc, rated*1000/inv["efficiencyFrac"], eta_inv_nom=inv["efficiencyFrac"])/1000
        basis = "matched-weather"
    elif req.reference:
        ref = req.reference
        reference_index = pd.date_range(ref["startAt"], periods=len(ref["solarAcKw"]), freq="h")
        lookup = {(t.month, t.day, t.hour):v for t,v in zip(reference_index, ref["solarAcKw"])}
        expected = pd.Series([lookup.get((t.month, t.day, t.hour), np.nan) for t in frame.index], index=frame.index)
        basis = "typical-year"
    else:
        basis = "unavailable"
    paired = valid & expected.notna()
    actual_energy = float((values[valid]*interval).sum())
    paired_actual = float((values[paired]*interval).sum())
    expected_energy = float((expected[paired]*interval).sum()) if paired.any() else None
    ratio = paired_actual/expected_energy if expected_energy and expected_energy > 0 else None
    daily_actual = (values.where(valid)*interval).resample("D").sum(min_count=1)
    daily_expected = (expected.where(paired)*interval).resample("D").sum(min_count=1)
    daily = [{"date":t.date().isoformat(),"actualKwh":float(v),"expectedKwh":None if pd.isna(daily_expected[t]) else float(daily_expected[t])}
             for t,v in daily_actual.items() if not pd.isna(v)]
    historical = unavailable("not-configured", "Long-term loss analysis was not requested.")
    if req.advanced:
        from history import analyse_history
        historical = analyse_history(values.where(valid), rated)
    issues = [{"label": label,"count":count} for label,count in [
        ("Duplicate timestamps",duplicate_count),("Missing readings",int(values.isna().sum())),
        ("Values above equipment capacity",int(implausible.sum())),("Unchanged daytime readings",int(stale.sum())),
        ("Unusual values to review",int(outliers.sum())),("Inverter limit reached",int((values>=rated*0.98).sum()))]]
    advice = []
    if int(valid.sum()) < len(frame)*0.9: advice.append("Check the meter export or connection; incomplete readings limit this comparison.")
    if ratio is not None and ratio < 0.85:
        advice.append("Generation is below the comparison estimate. Check shading, dirt and equipment availability before assigning a cause.")
    if basis == "typical-year": advice.append("This comparison uses typical weather, not the weather measured during these readings.")
    if not advice: advice.append("No immediate issue was identified in the supplied readings.")
    return {"status":"available","provenance":provenance(input_hash),"sourceHash":req.sourceHash,
            "periodStart":frame.index[0].isoformat(),"periodEnd":frame.index[-1].isoformat(),
            "totalReadings":len(frame)+duplicate_count,"validReadings":int(valid.sum()),"issues":issues,
            "actualKwh":actual_energy,"expectedKwh":expected_energy,"performanceRatio":ratio,
            "comparisonBasis":basis,"daily":daily,"advice":advice,"historical":historical}
