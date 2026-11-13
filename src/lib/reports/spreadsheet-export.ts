import { strToU8, zipSync } from "fflate";
import type { RunRecord } from "@/features/workspace/run-queries";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { projectCashflows } from "@/domain/project-cashflows";
import { MONTH_NAMES } from "@/domain/solar-resource";

export type CsvSheetKey = "bom" | "cashflows" | "dispatch" | "monthly";

export interface SpreadsheetExportOptions {
  hideUnitPrices?: boolean;
}

type CellValue = string | number | boolean | null | undefined;
type SheetRow = CellValue[];

interface WorkbookSheet {
  name: string;
  rows: SheetRow[];
}

const FIXED_ZIP_DATE = new Date(Date.UTC(2000, 0, 1));
const NUMERIC_RE = /^-?\d+(?:\.\d+)?$/;

function currencyExponent(currency: string): number {
  return SUPPORTED_MARKETS.find((m) => m.currency === currency)?.minorUnitExponent ?? 2;
}

function toMajor(minor: number, exponent: number): number {
  const factor = 10 ** exponent;
  return Math.round((minor / factor) * factor) / factor;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function sanitizeFormulaPrefix(text: string): string {
  if (!text) return "";
  const trimmed = text.trimStart();
  if (!trimmed) return text;
  const first = trimmed[0];
  if (first === "=" || first === "+" || first === "@" || first === "\t" || first === "\r") {
    return `'${text}`;
  }
  if (first === "-" && !NUMERIC_RE.test(trimmed)) {
    return `'${text}`;
  }
  return text;
}

export function formatCsvCell(value: CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  const safe = sanitizeFormulaPrefix(String(value));
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function rowsToCsv(rows: SheetRow[]): string {
  return `${rows.map((row) => row.map(formatCsvCell).join(",")).join("\r\n")}\r\n`;
}

function buildSummaryRows(run: RunRecord, options: SpreadsheetExportOptions): SheetRow[] {
  const i = run.inputs;
  const o = run.outputs!;
  const d = o.dispatch;
  const f = o.financial;
  const currency = i.site.currency;
  const exponent = currencyExponent(currency);
  const sizing = i.engineeringSizing;
  const rows: SheetRow[] = [
    ["StimaPulse Run Export", "Summary"],
    ["Run ID", run.id],
    ["Site", run.siteName],
    ["Option", run.scenarioName],
    ["Organization", run.organizationName],
    ["Authority", run.authority],
    ["Currency", currency],
    ["PV Capacity (kWp)", round2(i.pv.dcKwp)],
    ["Inverter Capacity (kW AC)", round2(i.inverter.acKw)],
    ["Usable Battery (kWh)", round2(i.battery.usableKwh)],
    ["Solar Generation (kWh/day)", round2(d.solarKwhDay)],
    ["Site + EV Demand (kWh/day)", round2(d.loadKwhDay + d.evKwhDay)],
    ["Grid Import (kWh/day)", round2(d.gridImportKwhDay)],
    ["Grid Export (kWh/day)", round2(d.gridExportKwhDay)],
    ["Unserved Energy (kWh/day)", round2(d.unservedKwhDay)],
    ["Renewable Share (%)", d.renewableFrac === null ? "N/A" : round2(d.renewableFrac * 100)],
    [`Capex Used in Model (${currency})`, toMajor(i.financial.capexMinor, exponent)],
    [`First-Year Saving (${currency})`, toMajor(f.savingsYear1Minor, exponent)],
    [`Lifetime Savings (${currency})`, toMajor(f.lifetimeSavingsMinor, exponent)],
    [`NPV (${currency})`, toMajor(f.npvMinor, exponent)],
    ["Simple Payback (Years)", f.simplePaybackYears === null ? "N/A" : round2(f.simplePaybackYears)],
    ["IRR (%)", f.irrFrac === null ? "N/A" : round2(f.irrFrac * 100)],
    [`LCOE (${currency}/kWh)`, f.lcoeMinorPerKwh === null ? "N/A" : toMajor(f.lcoeMinorPerKwh, exponent)],
    ["Avoided CO2e (kg/year)", f.co2AvoidedKgYear === null ? "N/A" : Math.round(f.co2AvoidedKgYear)],
  ];
  if (sizing && !options.hideUnitPrices && sizing.cost.currency === currency) {
    rows.push([`Turnkey BoM Total Incl. VAT (${currency})`, round2(sizing.cost.total)]);
  }
  return rows;
}

function buildBomRows(run: RunRecord, options: SpreadsheetExportOptions): SheetRow[] {
  const sizing = run.inputs.engineeringSizing;
  if (!sizing) {
    return [
      ["Status", "Details"],
      ["No BoM snapshot", "This calculation run does not have a persisted engineering sizing snapshot."],
    ];
  }
  const currency = sizing.bom.currency;
  const hideUnitPrices = Boolean(options.hideUnitPrices);
  const header: SheetRow = hideUnitPrices
    ? ["Category", "Description", "Specification", "Quantity", "Unit", "Source", "Confidence"]
    : [
        "Category",
        "Description",
        "Specification",
        "Quantity",
        "Unit",
        `Unit Price (${currency})`,
        `Line Total (${currency})`,
        "Source",
        "Confidence",
      ];
  const rows: SheetRow[] = [header];
  for (const item of sizing.bom.lineItems) {
    rows.push(
      hideUnitPrices
        ? [item.category, item.description, item.specification, item.quantity, item.unit, item.source, item.confidence]
        : [
            item.category,
            item.description,
            item.specification,
            item.quantity,
            item.unit,
            round2(item.unitPrice),
            round2(item.total),
            item.source,
            item.confidence,
          ],
    );
  }
  if (!hideUnitPrices && sizing.cost.currency === currency) {
    rows.push([]);
    rows.push(["Summary", "Equipment", "", "", "", "", round2(sizing.cost.equipment)]);
    rows.push(["Summary", "Balance of System", "", "", "", "", round2(sizing.cost.bos)]);
    rows.push(["Summary", "Installation and Commissioning", "", "", "", "", round2(sizing.cost.installation)]);
    rows.push(["Summary", "Subtotal before VAT", "", "", "", "", round2(sizing.cost.preVat)]);
    rows.push(["Summary", "VAT", "", "", "", "", round2(sizing.cost.vat)]);
    rows.push(["Summary", "Total Turnkey Estimate", "", "", "", "", round2(sizing.cost.total)]);
  }
  return rows;
}

function buildCashflowRows(run: RunRecord): SheetRow[] {
  const i = run.inputs;
  const f = run.outputs!.financial;
  const currency = i.site.currency;
  const exponent = currencyExponent(currency);
  const flow = projectCashflows(f.savingsDayMinor, i.financial, i.pv.degradationFracPerYear);
  const rows: SheetRow[] = [
    [
      "Year",
      `Gross Saving (${currency})`,
      `Operating Costs (${currency})`,
      `Replacements (${currency})`,
      `Net Cash Flow (${currency})`,
      `Cumulative Net (${currency})`,
    ],
  ];
  for (const r of flow) {
    rows.push([
      r.year,
      toMajor(r.grossSavingMinor, exponent),
      toMajor(r.operatingCostMinor, exponent),
      toMajor(r.replacementMinor, exponent),
      toMajor(r.netMinor, exponent),
      toMajor(r.cumulativeMinor, exponent),
    ]);
  }
  return rows;
}

function buildDispatchRows(run: RunRecord): SheetRow[] {
  const currency = run.inputs.site.currency;
  const exponent = currencyExponent(currency);
  const rows: SheetRow[] = [
    [
      "Hour",
      "Solar AC (kW)",
      "Site Load (kW)",
      "EV Load (kW)",
      "Battery Power (kW)",
      "Battery SOC (%)",
      "Grid Import (kW)",
      "Grid Export (kW)",
      "Generator (kW)",
      "Curtailed (kW)",
      "Unserved (kW)",
      `Import Price (${currency}/kWh)`,
    ],
  ];
  for (const h of run.outputs!.hours) {
    rows.push([
      h.hour,
      round2(h.solarAcKw),
      round2(h.loadKw),
      round2(h.evKw),
      round2(h.batteryKw),
      round2(h.socFrac * 100),
      round2(h.gridImportKw),
      round2(h.gridExportKw),
      round2(h.generatorKw),
      round2(h.curtailedKw),
      round2(h.unservedKw),
      toMajor(h.priceMinorPerKwh, exponent),
    ]);
  }
  return rows;
}

function buildMonthlyRows(run: RunRecord): SheetRow[] {
  const annual = run.outputs!.annual;
  const currency = run.inputs.site.currency;
  const exponent = currencyExponent(currency);
  if (!annual?.months?.length) {
    return [
      ["Status", "Details"],
      ["No annual simulation", "Chronological monthly totals are not available on this calculation run."],
    ];
  }
  const rows: SheetRow[] = [
    [
      "Month",
      "Solar AC (kWh)",
      "Site Load (kWh)",
      "EV Load (kWh)",
      "Grid Import (kWh)",
      "Grid Export (kWh)",
      "Generator (kWh)",
      "Curtailed (kWh)",
      "Unserved (kWh)",
      "Peak Import (kW)",
      `Demand Charge (${currency})`,
    ],
  ];
  for (const m of annual.months) {
    rows.push([
      MONTH_NAMES[m.month - 1] ?? `Month ${m.month}`,
      round2(m.solarKwh),
      round2(m.loadKwh),
      round2(m.evKwh),
      round2(m.gridImportKwh),
      round2(m.gridExportKwh),
      round2(m.generatorKwh),
      round2(m.curtailedKwh),
      round2(m.unservedKwh),
      round2(m.peakImportKw),
      toMajor(m.demandChargeMinor, exponent),
    ]);
  }
  return rows;
}

export function buildRunCsv(
  run: RunRecord,
  sheet: CsvSheetKey,
  options: SpreadsheetExportOptions = {},
): { filename: string; content: string } {
  if (run.status !== "succeeded" || !run.outputs) {
    throw new Error("Run is incomplete");
  }
  const rows =
    sheet === "bom"
      ? buildBomRows(run, options)
      : sheet === "cashflows"
        ? buildCashflowRows(run)
        : sheet === "dispatch"
          ? buildDispatchRows(run)
          : buildMonthlyRows(run);
  return {
    filename: `stimapulse-${sheet}-${run.id}.csv`,
    content: rowsToCsv(rows),
  };
}

function xmlEscape(value: string): string {
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colRef(colIndex: number): string {
  let n = colIndex + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function encodeCell(ref: string, value: CellValue, styleId: number): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${ref}" s="${styleId}"><v>${value}</v></c>`;
  }
  if (typeof value === "boolean") {
    return `<c r="${ref}" s="${styleId}" t="b"><v>${value ? 1 : 0}</v></c>`;
  }
  const safe = xmlEscape(sanitizeFormulaPrefix(String(value)));
  const preserve = /^\s|\s$/.test(safe) ? ' xml:space="preserve"' : "";
  return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t${preserve}>${safe}</t></is></c>`;
}

function buildWorksheetXml(rows: SheetRow[]): string {
  const rowXml = rows
    .map((row, rIdx) => {
      const styleId = rIdx === 0 ? 1 : 0;
      const cells = row
        .map((cell, cIdx) => encodeCell(`${colRef(cIdx)}${rIdx + 1}`, cell, styleId))
        .filter(Boolean)
        .join("");
      return `<row r="${rIdx + 1}">${cells}</row>`;
    })
    .join("");
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<sheetData>${rowXml}</sheetData>`,
    "</worksheet>",
  ].join("");
}

function sanitizeSheetName(name: string): string {
  return name.replace(/[:\\/?*\[\]]/g, " ").trim().slice(0, 31) || "Sheet";
}

export function buildRunWorkbook(
  run: RunRecord,
  options: SpreadsheetExportOptions = {},
): { filename: string; bytes: Uint8Array } {
  if (run.status !== "succeeded" || !run.outputs) {
    throw new Error("Run is incomplete");
  }
  const sheets: WorkbookSheet[] = [
    { name: "Summary", rows: buildSummaryRows(run, options) },
    { name: "Bill of Materials", rows: buildBomRows(run, options) },
    { name: "20-Year Cashflows", rows: buildCashflowRows(run) },
    { name: "24h Dispatch", rows: buildDispatchRows(run) },
    { name: "Monthly Energy", rows: buildMonthlyRows(run) },
  ].map((s) => ({ name: sanitizeSheetName(s.name), rows: s.rows }));

  const files: Record<string, [Uint8Array, { mtime: Date }]> = {};
  const add = (path: string, content: string) => {
    files[path] = [strToU8(content), { mtime: FIXED_ZIP_DATE }];
  };

  const sheetOverrides = sheets
    .map(
      (_s, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");

  add(
    "[Content_Types].xml",
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
      sheetOverrides,
      "</Types>",
    ].join(""),
  );

  add(
    "_rels/.rels",
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
      "</Relationships>",
    ].join(""),
  );

  const sheetTags = sheets
    .map(
      (s, idx) =>
        `<sheet name="${xmlEscape(s.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`,
    )
    .join("");
  add(
    "xl/workbook.xml",
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
      `<sheets>${sheetTags}</sheets>`,
      "</workbook>",
    ].join(""),
  );

  const sheetRels = sheets
    .map(
      (_s, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`,
    )
    .join("");
  add(
    "xl/_rels/workbook.xml.rels",
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      sheetRels,
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
      "</Relationships>",
    ].join(""),
  );

  add(
    "xl/styles.xml",
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
      '<fonts count="2">',
      '<font><sz val="11"/><name val="Calibri"/></font>',
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
      "</fonts>",
      '<fills count="3">',
      '<fill><patternFill patternType="none"/></fill>',
      '<fill><patternFill patternType="gray125"/></fill>',
      '<fill><patternFill patternType="solid"><fgColor rgb="FF1F4E3D"/></patternFill></fill>',
      "</fills>",
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
      '<cellXfs count="2">',
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>',
      "</cellXfs>",
      "</styleSheet>",
    ].join(""),
  );

  sheets.forEach((s, idx) => {
    add(`xl/worksheets/sheet${idx + 1}.xml`, buildWorksheetXml(s.rows));
  });

  return {
    filename: `stimapulse-workbook-${run.id}.xlsx`,
    bytes: zipSync(files, { level: 6 }),
  };
}
