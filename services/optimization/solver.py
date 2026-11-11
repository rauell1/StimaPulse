import hashlib
import json
import math

import pulp

from models import OptimizationRequest, OptimizationResponse


def request_hash(request: OptimizationRequest) -> str:
    payload = json.dumps(request.model_dump(mode="json"), sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()

def optimize_dispatch(request: OptimizationRequest) -> OptimizationResponse:
    """
    Optimizes the battery dispatch to minimize electricity cost over the horizon.
    """
    N = len(request.series.load_kw)
    input_hash = request_hash(request)

    # Initialize the LP Problem
    prob = pulp.LpProblem("Battery_Dispatch_Optimization", pulp.LpMinimize)

    # Define indices
    T = range(N)

    # Create Variables
    # Battery charging and discharging power (kW)
    P_ch = prob.add_variable_dicts("P_ch", T, lowBound=0, upBound=request.battery.max_charge_kw)
    P_dis = prob.add_variable_dicts("P_dis", T, lowBound=0, upBound=request.battery.max_discharge_kw)
    
    # State of Charge (kWh)
    SOC = prob.add_variable_dicts("SOC", T, lowBound=0, upBound=request.battery.usable_kwh)
    
    # Grid interaction (kW)
    # Upper bounds depend on whether a grid limit exists. 
    # None implies no explicit limit, but we can set a sufficiently large number.
    max_import = request.grid.import_limit_kw if request.grid.import_limit_kw is not None else 1e6
    max_export = request.grid.export_limit_kw if request.grid.export_limit_kw is not None else 1e6
    if max_export == 0 and request.tariff.export_price is None:
        max_export = 0
        
    P_imp = prob.add_variable_dicts("P_imp", T, lowBound=0, upBound=max_import)
    P_exp = prob.add_variable_dicts("P_exp", T, lowBound=0, upBound=max_export)

    # Efficiency (assuming symmetric round trip efficiency applied half on charge, half on discharge)
    eta = math.sqrt(request.battery.round_trip_eff_frac)
    
    # Power series contain average kW. Convert each interval to energy for SOC
    # and settlement rather than silently treating sub-hourly values as kWh.
    dt = request.interval_minutes / 60

    # Constraints
    initial_soc_kwh = request.battery.usable_kwh * request.battery.initial_soc_frac
    
    for t in T:
        # 1. Energy Balance Equation
        # Load(t) = Solar(t) + P_dis(t) + P_imp(t) - P_ch(t) - P_exp(t)
        prob += (
            request.series.load_kw[t] == 
            request.series.solar_kw[t] + P_dis[t] + P_imp[t] - P_ch[t] - P_exp[t],
            f"EnergyBalance_{t}"
        )
        
        # 2. Battery State of Charge (SOC) tracking
        if t == 0:
            prob += (
                SOC[t] == initial_soc_kwh + (P_ch[t] * eta - P_dis[t] / eta) * dt,
                f"SOC_Tracking_{t}"
            )
        else:
            prob += (
                SOC[t] == SOC[t-1] + (P_ch[t] * eta - P_dis[t] / eta) * dt,
                f"SOC_Tracking_{t}"
            )

    # 3. The horizon closes with at least the charge it opened with. Without
    # this the optimiser would sell the opening charge as a free saving.
    prob += (SOC[N - 1] >= initial_soc_kwh, "Terminal_SOC")

    # Objective Function
    # Minimize total import cost minus export revenue
    # Export revenue is straightforward for feed-in tariffs.
    # Note: Net-metering across months requires a more complex formulation with monthly balance variables.
    # For now, we apply standard hourly settlement to establish the bridge.
    total_cost_expr = pulp.lpSum([
        P_imp[t] * dt * request.tariff.import_price[t]
        for t in T
    ])
    
    if request.tariff.export_price is not None:
        total_cost_expr -= pulp.lpSum([
            P_exp[t] * dt * request.tariff.export_price
            for t in T
        ])
        
    prob += total_cost_expr, "Total_Cost"

    # Solve the problem
    # Use CBC solver (default in PuLP), with time limit for safety
    solver = pulp.PULP_CBC_CMD(timeLimit=30, msg=False)
    status_code = prob.solve(solver)
    status_str = pulp.LpStatus[status_code]
    
    if status_str != 'Optimal':
        return OptimizationResponse(
            status="error",
            message=f"Solver finished with status: {status_str}",
            total_cost=0.0,
            input_hash=input_hash,
            interval_minutes=request.interval_minutes,
        )
        
    # Extract total cost
    optimal_cost = pulp.value(prob.objective)
    
    dispatch = [
        {
            "interval": t,
            "battery_charge_kw": max(0.0, float(pulp.value(P_ch[t]) or 0)),
            "battery_discharge_kw": max(0.0, float(pulp.value(P_dis[t]) or 0)),
            "battery_soc_kwh": max(0.0, float(pulp.value(SOC[t]) or 0)),
            "grid_import_kw": max(0.0, float(pulp.value(P_imp[t]) or 0)),
            "grid_export_kw": max(0.0, float(pulp.value(P_exp[t]) or 0)),
        }
        for t in T
    ]

    return OptimizationResponse(
        status="success",
        message="Optimal dispatch found",
        total_cost=float(optimal_cost),
        input_hash=input_hash,
        interval_minutes=request.interval_minutes,
        dispatch=dispatch,
    )
