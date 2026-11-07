"use client";

import { useActionState, useState, type ReactNode } from "react";
import { createSiteAction } from "@/features/workspace/actions";
import { SUPPORTED_MARKETS, type ActionState } from "@/features/workspace/schemas";
import { AVAILABLE_SYSTEMS, SYSTEMS, type SystemId } from "@/features/workspace/systems";

export interface CustomerOption {
  id: string;
  name: string;
}

/** "" is no customer, "new" is a customer typed in below, anything else is an id. */
export type CustomerChoice = string;

// ── Step 1: Site identity ─────────────────────────────────────────────────────

function CustomerField({
  customers,
  fixedCustomer,
  choice,
  setChoice,
  newCustomerName,
  setNewCustomerName,
}: {
  customers: readonly CustomerOption[];
  fixedCustomer?: CustomerOption;
  choice: CustomerChoice;
  setChoice: (v: CustomerChoice) => void;
  newCustomerName: string;
  setNewCustomerName: (v: string) => void;
}) {
  if (fixedCustomer) {
    return <p className="new-project-for">For <strong>{fixedCustomer.name}</strong></p>;
  }
  return (
    <>
      <label>
        Customer
        <select value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">No customer (your own project)</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>{customer.name}</option>
          ))}
          <option value="new">+ Add a new customer</option>
        </select>
      </label>
      {choice === "new" && (
        <label>
          New customer name
          <input
            value={newCustomerName}
            onChange={(e) => setNewCustomerName(e.target.value)}
            required
            maxLength={200}
            placeholder="e.g. Acme Dairies Ltd"
          />
        </label>
      )}
    </>
  );
}

function StepIdentity({
  name,
  setName,
  countryCode,
  setCountryCode,
  customerReady,
  customerField,
  onNext,
}: {
  name: string;
  setName: (v: string) => void;
  countryCode: string;
  setCountryCode: (v: string) => void;
  customerReady: boolean;
  customerField: ReactNode;
  onNext: () => void;
}) {
  const market = SUPPORTED_MARKETS.find((m) => m.countryCode === countryCode);
  return (
    <div className="wizard-step">
      <div className="wizard-step-header">
        <span className="wizard-step-num">1 of 2</span>
        <h2>Name your project</h2>
        <p className="ws-muted">Use the facility or location name your team will recognize.</p>
      </div>
      <div className="wizard-fields">
        {customerField}
        <label>
          Project name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={200}
            placeholder="e.g. Nairobi HQ, Machakos Farm, Kisumu Hospital"
            autoFocus
          />
        </label>
        <label>
          Country
          <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
            {SUPPORTED_MARKETS.map((m) => {
              const suffix = m.tier === "beta" ? " (Beta)" : m.tier === "unlocked" ? " (Unlocked)" : "";
              return (
                <option key={m.countryCode} value={m.countryCode}>
                  {m.label}{suffix}
                </option>
              );
            })}
          </select>
          {market && market.tier !== "verified" && (
            <p className="market-tier-note" role="note">
              <strong>
                {market.tier === "beta" ? "Beta Market:" : "Unlocked Market:"}
              </strong>
              <span>
                {market.tier === "beta"
                  ? "Tariff values are awaiting independent review. Confirm the defaults before relying on financial results."
                  : "Enter and verify your organization’s tariffs and constraints before relying on financial results."}
              </span>
            </p>
          )}
        </label>
        <input type="hidden" name="timezone" value={market?.timezone ?? ""} />
      </div>
      <button
        type="button"
        className="primary-button"
        onClick={onNext}
        disabled={!name.trim() || !customerReady}
      >
        Continue →
      </button>
    </div>
  );
}

// ── Step 2: Pathway and system selection ────────────────────────────────────────

export type ProjectPathway = "studio" | "plan" | "quick-sizing";

const PATHWAYS = [
  {
    id: "studio" as const,
    label: "Design studio",
    tag: "Step 1 · Recommended",
    icon: "🗺️",
    description: "Draw roof polygons on satellite maps, shape the 24h load curve, and get instant quotes and wiring diagrams.",
  },
  {
    id: "plan" as const,
    label: "Full assessment",
    tag: "Step 2 · Bankable",
    icon: "📊",
    description: "Detailed 8,760-hour simulation against gazetted KPLC tariffs, generator curves, and financing terms.",
  },
  {
    id: "quick-sizing" as const,
    label: "Quick quote",
    tag: "1-Min Ballpark",
    icon: "⚡",
    description: "Instant estimate of CapEx, equipment, and payback directly from monthly electricity bills.",
  },
] as const;

function PathwayCard({
  pathway,
  selected,
  onSelect,
}: {
  pathway: (typeof PATHWAYS)[number];
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`pathway-card${selected ? " pathway-card-selected" : ""}`}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <div className="pathway-card-top">
        <span className="pathway-card-icon" aria-hidden="true">{pathway.icon}</span>
        <span className={`pathway-card-check${selected ? " visible" : ""}`} aria-hidden="true">✓</span>
      </div>
      <div className="pathway-card-body">
        <div className="pathway-card-title-row">
          <strong>{pathway.label}</strong>
          {pathway.tag && <span className="pathway-card-badge">{pathway.tag}</span>}
        </div>
        <p>{pathway.description}</p>
      </div>
    </button>
  );
}

function SystemCard({
  system,
  selected,
  onToggle,
}: {
  system: (typeof SYSTEMS)[number];
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`system-card${selected ? " system-card-selected" : ""}`}
      onClick={onToggle}
      aria-pressed={selected}
    >
      <div className="system-card-top">
        <span className="system-card-icon" aria-hidden="true">{system.icon}</span>
        <span className={`system-card-check${selected ? " visible" : ""}`} aria-hidden="true">✓</span>
      </div>
      <div className="system-card-body">
        <strong>{system.label}</strong>
        {system.recommended && <span className="system-card-badge">Common</span>}
        <p>{system.description}</p>
      </div>
    </button>
  );
}

function StepSystems({
  pathway,
  onSelectPathway,
  selected,
  onToggle,
  onBack,
  pending,
  error,
}: {
  pathway: ProjectPathway;
  onSelectPathway: (pathway: ProjectPathway) => void;
  selected: Set<SystemId>;
  onToggle: (id: SystemId) => void;
  onBack: () => void;
  pending: boolean;
  error?: string;
}) {
  return (
    <div className="wizard-step">
      <div className="wizard-step-header">
        <span className="wizard-step-num">2 of 2</span>
        <h2>How would you like to design?</h2>
        <p className="ws-muted">Select where to start. You can switch between tools anytime.</p>
      </div>

      <div className="pathway-card-grid">
        {PATHWAYS.map((p) => (
          <PathwayCard
            key={p.id}
            pathway={p}
            selected={pathway === p.id}
            onSelect={() => onSelectPathway(p.id)}
          />
        ))}
      </div>

      <div className="wizard-systems-section">
        <details className="wizard-systems-details">
          <summary className="wizard-systems-summary">
            Customize included systems ({selected.size} active)
          </summary>
          <div className="system-card-grid wizard-systems-grid">
            {AVAILABLE_SYSTEMS.map((system) => (
              <SystemCard
                key={system.id}
                system={system}
                selected={selected.has(system.id)}
                onToggle={() => onToggle(system.id)}
              />
            ))}
          </div>
        </details>
      </div>

      {selected.size === 0 && (
        <p className="wizard-hint">Select at least one system to continue.</p>
      )}

      {error && <p className="auth-error" role="alert">{error}</p>}

      <div className="wizard-actions">
        <button type="button" className="text-link" onClick={onBack}>← Back</button>
        <button
          type="submit"
          className="primary-button"
          disabled={pending || selected.size === 0}
          aria-busy={pending}
        >
          {pending ? "Creating project..." : "Create project"}
        </button>
      </div>
    </div>
  );
}

// ── Root wizard component ──────────────────────────────────────────────────────

export function NewSiteForm({
  customers = [],
  customersEnabled = true,
  fixedCustomer,
}: {
  customers?: readonly CustomerOption[];
  /** False until the customers feature is available on this database. */
  customersEnabled?: boolean;
  /** Set when the project is created from a customer's page. */
  fixedCustomer?: CustomerOption;
} = {}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createSiteAction, {});
  const [customerChoice, setCustomerChoice] = useState<CustomerChoice>(fixedCustomer?.id ?? "");
  const [newCustomerName, setNewCustomerName] = useState("");

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [countryCode, setCountryCode] = useState("KE");
  const [pathway, setPathway] = useState<ProjectPathway>("studio");
  const [selected, setSelected] = useState<Set<SystemId>>(new Set(["solarEnabled", "gridEnabled"]));

  const market = SUPPORTED_MARKETS.find((m) => m.countryCode === countryCode);

  function handleSelectPathway(p: ProjectPathway) {
    setPathway(p);
    if (p === "studio" || p === "quick-sizing") {
      setSelected((prev) => new Set([...prev, "solarEnabled", "gridEnabled"]));
    }
  }

  function toggle(id: SystemId) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return (
    <form action={formAction} className="wizard-form">
      {/* Hidden fields always included so formData has all values */}
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="countryCode" value={countryCode} />
      <input type="hidden" name="timezone" value={market?.timezone ?? ""} />
      <input type="hidden" name="customerId" value={customerChoice} />
      <input type="hidden" name="newCustomerName" value={customerChoice === "new" ? newCustomerName : ""} />
      <input type="hidden" name="pathway" value={pathway} />
      {AVAILABLE_SYSTEMS.map((system) => (
        <input
          key={system.id}
          type="hidden"
          name={system.id}
          value={selected.has(system.id) ? "on" : ""}
        />
      ))}

      {step === 1 ? (
        <StepIdentity
          name={name}
          setName={setName}
          countryCode={countryCode}
          setCountryCode={setCountryCode}
          customerReady={customerChoice !== "new" || Boolean(newCustomerName.trim())}
          customerField={customersEnabled && (
            <CustomerField
              customers={customers}
              fixedCustomer={fixedCustomer}
              choice={customerChoice}
              setChoice={setCustomerChoice}
              newCustomerName={newCustomerName}
              setNewCustomerName={setNewCustomerName}
            />
          )}
          onNext={() => setStep(2)}
        />
      ) : (
        <StepSystems
          pathway={pathway}
          onSelectPathway={handleSelectPathway}
          selected={selected}
          onToggle={toggle}
          onBack={() => setStep(1)}
          pending={pending}
          error={state.error}
        />
      )}
    </form>
  );
}
