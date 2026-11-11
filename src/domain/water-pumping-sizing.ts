/**
 * Deterministic Solar Water Pumping & Borehole Sizing Engine
 *
 * Implements:
 * 1. Total Dynamic Head (TDH) calculation with Hazen-Williams pipe friction losses.
 * 2. Hydraulic energy & motor electrical power matching.
 * 3. Solar PV array sizing with peak sun hours and regional thermal/soiling derating.
 * 4. Elevated tank storage vs. battery trade-off with autonomy sizing.
 * 5. Levelized Cost of Water (discounted LCOW per m³) and diesel genset fuel displacement.
 */

export interface WaterPumpingInputs {
  /** Static water level from surface (m) */
  staticWaterLevelM: number;
  /** Dynamic drawdown during pumping (m) */
  drawdownM: number;
  /** Surface discharge elevation above borehole collar (m) */
  dischargeElevationM: number;
  /** Delivery pipe length (m) */
  pipeLengthM?: number;
  /** Internal pipe diameter (mm) */
  pipeDiameterMm?: number;
  /** Delivery pressure head required at outlet (m, e.g. 10m for drip irrigation or 0 for open tank) */
  pressureHeadM?: number;
  /** Daily water requirement (m³/day) */
  dailyWaterDemandM3: number;
  /** Average peak sun hours available at site (hours/day, e.g. 5.5 in East Africa) */
  peakSunHours?: number;
  /** Pump hydraulic efficiency (fraction, e.g. 0.70) */
  pumpEfficiency?: number;
  /** Motor & VFD electrical efficiency (fraction, e.g. 0.90) */
  motorEfficiency?: number;
  /** PV array derating factor (soiling, temperature, mismatch, e.g. 0.80) */
  pvDerateFrac?: number;
  /** Diesel fuel cost in minor units per liter (optional) */
  fuelCostPerLMinor?: number;
  /** Grid tariff in minor units per kWh (optional) */
  gridTariffMinorPerKwh?: number;
  /** Currency code */
  currency?: string;
  /** Estimated system turnkey CAPEX in minor units (optional) */
  capexMinor?: number;
  /** Project lifespan in years (defaults to 20) */
  projectYears?: number;
  /** Real discount rate for the levelized cost of water (fraction, defaults to 0.10) */
  discountRateFrac?: number;
  /** Annual O&M as a fraction of CAPEX (defaults to 0.02) */
  annualOmFracOfCapex?: number;
  /** Diesel a genset burns per kWh delivered (L/kWh, defaults to 0.3, the platform's generator figure) */
  dieselLitersPerKwh?: number;
  /** Seasonal groundwater drop during dry season (m, optional, e.g. 5-15m in ASAL counties) */
  seasonalWaterTableDropM?: number;
}

export interface WaterPumpingResult {
  /** Total Dynamic Head in meters */
  totalDynamicHeadM: number;
  /** Breakdown of head components */
  headBreakdown: {
    staticLiftM: number;
    elevationM: number;
    frictionLossM: number;
    pressureHeadM: number;
  };
  /** Design flow rate in m³/hour during solar operating window */
  designFlowM3H: number;
  /** Pumping operating window hours/day */
  operatingHoursPerDay: number;
  /** Continuous hydraulic power in kW */
  hydraulicPowerKw: number;
  /** Continuous motor electrical power requirement in kW */
  electricalPowerKw: number;
  /** Recommended solar PV array size in kWp */
  recommendedPvKwp: number;
  /** Recommended Solar Pump Inverter / VFD size in kW */
  recommendedInverterKw: number;
  /** Recommended elevated water storage tank capacity (m³) for 24-48h autonomy */
  recommendedTankVolumeM3: number;
  /** Autonomy provided by recommended tank (hours) */
  tankAutonomyHours: number;
  /** Daily electrical energy consumed by pump (kWh/day) */
  dailyEnergyKwh: number;
  /** Annual water volume pumped (m³/year) */
  annualWaterVolumeM3: number;
  /** Annual electrical energy utilized (kWh/year) */
  annualEnergyKwh: number;
  /** Specific energy consumption in kWh per m³ pumped */
  specificEnergyKwhPerM3: number;
  /** Estimated diesel fuel displaced vs. standalone diesel generator (liters/year) */
  dieselDisplacedLitersYear: number;
  /** Annual avoided CO2 emissions vs diesel genset baseline (kg CO2e/year) */
  co2AvoidedKgYear: number;
  /**
   * Levelized Cost of Water (minor units per m³): discounted lifetime cost
   * (CAPEX plus O&M) divided by discounted lifetime water volume.
   */
  lcowMinorPerM3: number | null;
  /** Solar fraction (always 100% for direct solar-to-water systems) */
  solarFraction: number;
  /** Seasonal groundwater variation assessment when seasonal drop is provided */
  seasonalVariance?: {
    drySeasonTotalHeadM: number;
    drySeasonHydraulicPowerKw: number;
    drySeasonElectricalPowerKw: number;
    drySeasonPvKwp: number;
    deltaPvKwp: number;
    advisory: string;
  };
}

const WATER_DENSITY_KG_M3 = 1000;
const GRAVITY_M_S2 = 9.80665;
// Hazen-Williams C factor for HDPE / PVC plastic pipe
const HAZEN_WILLIAMS_C = 140;

/**
 * Calculates pipe friction loss using Hazen-Williams formula.
 * h_f = 10.67 * L * Q^1.852 / (C^1.852 * D^4.87)
 */
export function calculatePipeFrictionLossM(
  flowM3H: number,
  pipeLengthM: number,
  pipeDiameterMm: number,
): number {
  if (flowM3H <= 0 || pipeLengthM <= 0 || pipeDiameterMm <= 0) return 0;
  const flowM3S = flowM3H / 3600;
  const diameterM = pipeDiameterMm / 1000;
  const frictionLoss =
    (10.67 * pipeLengthM * Math.pow(flowM3S, 1.852)) /
    (Math.pow(HAZEN_WILLIAMS_C, 1.852) * Math.pow(diameterM, 4.87));
  // No upper clamp: capping a large loss would silently under-size the pump.
  return Math.max(0, frictionLoss);
}

export function sizeWaterPumpingSystem(inputs: WaterPumpingInputs): WaterPumpingResult {
  const staticWaterLevelM = Math.max(0, inputs.staticWaterLevelM);
  const drawdownM = Math.max(0, inputs.drawdownM);
  const dischargeElevationM = Math.max(0, inputs.dischargeElevationM);
  const pressureHeadM = Math.max(0, inputs.pressureHeadM ?? 0);
  const dailyDemandM3 = Math.max(0.1, inputs.dailyWaterDemandM3);
  const peakSunHours = Math.max(2.0, Math.min(10.0, inputs.peakSunHours ?? 5.5));
  const pumpEff = Math.max(0.3, Math.min(0.95, inputs.pumpEfficiency ?? 0.70));
  const motorEff = Math.max(0.5, Math.min(0.98, inputs.motorEfficiency ?? 0.90));
  const pvDerate = Math.max(0.5, Math.min(0.95, inputs.pvDerateFrac ?? 0.80));
  const projectYears = Math.max(1, Math.round(inputs.projectYears ?? 20));
  const discountRateFrac = Math.max(0, Math.min(0.5, inputs.discountRateFrac ?? 0.1));
  const annualOmFrac = Math.max(0, Math.min(0.5, inputs.annualOmFracOfCapex ?? 0.02));
  const dieselLitersPerKwh = Math.max(0.1, Math.min(2, inputs.dieselLitersPerKwh ?? 0.3));

  // 1. Operating window & design flow
  // Direct solar pumps run during effective sun hours (peak sun hours)
  const operatingHoursPerDay = peakSunHours;
  const designFlowM3H = dailyDemandM3 / operatingHoursPerDay;

  // 2. Friction Loss & Total Dynamic Head (TDH)
  const pipeLengthM = inputs.pipeLengthM ?? (staticWaterLevelM + dischargeElevationM + 30);
  const pipeDiameterMm = inputs.pipeDiameterMm ?? 50;
  const frictionLossM = calculatePipeFrictionLossM(designFlowM3H, pipeLengthM, pipeDiameterMm);

  const pumpingWaterLevelM = staticWaterLevelM + drawdownM;
  const totalDynamicHeadM = pumpingWaterLevelM + dischargeElevationM + pressureHeadM + frictionLossM;

  // 3. Hydraulic Power & Electrical Power
  const flowM3S = designFlowM3H / 3600;
  const hydraulicPowerKw = (WATER_DENSITY_KG_M3 * GRAVITY_M_S2 * flowM3S * totalDynamicHeadM) / 1000;
  const combinedEff = pumpEff * motorEff;
  const electricalPowerKw = combinedEff > 0 ? hydraulicPowerKw / combinedEff : 0;

  // 4. PV Array & Inverter Sizing
  // PV kWp sized to meet motor electrical power under site derating
  const recommendedPvKwp = Math.ceil((electricalPowerKw / pvDerate) * 10) / 10;
  // Inverter sized with a 25% margin for motor continuous duty
  const recommendedInverterKw = Math.ceil(electricalPowerKw * 1.25 * 10) / 10;

  // 5. Tank Autonomy Sizing (Standard 36 hours autonomy)
  const recommendedTankVolumeM3 = Math.ceil(dailyDemandM3 * 1.5);
  const tankAutonomyHours = dailyDemandM3 > 0 ? (recommendedTankVolumeM3 / dailyDemandM3) * 24 : 0;

  // 6. Energy & Production
  const dailyEnergyKwh = electricalPowerKw * operatingHoursPerDay;
  const annualWaterVolumeM3 = dailyDemandM3 * 365;
  const annualEnergyKwh = dailyEnergyKwh * 365;
  const specificEnergyKwhPerM3 = dailyDemandM3 > 0 ? dailyEnergyKwh / dailyDemandM3 : 0;

  // 7. Diesel Displacement (genset litres per kWh delivered; same default as the main engine)
  const dieselDisplacedLitersYear = Math.round(annualEnergyKwh * dieselLitersPerKwh);
  // 1 liter diesel = ~2.68 kg CO2
  const co2AvoidedKgYear = Math.round(dieselDisplacedLitersYear * 2.68);

  // 8. Levelized Cost of Water (LCOW)
  let lcowMinorPerM3: number | null = null;
  const capexMinor = inputs.capexMinor ?? 0;
  if (capexMinor > 0 && annualWaterVolumeM3 > 0) {
    // Present value of a level annual amount over the project life.
    const annuityFactor = discountRateFrac === 0
      ? projectYears
      : (1 - (1 + discountRateFrac) ** -projectYears) / discountRateFrac;
    const discountedCostMinor = capexMinor + capexMinor * annualOmFrac * annuityFactor;
    const discountedWaterM3 = annualWaterVolumeM3 * annuityFactor;
    lcowMinorPerM3 = Math.round(discountedCostMinor / discountedWaterM3);
  }

  // 9. Seasonal Groundwater Variance (Dry Season Drawdown Risk)
  let seasonalVariance: WaterPumpingResult["seasonalVariance"];
  if (inputs.seasonalWaterTableDropM && inputs.seasonalWaterTableDropM > 0) {
    const seasonalDropM = inputs.seasonalWaterTableDropM;
    const drySeasonPumpingWaterLevelM = pumpingWaterLevelM + seasonalDropM;
    const drySeasonTdhM = drySeasonPumpingWaterLevelM + dischargeElevationM + pressureHeadM + frictionLossM;
    const drySeasonHydraulicKw = (WATER_DENSITY_KG_M3 * GRAVITY_M_S2 * flowM3S * drySeasonTdhM) / 1000;
    const drySeasonElectricalKw = combinedEff > 0 ? drySeasonHydraulicKw / combinedEff : 0;
    const drySeasonPvKwp = Math.ceil((drySeasonElectricalKw / pvDerate) * 10) / 10;
    const deltaPvKwp = Math.max(0, Math.round((drySeasonPvKwp - recommendedPvKwp) * 10) / 10);
    const advisory = deltaPvKwp > 0
      ? `Dry season water table drop (${seasonalDropM} m) increases head to ${Math.round(drySeasonTdhM)} m. Recommend ${drySeasonPvKwp} kWp PV (+${deltaPvKwp} kWp) to avoid discharge reduction during drought.`
      : `Installed PV array (${recommendedPvKwp} kWp) is sufficient to maintain design discharge even during seasonal drawdown drop of ${seasonalDropM} m.`;

    seasonalVariance = {
      drySeasonTotalHeadM: Math.round(drySeasonTdhM * 10) / 10,
      drySeasonHydraulicPowerKw: Math.round(drySeasonHydraulicKw * 100) / 100,
      drySeasonElectricalPowerKw: Math.round(drySeasonElectricalKw * 100) / 100,
      drySeasonPvKwp,
      deltaPvKwp,
      advisory,
    };
  }

  return {
    totalDynamicHeadM: Math.round(totalDynamicHeadM * 10) / 10,
    headBreakdown: {
      staticLiftM: Math.round(pumpingWaterLevelM * 10) / 10,
      elevationM: Math.round(dischargeElevationM * 10) / 10,
      frictionLossM: Math.round(frictionLossM * 10) / 10,
      pressureHeadM: Math.round(pressureHeadM * 10) / 10,
    },
    designFlowM3H: Math.round(designFlowM3H * 10) / 10,
    operatingHoursPerDay: Math.round(operatingHoursPerDay * 10) / 10,
    hydraulicPowerKw: Math.round(hydraulicPowerKw * 100) / 100,
    electricalPowerKw: Math.round(electricalPowerKw * 100) / 100,
    recommendedPvKwp,
    recommendedInverterKw,
    recommendedTankVolumeM3,
    tankAutonomyHours: Math.round(tankAutonomyHours * 10) / 10,
    dailyEnergyKwh: Math.round(dailyEnergyKwh * 10) / 10,
    annualWaterVolumeM3: Math.round(annualWaterVolumeM3),
    annualEnergyKwh: Math.round(annualEnergyKwh),
    specificEnergyKwhPerM3: Math.round(specificEnergyKwhPerM3 * 1000) / 1000,
    dieselDisplacedLitersYear,
    co2AvoidedKgYear,
    lcowMinorPerM3,
    solarFraction: 1.0,
    ...(seasonalVariance ? { seasonalVariance } : {}),
  };
}
