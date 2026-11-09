"use client";

import { formatCurrencyAmount } from "@/lib/format";
import type { PinnedStudioScenario } from "../../sheet-helpers";

interface Props {
  scenarios: readonly PinnedStudioScenario[];
  onPinCurrent: (label?: string) => void;
  onRestore: (scenario: PinnedStudioScenario) => void;
  onRemove: (id: string) => void;
  canPin: boolean;
  currency: string;
  money: (minor: number) => string;
}

export function ScenarioNotebookPanel({
  scenarios,
  onPinCurrent,
  onRestore,
  onRemove,
  canPin,
  currency,
  money,
}: Props) {
  const moneyMajor = (amount: number) => formatCurrencyAmount(Math.round(amount), currency, "KE", 0);

  return (
    <section id="sheet-panel-f" className="studio-sheet-panel" aria-labelledby="sheet-panel-f-title">
      <header className="studio-sheet-panel-head">
        <span className="studio-sheet-letter" aria-hidden="true">F</span>
        <div className="studio-sheet-panel-title-wrap">
          <h3 id="sheet-panel-f-title">Scenario notebook (compare options)</h3>
          <p className="studio-note">
            Pin a base case, change an assumption (such as battery backup, solar size or tariff), and compare up to four cases side by side.
          </p>
        </div>
      </header>

      <form
        className="studio-sheet-notebook-bar"
        onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const rawLabel = String(data.get("scenarioLabel") ?? "").trim();
          onPinCurrent(rawLabel || undefined);
          event.currentTarget.reset();
        }}
      >
        <label className="studio-inline-field">
          <span>Scenario label</span>
          <input
            name="scenarioLabel"
            maxLength={80}
            placeholder="e.g. Base case with 4h backup"
          />
        </label>
        <button
          type="submit"
          className="studio-button-quiet"
          disabled={!canPin}
        >
          + Pin current design ({scenarios.length}/4)
        </button>
      </form>

      {scenarios.length > 0 ? (
        <div className="studio-sheet-table-wrap">
          <table className="studio-table studio-notebook-table">
            <thead>
              <tr>
                <th scope="col">Scenario</th>
                <th scope="col">Daily use</th>
                <th scope="col">Solar PV</th>
                <th scope="col">Battery</th>
                <th scope="col">Inverter</th>
                <th scope="col">Turnkey cost</th>
                <th scope="col">Year-1 saving</th>
                <th scope="col">Payback</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map(item => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.label}</strong>
                    {item.grade && <small>Grade {item.grade}</small>}
                  </td>
                  <td>
                    {`${item.dailyKwh.toFixed(0)} kWh/d`}
                    <small>{`${item.peakKw.toFixed(1)} kW peak`}</small>
                  </td>
                  <td>
                    {`${item.pvKwp.toFixed(1)} kWp`}
                    <small>{`${item.panelCount} panels`}</small>
                  </td>
                  <td>{item.batteryKwh > 0 ? `${item.batteryKwh.toFixed(1)} kWh` : "None"}</td>
                  <td>{`${item.inverterKw.toFixed(1)} kW`}</td>
                  <td>{moneyMajor(item.totalCostMajor)}</td>
                  <td>{item.savingsYear1Minor !== null ? money(item.savingsYear1Minor) : "n/a"}</td>
                  <td>
                    {item.paybackYears !== null ? `${item.paybackYears.toFixed(1)} yrs` : "Over period"}
                  </td>
                  <td>
                    <div className="studio-notebook-row-actions">
                      <button
                        type="button"
                        className="studio-link"
                        onClick={() => onRestore(item)}
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        className="studio-link"
                        onClick={() => onRemove(item.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="studio-note">
          No scenarios pinned yet. Click <strong>+ Pin current design</strong> above or in the Live result column to start comparing options.
        </p>
      )}
    </section>
  );
}
