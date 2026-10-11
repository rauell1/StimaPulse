"""Optional isolated historical diagnostics with a hard process deadline."""
import json
import os
import sys
import tempfile
from solar import unavailable
from isolated import run_isolated

def analyse_history(values, rated):
    if os.getenv("SOLAR_HISTORICAL_ANALYSIS") != "true":
        return unavailable("not-configured", "Long-term analysis is not enabled on this service.")
    if values.index[-1]-values.index[0] < __import__('pandas').Timedelta(days=366):
        return unavailable("validation-failed", "Provide more than one year of readings for long-term loss analysis; two years are recommended for degradation.")
    with tempfile.TemporaryDirectory(prefix="solar-history-") as folder:
        values.to_csv(folder+"/readings.csv", header=["power"])
        return run_isolated(__file__, folder+"/readings.csv", 30)

if __name__ == "__main__":
    import contextlib
    import numpy as np
    import pandas as pd
    from solardatatools import DataHandler
    from solardatatools.algorithms.loss_factor_analysis import LossFactorAnalysis
    with contextlib.redirect_stdout(sys.stderr):
        frame = pd.read_csv(sys.argv[1], index_col=0, parse_dates=True)
        # SDT expects a naive local-time axis. UTC is explicit for this analysis.
        frame.index = frame.index.tz_convert("UTC").tz_localize(None)
        handler = DataHandler(frame)
        handler.run_pipeline(power_col="power", solver="CLARABEL", verbose=False)
        # Do not manufacture causal loss estimates when the installed pipeline
        # has not fitted its optional loss-factor models.
        changes = getattr(getattr(handler, "capacity_analysis", None), "labels", None)
        count = max(0, len(np.unique(changes))-1) if changes is not None else 0
        enough_years = len(handler.daily_signals.energy) >= 730
        analysis = LossFactorAnalysis(handler.daily_signals.energy, capacity_change_labels=handler.capacity_analysis.labels,
                                      outage_flags=~handler.daily_flags.no_errors, deg_type="linear" if enough_years else "none")
        analysis.estimate_losses(solver="CLARABEL", verbose=False)
        baseline = float(analysis.energy_model[0].sum())
        # SDT records loss contributions as negative energy and declining
        # output as a negative trend. Expose positive fractions for losses.
        soiling = -float(analysis.soiling_energy_loss) / baseline if baseline > 0 else None
        degradation = -float(analysis.degradation_rate) / 100 if enough_years else None
    def finite_or_none(value, lo, hi):
        try:
            number = float(value)
            return number if np.isfinite(number) and lo <= number <= hi else None
        except (TypeError, ValueError):
            return None
    print(json.dumps({"status":"available","soilingLossFrac":finite_or_none(soiling, 0, 1),
                      "degradationFracPerYear":finite_or_none(degradation, -1, 1), "capacityChanges":count}))
