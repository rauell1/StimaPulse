"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import type { BuildableSystem } from "@/domain/sizing";
import { createStudioTenderAction } from "@/features/suppliers/studio-tender";
import { bomToRfqLines } from "../bom-rfq";

export interface TenderScenario { id: string; name: string; siteName: string | null }

/** One-click supplier tender from the sized bill of materials. */
export function TenderPanel({ sizing, projectName, scenarios, canTender }: { sizing: BuildableSystem; projectName: string; scenarios: TenderScenario[]; canTender: boolean }) {
  const [includeServices, setIncludeServices] = useState(false);
  const lines = useMemo(() => bomToRfqLines(sizing, { includeServices }), [sizing, includeServices]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [scenarioId, setScenarioId] = useState(scenarios[0]?.id ?? "");
  const [title, setTitle] = useState(`${projectName || "Studio design"}: ${sizing.pv.actualKwp.toFixed(1)} kWp equipment tender`);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error?: string; rfqId?: string } | null>(null);
  const selected = lines.filter(line => !excluded.has(line.id));

  if (!canTender) {
    return <p className="studio-note">Supplier tenders are part of Pro, for owners, admins and planners. An owner or admin can request Pro from <Link href="/workspace/subscription">Plan and usage</Link>.</p>;
  }
  if (scenarios.length === 0) {
    return <p className="studio-note">Tenders belong to a project option. <Link href="/workspace/projects">Create a project</Link>, then return here to send this bill of materials to suppliers.</p>;
  }
  if (result?.rfqId) {
    return (
      <div className="studio-stack" role="status">
        <p><strong>Draft tender created with {selected.length} lines.</strong></p>
        <p className="studio-note">Invite verified suppliers from the procurement list. Their quotes are checked line by line against these ratings and ranked automatically.</p>
        <Link className="studio-button" href="/workspace/decisions?section=procurement">Invite suppliers</Link>
      </div>
    );
  }

  return (
    <form
      className="studio-stack"
      onSubmit={event => {
        event.preventDefault();
        startTransition(async () => setResult(await createStudioTenderAction({ scenarioId, title, currency: sizing.bom.currency, lines: selected })));
      }}
    >
      <label className="studio-field">
        <span>Project option</span>
        <select value={scenarioId} onChange={event => setScenarioId(event.target.value)} required>
          {scenarios.map(scenario => <option key={scenario.id} value={scenario.id}>{scenario.name}{scenario.siteName ? ` (${scenario.siteName})` : ""}</option>)}
        </select>
      </label>
      <label className="studio-field">
        <span>Tender title</span>
        <input value={title} onChange={event => setTitle(event.target.value)} minLength={3} maxLength={160} required />
      </label>
      <label className="studio-check">
        <input type="checkbox" checked={includeServices} onChange={event => setIncludeServices(event.target.checked)} />
        <span>Include installation and commissioning</span>
      </label>
      <fieldset className="studio-fieldset">
        <legend>Lines to tender ({selected.length} of {lines.length})</legend>
        <ul className="studio-tender-lines">
          {lines.map(line => (
            <li key={line.id}>
              <label className="studio-check">
                <input type="checkbox" checked={!excluded.has(line.id)} onChange={event => setExcluded(current => { const next = new Set(current); if (event.target.checked) next.delete(line.id); else next.add(line.id); return next; })} />
                <span><strong>{line.quantity} {line.unit}</strong> {line.description}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      {result?.error && <p className="studio-error" role="alert">{result.error}</p>}
      <button type="submit" className="studio-button" disabled={pending || selected.length === 0 || !scenarioId}>
        {pending ? "Creating tender..." : `Create supplier tender (${selected.length} lines)`}
      </button>
      <p className="studio-note">Suppliers see quantities and required ratings, never your budget prices.</p>
    </form>
  );
}
