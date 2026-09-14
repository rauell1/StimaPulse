"use client";

import { useActionState, useMemo, useState } from "react";
import { WATER_RECORD_TEMPLATES, type Field, waterTemplate } from "../workflow-catalog";
import { parseWaterRecord, summarizeWaterRecord } from "../workflow-engine";
import { saveWaterWorkflowRecord } from "../workflow-actions";
import styles from "./workflow.module.css";

type Values = Record<string, string>;
type Tables = Record<string, Values[]>;

function Input({ field, value, change }: { field: Field; value: string; change: (value: string) => void }) {
  const shared = { value, required: field.required, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => change(event.target.value) };
  return <label className={styles.field}>{field.label}
    {field.type === "select" ? <select {...shared}><option value="">Select</option>{field.options?.map((option) => <option key={option} value={option}>{option.replace(/-/g, " ")}</option>)}</select>
      : field.type === "notes" ? <textarea {...shared} rows={3} maxLength={4000} />
        : <input {...shared} type={field.type ?? "text"} min={field.min} max={field.max} step={field.type === "number" ? "any" : undefined} maxLength={field.type === "url" ? 2000 : 300} />}
  </label>;
}

function RecordForm({ boreholeId, requestId, kind }: { boreholeId: string; requestId: string; kind: string }) {
  const template = waterTemplate(kind)!;
  const [values, setValues] = useState<Values>({});
  const [tables, setTables] = useState<Tables>(() => Object.fromEntries((template.tables ?? []).map((table) => [table.key, Array.from({ length: table.minRows ?? 0 }, () => ({}))])));
  const [state, action, pending] = useActionState(saveWaterWorkflowRecord, {});
  const payload = useMemo(() => ({ ...values, ...tables }), [values, tables]);
  const preview = useMemo(() => {
    try { return { summary: summarizeWaterRecord(kind, parseWaterRecord(kind, payload)), error: undefined }; }
    catch (error) { return { summary: undefined, error: error instanceof Error ? error.message : "Complete the required inputs." }; }
  }, [kind, payload]);
  if (state.success) return <div role="status"><p>{state.success}</p><a href={`?tab=records`}>Create another record</a></div>;
  return <form action={action} className={styles.form}>
    <p>{template.description}</p>
    <input type="hidden" name="id" value={requestId} />
    <input type="hidden" name="boreholeId" value={boreholeId} />
    <input type="hidden" name="kind" value={kind} />
    <input type="hidden" name="data" value={JSON.stringify(payload)} />
    <div className={styles.grid}>
      <label className={styles.field}>Record title<input name="title" required maxLength={200} /></label>
      <label className={styles.field}>Record date<input name="recordDate" type="date" required /></label>
      {template.fields.map((field) => <Input key={field.key} field={field} value={values[field.key] ?? ""} change={(value) => setValues((previous) => ({ ...previous, [field.key]: value }))} />)}
    </div>
    {(template.tables ?? []).map((table) => <fieldset key={table.key} className={styles.rows}>
      <legend>{table.label}</legend>
      {(tables[table.key] ?? []).map((row, index) => <fieldset key={index} className={styles.row}>
        <legend>Row {index + 1}</legend>
        <div className={styles.grid}>{table.fields.map((field) => <Input key={field.key} field={field} value={row[field.key] ?? ""} change={(value) => setTables((previous) => ({ ...previous, [table.key]: previous[table.key].map((item, i) => i === index ? { ...item, [field.key]: value } : item) }))} />)}</div>
        <button type="button" className={styles.smallButton} disabled={pending} onClick={() => setTables((previous) => ({ ...previous, [table.key]: previous[table.key].filter((_, i) => i !== index) }))}>Remove row {index + 1}</button>
      </fieldset>)}
      <button type="button" className={styles.smallButton} disabled={pending || tables[table.key].length >= 100} onClick={() => setTables((previous) => ({ ...previous, [table.key]: [...previous[table.key], {}] }))}>Add row</button>
    </fieldset>)}
    {preview.summary ? <aside className={styles.preview} aria-label="Calculated checks">
      <h3>Calculated checks</h3><dl className={styles.metrics}>{preview.summary.metrics.map((metric) => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}</dl>
      {preview.summary.warnings.length > 0 && <ul>{preview.summary.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
    </aside> : <p className="report-note">Complete the required inputs to calculate checks. {preview.error}</p>}
    {state.error && <p role="alert" className="auth-error">{state.error}</p>}
    <button className="primary-button" disabled={pending}>{pending ? "Saving…" : "Save record"}</button>
    <p className="report-note">Saved records retain the entered evidence and calculated checks. Add another record for corrections; earlier records remain in the history.</p>
  </form>;
}

export function WaterWorkflowForm({ boreholeId, requestId }: { boreholeId: string; requestId: string }) {
  const [kind, setKind] = useState(WATER_RECORD_TEMPLATES[0].key);
  return <div><label className={styles.field}>Record type<select value={kind} onChange={(event) => setKind(event.target.value)}>
    {["Field reports", "Equipment", "Commercial", "Service"].map((group) => <optgroup label={group} key={group}>{WATER_RECORD_TEMPLATES.filter((template) => template.group === group).map((template) => <option key={template.key} value={template.key}>{template.label}</option>)}</optgroup>)}
  </select></label><RecordForm key={kind} kind={kind} boreholeId={boreholeId} requestId={requestId} /></div>;
}
