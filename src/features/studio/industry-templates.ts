import type { SiteSurface } from "./geo";

export interface IndustryTemplate {
  id: string;
  name: string;
  category: string;
  badge: string;
  description: string;
  surface: SiteSurface;
  architecture: "hybrid" | "grid-tied" | "off-grid";
  gridAvailable: boolean;
  backupHours: number;
  dailyKwh: number;
  peakKw: number;
  essentialKw: number;
  kwByHour: number[];
  ev?: {
    chargerCount: number;
    chargerPowerKw: number;
    daytimeFlexibleKwh: number;
    eveningKwh: number;
  };
}

const scaleCurve = (raw: number[], peakKw: number): number[] => {
  const max = Math.max(...raw);
  if (max <= 0) return Array.from({ length: 24 }, () => 0);
  return raw.map((val) => Math.round((val / max) * peakKw * 10) / 10);
};

export const INDUSTRY_TEMPLATES: readonly IndustryTemplate[] = [
  {
    id: "hospital-50kw",
    name: "50 kW Hospital with Generator",
    category: "Healthcare",
    badge: "24/7 Critical",
    description:
      "Round-the-clock vaccine cold chain, daytime operating theatre, battery reserve, and automatic diesel changeover.",
    surface: "rooftop",
    architecture: "hybrid",
    gridAvailable: true,
    backupHours: 6,
    peakKw: 50,
    dailyKwh: 480,
    essentialKw: 25,
    kwByHour: scaleCurve(
      [18, 18, 18, 18, 20, 24, 32, 44, 48, 50, 49, 48, 45, 46, 47, 44, 40, 36, 32, 28, 24, 22, 20, 18],
      50,
    ),
  },
  {
    id: "school-20kw",
    name: "20 kW School Grid-Tied",
    category: "Education",
    badge: "Daytime Saver",
    description:
      "Classrooms, computer lab, and administration active during daylight teaching hours with zero battery capex.",
    surface: "rooftop",
    architecture: "grid-tied",
    gridAvailable: true,
    backupHours: 0,
    peakKw: 20,
    dailyKwh: 110,
    essentialKw: 4,
    kwByHour: scaleCurve(
      [2, 2, 2, 2, 3, 6, 12, 17, 19, 20, 20, 19, 16, 18, 19, 17, 10, 6, 4, 3, 2, 2, 2, 2],
      20,
    ),
  },
  {
    id: "tea-factory-100kw",
    name: "100 kW Tea Factory with TOU",
    category: "Manufacturing",
    badge: "Peak-Shaving",
    description:
      "Heavy industrial processing motors shifted and peak-shaved to avoid EPRA/KPLC evening peak tariff surcharges.",
    surface: "rooftop",
    architecture: "hybrid",
    gridAvailable: true,
    backupHours: 2,
    peakKw: 100,
    dailyKwh: 860,
    essentialKw: 35,
    kwByHour: scaleCurve(
      [15, 15, 15, 15, 20, 40, 70, 92, 98, 100, 96, 92, 80, 95, 96, 92, 75, 45, 30, 25, 20, 18, 16, 15],
      100,
    ),
  },
  {
    id: "petrol-station-15kw",
    name: "15 kW Petrol Station & Mart",
    category: "Retail & EV",
    badge: "Canopy & EV",
    description:
      "24/7 forecourt canopy lighting, convenience store beverage chillers, and 2 customer EV charging bays.",
    surface: "rooftop",
    architecture: "hybrid",
    gridAvailable: true,
    backupHours: 4,
    peakKw: 16,
    dailyKwh: 160,
    essentialKw: 7,
    kwByHour: scaleCurve(
      [6, 6, 6, 6, 7, 9, 12, 14, 15, 16, 15, 15, 14, 15, 15, 15, 14, 14, 15, 14, 12, 10, 8, 6],
      16,
    ),
    ev: {
      chargerCount: 2,
      chargerPowerKw: 7,
      daytimeFlexibleKwh: 28,
      eveningKwh: 14,
    },
  },
  {
    id: "packhouse-30kw",
    name: "30 kW Agricultural Packhouse",
    category: "Agriculture",
    badge: "Cold Chain",
    description:
      "Post-harvest sorting, washing, and cold storage compressor lines running on high midday solar generation.",
    surface: "rooftop",
    architecture: "hybrid",
    gridAvailable: true,
    backupHours: 4,
    peakKw: 32,
    dailyKwh: 260,
    essentialKw: 12,
    kwByHour: scaleCurve(
      [8, 8, 8, 8, 9, 14, 22, 28, 31, 32, 32, 30, 26, 31, 31, 29, 24, 16, 12, 10, 9, 8, 8, 8],
      32,
    ),
  },
  {
    id: "water-pumping-15kw",
    name: "15 kW Solar Water Pumping",
    category: "Hydrogeology",
    badge: "Borehole & VFD",
    description:
      "Submersible borehole pump with solar VFD inverter, daytime tank filling, step-drawdown flow matching, and optional grid/generator changeover.",
    surface: "ground",
    architecture: "off-grid",
    gridAvailable: false,
    backupHours: 0,
    peakKw: 15,
    dailyKwh: 90,
    essentialKw: 15,
    kwByHour: scaleCurve(
      [0, 0, 0, 0, 0, 0, 2, 8, 14, 15, 15, 15, 14, 15, 14, 8, 2, 0, 0, 0, 0, 0, 0, 0],
      15,
    ),
  },
];
