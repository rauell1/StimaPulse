import json
import numpy as np
import pandas as pd
import pytest
from solar import Geometry, calculate, run_solar
from monitoring import MonitoringRequest, analyse
from raytrace import run_carport

@pytest.fixture
def child_diagnostics(monkeypatch):
    import subprocess
    messages = []
    original = subprocess.Popen
    class DiagnosticProcess(original):
        def communicate(self, *args, **kwargs):
            output = super().communicate(*args, **kwargs)
            if self.returncode and output[1]:
                messages.append(output[1][-6000:])
            return output
    monkeypatch.setattr("isolated.subprocess.Popen",DiagnosticProcess)
    return messages

@pytest.fixture
def inputs():
    return {"site":{"timezone":"Africa/Nairobi"},"solarResource":{"study":Geometry(latitude=-4,longitude=39,locationConfirmed=True).model_dump()},
            "pv":{"dcKwp":10,"gammaFracPerC":-0.004,"soilingLossFrac":0.03,"otherLossFrac":0.08},
            "inverter":{"acKw":5,"efficiencyFrac":0.96}}

@pytest.fixture
def weather():
    index = pd.date_range("2025-01-01",periods=8760,freq="h",tz="UTC")
    profile = np.maximum(0,np.sin((index.hour.to_numpy()-3)*np.pi/12))*800
    return pd.DataFrame({"ghi":profile,"dni":profile,"dhi":profile*0.2,"temp_air":25,"wind_speed":2},index=index)

def test_losses_reconcile_and_real_inverter_limits_are_used(inputs,weather):
    poa, ac, losses, _, clipped = calculate(inputs,weather,Geometry.model_validate(inputs["solarResource"]["study"]))
    assert np.isfinite(ac).all() and ac.max() <= 5 and clipped.sum() > 0
    assert abs(losses[0]["kwh"]-sum(x["kwh"] for x in losses[1:-1])-losses[-1]["kwh"]) < 1e-6
    repeat = calculate(inputs,weather,Geometry.model_validate(inputs["solarResource"]["study"]))[1]
    np.testing.assert_array_equal(ac,repeat)

def test_location_orientation_and_bifacial_geometry_affect_generation(inputs,weather):
    north = calculate(inputs,weather,Geometry(latitude=-4,longitude=39,tiltDeg=45,azimuthDeg=0))[1]
    south = calculate(inputs,weather,Geometry(latitude=-4,longitude=39,tiltDeg=45,azimuthDeg=180))[1]
    assert abs(north.sum()-south.sum()) > 1
    low = calculate(inputs,weather,Geometry(latitude=-4,longitude=39,mode="bifacial",albedo=0.1))[3]
    high = calculate(inputs,weather,Geometry(latitude=-4,longitude=39,mode="bifacial",albedo=0.6))[3]
    assert high > low > 0

def test_complete_hourly_snapshot_and_input_fingerprint(inputs,weather,monkeypatch):
    monkeypatch.setattr("solar.weather_for",lambda *_:(weather,"a"*64,{}))
    result = run_solar(inputs,"b"*64)
    assert len(result["weather"]["solarAcKw"]) == 8760
    assert result["provenance"]["inputHash"] == "b"*64
    assert abs(sum(result["monthlySolarKwh"])-sum(result["weather"]["solarAcKw"])) < 1e-6
    json.dumps(result,allow_nan=False)

def test_missing_stale_capacity_and_duplicate_readings_are_not_zero_filled(inputs):
    dates = pd.date_range("2026-01-01T06:00:00Z",periods=24,freq="h")
    readings = [{"timestamp":t.isoformat(),"solarKw":float(1+i%5)} for i,t in enumerate(dates)]
    readings[3]["solarKw"] = None
    readings[5]["solarKw"] = 99
    readings.append(readings[8].copy())
    request = MonitoringRequest(contractVersion="1",inputs=inputs,readings=readings,sourceHash="c"*64)
    result = analyse(request,"d"*64)
    counts = {i["label"]:i["count"] for i in result["issues"]}
    assert counts["Duplicate timestamps"] == 2
    assert counts["Missing readings"] >= 2
    assert counts["Values above equipment capacity"] == 1
    assert result["validReadings"] < result["totalReadings"]
    assert result["actualKwh"] < 99
    assert result["performanceRatio"] is None
    assert request.readings[3].solarKw is None

def test_measured_weather_is_required_for_weather_corrected_performance(inputs):
    readings = [{"timestamp":f"2026-01-01T{h:02d}:00:00Z","solarKw":1,"poaWm2":500,"ambientTempC":25,"windMps":2} for h in range(10,14)]
    req = MonitoringRequest(contractVersion="1",inputs=inputs,readings=readings,sourceHash="a"*64)
    result = analyse(req,"b"*64)
    assert result["comparisonBasis"] == "matched-weather"
    assert result["expectedKwh"] > 0 and result["performanceRatio"] is not None

def test_carport_runs_actual_radiance_binaries_and_keeps_snapshot_scope(monkeypatch,child_diagnostics):
    pytest.importorskip("pyradiance")
    monkeypatch.setenv("SOLAR_RADIANCE_ANALYSIS","true")
    result = run_carport(Geometry(latitude=-4,longitude=39,mode="carport"))
    assert result["status"] == "available", json.dumps(result) + "\n" + "\n".join(child_diagnostics)
    assert result["frontWm2"] > 0 and result["rearWm2"] > 0
    assert "Not annual energy" in result["scope"]

def test_carport_and_long_term_analysis_fail_explicitly_when_disabled(monkeypatch):
    from history import analyse_history
    monkeypatch.delenv("SOLAR_RADIANCE_ANALYSIS",raising=False)
    monkeypatch.delenv("SOLAR_HISTORICAL_ANALYSIS",raising=False)
    assert run_carport(Geometry(latitude=0,longitude=0))["reasonCode"] == "not-configured"
    assert analyse_history(None,5)["reasonCode"] == "not-configured"

def test_actual_historical_pipeline_keeps_decline_and_loss_signs(monkeypatch,child_diagnostics):
    pytest.importorskip("solardatatools")
    from history import analyse_history
    from isolated import run_isolated
    # Exercise the real solver with a CI budget independent of the production
    # request deadline. Process termination is covered by the isolation tests.
    monkeypatch.setattr("history.run_isolated", lambda script, path, timeout: run_isolated(script, path, 120))
    monkeypatch.setenv("SOLAR_HISTORICAL_ANALYSIS","true")
    dates = pd.date_range("2023-01-01",periods=24*731,freq="h",tz="UTC")
    power = np.maximum(0,np.sin((dates.hour.to_numpy()-6)*np.pi/12))*5
    power *= 1+0.15*np.sin(dates.dayofyear.to_numpy()*np.pi/182.5)
    power *= 1-0.01*np.arange(len(dates))/len(dates)
    result = analyse_history(pd.Series(power,index=dates),5)
    assert result["status"] == "available", json.dumps(result) + "\n" + "\n".join(child_diagnostics)
    assert 0 <= result["soilingLossFrac"] <= 1
    assert 0 < result["degradationFracPerYear"] < 0.05

def test_authenticated_http_snapshot_and_validation_contract(inputs,weather,monkeypatch):
    from fastapi.testclient import TestClient
    from main import app
    monkeypatch.setenv("DECISION_SERVICE_TOKEN","test-only-token-123456789")
    monkeypatch.setattr("solar.weather_for",lambda *_:(weather,"a"*64,{}))
    headers={"Authorization":"Bearer test-only-token-123456789","x-stimapulse-input-hash":"b"*64}
    with TestClient(app) as client:
        response = client.post("/api/v1/solar",json={"contractVersion":"1","inputs":inputs},headers=headers)
        assert response.status_code == 200
        assert response.json()["status"] == "available"
        assert response.json()["provenance"]["inputHash"] == "b"*64
        assert len(response.json()["weather"]["solarAcKw"]) == 8760
        rejected=client.post("/api/v1/validate",json={"contractVersion":"1","inputs":inputs,"metrics":[]},headers=headers)
        assert rejected.status_code == 422
        total=sum(response.json()["monthlySolarKwh"])
        validated=client.post("/api/v1/validate",json={"contractVersion":"1","inputs":inputs,"metrics":[{"name":"annualSolarKwh","actual":total,"toleranceFrac":0.001}]},headers=headers)
        assert validated.json()["metrics"][0]["passed"] is True
