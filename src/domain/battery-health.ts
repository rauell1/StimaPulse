/**
 * Deterministic Battery Health & Degradation Engine
 *
 * Implements:
 * 1. ASTM E1049-85 Rainflow cycle counting from hourly SOC trajectories.
 * 2. Arrhenius thermal acceleration modeling for elevated African ambient temperatures.
 * 3. Electrochemical separation of calendar aging (t^0.5 + SOC) vs. cycling aging (Wöhler-DoD power law).
 * 4. Remaining Useful Life (RUL) to 80% End-of-Life (EoL) threshold & recommended replacement year.
 * 5. Levelized Cost of Storage Throughput (LCOS) and warranty risk quantification.
 */

export type BatteryChemistry = "LFP" | "NMC" | "LeadAcid";

export interface BatteryChemistryParams {
  name: string;
  nominalCellVoltage: number;
  /** Reference cycle life to 80% retention at reference DoD and 25°C */
  referenceCycles: number;
  referenceDoD: number;
  /** Activation energy for calendar degradation (J/mol) */
  activationEnergyCalJPerMol: number;
  /** Activation energy for cycling degradation (J/mol) */
  activationEnergyCycJPerMol: number;
  /** Calendar fade coefficient (fraction loss per year^0.5 at 25°C, 50% SOC) */
  calendarCoefficient: number;
  /** Power-law exponent for DoD cycle damage (k_p) */
  dodExponent: number;
  /** Recommended maximum daily depth of discharge */
  maxRecommendedDoD: number;
  /** Maximum safe continuous C-rate */
  maxContinuousCRate: number;
  /** Thermal internal resistance rise coefficient (°C per 1C^2) */
  thermalRisePerCSquared: number;
}

export const BATTERY_CHEMISTRIES: Record<BatteryChemistry, BatteryChemistryParams> = {
  LFP: {
    name: "Lithium Iron Phosphate (LiFePO4)",
    nominalCellVoltage: 3.2,
    referenceCycles: 6000,
    referenceDoD: 0.8,
    activationEnergyCalJPerMol: 31500,
    activationEnergyCycJPerMol: 22000,
    calendarCoefficient: 0.015, // ~1.5% calendar loss at year 1 at 25°C
    dodExponent: 1.05,
    maxRecommendedDoD: 0.9,
    maxContinuousCRate: 0.8,
    thermalRisePerCSquared: 2.0,
  },
  NMC: {
    name: "Nickel Manganese Cobalt (LiNiMnCoO2)",
    nominalCellVoltage: 3.7,
    referenceCycles: 3000,
    referenceDoD: 0.8,
    activationEnergyCalJPerMol: 42000,
    activationEnergyCycJPerMol: 28000,
    calendarCoefficient: 0.022, // ~2.2% calendar loss at year 1 at 25°C
    dodExponent: 1.30,
    maxRecommendedDoD: 0.8,
    maxContinuousCRate: 1.0,
    thermalRisePerCSquared: 2.5,
  },
  LeadAcid: {
    name: "Deep Cycle VRLA / AGM",
    nominalCellVoltage: 2.0,
    referenceCycles: 1200,
    referenceDoD: 0.5,
    activationEnergyCalJPerMol: 55000,
    activationEnergyCycJPerMol: 35000,
    calendarCoefficient: 0.035,
    dodExponent: 1.80,
    maxRecommendedDoD: 0.5,
    maxContinuousCRate: 0.25,
    thermalRisePerCSquared: 3.5,
  },
};

export interface RainflowCycle {
  range: number; // Depth of discharge (0 to 1)
  mean: number; // Mean SOC (0 to 1)
  count: number; // 1.0 for closed loop, 0.5 for half-cycle
}

export interface BatteryHealthInputs {
  /** Usable storage capacity in kWh */
  usableKwh: number;
  /** Maximum continuous charge power in kW */
  maxChargeKw: number;
  /** Maximum continuous discharge power in kW */
  maxDischargeKw: number;
  /** Hourly state-of-charge trajectory (fractions 0 to 1), typically 24 points */
  socByHour: number[];
  /** Ambient temperature in °C (defaults to 25°C if unspecified) */
  ambientTempC?: number;
  /** Chemistry type (defaults to LFP) */
  chemistry?: BatteryChemistry;
  /** Battery CAPEX in minor units (e.g. KES cents or USD cents) */
  capexMinor?: number;
  /** Battery scheduled replacement cost in minor units */
  replacementCostMinor?: number;
  /** Warranty guaranteed minimum retention fraction (defaults to 0.80 = 80%) */
  eolRetentionFraction?: number;
  /** Analysis projection horizon in years (defaults to 15) */
  projectionYears?: number;
}

export interface AnnualDegradationPoint {
  year: number;
  /** Capacity retention fraction remaining (0 to 1) */
  retentionFrac: number;
  /** Cumulative calendar degradation fraction */
  calendarLossFrac: number;
  /** Cumulative cycling degradation fraction */
  cyclingLossFrac: number;
  /** Usable capacity remaining in kWh */
  remainingKwh: number;
}

export type WarrantyRiskLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export interface WarrantyRiskFactor {
  code: string;
  level: WarrantyRiskLevel;
  title: string;
  description: string;
}

export interface BatteryHealthResult {
  /** Composite Battery Health Score on a 0-100 scale */
  healthScore: number;
  /** Health rating classification */
  healthGrade: "Excellent" | "Good" | "Fair" | "Degraded";
  /** Chemistry utilized in calculations */
  chemistry: BatteryChemistry;
  chemistryName: string;
  /** Estimated Remaining Useful Life until 80% retention */
  remainingUsefulLifeYears: number;
  /** Recommended calendar replacement year (e.g., Year 8) */
  recommendedReplacementYear: number | null;
  /** Projected capacity retention at Year 10 (fraction 0 to 1) */
  retentionAtYear10: number;
  /** Projected capacity retention at Year 15 (fraction 0 to 1) */
  retentionAtYear15: number;
  /** Equivalent full cycles per representative day */
  efcPerDay: number;
  /** Equivalent full cycles per year */
  efcPerYear: number;
  /** Average depth of discharge across observed daily cycles */
  averageDoD: number;
  /** Maximum depth of discharge observed in the trajectory */
  maxDoD: number;
  /** Arrhenius thermal acceleration factor relative to 25°C */
  thermalAccelerationFactor: number;
  /** Effective operating cell temperature including internal Joule rise (°C) */
  effectiveCellTempC: number;
  /** Lifetime energy throughput to 80% EoL in kWh */
  lifetimeThroughputKwh: number;
  /** Levelized Cost of Storage Throughput in minor units per kWh */
  lcosThroughputMinor: number | null;
  /** 15-year annual degradation curve */
  degradationCurve: AnnualDegradationPoint[];
  /** Overall warranty void risk evaluation */
  warrantyRiskLevel: WarrantyRiskLevel;
  /** Identified warranty risk factors and engineering recommendations */
  warrantyRiskFactors: WarrantyRiskFactor[];
}

const GAS_CONSTANT_R = 8.314462618;
const T_REF_KELVIN = 298.15; // 25°C

/**
 * Standard ASTM E1049-85 Rainflow Cycle Counting Algorithm
 *
 * Extracts closed hysteresis loops and residual half-cycles from a continuous SOC profile.
 */
export function countRainflowCycles(socProfile: number[]): RainflowCycle[] {
  if (socProfile.length < 2) return [];

  // Filter consecutive duplicates
  const cleaned: number[] = [socProfile[0]];
  for (let i = 1; i < socProfile.length; i++) {
    if (Math.abs(socProfile[i] - cleaned[cleaned.length - 1]) > 1e-4) {
      cleaned.push(socProfile[i]);
    }
  }
  if (cleaned.length < 2) return [];

  // Extract local turning points (peaks and valleys)
  const turningPoints: number[] = [cleaned[0]];
  for (let i = 1; i < cleaned.length - 1; i++) {
    const prev = cleaned[i - 1];
    const curr = cleaned[i];
    const next = cleaned[i + 1];
    const isPeak = curr >= prev && curr >= next;
    const isValley = curr <= prev && curr <= next;
    if (isPeak || isValley) {
      turningPoints.push(curr);
    }
  }
  turningPoints.push(cleaned[cleaned.length - 1]);

  const cycles: RainflowCycle[] = [];
  const stack: number[] = [];

  for (const pt of turningPoints) {
    stack.push(pt);

    while (stack.length >= 3) {
      const p1 = stack[stack.length - 3];
      const p2 = stack[stack.length - 2];
      const p3 = stack[stack.length - 1];

      const rangeY = Math.abs(p2 - p1);
      const rangeX = Math.abs(p3 - p2);

      if (rangeX >= rangeY) {
        if (stack.length === 3) {
          // Half-cycle
          cycles.push({
            range: Math.round(rangeY * 10000) / 10000,
            mean: Math.round(((p1 + p2) / 2) * 10000) / 10000,
            count: 0.5,
          });
          stack.splice(0, 1);
        } else {
          // Closed full cycle
          cycles.push({
            range: Math.round(rangeY * 10000) / 10000,
            mean: Math.round(((p1 + p2) / 2) * 10000) / 10000,
            count: 1.0,
          });
          stack.splice(stack.length - 2, 1);
          stack.splice(stack.length - 2, 1);
        }
      } else {
        break;
      }
    }
  }

  // Process any residual half-cycles left on the stack
  for (let i = 0; i < stack.length - 1; i++) {
    const p1 = stack[i];
    const p2 = stack[i + 1];
    const range = Math.abs(p2 - p1);
    if (range > 1e-4) {
      cycles.push({
        range: Math.round(range * 10000) / 10000,
        mean: Math.round(((p1 + p2) / 2) * 10000) / 10000,
        count: 0.5,
      });
    }
  }

  return cycles;
}

/**
 * Calculates Arrhenius acceleration factor relative to 25°C.
 */
export function calculateArrheniusFactor(
  tempC: number,
  activationEnergyJPerMol: number,
): number {
  const tempK = 273.15 + tempC;
  if (tempK <= 0) return 1.0;
  const factor = Math.exp((activationEnergyJPerMol / GAS_CONSTANT_R) * (1 / T_REF_KELVIN - 1 / tempK));
  return Math.max(0.1, Math.min(10.0, factor));
}

/**
 * Calculates comprehensive Battery Health Score, multi-year degradation curve,
 * RUL, warranty compliance, and LCOS.
 */
export function evaluateBatteryHealth(inputs: BatteryHealthInputs): BatteryHealthResult {
  const usableKwh = Math.max(0, inputs.usableKwh);
  const chemKey = inputs.chemistry ?? "LFP";
  const chem = BATTERY_CHEMISTRIES[chemKey] ?? BATTERY_CHEMISTRIES.LFP;
  const ambientTempC = inputs.ambientTempC ?? 25.0;
  const eolFraction = inputs.eolRetentionFraction ?? 0.80;
  const projectionYears = Math.max(5, Math.min(25, inputs.projectionYears ?? 15));

  // If no battery capacity is present, return an inert zeroed result
  if (usableKwh <= 0 || inputs.socByHour.length === 0) {
    return {
      healthScore: 0,
      healthGrade: "Degraded",
      chemistry: chemKey,
      chemistryName: chem.name,
      remainingUsefulLifeYears: 0,
      recommendedReplacementYear: null,
      retentionAtYear10: 0,
      retentionAtYear15: 0,
      efcPerDay: 0,
      efcPerYear: 0,
      averageDoD: 0,
      maxDoD: 0,
      thermalAccelerationFactor: 1.0,
      effectiveCellTempC: ambientTempC,
      lifetimeThroughputKwh: 0,
      lcosThroughputMinor: null,
      degradationCurve: Array.from({ length: projectionYears + 1 }, (_, year) => ({
        year,
        retentionFrac: 0,
        calendarLossFrac: 0,
        cyclingLossFrac: 0,
        remainingKwh: 0,
      })),
      warrantyRiskLevel: "LOW",
      warrantyRiskFactors: [],
    };
  }

  // 1. C-rate & Effective Cell Temperature
  const maxKw = Math.max(inputs.maxChargeKw, inputs.maxDischargeKw);
  const nominalCRate = usableKwh > 0 ? maxKw / usableKwh : 0.5;
  const jouleHeatingRise = chem.thermalRisePerCSquared * Math.pow(Math.min(2.0, nominalCRate), 2);
  const effectiveCellTempC = ambientTempC + jouleHeatingRise;

  // 2. Arrhenius Factors
  const thermalFactorCal = calculateArrheniusFactor(effectiveCellTempC, chem.activationEnergyCalJPerMol);
  const thermalFactorCyc = calculateArrheniusFactor(effectiveCellTempC, chem.activationEnergyCycJPerMol);

  // 3. Rainflow Cycle Analysis
  const cycles = countRainflowCycles(inputs.socByHour);
  let totalWeightedDoD = 0;
  let totalCycleCount = 0;
  let efcDay = 0;
  let maxObservedDoD = 0;

  for (const c of cycles) {
    efcDay += c.count * c.range;
    totalWeightedDoD += c.count * c.range;
    totalCycleCount += c.count;
    if (c.range > maxObservedDoD) {
      maxObservedDoD = c.range;
    }
  }

  const averageDoD = totalCycleCount > 0 ? totalWeightedDoD / totalCycleCount : 0;
  const efcYear = efcDay * 365;

  // Average SOC level across the representative day
  const sumSoc = inputs.socByHour.reduce((sum, v) => sum + v, 0);
  const avgSoc = inputs.socByHour.length > 0 ? sumSoc / inputs.socByHour.length : 0.5;
  // High SOC stress factor on calendar aging (increases SEI growth above 50% SOC)
  const socStressFactor = Math.exp(0.8 * (Math.max(0.1, Math.min(1.0, avgSoc)) - 0.5));

  // 4. Annual Cycling Degradation Rate
  // For each cycle, fraction of 80% EoL lost:
  let dailyCyclingDamageFrac = 0;
  for (const c of cycles) {
    const cycleDoD = Math.max(0.02, c.range);
    // Wöhler curve: N(DoD) = N_ref * (DoD_ref / DoD)^kp
    const cyclesToEol = chem.referenceCycles * Math.pow(chem.referenceDoD / cycleDoD, chem.dodExponent);
    // Damage fraction toward EoL (1 - eolFraction)
    const damagePerCycle = (1 - eolFraction) / Math.max(1, cyclesToEol);
    dailyCyclingDamageFrac += c.count * damagePerCycle * thermalFactorCyc;
  }
  const annualCyclingLossRate = dailyCyclingDamageFrac * 365;

  // 5. Multi-Year Degradation Curve Projection (Years 0 to projectionYears)
  const degradationCurve: AnnualDegradationPoint[] = [];
  let eolYear: number | null = null;

  for (let year = 0; year <= projectionYears; year++) {
    if (year === 0) {
      degradationCurve.push({
        year: 0,
        retentionFrac: 1.0,
        calendarLossFrac: 0,
        cyclingLossFrac: 0,
        remainingKwh: usableKwh,
      });
      continue;
    }

    // Calendar loss scales with sqrt(t)
    const calendarLossFrac = chem.calendarCoefficient * Math.sqrt(year) * thermalFactorCal * socStressFactor;
    // Cycling loss scales linearly with annual throughput
    const cyclingLossFrac = annualCyclingLossRate * year;
    const totalLossFrac = calendarLossFrac + cyclingLossFrac;
    const retentionFrac = Math.max(0, 1.0 - totalLossFrac);

    if (eolYear === null && retentionFrac <= eolFraction) {
      // Linear interpolation to find fractional year of EoL
      const prevRetention = degradationCurve[year - 1].retentionFrac;
      const fractionOfYear = (prevRetention - eolFraction) / Math.max(1e-4, prevRetention - retentionFrac);
      eolYear = Math.round(((year - 1) + fractionOfYear) * 10) / 10;
    }

    degradationCurve.push({
      year,
      retentionFrac: Math.round(retentionFrac * 10000) / 10000,
      calendarLossFrac: Math.round(calendarLossFrac * 10000) / 10000,
      cyclingLossFrac: Math.round(cyclingLossFrac * 10000) / 10000,
      remainingKwh: Math.round(usableKwh * retentionFrac * 10) / 10,
    });
  }

  const rulYears = eolYear ?? projectionYears + 5.0;
  const recommendedReplacementYear = eolYear !== null ? Math.ceil(eolYear) : null;

  const retentionAtYear10 = degradationCurve.find((p) => p.year === 10)?.retentionFrac ?? 0.8;
  const retentionAtYear15 = degradationCurve.find((p) => p.year === 15)?.retentionFrac ?? 0.7;

  // 6. Lifetime Throughput & LCOS
  const avgRetentionToEol = (1.0 + eolFraction) / 2;
  const lifetimeThroughputKwh = efcYear * usableKwh * rulYears * avgRetentionToEol;

  let lcosThroughputMinor: number | null = null;
  const capexMinor = inputs.capexMinor ?? 0;
  const replacementMinor = inputs.replacementCostMinor ?? 0;
  if (capexMinor > 0 && lifetimeThroughputKwh > 0) {
    const totalCost = capexMinor + (recommendedReplacementYear && recommendedReplacementYear <= 15 ? replacementMinor : 0);
    lcosThroughputMinor = Math.round(totalCost / lifetimeThroughputKwh);
  }

  // 7. Warranty Risk Evaluation
  const riskFactors: WarrantyRiskFactor[] = [];

  if (ambientTempC > 35.0) {
    riskFactors.push({
      code: "HIGH_TEMPERATURE",
      level: ambientTempC >= 40.0 ? "CRITICAL" : "HIGH",
      title: "Severe Thermal Degradation Acceleration",
      description: `Ambient temperature of ${ambientTempC.toFixed(1)}°C accelerates cell degradation by ${(thermalFactorCal).toFixed(2)}x vs standard 25°C rating. Dedicated enclosure air conditioning or passive shade insulation is strongly advised to preserve warranty.`,
    });
  } else if (ambientTempC > 30.0) {
    riskFactors.push({
      code: "ELEVATED_TEMPERATURE",
      level: "MODERATE",
      title: "Elevated Operating Temperature",
      description: `Ambient temperature of ${ambientTempC.toFixed(1)}°C accelerates calendar fade by +${Math.round((thermalFactorCal - 1) * 100)}% over standard 25°C lab conditions.`,
    });
  }

  if (maxObservedDoD > chem.maxRecommendedDoD + 0.02) {
    riskFactors.push({
      code: "EXCESSIVE_DOD",
      level: maxObservedDoD > 0.95 ? "HIGH" : "MODERATE",
      title: "Deep Cycle Depth Exceedance",
      description: `Observed maximum daily discharge depth of ${(maxObservedDoD * 100).toFixed(0)}% exceeds the manufacturer recommended ${(chem.maxRecommendedDoD * 100).toFixed(0)}% limit, stressing cell active material and accelerating micro-crack propagation.`,
    });
  }

  if (nominalCRate > chem.maxContinuousCRate + 0.05) {
    riskFactors.push({
      code: "HIGH_C_RATE",
      level: "MODERATE",
      title: "High C-Rate Cycling Stress",
      description: `Maximum inverter power ratio corresponds to ${(nominalCRate).toFixed(2)}C, generating +${jouleHeatingRise.toFixed(1)}°C internal cell heating. Keep continuous cycling under ${(chem.maxContinuousCRate).toFixed(2)}C for longest lifetime.`,
    });
  }

  if (avgSoc > 0.85 && ambientTempC > 28.0) {
    riskFactors.push({
      code: "HIGH_SOC_FLOAT",
      level: "MODERATE",
      title: "High SOC Float Stress",
      description: `Battery dwells at an average SOC of ${(avgSoc * 100).toFixed(0)}% in warm conditions, accelerating SEI layer thickening and electrolyte oxidation.`,
    });
  }

  let warrantyRiskLevel: WarrantyRiskLevel = "LOW";
  if (riskFactors.some((r) => r.level === "CRITICAL")) warrantyRiskLevel = "CRITICAL";
  else if (riskFactors.some((r) => r.level === "HIGH")) warrantyRiskLevel = "HIGH";
  else if (riskFactors.some((r) => r.level === "MODERATE")) warrantyRiskLevel = "MODERATE";

  // 8. Health Score Index (0-100)
  // Sub-score 1: 10-year retention (0 to 100). 85%+ = 100, 80% = 85, 70% = 50, <60% = 0.
  const retentionScore = Math.max(0, Math.min(100, ((retentionAtYear10 - 0.60) / 0.25) * 100));

  // Sub-score 2: Thermal stress (0 to 100). 25°C = 100, 35°C = 65, 45°C = 20.
  const tempScore = Math.max(0, Math.min(100, 100 - Math.max(0, ambientTempC - 25) * 4.0));

  // Sub-score 3: Cycling gentleness (0 to 100). EFC/day <= 1.0 = 100, 2.0 = 60, 3.0+ = 20.
  const cyclingScore = Math.max(0, Math.min(100, 100 - Math.max(0, efcDay - 0.8) * 35.0));

  // Sub-score 4: DoD gentleness. Average DoD <= 0.6 = 100, 0.9 = 65.
  const dodScore = Math.max(0, Math.min(100, 100 - Math.max(0, averageDoD - 0.5) * 70.0));

  const healthScore = Math.round(
    0.40 * retentionScore +
    0.25 * tempScore +
    0.20 * cyclingScore +
    0.15 * dodScore
  );

  let healthGrade: BatteryHealthResult["healthGrade"] = "Excellent";
  if (healthScore < 50) healthGrade = "Degraded";
  else if (healthScore < 70) healthGrade = "Fair";
  else if (healthScore < 85) healthGrade = "Good";

  return {
    healthScore,
    healthGrade,
    chemistry: chemKey,
    chemistryName: chem.name,
    remainingUsefulLifeYears: Math.round(rulYears * 10) / 10,
    recommendedReplacementYear,
    retentionAtYear10,
    retentionAtYear15,
    efcPerDay: Math.round(efcDay * 100) / 100,
    efcPerYear: Math.round(efcYear),
    averageDoD: Math.round(averageDoD * 1000) / 1000,
    maxDoD: Math.round(maxObservedDoD * 1000) / 1000,
    thermalAccelerationFactor: Math.round(thermalFactorCal * 100) / 100,
    effectiveCellTempC: Math.round(effectiveCellTempC * 10) / 10,
    lifetimeThroughputKwh: Math.round(lifetimeThroughputKwh),
    lcosThroughputMinor,
    degradationCurve,
    warrantyRiskLevel,
    warrantyRiskFactors: riskFactors,
  };
}
