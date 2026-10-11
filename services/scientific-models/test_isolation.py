from isolated import run_isolated


def test_child_process_is_terminated_at_deadline(tmp_path):
    script = tmp_path / "blocked.py"
    script.write_text("import time\ntime.sleep(30)\n")
    result = run_isolated(str(script), str(tmp_path), 0.1)
    assert result["status"] == "unavailable"
    assert result["reasonCode"] == "timeout"


def test_historical_request_keeps_production_deadline(monkeypatch):
    import pandas as pd
    import history

    observed = []
    monkeypatch.setenv("SOLAR_HISTORICAL_ANALYSIS", "true")
    monkeypatch.setattr(history, "run_isolated", lambda script, path, timeout: observed.append(timeout))
    readings = pd.Series(1.0, index=pd.date_range("2023-01-01", periods=731, freq="D", tz="UTC"))
    history.analyse_history(readings, 5)
    assert observed == [30]
