export type Phase = "1P" | "3P";
export type Architecture = "hybrid" | "grid-tied" | "off-grid";
export type BatteryClass = "LV" | "HV" | "none";
export type DataConfidence = "confirmed" | "indicative" | "estimated";

export interface PanelProduct {
  id: string;
  brand: string;
  model: string;
  watts: number;
  vmpV: number;
  vocV: number;
  iscA: number;
  gammaFracPerC: number;
  priceKes: number;
  confidence: DataConfidence;
}

export interface InverterProduct {
  id: string;
  brand: "Deye" | "Solis" | "Jinko";
  model: string;
  architecture: Architecture;
  phase: Phase;
  batteryClass: BatteryClass;
  ratedAcKw: number;
  maxPvKwp: number;
  mpptCount: number;
  maxBatteryCurrentA: number;
  batteryVoltageMinV: number | null;
  batteryVoltageMaxV: number | null;
  maxParallelUnits: number;
  efficiencyFrac: number;
  priceKes: number;
  confidence: DataConfidence;
}

export interface BatteryProduct {
  id: string;
  brand: string;
  model: string;
  batteryClass: Exclude<BatteryClass, "none">;
  moduleKwh: number;
  moduleVoltageV: number;
  minModulesPerBank: number;
  maxModulesPerBank: number;
  maxBanks: number;
  maxContinuousC: number;
  priceKes: number;
  bduPriceKes: number;
  confidence: DataConfidence;
}

export interface CableReference {
  sizeMm2: number;
  ampacityA: number;
  millivoltsPerAmpMeter: number;
  dcPriceKesPerMeter: number;
  acPriceKesPerMeter: number;
}

export const CATALOG_VERSION = "sizing-workbook-2026-07-17";
export const CATALOG_SOURCE = "solar_sizing_calculator_Final.xlsx";

export const PANELS: PanelProduct[] = [
  { id: "jinko-450", brand: "Jinko", model: "450W Mono PERC", watts: 450, vmpV: 33.21, vocV: 39.07, iscA: 14, gammaFracPerC: -0.0035, priceKes: 9200, confidence: "confirmed" },
  { id: "jinko-580", brand: "Jinko", model: "580W N-Type TOPCon", watts: 580, vmpV: 42.59, vocV: 50.11, iscA: 14.37, gammaFracPerC: -0.0029, priceKes: 10500, confidence: "confirmed" },
  { id: "jinko-615", brand: "Jinko", model: "615W Bifacial TOPCon", watts: 615, vmpV: 45.79, vocV: 53.87, iscA: 14.14, gammaFracPerC: -0.0029, priceKes: 14391, confidence: "confirmed" },
  { id: "jinko-620", brand: "Jinko", model: "620W Bifacial TOPCon", watts: 620, vmpV: 45.79, vocV: 53.87, iscA: 14.25, gammaFracPerC: -0.0029, priceKes: 11900, confidence: "confirmed" },
  { id: "jinko-625", brand: "Jinko", model: "625W Bifacial TOPCon", watts: 625, vmpV: 45.79, vocV: 53.87, iscA: 14.37, gammaFracPerC: -0.0029, priceKes: 14625, confidence: "confirmed" },
];

export const INVERTERS: InverterProduct[] = [
  { id: "deye-lv-5-1p", brand: "Deye", model: "SUN-5K-SG04LP1-EU", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 5, maxPvKwp: 6.5, mpptCount: 2, maxBatteryCurrentA: 120, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, priceKes: 110000, confidence: "confirmed" },
  { id: "deye-lv-8-1p", brand: "Deye", model: "SUN-8K-SG01LP1-EU", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 8, maxPvKwp: 12, mpptCount: 2, maxBatteryCurrentA: 185, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, priceKes: 162900, confidence: "confirmed" },
  { id: "deye-lv-12-1p", brand: "Deye", model: "SUN-12K-SG01LP1-EU", architecture: "hybrid", phase: "1P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 18, mpptCount: 3, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, priceKes: 235000, confidence: "confirmed" },
  { id: "deye-lv-8-3p", brand: "Deye", model: "SUN-8K-SG04LP3-EU", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 8, maxPvKwp: 10.4, mpptCount: 2, maxBatteryCurrentA: 160, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, priceKes: 185000, confidence: "confirmed" },
  { id: "deye-lv-10-3p", brand: "Deye", model: "SUN-10K-SG04LP3-EU", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 10, maxPvKwp: 13, mpptCount: 2, maxBatteryCurrentA: 200, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, priceKes: 210000, confidence: "confirmed" },
  { id: "deye-lv-12-3p", brand: "Deye", model: "SUN-12K-SG04LP3-EU", architecture: "hybrid", phase: "3P", batteryClass: "LV", ratedAcKw: 12, maxPvKwp: 15.6, mpptCount: 2, maxBatteryCurrentA: 240, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.97, priceKes: 240000, confidence: "confirmed" },
  { id: "deye-hv-10", brand: "Deye", model: "SUN-10K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 10, maxPvKwp: 15, mpptCount: 2, maxBatteryCurrentA: 37, batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, priceKes: 265000, confidence: "confirmed" },
  { id: "deye-hv-15", brand: "Deye", model: "SUN-15K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 15, maxPvKwp: 19.5, mpptCount: 2, maxBatteryCurrentA: 37, batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, priceKes: 345000, confidence: "confirmed" },
  { id: "deye-hv-20", brand: "Deye", model: "SUN-20K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 20, maxPvKwp: 30, mpptCount: 2, maxBatteryCurrentA: 50, batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, priceKes: 410000, confidence: "confirmed" },
  { id: "deye-hv-25", brand: "Deye", model: "SUN-25K-SG01HP3-EU-AM2", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 25, maxPvKwp: 37.5, mpptCount: 2, maxBatteryCurrentA: 50, batteryVoltageMinV: 160, batteryVoltageMaxV: 700, maxParallelUnits: 10, efficiencyFrac: 0.98, priceKes: 480000, confidence: "confirmed" },
  { id: "deye-hv-30", brand: "Deye", model: "SUN-30K-SG01HP3-EU-BM3", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 30, maxPvKwp: 45, mpptCount: 2, maxBatteryCurrentA: 75, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98, priceKes: 560000, confidence: "confirmed" },
  { id: "deye-hv-40", brand: "Deye", model: "SUN-40K-SG01HP3-EU-BM4", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 40, maxPvKwp: 60, mpptCount: 2, maxBatteryCurrentA: 100, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98, priceKes: 700000, confidence: "confirmed" },
  { id: "deye-hv-50", brand: "Deye", model: "SUN-50K-SG01HP3-EU-BM4", architecture: "hybrid", phase: "3P", batteryClass: "HV", ratedAcKw: 50, maxPvKwp: 75, mpptCount: 2, maxBatteryCurrentA: 100, batteryVoltageMinV: 160, batteryVoltageMaxV: 800, maxParallelUnits: 10, efficiencyFrac: 0.98, priceKes: 850000, confidence: "confirmed" },
  { id: "solis-grid-5", brand: "Solis", model: "S5-GR3P5K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 5, maxPvKwp: 6.5, mpptCount: 2, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, priceKes: 60000, confidence: "estimated" },
  { id: "solis-grid-10", brand: "Solis", model: "S5-GR3P10K", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 10, maxPvKwp: 13, mpptCount: 2, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, priceKes: 120000, confidence: "estimated" },
  { id: "solis-grid-25", brand: "Solis", model: "S6-GC25K-US", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 25, maxPvKwp: 37.5, mpptCount: 3, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, priceKes: 260000, confidence: "estimated" },
  { id: "solis-grid-50", brand: "Solis", model: "S6-GC50K-US", architecture: "grid-tied", phase: "3P", batteryClass: "none", ratedAcKw: 50, maxPvKwp: 75, mpptCount: 4, maxBatteryCurrentA: 0, batteryVoltageMinV: null, batteryVoltageMaxV: null, maxParallelUnits: 20, efficiencyFrac: 0.98, priceKes: 519000, confidence: "estimated" },
  { id: "solis-offgrid-5", brand: "Solis", model: "S6-EO1P5K-48", architecture: "off-grid", phase: "1P", batteryClass: "LV", ratedAcKw: 5, maxPvKwp: 6, mpptCount: 2, maxBatteryCurrentA: 104, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.95, priceKes: 60000, confidence: "indicative" },
  { id: "solis-offgrid-6", brand: "Solis", model: "S6-EO1P6K-48", architecture: "off-grid", phase: "1P", batteryClass: "LV", ratedAcKw: 6, maxPvKwp: 7.2, mpptCount: 2, maxBatteryCurrentA: 125, batteryVoltageMinV: 40, batteryVoltageMaxV: 60, maxParallelUnits: 6, efficiencyFrac: 0.95, priceKes: 122000, confidence: "indicative" },
];

export const BATTERIES: BatteryProduct[] = [
  { id: "dyness-dl5", brand: "Dyness", model: "DL5.0C", batteryClass: "LV", moduleKwh: 5.12, moduleVoltageV: 51.2, minModulesPerBank: 1, maxModulesPerBank: 40, maxBanks: 1, maxContinuousC: 1, priceKes: 115263.9, bduPriceKes: 0, confidence: "confirmed" },
  { id: "dyness-stack100", brand: "Dyness", model: "Stack100 S51100", batteryClass: "HV", moduleKwh: 5.12, moduleVoltageV: 51.2, minModulesPerBank: 3, maxModulesPerBank: 15, maxBanks: 12, maxContinuousC: 1, priceKes: 132500, bduPriceKes: 95000, confidence: "confirmed" },
];

export const CABLES: CableReference[] = [
  [1.5, 19.5, 29, 58], [2.5, 27, 18, 88], [4, 36, 11, 95],
  [6, 46, 7.3, 140], [10, 63, 4.4, 268], [16, 85, 2.8, 391],
  [25, 112, 1.75, 754], [35, 138, 1.25, 1508], [50, 168, 0.93, 977],
  [70, 213, 0.63, 1281], [95, 258, 0.46, 1637], [120, 299, 0.37, 1975],
  [150, 344, 0.3, 2363], [185, 392, 0.24, 2797], [240, 461, 0.18, 3448],
  [300, 530, 0.15, 4125],
].map(([sizeMm2, ampacityA, millivoltsPerAmpMeter, dcPriceKesPerMeter]) => ({
  sizeMm2,
  ampacityA,
  millivoltsPerAmpMeter,
  dcPriceKesPerMeter,
  acPriceKesPerMeter: dcPriceKesPerMeter * 1.7,
}));

export const KENYA_BOS_RATES = {
  mountingPerKwp: 14000,
  mc4PerKwp: 250,
  dcCombinerPerInverter: 75000,
  dcSpdPerInverter: 18000,
  acDistributionBoard: 145000,
  mccbPerInverter: 75000,
  acSpd: 22000,
  earthing: 65000,
  containment: 60000,
  batteryRackPerBank: 45000,
  transport: 45000,
  installationFrac: 0.1,
  vatFrac: 0.16,
} as const;
