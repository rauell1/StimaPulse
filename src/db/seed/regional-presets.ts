/**
 * Initial regional presets - 8 representative African markets.
 *
 * EVERY preset here is completeness: "partial". Voltage/frequency/currency/
 * utility are stable public facts; tariff figures are INDICATIVE
 * placeholders pending source review (docs/MIGRATION_PLAN.md risk R4) and
 * must surface a staleness/partial warning in the UI. Emissions factors are
 * left null where no reviewed source is attached - the UI must require the
 * user to supply or confirm one rather than silently defaulting.
 *
 * Slugs are stable identity; bumping content requires a new version row
 * (presets are versioned data records, never edited in place).
 */

export interface RegionalPresetSeed {
  slug: string;
  version: number;
  countryCode: string;
  utility: string;
  currency: string;
  nominalVoltageV: number;
  frequencyHz: number;
  gridEmissionsKgCo2PerKwh: string | null;
  data: {
    displayName: string;
    notes: string;
    indicativeEnergyPricePerKwhMinor: number | null;
    exportRule: { type: "none" | "net-metering" | "feed-in" };
  };
  source: string;
  sourceUrl: string | null;
  lastReviewed: string; // ISO date
  completeness: "partial";
}

const REVIEW_DATE = "2026-07-17"; // date these rows were authored, not verified

export const regionalPresetSeeds: RegionalPresetSeed[] = [
  {
    slug: "ke-kplc",
    version: 1,
    countryCode: "KE",
    utility: "Kenya Power (KPLC)",
    currency: "KES",
    nominalVoltageV: 240,
    frequencyHz: 50,
    gridEmissionsKgCo2PerKwh: null,
    data: {
      displayName: "Kenya - Kenya Power",
      notes:
        "Indicative pricing only; port versioned KPLC tariff profiles from V1 tariff.ts with sources before marking complete.",
      indicativeEnergyPricePerKwhMinor: 2500, // KES cents - INDICATIVE
      exportRule: { type: "none" },
    },
    source: "Placeholder pending EPRA tariff review",
    sourceUrl: null,
    lastReviewed: REVIEW_DATE,
    completeness: "partial",
  },
  {
    slug: "ng-national",
    version: 1,
    countryCode: "NG",
    utility: "NERC-regulated DisCos",
    currency: "NGN",
    nominalVoltageV: 230,
    frequencyHz: 50,
    gridEmissionsKgCo2PerKwh: null,
    data: {
      displayName: "Nigeria - DisCo (Band A-E varies)",
      notes:
        "Nigerian tariffs vary by DisCo and service band; user must pick band. Indicative value only.",
      indicativeEnergyPricePerKwhMinor: null,
      exportRule: { type: "none" },
    },
    source: "Placeholder pending NERC MYTO review",
    sourceUrl: null,
    lastReviewed: REVIEW_DATE,
    completeness: "partial",
  },
  {
    slug: "za-eskom",
    version: 1,
    countryCode: "ZA",
    utility: "Eskom / municipal",
    currency: "ZAR",
    nominalVoltageV: 230,
    frequencyHz: 50,
    gridEmissionsKgCo2PerKwh: null,
    data: {
      displayName: "South Africa - Eskom",
      notes:
        "Municipal tariffs differ from Eskom direct; time-of-use (Homeflex/Megaflex) to be added with sources.",
      indicativeEnergyPricePerKwhMinor: null,
      exportRule: { type: "net-metering" },
    },
    source: "Placeholder pending NERSA tariff review",
    sourceUrl: null,
    lastReviewed: REVIEW_DATE,
    completeness: "partial",
  },
  {
    slug: "gh-ecg",
    version: 1,
    countryCode: "GH",
    utility: "Electricity Company of Ghana (ECG)",
    currency: "GHS",
    nominalVoltageV: 230,
    frequencyHz: 50,
    gridEmissionsKgCo2PerKwh: null,
    data: {
      displayName: "Ghana - ECG",
      notes: "PURC-regulated; quarterly adjustments. Indicative only.",
      indicativeEnergyPricePerKwhMinor: null,
      exportRule: { type: "none" },
    },
    source: "Placeholder pending PURC tariff review",
    sourceUrl: null,
    lastReviewed: REVIEW_DATE,
    completeness: "partial",
  },
  {
    slug: "rw-reg",
    version: 1,
    countryCode: "RW",
    utility: "Rwanda Energy Group (REG)",
    currency: "RWF",
    nominalVoltageV: 230,
    frequencyHz: 50,
    gridEmissionsKgCo2PerKwh: null,
    data: {
      displayName: "Rwanda - REG",
      notes: "RURA-regulated block tariffs. Indicative only.",
      indicativeEnergyPricePerKwhMinor: null,
      exportRule: { type: "none" },
    },
    source: "Placeholder pending RURA tariff review",
    sourceUrl: null,
    lastReviewed: REVIEW_DATE,
    completeness: "partial",
  },
  {
    slug: "ug-umeme",
    version: 1,
    countryCode: "UG",
    utility: "UEDCL (former Umeme concession)",
    currency: "UGX",
    nominalVoltageV: 240,
    frequencyHz: 50,
    gridEmissionsKgCo2PerKwh: null,
    data: {
      displayName: "Uganda - UEDCL",
      notes: "ERA-regulated; quarterly adjustments. Indicative only.",
      indicativeEnergyPricePerKwhMinor: null,
      exportRule: { type: "none" },
    },
    source: "Placeholder pending ERA tariff review",
    sourceUrl: null,
    lastReviewed: REVIEW_DATE,
    completeness: "partial",
  },
  {
    slug: "tz-tanesco",
    version: 1,
    countryCode: "TZ",
    utility: "TANESCO",
    currency: "TZS",
    nominalVoltageV: 230,
    frequencyHz: 50,
    gridEmissionsKgCo2PerKwh: null,
    data: {
      displayName: "Tanzania - TANESCO",
      notes: "EWURA-regulated. Indicative only.",
      indicativeEnergyPricePerKwhMinor: null,
      exportRule: { type: "none" },
    },
    source: "Placeholder pending EWURA tariff review",
    sourceUrl: null,
    lastReviewed: REVIEW_DATE,
    completeness: "partial",
  },
  {
    slug: "eg-national",
    version: 1,
    countryCode: "EG",
    utility: "Egyptian Electricity Holding Company",
    currency: "EGP",
    nominalVoltageV: 220,
    frequencyHz: 50,
    gridEmissionsKgCo2PerKwh: null,
    data: {
      displayName: "Egypt - EEHC",
      notes: "Block tariffs with periodic government revisions. Indicative only.",
      indicativeEnergyPricePerKwhMinor: null,
      exportRule: { type: "net-metering" },
    },
    source: "Placeholder pending EgyptERA tariff review",
    sourceUrl: null,
    lastReviewed: REVIEW_DATE,
    completeness: "partial",
  },
];
