"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import type { BuildableSystem } from "@/domain/sizing";
import { createStudioTenderAction } from "@/features/suppliers/studio-tender";
import { bomToRfqLines } from "../bom-rfq";

export interface TenderScenario { id: string; name: string; siteName: string | null }

/** One-click supplier tender from the sized bill of materials. */
export function TenderPanel({
  sizing,
  projectName,
  scenarios,
  canTender,
  defaultScenarioId,
}: {
  sizing: BuildableSystem;
  projectName: string;
  scenarios: TenderScenario[];
  canTender: boolean;
  defaultScenarioId?: string;
}) {
  const [includeServices, setIncludeServices] = useState(false);
  const lines = useMemo(() => bomToRfqLines(sizing, { includeServices }), [sizing, includeServices]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const initialScenarioId = defaultScenarioId && scenarios.some(s => s.id === defaultScenarioId)
    ? defaultScenarioId
    : (scenarios[0]?.id ?? "");
  const [scenarioId, setScenarioId] = useState(initialScenarioId);
  const [title, setTitle] = useState(`${projectName || "Solar system"}: ${sizing.pv.actualKwp.toFixed(1)} kW solar, equipment quote request`);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error?: string; rfqId?: string } | null>(null);
  const selected = lines.filter(line => !excluded.has(line.id));

  if (!canTender) {
    return <p className="studio-note">Supplier quotes are part of Pro, for owners, admins and planners. An owner or admin can request Pro from <Link href="/workspace/subscription">Plan and usage</Link>.</p>;
  }
  if (scenarios.length === 0) {
    return <p className="studio-note">Quote requests are saved to a project. <Link href="/workspace/projects">Create a project</Link>, then come back to send this equipment list to suppliers.</p>;
  }
  if (result?.rfqId) {
    return (
      <div className="studio-stack" role="status">
        <p><strong>Quote request saved with {selected.length} items.</strong></p>
        <p className="studio-note">Next, invite suppliers. We check every quote against the equipment list and rank them for you.</p>
        <Link className="studio-button" href={`/workspace/decisions?section=procurement${scenarioId ? `&scenario=${scenarioId}` : ""}`}>Invite suppliers</Link>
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
        <span>Save to project</span>
        <select value={scenarioId} onChange={event => setScenarioId(event.target.value)} required>
          {scenarios.map(scenario => {
            const distinctSite =
              scenario.siteName &&
              scenario.siteName.trim().toLowerCase() !== scenario.name.trim().toLowerCase()
                ? scenario.siteName
                : null;
            return (
              <option key={scenario.id} value={scenario.id}>
                {scenario.name}{distinctSite ? ` · ${distinctSite}` : ""}
              </option>
            );
          })}
        </select>
      </label>
      <label className="studio-field">
        <span>Name of the request</span>
        <input value={title} onChange={event => setTitle(event.target.value)} minLength={3} maxLength={160} required />
      </label>
      <label className="studio-check">
        <input type="checkbox" checked={includeServices} onChange={event => setIncludeServices(event.target.checked)} />
        <span>Also ask for installation</span>
      </label>
      <fieldset className="studio-fieldset">
        <legend>Items to quote ({selected.length} of {lines.length})</legend>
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
        {pending ? "Saving..." : `Ask suppliers to quote (${selected.length} items)`}
      </button>
      <p className="studio-note">Suppliers see the items and quantities, not our estimated prices.</p>
    </form>
  );
}
