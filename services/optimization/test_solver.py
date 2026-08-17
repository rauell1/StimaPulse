from models import OptimizationRequest, Series, Tariff, Battery, Grid
from solver import optimize_dispatch

def test_simple_arbitrage():
    # A simple 4-hour scenario to test battery arbitrage
    # Hours:
    # 0: Low price, no solar, load 0
    # 1: High price, no solar, load 0
    # 2: High price, no solar, load 5
    # 3: Low price, no solar, load 0
    
    req = OptimizationRequest(
        series=Series(
            solar_kw=[0, 0, 0, 0],
            load_kw=[0, 0, 5, 0]
        ),
        tariff=Tariff(
            import_price=[10, 50, 50, 10], # 10 cents off-peak, 50 cents peak
            export_price=0.0,
            netting="feed-in"
        ),
        battery=Battery(
            usable_kwh=10.0,
            max_charge_kw=5.0,
            max_discharge_kw=5.0,
            round_trip_eff_frac=1.0, # 100% efficient for simple math
            initial_soc_frac=0.0
        ),
        grid=Grid(
            import_limit_kw=100.0,
            export_limit_kw=0.0
        )
    )
    
    resp = optimize_dispatch(req)
    assert resp.status == "success"
    
    # Expected behavior:
    # Hour 0: Charge 5 kWh @ 10 cents = 50 cents
    # Hour 2: Discharge 5 kWh to meet 5 kW load @ 50 cents = 0 grid import
    # Total cost should be 50 cents instead of 5 kW * 50 = 250 cents.
    assert round(resp.total_cost) == 50, f"Cost was {resp.total_cost}"
    print("Test passed! Battery correctly arbitrated the tariff.")

if __name__ == "__main__":
    test_simple_arbitrage()
