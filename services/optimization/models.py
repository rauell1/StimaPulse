from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


IntervalMinutes = Literal[15, 30, 60]
NonNegativeFinite = Annotated[float, Field(ge=0, allow_inf_nan=False)]


class Series(BaseModel):
    solar_kw: list[NonNegativeFinite] = Field(..., min_length=1, max_length=8760, description="Average solar power per interval in kW")
    load_kw: list[NonNegativeFinite] = Field(..., min_length=1, max_length=8760, description="Average load power per interval in kW")

    @model_validator(mode="after")
    def matching_lengths(self):
        if len(self.solar_kw) != len(self.load_kw):
            raise ValueError("solar_kw and load_kw must have matching lengths")
        return self


class Tariff(BaseModel):
    import_price: list[NonNegativeFinite] = Field(..., min_length=1, max_length=8760, description="Import price per kWh in minor units")
    export_price: NonNegativeFinite | None = Field(None, description="Export price per kWh in minor units")
    netting: Literal["feed-in"] = Field(description="Only interval feed-in settlement is currently implemented")


class Battery(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    usable_kwh: float = Field(ge=0)
    max_charge_kw: float = Field(ge=0)
    max_discharge_kw: float = Field(ge=0)
    round_trip_eff_frac: float = Field(gt=0, le=1)
    initial_soc_frac: float = Field(ge=0, le=1)


class Grid(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    import_limit_kw: float | None = Field(None, ge=0)
    export_limit_kw: float | None = Field(None, ge=0)


class OptimizationRequest(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    contract_version: Literal["1"] = "1"
    interval_minutes: IntervalMinutes = 60
    series: Series
    tariff: Tariff
    battery: Battery
    grid: Grid

    @model_validator(mode="after")
    def tariff_matches_series(self):
        if len(self.tariff.import_price) != len(self.series.load_kw):
            raise ValueError("import_price and power series must have matching lengths")
        if self.tariff.export_price is not None and self.tariff.export_price > min(self.tariff.import_price):
            raise ValueError("export_price cannot exceed the lowest import_price")
        return self


class DispatchInterval(BaseModel):
    interval: int = Field(ge=0)
    battery_charge_kw: float = Field(ge=0)
    battery_discharge_kw: float = Field(ge=0)
    battery_soc_kwh: float = Field(ge=0)
    grid_import_kw: float = Field(ge=0)
    grid_export_kw: float = Field(ge=0)


class OptimizationResponse(BaseModel):
    status: Literal["success", "error"]
    message: str
    total_cost: float
    model_version: str = "dispatch-lp-0.2.0"
    input_hash: str = ""
    interval_minutes: IntervalMinutes = 60
    dispatch: list[DispatchInterval] = Field(default_factory=list)
