"use client";

import type { BuildableSystem, SizingCatalog } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { formatCurrencyAmount } from "@/lib/format";
import { batteryBankFit, inverterBatteryPort, stringLayout } from "../../equipment-summary";
import type { AreaCapacity } from "../../geo";
import {
  overrideBatteryLayout,
  overrideInverterUnits,
  overridePanelCount,
  overridePanelsPerString,
  resetBatteryOverrides,
  resetInverterOverrides,
  resetPanelOverrides,
} from "../../sheet-helpers";
import { resetAllEquipmentOverrides, resolveEquipmentOverrideMachine } from "../../state-machines";

interface Props {
  draft: PlanDraft;
  onDraftChange: (patch: Partial<PlanDraft>) => void;
  sizing: BuildableSystem | null;
  sizingError: string | null;
  catalog: SizingCatalog;
  capacity: AreaCapacity | null;
}

export function SystemOverridesPanel({
  draft,
  onDraftChange,
  sizing,
  sizingError,
  catalog,
  capacity,
}: Props) {
  const currency = sizing?.cost.currency ?? catalog.costBook.currency ?? "KES";
  const money = (amount: number) => formatCurrencyAmount(amount, currency, "KE", 0);

  const inverterBrands = Array.from(new Set(catalog.inverters.map(i => i.brand))).filter(Boolean).sort();
  const panelBrands = Array.from(new Set(catalog.panels.map(p => p.brand))).filter(Boolean).sort();
  const batteryBrands = Array.from(new Set(catalog.batteries.map(b => b.brand))).filter(Boolean).sort();

  const overrideMachine = resolveEquipmentOverrideMachine(draft);
  const invOverridden = overrideMachine.inverter.overridden;
  const pvOverridden = overrideMachine.pv.overridden;
  const batOverridden = overrideMachine.battery.overridden;

  const failedChecks = sizing?.equipmentCompatibility?.filter(item => item.status === "fail") ?? [];
  const anyOverridden = overrideMachine.anyOverridden;

  return (
    <section
      id="sheet-panel-c"
      className="studio-sheet-panel"
      aria-labelledby="sheet-panel-c-title"
      data-override-mode={overrideMachine.mode}
    >
      <header className="studio-sheet-panel-head">
        <span className="studio-sheet-letter" aria-hidden="true">C</span>
        <div className="studio-sheet-panel-title-wrap">
          <h3 id="sheet-panel-c-title">System (automatic and override)</h3>
          <p className="studio-note">
            We size the inverter, solar panels and battery automatically. Pick any model or type over any quantity to override it.
          </p>
        </div>
        {anyOverridden && (
          <button
            type="button"
            className="studio-link"
            onClick={() => onDraftChange(resetAllEquipmentOverrides())}
          >
            Reset all to automatic
          </button>
        )}
      </header>

      {sizingError && (
        <p className="studio-error" role="alert">
          {sizingError}
        </p>
      )}

      {failedChecks.length > 0 && (
        <ul className="studio-checks" role="alert">
          {failedChecks.map((item, idx) => (
            <li key={idx} data-status="fail">
              <span className="studio-check-badge">Fix</span>
              <div>
                <small>{item.message}</small>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="studio-sheet-override-list">
        {/* 1. Inverter row */}
        <div className="studio-sheet-override-card" data-overridden={invOverridden || undefined}>
          <div className="studio-sheet-override-top">
            <div>
              <strong>Inverter</strong>
              {sizing && (
                <span className="studio-sheet-override-summary">
                  {sizing.inverter.units} x {sizing.inverter.product.brand} {sizing.inverter.product.model} ({sizing.inverter.acKw} kW AC, {sizing.inverter.product.phase}{inverterBatteryPort(sizing) ? `, ${inverterBatteryPort(sizing)}` : ""})
                </span>
              )}
            </div>
            <div className="studio-sheet-override-actions">
              <span className="studio-sheet-mode-pill" data-mode={invOverridden ? "override" : "auto"}>
                {invOverridden ? "Overridden" : "Automatic"}
              </span>
              {invOverridden ? (
                <button
                  type="button"
                  className="studio-link"
                  onClick={() => onDraftChange(resetInverterOverrides())}
                >
                  Back to automatic
                </button>
              ) : (
                sizing && (
                  <button
                    type="button"
                    className="studio-link"
                    onClick={() =>
                      onDraftChange(overrideInverterUnits(draft, sizing, sizing.inverter.units))
                    }
                  >
                    Override
                  </button>
                )
              )}
            </div>
          </div>

          <div className="studio-field-grid">
            <label className="studio-field">
              <span>Inverter model</span>
              <select
                aria-label="Inverter model"
                value={draft.selectedInverterId ?? ""}
                onChange={event => {
                  const nextId = event.target.value || null;
                  onDraftChange({
                    selectedInverterId: nextId,
                    ...(nextId ? { autoSize: true } : { installedInverterUnits: undefined }),
                  });
                }}
              >
                <option value="">
                  Automatic ({sizing ? `${sizing.inverter.product.brand} ${sizing.inverter.product.model}` : "best fit"})
                </option>
                {inverterBrands.map(brand => (
                  <optgroup key={brand} label={brand}>
                    {catalog.inverters
                      .filter(i => i.brand === brand)
                      .map(i => (
                        <option key={i.id} value={i.id}>
                          {i.brand} {i.model} · {i.ratedAcKw} kW {i.phase} ({i.architecture}) · {money(i.price)}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>

            <label className="studio-field">
              <span>Inverter units</span>
              <input
                type="number"
                aria-label="Inverter units"
                min={1}
                max={100}
                step={1}
                value={draft.installedInverterUnits ?? ""}
                placeholder={sizing ? `${sizing.inverter.units} (automatic)` : "Automatic"}
                onChange={event => {
                  const raw = event.target.value;
                  if (raw === "") {
                    onDraftChange({ installedInverterUnits: undefined });
                    return;
                  }
                  const units = Math.max(1, Math.round(Number(raw)));
                  if (Number.isFinite(units)) {
                    onDraftChange(overrideInverterUnits(draft, sizing, units));
                  }
                }}
              />
            </label>
          </div>
        </div>

        {/* 2. Solar panels row */}
        <div className="studio-sheet-override-card" data-overridden={pvOverridden || undefined}>
          <div className="studio-sheet-override-top">
            <div>
              <strong>Solar panels</strong>
              {sizing && (
                <span className="studio-sheet-override-summary">
                  {sizing.pv.panelCount} x {sizing.pv.panel.brand} {sizing.pv.panel.model} ({sizing.pv.actualKwp.toFixed(1)} kWp, {stringLayout(sizing)})
                  {capacity ? ` · Roof/land limit: ${capacity.maxKwp.toFixed(1)} kWp` : ""}
                </span>
              )}
            </div>
            <div className="studio-sheet-override-actions">
              <span className="studio-sheet-mode-pill" data-mode={pvOverridden ? "override" : "auto"}>
                {pvOverridden ? "Overridden" : "Automatic"}
              </span>
              {pvOverridden ? (
                <button
                  type="button"
                  className="studio-link"
                  onClick={() => onDraftChange(resetPanelOverrides())}
                >
                  Back to automatic
                </button>
              ) : (
                sizing && (
                  <button
                    type="button"
                    className="studio-link"
                    onClick={() =>
                      onDraftChange(overridePanelCount(draft, sizing, sizing.pv.panelCount))
                    }
                  >
                    Override
                  </button>
                )
              )}
            </div>
          </div>

          <div className="studio-field-grid">
            <label className="studio-field">
              <span>Solar panel model</span>
              <select
                aria-label="Solar panel model"
                value={draft.selectedPanelId ?? ""}
                onChange={event => {
                  const nextId = event.target.value || null;
                  onDraftChange({
                    selectedPanelId: nextId,
                    ...(nextId
                      ? { autoSize: true }
                      : { installedPanelCount: undefined, installedPanelsPerString: undefined }),
                  });
                }}
              >
                <option value="">
                  Automatic ({sizing ? `${sizing.pv.panel.brand} ${sizing.pv.panel.model} ${sizing.pv.panel.watts} W` : "best fit"})
                </option>
                {panelBrands.map(brand => (
                  <optgroup key={brand} label={brand}>
                    {catalog.panels
                      .filter(p => p.brand === brand)
                      .map(p => (
                        <option key={p.id} value={p.id}>
                          {p.brand} {p.model} · {p.watts} W · {money(p.price)}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>

            <label className="studio-field">
              <span>Panel count</span>
              <input
                type="number"
                aria-label="Panel count"
                min={1}
                max={100_000}
                step={1}
                value={draft.installedPanelCount ?? ""}
                placeholder={sizing ? `${sizing.pv.panelCount} (automatic)` : "Automatic"}
                onChange={event => {
                  const raw = event.target.value;
                  if (raw === "") {
                    onDraftChange({ installedPanelCount: undefined });
                    return;
                  }
                  const count = Math.max(1, Math.round(Number(raw)));
                  if (Number.isFinite(count)) {
                    onDraftChange(overridePanelCount(draft, sizing, count));
                  }
                }}
              />
            </label>

            <label className="studio-field">
              <span>Panels per string</span>
              <input
                type="number"
                aria-label="Panels per string"
                min={1}
                max={100}
                step={1}
                value={draft.installedPanelsPerString ?? ""}
                placeholder={sizing ? `${sizing.pv.panelsPerString} (automatic)` : "Automatic"}
                onChange={event => {
                  const raw = event.target.value;
                  if (raw === "") {
                    onDraftChange({ installedPanelsPerString: undefined });
                    return;
                  }
                  const pps = Math.max(1, Math.round(Number(raw)));
                  if (Number.isFinite(pps)) {
                    onDraftChange(overridePanelsPerString(draft, sizing, pps));
                  }
                }}
              />
            </label>
          </div>
        </div>

        {/* 3. Battery row */}
        {(() => {
          const hasBattery = Boolean(sizing?.battery.product && sizing.battery.usableKwh > 0);
          return (
            <div className="studio-sheet-override-card" data-overridden={batOverridden || undefined}>
              <div className="studio-sheet-override-top">
                <div>
                  <strong>Battery storage</strong>
                  {sizing && (
                    <span className="studio-sheet-override-summary">
                      {hasBattery
                        ? `${sizing.battery.modules} x ${sizing.battery.product?.brand} ${sizing.battery.product?.model} (${sizing.battery.nameplateKwh.toFixed(1)} kWh nameplate, ${sizing.battery.usableKwh.toFixed(1)} kWh usable, ${sizing.battery.banks} bank${sizing.battery.banks === 1 ? "" : "s"} x ${sizing.battery.modulesPerBank} modules)`
                        : "No battery storage (pure grid-tied without storage)"}
                    </span>
                  )}
                  {sizing && hasBattery && batteryBankFit(sizing) && (
                    <span className="studio-sheet-override-fit" data-ok={batteryBankFit(sizing)!.ok}>
                      {batteryBankFit(sizing)!.text}
                    </span>
                  )}
                </div>
                <div className="studio-sheet-override-actions">
                  <span className="studio-sheet-mode-pill" data-mode={hasBattery ? (batOverridden ? "override" : "auto") : "none"}>
                    {hasBattery ? (batOverridden ? "Overridden" : "Automatic") : "No battery"}
                  </span>
                  {hasBattery ? (
                    batOverridden ? (
                      <button
                        type="button"
                        className="studio-link"
                        onClick={() => onDraftChange(resetBatteryOverrides())}
                      >
                        Back to automatic
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="studio-link"
                        onClick={() =>
                          onDraftChange({
                            architecture: "grid-tied",
                            backupHours: 0,
                            selectedBatteryId: null,
                            installedBatteryBanks: undefined,
                            installedBatteryModulesPerBank: undefined,
                          })
                        }
                      >
                        Remove battery
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      className="studio-link"
                      onClick={() =>
                        onDraftChange({
                          architecture: "hybrid",
                          backupHours: draft.backupHours > 0 ? draft.backupHours : 4,
                          essentialLoadKw: draft.essentialLoadKw > 0 ? draft.essentialLoadKw : Math.max(1, Math.round((draft.peakLoadKw || 5) * 0.5 * 10) / 10),
                          autoSize: true,
                        })
                      }
                    >
                      + Add battery storage
                    </button>
                  )}
                </div>
              </div>

              <div className="studio-field-grid">
                <label className="studio-field">
                  <span>Backup autonomy (hours)</span>
                  <input
                    type="number"
                    aria-label="Backup autonomy hours"
                    min={0}
                    max={72}
                    step={0.5}
                    value={draft.backupHours}
                    onChange={event => {
                      const raw = Number(event.target.value);
                      if (Number.isFinite(raw) && raw >= 0) {
                        onDraftChange({
                          backupHours: Math.min(72, raw),
                          ...(raw > 0 && draft.architecture === "grid-tied" ? { architecture: "hybrid" } : {}),
                          ...(raw === 0 && !draft.selectedBatteryId ? { architecture: "grid-tied" } : {}),
                        });
                      }
                    }}
                  />
                </label>

                <label className="studio-field">
                  <span>Battery model</span>
                  <select
                    aria-label="Battery model"
                    value={draft.selectedBatteryId ?? ""}
                    onChange={event => {
                      const nextId = event.target.value || null;
                      if (nextId) {
                        onDraftChange({
                          selectedBatteryId: nextId,
                          architecture: draft.architecture === "grid-tied" ? "hybrid" : draft.architecture,
                          backupHours: draft.backupHours > 0 ? draft.backupHours : 4,
                          essentialLoadKw: draft.essentialLoadKw > 0 ? draft.essentialLoadKw : Math.max(1, Math.round((draft.peakLoadKw || 5) * 0.5 * 10) / 10),
                          autoSize: true,
                        });
                      } else {
                        onDraftChange({
                          selectedBatteryId: null,
                          installedBatteryBanks: undefined,
                          installedBatteryModulesPerBank: undefined,
                        });
                      }
                    }}
                  >
                    <option value="">
                      Automatic ({hasBattery ? `${sizing?.battery.product?.brand} ${sizing?.battery.product?.model}` : "none / automatic"})
                    </option>
                    {batteryBrands.map(brand => (
                      <optgroup key={brand} label={brand}>
                        {catalog.batteries
                          .filter(b => b.brand === brand)
                          .map(b => (
                            <option key={b.id} value={b.id}>
                              {b.brand} {b.model} · {b.moduleKwh} kWh ({b.batteryClass}) · {money(b.price)}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                </label>

                <label className="studio-field">
                  <span>Battery banks</span>
                  <input
                    type="number"
                    aria-label="Battery banks"
                    min={1}
                    max={100}
                    step={1}
                    value={draft.installedBatteryBanks ?? ""}
                    placeholder={hasBattery ? `${sizing?.battery.banks} (automatic)` : "Automatic"}
                    onChange={event => {
                      const raw = event.target.value;
                      if (raw === "") {
                        onDraftChange(overrideBatteryLayout(draft, sizing, { banks: undefined }, false));
                        return;
                      }
                      const banks = Math.max(1, Math.round(Number(raw)));
                      if (Number.isFinite(banks)) {
                        onDraftChange(overrideBatteryLayout(draft, sizing, { banks }, true));
                      }
                    }}
                  />
                </label>

                <label className="studio-field">
                  <span>Modules per bank</span>
                  <input
                    type="number"
                    aria-label="Modules per bank"
                    min={1}
                    max={100}
                    step={1}
                    value={draft.installedBatteryModulesPerBank ?? ""}
                    placeholder={hasBattery ? `${sizing?.battery.modulesPerBank} (automatic)` : "Automatic"}
                    onChange={event => {
                      const raw = event.target.value;
                      if (raw === "") {
                        onDraftChange(overrideBatteryLayout(draft, sizing, { modulesPerBank: undefined }, false));
                        return;
                      }
                      const modulesPerBank = Math.max(1, Math.round(Number(raw)));
                      if (Number.isFinite(modulesPerBank)) {
                        onDraftChange(overrideBatteryLayout(draft, sizing, { modulesPerBank }, true));
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          );
        })()}
      </div>

      <details className="studio-details">
        <summary>Engineering settings and one-way cable lengths</summary>
        <div className="studio-stack studio-details-body">
          <div className="studio-field-grid">
            <label className="studio-field">
              <span>System type</span>
              <select
                value={draft.architecture}
                onChange={event => {
                  const arch = event.target.value as PlanDraft["architecture"];
                  onDraftChange({
                    architecture: arch,
                    ...(arch === "grid-tied" ? { gridAvailable: true } : {}),
                    ...(arch === "off-grid" ? { gridAvailable: false } : {}),
                  });
                }}
              >
                <option value="auto">Choose for me</option>
                <option value="hybrid">Hybrid (grid and battery)</option>
                <option value="grid-tied">Grid-tied (no battery)</option>
                <option value="off-grid">Off-grid (standalone)</option>
              </select>
            </label>
            <label className="studio-field">
              <span>Supply phase</span>
              <select
                value={draft.phase}
                onChange={event => onDraftChange({ phase: event.target.value as PlanDraft["phase"] })}
              >
                <option value="auto">Choose for me</option>
                <option value="1P">Single phase</option>
                <option value="3P">Three phase</option>
              </select>
            </label>
            <label className="studio-field">
              <span>Panels compared with inverter (DC/AC ratio)</span>
              <input
                type="number"
                min={0.8}
                max={2}
                step={0.05}
                value={draft.dcAcRatio}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ dcAcRatio: Math.min(2, Math.max(0.8, next)) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Battery depth of discharge (%)</span>
              <input
                type="number"
                min={50}
                max={100}
                step={1}
                value={draft.batteryDodPct}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ batteryDodPct: Math.min(100, Math.max(50, next)) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Lowest site ambient temperature (°C)</span>
              <input
                type="number"
                min={-20}
                max={40}
                step={1}
                value={draft.minimumAmbientC ?? 15}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ minimumAmbientC: Math.min(40, Math.max(-20, Math.round(next))) });
                }}
              />
            </label>
            <label className="studio-field">
              <span>Cable installation method</span>
              <select
                value={draft.installationMethod ?? "free-air"}
                onChange={event => onDraftChange({ installationMethod: event.target.value as PlanDraft["installationMethod"] })}
              >
                <option value="free-air">Free air (trays, brackets)</option>
                <option value="conduit">Enclosed in conduit / trunking</option>
                <option value="bundled">Bundled with other circuits</option>
              </select>
            </label>
            <label className="studio-field">
              <span>Ambient temperature around cables (°C)</span>
              <input
                type="number"
                min={-20}
                max={70}
                step={1}
                value={draft.cableAmbientC ?? 30}
                onChange={event => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onDraftChange({ cableAmbientC: Math.min(70, Math.max(-20, Math.round(next))) });
                }}
              />
            </label>
          </div>
          <fieldset className="studio-fieldset">
            <legend>Cable lengths, one way (metres)</legend>
            <div className="studio-field-grid">
              <label className="studio-field">
                <span>Panels to combiner</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={draft.pvStringRunM}
                  onChange={event => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next)) onDraftChange({ pvStringRunM: Math.min(500, Math.max(1, next)) });
                  }}
                />
              </label>
              <label className="studio-field">
                <span>Combiner to inverter</span>
                <input
                  type="number"
                  min={1}
                  max={300}
                  step={1}
                  value={draft.dcMainRunM}
                  onChange={event => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next)) onDraftChange({ dcMainRunM: Math.min(300, Math.max(1, next)) });
                  }}
                />
              </label>
              <label className="studio-field">
                <span>Inverter to main board</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={draft.acRunM}
                  onChange={event => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next)) onDraftChange({ acRunM: Math.min(500, Math.max(1, next)) });
                  }}
                />
              </label>
              <label className="studio-field">
                <span>Battery to inverter</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  step={0.5}
                  value={draft.batteryRunM}
                  onChange={event => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next)) onDraftChange({ batteryRunM: Math.min(50, Math.max(1, next)) });
                  }}
                />
              </label>
            </div>
          </fieldset>
        </div>
      </details>
    </section>
  );
}
