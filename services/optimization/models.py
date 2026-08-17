from pydantic import BaseModel, Field
from typing import List, Optional, Literal

class Series(BaseModel):
    # Actually, for battery dispatch we just need the net load or the solar output and load separately.
    solar_kw: List[float] = Field(..., description="Hourly solar generation in kW")
    load_kw: List[float] = Field(..., description="Hourly load in kW")

class Tariff(BaseModel):
    import_price: List[float] = Field(..., description="Hourly import price in minor units")
    export_price: Optional[float] = Field(None, description="Export price in minor units")
    netting: Literal["feed-in", "net-metering"]

class Battery(BaseModel):
    usable_kwh: float
    max_charge_kw: float
    max_discharge_kw: float
    round_trip_eff_frac: float
    initial_soc_frac: float

class Grid(BaseModel):
    import_limit_kw: Optional[float] = None
    export_limit_kw: Optional[float] = None

class OptimizationRequest(BaseModel):
    series: Series
    tariff: Tariff
    battery: Battery
    grid: Grid

class OptimizationResponse(BaseModel):
    status: str
    message: str
    total_cost: float
    # We might want to return the full 8760 dispatch profile if needed,
    # but for sizing evaluation we just need the total operating cost.
