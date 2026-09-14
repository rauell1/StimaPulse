import { waterTemplate } from "../workflow-catalog";
import { type RecordData, type RecordSummary, quotationLineAmounts } from "../workflow-engine";
import styles from "./workflow.module.css";

export type SavedWaterRecord = {
  id: string; boreholeId: string; kind: string; title: string; recordDate: string;
  data: unknown; summary: unknown; schemaVersion: string; createdAt: Date;
};

export function WaterWorkflowRecord({ record, assetLabel }: { record: SavedWaterRecord; assetLabel?: string }) {
  const template = waterTemplate(record.kind);
  if (!template || record.schemaVersion !== "1") return <p>This record needs a newer version of the application to display.</p>;
  const data = record.data as RecordData;
  const summary = record.summary as RecordSummary;
  return <article className={styles.record}>
    <p className="eyebrow">{template.label}</p><h1>{record.title}</h1>
    {assetLabel && <p>{assetLabel}</p>}
    <p>Record date: {record.recordDate} · Saved: {record.createdAt.toISOString().slice(0, 10)}</p>
    <dl className={styles.metrics}>{template.fields.filter((field) => data[field.key] !== undefined && data[field.key] !== "").map((field) => <div key={field.key}>
      <dt>{field.label}</dt><dd>{field.type === "url" && /^https:\/\//i.test(String(data[field.key])) ? <a href={String(data[field.key])} target="_blank" rel="noopener noreferrer">Open project evidence</a> : String(data[field.key])}</dd>
    </div>)}</dl>
    {template.tables?.map((table) => {
      const rows = (data[table.key] ?? []) as Record<string, string | number>[];
      const quoted = record.kind === "quotation" && table.key === "lines";
      return rows.length ? <div key={table.key} className={styles.tableWrap}><table className="report-table"><caption>{table.label}</caption>
        <thead><tr>{table.fields.map((field) => <th scope="col" key={field.key}>{field.label}</th>)}{quoted && <><th scope="col">Amount</th><th scope="col">Tax amount</th><th scope="col">Line total</th></>}</tr></thead>
        <tbody>{rows.map((row, index) => { const amounts = quoted ? quotationLineAmounts(row) : null; return <tr key={index}>{table.fields.map((field) => <td key={field.key}>{row[field.key] ?? "Not entered"}</td>)}{amounts && <><td>{amounts.amountText}</td><td>{amounts.taxText}</td><td>{amounts.totalText}</td></>}</tr>; })}</tbody>
      </table></div> : null;
    })}
    {summary.metrics.length > 0 && <><h3>Calculated checks</h3><dl className={styles.metrics}>{summary.metrics.map((metric) => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}</dl></>}
    {summary.warnings.length > 0 && <aside className={styles.preview}><h3>Review notes</h3><ul>{summary.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></aside>}
    <p className="report-note">Record reference: {record.id}. This report records project inputs and checks; it is not an engineering certification.</p>
  </article>;
}
