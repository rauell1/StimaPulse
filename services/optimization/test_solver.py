import pytest
from pydantic import ValidationError

from models import Battery, Grid, OptimizationRequest, Series, Tariff
from solver import optimize_dispatch, request_hash


def request_for(
    *,
    solar_kw: list[float],
    load_kw: list[float],
    import_price: list[float],
    interval_minutes: int = 60,
) -> OptimizationRequest:
    return OptimizationRequest(
        interval_minutes=interval_minutes,
        series=Series(solar_kw=solar_kw, load_kw=load_kw),
        tariff=Tariff(import_price=import_price, export_price=0.0, netting="feed-in"),
        battery=Battery(
            usable_kwh=10.0,
            max_charge_kw=5.0,
            max_discharge_kw=5.0,
            round_trip_eff_frac=1.0,
            initial_soc_frac=0.0,
        ),
        grid=Grid(import_limit_kw=100.0, export_limit_kw=0.0),
    )


def test_hourly_arbitrage_returns_auditable_dispatch():
    request = request_for(
        solar_kw=[0, 0, 0, 0],
        load_kw=[0, 0, 5, 0],
        import_price=[10, 50, 50, 10],
    )

    response = optimize_dispatch(request)

    assert response.status == "success"
    assert response.total_cost == pytest.approx(50)
    assert len(response.dispatch) == 4
    assert response.dispatch[0].battery_charge_kw == pytest.approx(5)
    assert response.dispatch[2].battery_discharge_kw == pytest.approx(5)
    assert response.input_hash == request_hash(request)
    assert len(response.input_hash) == 64


def test_fifteen_minute_resolution_converts_power_to_energy():
    # Four 15-minute 4 kW charging intervals store 4 kWh. The following four
    # intervals discharge at 4 kW to serve the same 4 kWh load.
    request = request_for(
        solar_kw=[0] * 8,
        load_kw=[0] * 4 + [4] * 4,
        import_price=[10] * 4 + [50] * 4,
        interval_minutes=15,
    )

    response = optimize_dispatch(request)

    assert response.status == "success"
    assert response.interval_minutes == 15
    assert response.total_cost == pytest.approx(40)
    assert response.dispatch[3].battery_soc_kwh == pytest.approx(4)
    assert response.dispatch[-1].battery_soc_kwh == pytest.approx(0)


def test_thirty_minute_resolution_converts_power_to_energy():
    # Two 30-minute 4 kW charging intervals store 4 kWh. The following two
    # intervals discharge at 4 kW to serve the same 4 kWh load.
    request = request_for(
        solar_kw=[0] * 4,
        load_kw=[0] * 2 + [4] * 2,
        import_price=[10] * 2 + [50] * 2,
        interval_minutes=30,
    )

    response = optimize_dispatch(request)

    assert response.status == "success"
    assert response.interval_minutes == 30
    assert response.total_cost == pytest.approx(40)
    assert response.dispatch[1].battery_soc_kwh == pytest.approx(4)
    assert response.dispatch[-1].battery_soc_kwh == pytest.approx(0)


def test_rejects_mismatched_series_and_unsupported_resolution():
    with pytest.raises(ValidationError, match="matching lengths"):
        Series(solar_kw=[0], load_kw=[0, 1])

    with pytest.raises(ValidationError, match="15, 30 or 60"):
        request_for(solar_kw=[0], load_kw=[0], import_price=[10], interval_minutes=10)


def test_rejects_unimplemented_net_metering():
    with pytest.raises(ValidationError, match="feed-in"):
        Tariff(import_price=[10], export_price=0, netting="net-metering")


def test_rejects_invalid_power_and_grid_arbitrage_tariffs():
    with pytest.raises(ValidationError, match="greater than or equal to 0"):
        Series(solar_kw=[-1], load_kw=[0])

    with pytest.raises(ValidationError, match="cannot exceed"):
        OptimizationRequest(
            series=Series(solar_kw=[0], load_kw=[0]),
            tariff=Tariff(import_price=[10], export_price=11, netting="feed-in"),
            battery=Battery(
                usable_kwh=0,
                max_charge_kw=0,
                max_discharge_kw=0,
                round_trip_eff_frac=1,
                initial_soc_frac=0,
            ),
            grid=Grid(import_limit_kw=100, export_limit_kw=100),
        )


def test_opening_charge_is_not_a_free_saving():
    # Hand derivation: 5 kWh opening charge (50% of 10 kWh), lossless battery.
    # Serving the 5 kWh load at 50/kWh from the battery is only allowed if the
    # battery is refilled before the end of the horizon, at 10/kWh, so the
    # least cost is 5 x 10 = 50. Draining the opening charge would cost 0.
    request = request_for(solar_kw=[0, 0], load_kw=[5, 0], import_price=[50, 10])
    request.battery.initial_soc_frac = 0.5

    response = optimize_dispatch(request)

    assert response.status == "success"
    assert response.total_cost == pytest.approx(50)
    assert response.dispatch[-1].battery_soc_kwh >= 5 - 1e-6

