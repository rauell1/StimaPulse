import type { RunRecord } from "@/features/workspace/run-queries";
import { calculationOutdated, outdatedCalculationNotice } from "@/domain/calculation-currency";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { formatCurrencyAmount, formatMoneyMinor } from "@/lib/format";
import { projectCashflows } from "@/domain/project-cashflows";
import { completeRunDocument } from "./complete-run-document";
import { documentLogo, type DocumentLogo } from "./organization-logo";
import type { SldLayout } from "@/features/studio/sld";

export interface DocumentFigure {
  id: string;
  title: string;
  caption: string;
  kind: "line" | "bars" | "donut" | "diagram" | "layout";
  points?: { x: number; y: number }[];
  labels: string[];
  unit: string;
  series: { label: string; color: string; values: number[] }[];
}
export interface DocumentTable {
  title: string;
  columns: string[];
  rows: string[][];
  widths?: number[];
}
export interface DocumentSection {
  title: string;
  rows: [string, string][];
  note?: string;
  paragraphs?: string[];
  tables?: DocumentTable[];
  figures?: DocumentFigure[];
  /** Vector drawings (the single-line diagram) drawn natively into the PDF. */
  diagrams?: { title: string; caption: string; layout: SldLayout }[];
}

export interface DocumentBrand {
  name: string;
  logoUrl?: string | null;
  brandColor?: string | null;
  contactEmail?: string | null;
  websiteUrl?: string | null;
  address?: string | null;
}
export interface RunDocument {
  logo?: DocumentLogo;
  statusMessage: string;
  issuer: string;
  title: string;
  date: string;
  color: string;
  filename: string;
  recipient?: string;
  preview?: boolean;
  highlights?: { label: string; value: string }[];
  sections: DocumentSection[];
}

export interface DocumentExportOptions {
  hideUnitPrices?: boolean;
  includeSld?: boolean;
  includeSensitivity?: boolean;
  includeEngineeringAppendices?: boolean;
  includeAiCommentary?: boolean;
}

export function parseDocumentExportOptions(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): DocumentExportOptions {
  const get = (key: string): string | undefined => {
    if (input instanceof URLSearchParams) return input.get(key) ?? undefined;
    const raw = input[key];
    return Array.isArray(raw) ? raw[0] : raw;
  };
  const isTrue = (v: string | undefined) => v === "1" || v === "true";
  const isFalse = (v: string | undefined) => v === "0" || v === "false";
  return {
    hideUnitPrices: isTrue(get("hideUnitPrices")),
    includeSld: !isFalse(get("includeSld")),
    includeSensitivity: !isFalse(get("includeSensitivity")),
    includeEngineeringAppendices: !isFalse(get("includeAppendices")),
    includeAiCommentary: !isFalse(get("includeAi")),
  };
}

export function serializeDocumentExportQuery(options: DocumentExportOptions): string {
  const params = new URLSearchParams();
  if (options.hideUnitPrices) params.set("hideUnitPrices", "1");
  if (options.includeSld === false) params.set("includeSld", "0");
  if (options.includeSensitivity === false) params.set("includeSensitivity", "0");
  if (options.includeEngineeringAppendices === false) params.set("includeAppendices", "0");
  if (options.includeAiCommentary === false) params.set("includeAi", "0");
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** A presentation model only: never rerun simulation or substitute annual results. */
export function buildRunDocument(
  run: RunRecord,
  brand: DocumentBrand,
  options: DocumentExportOptions = {},
): RunDocument {
  if (run.status !== "succeeded" || !run.outputs) throw new Error("Run is incomplete");
  const { inputs: i, outputs: o } = run;
  const currency = i.site.currency;
  const market = SUPPORTED_MARKETS.find(m => m.currency === currency);
  const exponent = market?.minorUnitExponent ?? 2;
  // Same functions, country selection and rounding as the engineering report.
  const money = (n: number) => formatMoneyMinor(n, currency, exponent, market?.countryCode);
  const proposalMoney = (n: number) => formatMoneyMinor(Math.round(n), currency, exponent, i.site.countryCode);
  const cashflows = projectCashflows(o.financial.savingsDayMinor, i.financial, i.pv.degradationFracPerYear);
  const date = (run.completedAt ?? run.createdAt).toISOString();
  const slug = (text: string) => text.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "Project";
  const sizing: [string, string][] = [
    ["Solar array", `${i.pv.dcKwp.toFixed(1)} kWp`],
    ["Inverter", `${i.inverter.acKw.toFixed(1)} kW`],
    ["Usable battery storage", `${i.battery.usableKwh.toFixed(1)} kWh`],
    ["Renewable energy share", o.dispatch.renewableFrac === null ? "Not available from this run" : `${(o.dispatch.renewableFrac * 100).toFixed(0)}%`],
  ];
  if (i.generator) sizing.push(["Generator", `${i.generator.ratedKw.toFixed(1)} kW`]);
  if (i.engineeringSizing?.cost.currency === currency) sizing.push(["Indicative turnkey cost including VAT", formatCurrencyAmount(i.engineeringSizing.cost.total, currency, market?.countryCode, 2)]);
  const model: RunDocument = {
    statusMessage: calculationOutdated(run.engineVersion)
      ? `RECALCULATION NEEDED. ${outdatedCalculationNotice(run.engineVersion)}`
      : run.authority === "authoritative" ? "FINAL ESTIMATE. Confirm site conditions, equipment availability and commercial terms with your installer before buying." : "QUICK ESTIMATE. Calculate the saved option before using this proposal for a purchasing decision.",
    issuer: brand.name,
    logo: documentLogo(brand.logoUrl),
    title: `Solar and storage proposal for ${run.siteName}`,
    date,
    color: /^#[0-9a-f]{6}$/i.test(brand.brandColor ?? "") ? brand.brandColor!.slice(1) : "275D4A",
    filename: `${slug(brand.name)}_${slug(run.siteName)}_Proposal_${date.slice(0, 10)}_${run.id}`,
    sections: [
      { title: "Assessment", rows: [
        ["Prepared by", brand.name], ["Prepared for", run.siteName], ["Project option", run.scenarioName],
        ["Assessment date (UTC)", date], ["Status", run.authority === "authoritative" ? "Final estimate" : "QUICK ESTIMATE"],
        ["Run ID", run.id], ["Assumption version", String(run.assumptionVersion)],
      ], note: calculationOutdated(run.engineVersion) ? outdatedCalculationNotice(run.engineVersion) : run.authority === "authoritative" ? undefined : "Calculate the saved option before using this proposal for a purchasing decision." },
      { title: "System sizing", rows: sizing },
      { title: "Financial estimates", rows: [
        ["Investment used in the model", proposalMoney(i.financial.capexMinor)],
        ["Modelled first-year saving", money(o.financial.savingsYear1Minor)],
        ["Year-one net operating saving", proposalMoney(cashflows[1]?.netMinor ?? 0)],
        ["Lifetime savings", money(o.financial.lifetimeSavingsMinor)],
        ["Undiscounted lifetime net cash flow", proposalMoney(cashflows.at(-1)!.cumulativeMinor)],
        ["Net present value", money(o.financial.npvMinor)],
        ["Simple payback", o.financial.simplePaybackYears === null ? "Not available from this run" : `${o.financial.simplePaybackYears.toFixed(1)} years`],
        ["Internal rate of return", o.financial.irrFrac === null ? "Not available from this run" : `${(o.financial.irrFrac * 100).toFixed(1)}%`],
        ["Levelized energy cost", o.financial.lcoeMinorPerKwh === null ? "Not available from this run" : `${money(o.financial.lcoeMinorPerKwh)} per kWh`],
      ], note: "First-year saving is before maintenance and replacements. Net operating saving includes those costs. Lifetime net cash flow also includes the initial investment. These values are modelled estimates, not guarantees." },
      { title: "Important assumptions", rows: [
        ["Analysis period", `${i.financial.analysisYears} years`],
        ["Discount rate", `${(i.financial.discountRateFrac * 100).toFixed(1)}%`],
        ["Peak sun hours", String(i.solarResource.peakSunHours)],
        ["Solar resource", o.solarScience?.status === "available" ? `${o.solarScience.weather.source} (${o.solarScience.weather.datasetVersion})` : `${i.solarResource.source} (${i.solarResource.datasetVersion})`],
        ["Engine", `${run.engineName} ${run.engineVersion}`],
      ], note: "Procurement, tariffs, financing, installation conditions, and measured demand should be confirmed before investment approval. Figures use this saved run; exporting does not recalculate the system." },
      ...([brand.contactEmail, brand.websiteUrl, brand.address].some(Boolean) ? [{ title: "Contact", rows: [
        ...(brand.contactEmail ? [["Email", brand.contactEmail] as [string, string]] : []),
        ...(brand.websiteUrl ? [["Website", brand.websiteUrl] as [string, string]] : []),
        ...(brand.address ? [["Address", brand.address] as [string, string]] : []),
      ] }] : []),
    ],
  };
  return completeRunDocument(model, run, exponent, options);
}
