import { type RecordData, quotationLineAmounts, summarizeWaterRecord } from "./workflow-engine";
import { waterTemplate } from "./workflow-catalog";

export function csvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  // Spreadsheet applications execute formulas even inside quoted CSV cells.
  if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function waterRecordCsv(kind: string, data: RecordData): string {
  const template = waterTemplate(kind);
  if (!template) return "";
  const rows: unknown[][] = template.fields.map((field) => [field.label, data[field.key] ?? ""]);
  for (const table of template.tables ?? []) {
    const quoted = kind === "quotation" && table.key === "lines";
    rows.push([], [table.label], [...table.fields.map((field) => field.label), ...(quoted ? ["Amount", "Tax amount", "Line total"] : [])]);
    for (const row of (data[table.key] ?? []) as Record<string, string | number>[]) {
      const amounts = quoted ? quotationLineAmounts(row) : null;
      rows.push([...table.fields.map((field) => row[field.key] ?? ""), ...(amounts ? [amounts.amountText, amounts.taxText, amounts.totalText] : [])]);
    }
  }
  const summary = summarizeWaterRecord(kind, data);
  rows.push([], ["Calculated checks"], ...summary.metrics.map((metric) => [metric.label, metric.value]), [], ["Review notes"], ...summary.warnings.map((warning) => [warning]));
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
