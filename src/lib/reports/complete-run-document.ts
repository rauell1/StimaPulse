import { explainCalculation } from "@/domain/calculation-explanation";
import type { RunRecord } from "@/features/workspace/run-queries";
import { solarScienceSections } from "./solar-science-sections";
import { projectCashflows } from "@/domain/project-cashflows";
import { energyInsights } from "@/domain/energy-insights";
import { formatCurrencyAmount, formatMoneyMinor } from "@/lib/format";
import { MONTH_NAMES } from "@/domain/solar-resource";
import { slicePersistedOutlook } from "@/features/workspace/multi-day";
import type {
  RunDocument,
  DocumentExportOptions,
  DocumentSection,
  DocumentFigure,
} from "./run-document";
import { layoutSld } from "@/features/studio/sld";
import { designAssessmentSection, sensitivitySection } from "./engineering-review-sections";
import { investmentVerdict } from "@/domain/plain-language";

/** All charts/tables use stored results or the same presentation derivations as the UI. */
export function completeRunDocument(
  model: RunDocument,
  run: RunRecord,
  exponent: number,
  options: DocumentExportOptions = {},
): RunDocument {
  const includeSld = options.includeSld !== false;
  const includeSensitivity = options.includeSensitivity !== false;
  const includeAppendices = options.includeEngineeringAppendices !== false;
  const includeAi = options.includeAiCommentary !== false;
  const hideUnitPrices = Boolean(options.hideUnitPrices);
  const i = run.inputs, o = run.outputs!, d = o.dispatch, f = o.financial;
  const energy = energyInsights(o);
  const money = (n: number) => formatMoneyMinor(Math.round(n), i.site.currency, exponent, i.site.countryCode);
  const major = (n: number, currency = i.site.currency) => formatCurrencyAmount(n, currency, i.site.countryCode, 2);
  const flow = projectCashflows(f.savingsDayMinor, i.financial, i.pv.degradationFracPerYear);
  const find = (title: string) => model.sections.find(s => s.title === title)!;
  const chart = (id: string, title: string, unit: string, labels: string[], series: DocumentFigure["series"], caption: string, kind: DocumentFigure["kind"] = "line"): DocumentFigure => ({ id, title, unit, labels, series, caption, kind });
  const palette = ["#" + model.color, "#287BB5", "#C48B32", "#8B5E94"];
  const slices = (id: string, title: string, items: typeof energy.demandSupply) => chart(id, title, "kWh", items.map(s => s.label), items.map(s => ({ label: s.label, color: s.color, values: [s.kwh] })), "Saved representative-day energy flows. Battery is a delivery path, not an original energy source.", "donut");
  const diagram = chart("system-diagram", "How the proposed system connects", "", ["Solar array", "Inverter", "Site demand", "Battery storage", ...(i.grid.available ? ["Utility grid"] : []), ...(i.generator ? ["Generator"] : []), ...(i.ev.chargers.count ? ["EV charging"] : [])], [], "Conceptual energy-flow illustration. Final wiring, protection and interconnection require a site survey and engineer-approved drawings.", "diagram");
  const sections: DocumentSection[] = [
    { title: "Executive recommendation", rows: [], paragraphs: [
      (verdict => `${verdict.headline}. ${verdict.detail}`)(investmentVerdict(f, money)),
      `Assess a ${i.pv.dcKwp.toFixed(1)} kWp solar array, ${i.inverter.acKw.toFixed(1)} kW inverter and ${i.battery.usableKwh.toFixed(1)} kWh of usable battery storage for ${run.siteName}. The saved assessment models ${energy.demandKwh.toFixed(1)} kWh of daily demand and ${d.solarKwhDay.toFixed(1)} kWh of solar generation.`,
      `Modelled first-year saving is ${find("Financial estimates").rows.find(r => r[0] === "Modelled first-year saving")![1]}. ${f.simplePaybackYears === null ? "A simple payback period is not available from this run." : `Simple payback is ${f.simplePaybackYears.toFixed(1)} years.`} These are planning estimates and should be confirmed against measured demand, current electricity prices and supplier quotations.`,
      `Unserved site energy is ${d.unservedKwhDay.toFixed(1)} kWh/day; unmet EV scheduling demand is ${d.evUnservedKwhDay.toFixed(1)} kWh/day. ${d.unservedKwhDay > .001 || d.evUnservedKwhDay > .001 ? "Resolve these shortfalls before committing to the design." : "The saved representative-day assessment reports no material site or EV energy shortfall."}`,
    ], note: model.sections[0].note },
    { ...find("System sizing"), title: "Proposed system", figures: [diagram], paragraphs: ["The configuration below is the design used in the saved calculation. Equipment selections and procurement quantities are listed in the engineering and quotation chapters when a sizing snapshot is available."] },
    { title: "Daily energy and resilience", rows: [
      ["Site demand", `${d.loadKwhDay.toFixed(1)} kWh/day`], ["EV charging energy delivered", `${d.evKwhDay.toFixed(1)} kWh/day`],
      ["Solar AC generation", `${d.solarKwhDay.toFixed(1)} kWh/day`], ["Grid imports", `${d.gridImportKwhDay.toFixed(1)} kWh/day`],
      ["Grid exports", `${d.gridExportKwhDay.toFixed(1)} kWh/day`], ["Generator energy", `${d.generatorKwhDay.toFixed(1)} kWh/day`],
      ["Curtailed energy", `${d.curtailedKwhDay.toFixed(1)} kWh/day`], ["Inverter clipping", `${d.clippedKwhDay.toFixed(1)} kWh/day`],
      ["Battery throughput", `${d.batteryThroughputKwhDay.toFixed(1)} kWh/day`], ["Battery charge range", `${(d.minSocFrac * 100).toFixed(0)}% to ${(d.maxSocFrac * 100).toFixed(0)}%`],
      ["Battery safety reserve", `${(i.battery.reserveFrac * 100).toFixed(0)}%`], ["EV chargers", `${i.ev.chargers.count} × ${i.ev.chargers.powerKw.toFixed(1)} kW`],
      ["Unserved site energy", `${d.unservedKwhDay.toFixed(1)} kWh/day`], ["Unmet EV scheduling energy", `${d.evUnservedKwhDay.toFixed(1)} kWh/day`],
    ], figures: [
      chart("daily-power", "A day of generation and demand", "kW", o.hours.map(h => `${h.hour}:00`), [
        { label: "Solar", color: palette[0], values: o.hours.map(h => h.solarAcKw) },
        { label: "Site + EV demand", color: palette[1], values: o.hours.map(h => h.loadKw + h.evKw) },
        { label: "Grid import", color: palette[2], values: o.hours.map(h => h.gridImportKw) },
      ], "Representative day from the saved hourly dispatch. This is a modelled profile, not a measured or live forecast."),
      chart("battery-charge", "Battery charge through the day", "% charge", o.hours.map(h => `${h.hour}:00`), [{ label: "Battery charge", color: palette[0], values: o.hours.map(h => h.socFrac * 100) }], "Stored charge is shown separately from power to avoid confusing kW with percentages."),
      slices("demand-supply", "How demand is supplied", energy.demandSupply), slices("solar-destination", "Where solar energy goes", energy.solarDestination),
    ], tables: [
      { title: "How demand is supplied", columns: ["Delivery path", "Energy (kWh)"], rows: energy.demandSupply.map(s => [s.label, s.kwh.toFixed(1)]) },
      { title: "Where solar energy goes", columns: ["Destination", "Energy (kWh)"], rows: energy.solarDestination.map(s => [s.label, s.kwh.toFixed(1)]) },
    ] },
    { ...find("Financial estimates"), title: "Investment and operating savings", figures: [
      chart("cashflow", "The investment over time", i.site.currency, flow.map(r => String(r.year)), [{ label: "Cumulative net cash flow", color: palette[0], values: flow.map(r => r.cumulativeMinor / 10 ** exponent) }], "Includes the initial investment, operating costs and scheduled replacements. The balance shows accumulated savings after these costs."),
      chart("annual-saving", "Annual net operating savings", i.site.currency, flow.slice(1).map(r => String(r.year)), [{ label: "Net operating saving", color: palette[1], values: flow.slice(1).map(r => r.netMinor / 10 ** exponent) }], "Negative years remain visible, including scheduled equipment replacements.", "bars"),
    ], tables: [{ title: `Year-by-year investment projection (${i.site.currency})`, columns: ["Year", "Gross saving", "Operating costs", "Replacements", "Net cash flow", "Cumulative"], widths: [1, 2, 2, 2, 2, 2], rows: flow.map(r => [String(r.year), money(r.grossSavingMinor), money(r.operatingCostMinor), money(r.replacementMinor), money(r.netMinor), money(r.cumulativeMinor)]) }], rows: [...find("Financial estimates").rows,
      ["Baseline daily operating cost", money(f.baselineCostDayMinor)], ["System daily operating cost", money(f.systemCostDayMinor)],
      ["Daily operating saving", money(f.savingsDayMinor)], ["Discounted payback", f.discountedPaybackYears === null ? "Not available from this run" : `${f.discountedPaybackYears.toFixed(1)} years`], ["Modified internal rate of return", f.mirrFrac === null ? "Not available from this run" : `${(f.mirrFrac * 100).toFixed(1)}%`], ["Annual avoided emissions", f.co2AvoidedKgYear === null ? "No sourced emissions factor supplied" : `${f.co2AvoidedKgYear.toFixed(0)} kg CO2e`],
      ["Annual diesel displaced", f.dieselDisplacedLitersYear == null ? "Not available from this run" : `${f.dieselDisplacedLitersYear.toFixed(1)} litres`],
    ] },
  ];
  if (o.annual) {
    const a = o.annual;
    sections.push({ title: "Chronological annual assessment", rows: [
      ["Annual solar generation", `${a.annual.solarKwh.toFixed(0)} kWh`], ["Annual site + EV demand", `${(a.annual.loadKwh + a.annual.evKwh).toFixed(0)} kWh`],
      ["Annual grid import", `${a.annual.gridImportKwh.toFixed(0)} kWh`], ["Annual grid export", `${a.annual.gridExportKwh.toFixed(0)} kWh`],
      ["Annual generator energy", `${a.annual.generatorKwh.toFixed(0)} kWh`], ["Annual unserved energy", `${a.annual.unservedKwh.toFixed(1)} kWh`],
      ["Annual curtailment", `${a.annual.curtailedKwh.toFixed(0)} kWh`], ["Modelled outage hours", String(a.annual.outageHours)],
      ["Equivalent battery cycles", a.annual.equivalentBatteryCycles.toFixed(1)], ["Year-end battery capacity", `${a.annual.endingBatteryCapacityKwh.toFixed(1)} kWh`],
      ["Annual demand charges", money(a.annual.demandChargeMinor)], ["Annual export credit", money(a.annual.exportCreditMinor)],
      ["Discounted lifecycle cost", money(a.financial.discountedLifecycleCostMinor)],
      ["Weather source", a.metadata.provenance.weatherSource], ["Load source", a.metadata.provenance.loadSource],
    ], figures: [chart("monthly-energy", "Seasonal energy balance", "kWh", a.months.map(m => MONTH_NAMES[m.month - 1]), [
      { label: "Solar", color: palette[0], values: a.months.map(m => m.solarKwh) }, { label: "Site + EV demand", color: palette[1], values: a.months.map(m => m.loadKwh + m.evKwh) }, { label: "Grid import", color: palette[2], values: a.months.map(m => m.gridImportKwh) },
    ], "Stored chronological monthly totals. The source labels below distinguish representative-day-derived weather and load from measured data.", "bars")], tables: [
      { title: "Monthly energy balance (kWh)", columns: ["Month", "Solar", "Load + EV", "Import", "Export", "Generator", "Curtailed", "Unserved"], rows: a.months.map(m => [MONTH_NAMES[m.month - 1], m.solarKwh.toFixed(1), (m.loadKwh + m.evKwh).toFixed(1), m.gridImportKwh.toFixed(1), m.gridExportKwh.toFixed(1), m.generatorKwh.toFixed(1), m.curtailedKwh.toFixed(1), m.unservedKwh.toFixed(1)]) },
      { title: "Monthly peak import and demand charges", columns: ["Month", "Peak import (kW)", `Demand charge (${i.site.currency})`], rows: a.months.map(m => [MONTH_NAMES[m.month - 1], m.peakImportKw.toFixed(1), money(m.demandChargeMinor)]) },
    ], note: "Annual figures are taken directly from the saved annual result. The financial projection prices the year from one repeating day per calendar month, so its energy basis can differ slightly from this chronological run." });
  }
  if (o.outlook) {
    const outlook = o.outlook;
    sections.push({ title: "Multi-day energy outlook", rows: [["Saved series", `${outlook.days} days`]], figures: [7, 14, 30, 60].filter(days => outlook.days >= days).map(days => {
      const daily = slicePersistedOutlook(outlook, days).daily;
      return chart(`outlook-${days}`, `${days}-day energy outlook`, "kWh/day", daily.map(p => String(p.day)), [{ label: "Solar", color: palette[0], values: daily.map(p => p.solarKwh) }, { label: "Demand", color: palette[1], values: daily.map(p => p.demandKwh) }, { label: "Grid import", color: palette[2], values: daily.map(p => p.gridImportKwh) }], "Saved illustrative weather/load series, not a live weather forecast. Day numbering starts at one.");
    }), tables: [{ title: "Saved daily outlook", columns: ["Day", "Weather", "Solar (kWh)", "Demand (kWh)", "Grid (kWh)", "Min charge", "Max charge"], rows: outlook.daily.map(p => [String(p.day), p.weather, p.solarKwh.toFixed(1), p.demandKwh.toFixed(1), p.gridImportKwh.toFixed(1), `${(p.minSocFrac * 100).toFixed(0)}%`, `${(p.maxSocFrac * 100).toFixed(0)}%`]) }] });
  }
  sections.push({ title: "Decision checks before procurement", rows: [], tables: [{ title: "Calculation limits and next actions", columns: ["Priority", "Finding", "Evidence", "Next action"], rows: explainCalculation(i, o).map(f => [f.severity, f.title, f.evidence, f.action]) }], note: "These checks describe saved model results. They do not certify the installation or diagnose live equipment faults." });
  if (o.measuredReadings) sections.push({ title: "Measured generation and consumption", rows: [["Period start", o.measuredReadings.periodStart], ["Period end", o.measuredReadings.periodEnd], ["Readings", String(o.measuredReadings.readings)], ["Excluded gaps over one hour", String(o.measuredReadings.skippedGaps)], ["CSV fingerprint", o.measuredReadings.sourceHash]], tables: [{ title: "Observed energy over covered intervals", columns: ["Measurement", "Actual kWh", "Covered hours", "Saved model kWh", "Missing readings"], rows: o.measuredReadings.metrics.map(m => [m.label, m.actualKwh.toFixed(2), m.coveredHours.toFixed(2), m.modelledKwh === null ? "Unavailable" : m.modelledKwh.toFixed(2), String(m.missingReadings)]) }], note: `${o.measuredReadings.basis}. Measured energy uses trapezoidal integration between valid endpoints. Missing readings and long gaps are excluded; the final reading does not imply an extra interval. Site consumption excludes separately modelled EV charging unless the site meter includes it. Meter boundaries must match before interpreting differences.` });
  const sizing = i.engineeringSizing;
  if (sizing) {
    sections.push({ title: "Equipment and engineering schedule", rows: [
      ["Architecture", sizing.architecture], ["Supply phase", sizing.phase], ["PV modules", `${sizing.pv.panelCount} × ${sizing.pv.panel.watts} W`],
      ["PV strings", `${sizing.pv.stringCount} strings; ${sizing.pv.panelsPerString} panels per string`],
      ["DC/AC ratio", sizing.pv.dcAcRatio.toFixed(2)], ["Inverter units", String(sizing.inverter.units)], ["Battery modules", String(sizing.battery.modules)],
      ["Battery nameplate energy", `${sizing.battery.nameplateKwh.toFixed(1)} kWh`], ["Battery end-of-life design energy", `${sizing.battery.designUsableKwh.toFixed(1)} kWh`],
      ["End-of-life backup", sizing.battery.backupHoursAtEndOfLife === null ? "Not available" : `${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} hours`],
      ["Catalog version", sizing.catalogVersion],
    ], tables: [{ title: "Cable sizing and compliance", columns: ["Circuit", "Size (mm²)", "Runs", "Design current (A)", "Drop (%)", "Check"], rows: Object.entries(sizing.cables).flatMap(([circuit, cable]) => cable ? [[circuit, String(cable.sizeMm2), String(cable.parallelRuns), cable.designCurrentA.toFixed(1), cable.actualDropPct.toFixed(2), cable.compliant ? "Pass" : "Review required"]] : []) }], ...(includeSld ? { diagrams: [{ title: "Single-line diagram", caption: "Vector single-line diagram drawn from the saved sizing snapshot: equipment ratings, cable sizes and voltage drops are the saved results. Protective device ratings are indicative (design current x 1.25, next standard frame) and require engineer approval.", layout: layoutSld(sizing, { projectName: run.scenarioName, siteName: run.siteName, gridAvailable: i.grid.available, hasGenerator: Boolean(i.generator), peakLoadKw: Math.max(...i.loadKwByHour), essentialLoadKw: null, issuedOn: model.date.slice(0, 10), issuer: model.issuer }) }] } : {}), paragraphs: [...sizing.constraints.map(s => `Constraint: ${s}`), ...sizing.warnings.map(s => `Review: ${s}`), ...sizing.recommendations.map(r => `${r.title}. ${r.why} Confirm: ${r.confirmation}`)], note: "The saved sizing snapshot is reproduced without selecting new equipment. Cable checks are model outputs; route lengths, installation conditions and protection must be verified by a qualified engineer." });
    if (includeAppendices) {
      sections.push({ title: "Equipment evidence and procurement confirmation", rows: [
        ["Inverter model", `${sizing.inverter.product.brand} ${sizing.inverter.product.model}`], ["Panel model", `${sizing.pv.panel.brand} ${sizing.pv.panel.model}`], ["Battery model", sizing.battery.product ? `${sizing.battery.product.brand} ${sizing.battery.product.model}` : "None selected"],
      ], tables: [{ title: "Specification evidence", columns: ["Equipment", "Rating status", "Source", "Revision"], rows: [sizing.inverter.product, sizing.pv.panel, sizing.battery.product].flatMap(product => product ? [[`${product.brand} ${product.model}`, product.profile ? "User supplied; requires datasheet review" : product.confidence === "confirmed" ? "Catalog price confirmed by an operator (not a supplier quotation)" : `Catalog price ${product.confidence}; supplier quotation needed`, product.profile?.datasheetUrl || product.governance?.referenceUrl || (product.profile?.datasheetAssetId ? "Private datasheet attachment" : "No datasheet source recorded"), product.profile ? String(product.profile.revision) : "Catalog snapshot"]] : []) }, { title: "Compatibility requiring confirmation", columns: ["Status", "Check"], rows: (sizing.equipmentCompatibility ?? []).filter(c => c.status !== "pass").map(c => [c.status, c.message]) }], paragraphs: ["Confirm stock, exact ratings, firmware/BMS pairing, supplier warranty, delivery lead times, payment terms and quotation validity before placing an order.", "Budget prices are estimates, not supplier offers. This proposal does not include an agreed supply contract, statutory approvals, engineer-approved construction drawings or a performance guarantee. Confirm site-specific civil works, utility connection fees and every item outside the recorded bill of materials separately."] });
    }
    const quoteMatches = sizing.cost.currency === i.site.currency && sizing.bom.currency === i.site.currency;
    const showLineItemPrices = quoteMatches && !hideUnitPrices;
    sections.push({ title: "Itemized quotation and scope", rows: quoteMatches ? [
      ["Equipment", major(sizing.cost.equipment)], ["Balance of system", major(sizing.cost.bos)], ["Installation and commissioning", major(sizing.cost.installation)], ["Subtotal before VAT", major(sizing.cost.preVat)], ["VAT", major(sizing.cost.vat)], ["Total turnkey estimate", major(sizing.cost.total)],
    ] : [["Pricing status", `Catalog costs are in ${sizing.cost.currency}; project currency is ${i.site.currency}. No converted quotation has been issued.`]], figures: quoteMatches ? [chart("cost-mix", "Where the investment goes", i.site.currency, ["Equipment", "Balance of system", "Installation", "VAT"], [sizing.cost.equipment, sizing.cost.bos, sizing.cost.installation, sizing.cost.vat].map((v, n) => ({ label: ["Equipment", "Balance of system", "Installation", "VAT"][n], color: palette[n], values: [v] })), "Saved catalog cost components. This indicative quotation is separate from the investment assumption used in the financial model.", "donut")] : [], tables: [{ title: "Equipment and quantities", columns: showLineItemPrices ? ["Item / specification", "Quantity", "Unit price", "Amount"] : ["Item / specification", "Quantity"], widths: showLineItemPrices ? [5, 1.4, 2, 2] : [6, 2], rows: sizing.bom.lineItems.map(item => showLineItemPrices ? [`${item.description}\n${item.specification}`, `${item.quantity} ${item.unit}`, major(item.unitPrice), major(item.total)] : [`${item.description}\n${item.specification}`, `${item.quantity} ${item.unit}`]) }], note: showLineItemPrices ? `Indicative pricing that requires supplier confirmation. Exclusions, civil works, permits and contract terms must be agreed in the final commercial offer.` : `Indicative scope and quantities (itemized unit prices omitted). Exclusions, civil works, permits and contract terms must be agreed in the final commercial offer.` });
    if (sizing.batteryPerformance && sizing.battery.nameplateKwh > 0) {
      const p = sizing.batteryPerformance;
      sections.push({ title: "Battery performance", rows: [
        ["Continuous discharge power", `${sizing.battery.maxPowerKw} kW`],
        ["Essential load power", p.powerSufficient ? "Covered" : "Target not met"],
        ["Backup duration", p.autonomySufficient ? "Target covered at end of life" : "Target not met"],
        ["Solar recharge", p.rechargeHours === null ? p.rechargeStatus : `${p.rechargeHours} equivalent sun hours (${p.rechargeStatus})`],
        ["Assessed daytime load", p.daytimeLoadKw === null ? "Not assessed" : `${p.daytimeLoadKw} kW`],
        ["Battery life assumption", p.serviceLifeYears === null ? "Not assessed" : `${p.serviceLifeYears} years; replacement year ${p.replacementYear}`],
      ], note: "Recharge screening assumes 80% PV output after daytime loads and conversion losses. Product life requires confirmation; it is not a warranty or an automatic change to the saved financial replacement schedule." });
    }
  } else sections.push({ title: "Equipment and quotation", rows: [], note: "This run has no saved equipment, cable or bill-of-materials snapshot. No replacement design or price estimate has been inferred." });
  if (o.designAssessment) sections.push(designAssessmentSection(o.designAssessment));
  if (o.sensitivity && includeSensitivity) sections.push(sensitivitySection(o.sensitivity, money));
  sections.push({ ...find("Important assumptions"), title: "Assumptions, electricity prices and evidence", rows: [...find("Important assumptions").rows,
    ["Country", run.countryCode], ["Site timezone", run.timezone], ["Tariff source", i.tariff.source], ["Tariff version", i.tariff.version], ["Export settlement", i.tariff.netting], ["Export permitted", i.grid.exportAllowed ? "Yes" : "No"],
    ["Export credit", i.tariff.exportPricePerKwhMinor === null ? "No export compensation" : `${money(i.tariff.exportPricePerKwhMinor)} / kWh`],
    ["Annual maintenance", money(i.financial.omPerYearMinor)], ["Tariff escalation", `${(i.financial.tariffEscalationFracPerYear * 100).toFixed(1)}% per year`], ["Maintenance escalation", `${(i.financial.omEscalationFracPerYear * 100).toFixed(1)}% per year`], ["PV degradation", `${(i.pv.degradationFracPerYear * 100).toFixed(1)}% per year`],
    ...(i.tariff.evidence ? [["Bill / price source", [i.tariff.evidence.sourceDescription, i.tariff.evidence.sourceUrl].filter(Boolean).join("; ")], ["Prices reviewed", i.tariff.evidence.reviewedAt], ["Prices apply from", i.tariff.evidence.effectiveFrom], ["Prices valid until", i.tariff.evidence.effectiveTo ?? "Not specified"]] as [string, string][] : [["Price verification", "No saved bill review evidence"]] as [string, string][]),
  ], tables: [{ title: "Electricity price schedule", columns: ["From", "Until", `Import price (${i.site.currency}/kWh)`], rows: i.tariff.windows.map(w => [`${w.startHour}:00`, `${w.endHour}:00`, money(w.pricePerKwhMinor)]) }, { title: "Scheduled replacements", columns: ["Year", `Cost (${i.site.currency})`], rows: i.financial.replacements.map(r => [String(r.year), money(r.costMinor)]) }], paragraphs: o.warnings.map(w => `${w.severity.toUpperCase()}: ${w.message}`) });
  if (includeAppendices) {
    sections.push({ title: "Hourly dispatch and charging schedules", rows: [], tables: [
      { title: "Representative-day power and battery charge", columns: ["Hour", "Solar (kW)", "Load (kW)", "EV (kW)", "Battery (kW)", "Charge", "Price / kWh"], rows: o.hours.map(h => [String(h.hour), h.solarAcKw.toFixed(2), h.loadKw.toFixed(2), h.evKw.toFixed(2), h.batteryKw.toFixed(2), `${(h.socFrac * 100).toFixed(1)}%`, money(h.priceMinorPerKwh)]) },
      { title: "Imports, exports and supply shortfalls (kW)", columns: ["Hour", "Import", "Export", "Generator", "Curtailed", "Unserved"], rows: o.hours.map(h => [String(h.hour), h.gridImportKw.toFixed(2), h.gridExportKw.toFixed(2), h.generatorKw.toFixed(2), h.curtailedKw.toFixed(2), h.unservedKw.toFixed(2)]) },
      { title: "EV charging requirements", columns: ["Arrival", "Departure", "Energy (kWh)", "Max power (kW)", "Flexible"], rows: i.ev.sessions.map(s => [String(s.arrivalHour), String(s.departureHour), s.energyKwh.toFixed(1), s.maxPowerKw.toFixed(1), s.flexible ? "Yes" : "No"]) },
    ], note: "Positive battery power means charging; negative means discharge. Hourly values are stored representative-day results, not a newly generated schedule." });
  }
  if (run.aiAnalysis && includeAi) sections.push({ title: "Saved assessment commentary", rows: [], paragraphs: run.aiAnalysis.split(/\n\s*\n/).filter(Boolean), note: "This is saved AI-generated commentary. It has not been independently verified and does not replace the saved calculation values or an engineer's review." });
  sections.push({ title: "Delivery plan and next steps", rows: [], paragraphs: ["1. Confirm measured loads, usable roof or land area, switchgear, cable routes and the electricity bill.", "2. Validate equipment compatibility, protection, export permission and applicable local standards.", "3. Agree an engineer-approved design, final bill of quantities, supplier pricing, contract scope and installation programme.", "4. Install and commission the system, train the operating team and agree performance monitoring.", "Recommended next step: arrange a technical site survey and resolve every design warning before procurement."], note: "This is a software-modelled proposal, not an engineering certification or construction drawing." });
  if (includeAppendices) {
    sections.push({ ...find("Assessment"), title: "Assessment record and calculation provenance", tables: [{ title: "Regional data versions", columns: ["Dataset", "Version"], rows: Object.entries(run.regionalDataVersions).sort(([a], [b]) => a.localeCompare(b)) }], paragraphs: ["Results are deterministic for this saved run. The representative-day, chronological annual and multi-day outlook sections have different scopes and must not be mistaken for measured performance or a live forecast."] });
    sections.push(...solarScienceSections(o));
    const record = sections.find(s => s.title === "Assessment record and calculation provenance")!;
    record.paragraphs!.push("Alternative solar-resource sensitivity calculations are not stored in this run and are excluded from this proposal. No additional simulation has been run when viewing or downloading it.");
    if (!o.annual) record.paragraphs!.push("No chronological annual result is saved for this run. Annual totals have not been invented.");
    if (!o.designAssessment || !o.sensitivity) record.paragraphs!.push("This run was calculated before the design assessment and sensitivity analysis were saved with each calculation, so those chapters are omitted. Recalculate to include them.");
    if (!o.outlook) record.paragraphs!.push("No multi-day series is saved for this run. No forecast or replacement series has been generated for this export.");
  }
  const contact = model.sections.find(s => s.title === "Contact");
  if (contact) {
    const next = sections.find(s => s.title === "Delivery plan and next steps")!;
    next.rows.push(...contact.rows);
  }
  return { ...model, recipient: run.siteName, preview: run.authority !== "authoritative", highlights: [{ label: "Solar capacity", value: `${i.pv.dcKwp.toFixed(1)} kWp` }, { label: "Usable storage", value: `${i.battery.usableKwh.toFixed(1)} kWh` }, { label: "First-year saving", value: find("Financial estimates").rows.find(r => r[0] === "Modelled first-year saving")![1] }], sections };
}
