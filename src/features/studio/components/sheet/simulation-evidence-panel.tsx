"use client";

import { useState } from "react";
import { MONTH_NAMES } from "@/domain/solar-resource";
import type { StudioRun } from "../../simulation";
import { SensitivityTornado } from "../sensitivity-tornado";

interface Props {
  run: StudioRun | null;
  money: (minor: number) => string;
  initialTab?: EvidenceTab;
}

type EvidenceTab = "dispatch" | "sensitivity" | "monthly";

export function SimulationEvidencePanel({ run, money, initialTab = "dispatch" }: Props) {
  const [tab, setTab] = useState<EvidenceTab>(initialTab);

  if (!run) {
    return (
      <section id="sheet-panel-g" className="studio-sheet-panel" aria-labelledby="sheet-panel-g-title">
        <header className="studio-sheet-panel-head">
          <span className="studio-sheet-letter" aria-hidden="true">G</span>
          <div className="studio-sheet-panel-title-wrap">
            <h3 id="sheet-panel-g-title">Simulation evidence and risk</h3>
            <p className="studio-note">
              Enter power use in Panel A to see the 24-hour dispatch curve and risk tornado for this site.
            </p>
          </div>
        </header>
      </section>
    );
  }

  const { hours } = run.preview;
  const hourMax = Math.max(1, ...hours.map(h => Math.max(h.solarAcKw, h.loadKw + h.evKw, h.gridImportKw)));
  const { annual, months } = run.annual;
  const monthMax = Math.max(1, ...months.map(m => Math.max(m.solarKwh, m.loadKwh + m.evKwh)));

  return (
    <section id="sheet-panel-g" className="studio-sheet-panel" aria-labelledby="sheet-panel-g-title">
      <header className="studio-sheet-panel-head">
        <span className="studio-sheet-letter" aria-hidden="true">G</span>
        <div className="studio-sheet-panel-title-wrap">
          <h3 id="sheet-panel-g-title">Simulation evidence and risk</h3>
          <p className="studio-note">
            Full 8,760-hour chronological energy balance, battery cycling trajectory, and investment sensitivity.
          </p>
        </div>
        <div className="studio-segmented" role="tablist" aria-label="Evidence views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "dispatch"}
            onClick={() => setTab("dispatch")}
          >
            24h Dispatch
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "sensitivity"}
            onClick={() => setTab("sensitivity")}
          >
            Risk Tornado
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "monthly"}
            onClick={() => setTab("monthly")}
          >
            12-Month Yield
          </button>
        </div>
      </header>

      {tab === "dispatch" && (
        <div className="studio-stack" role="tabpanel">
          <div className="studio-sld-toolbar">
            <p className="studio-note">
              Typical 24-hour dispatch: solar production, facility consumption, grid imports, and battery State of Charge (SOC).
            </p>
          </div>
          <figure className="studio-chart">
            <svg viewBox="0 0 720 230" role="img" aria-label="Typical 24-hour power flow and battery charge">
              <polyline
                className="studio-line-solar"
                points={hours.map(hour => `${30 + hour.hour * 28},${190 - (hour.solarAcKw / hourMax) * 170}`).join(" ")}
              />
              <polyline
                className="studio-line-demand"
                points={hours.map(hour => `${30 + hour.hour * 28},${190 - ((hour.loadKw + hour.evKw) / hourMax) * 170}`).join(" ")}
              />
              <polyline
                className="studio-line-grid"
                points={hours.map(hour => `${30 + hour.hour * 28},${190 - (hour.gridImportKw / hourMax) * 170}`).join(" ")}
              />
              <polyline
                className="studio-line-soc"
                points={hours.map(hour => `${30 + hour.hour * 28},${190 - hour.socFrac * 170}`).join(" ")}
              />
              {[0, 6, 12, 18, 23].map(hour => (
                <text key={hour} x={30 + hour * 28} y={208} textAnchor="middle" className="studio-axis">
                  {String(hour).padStart(2, "0")}:00
                </text>
              ))}
            </svg>
            <figcaption>
              <span className="studio-swatch studio-swatch-solar" /> Solar yield
              <span className="studio-swatch studio-swatch-demand" /> Power used
              <span className="studio-swatch studio-swatch-grid" /> From grid
              <span className="studio-swatch studio-swatch-soc" /> Battery charge (0 to 100%)
            </figcaption>
          </figure>
          <div className="studio-kpis">
            <div className="studio-hud-item">
              <span>Peak solar power</span>
              <strong>{Math.max(...hours.map(h => h.solarAcKw)).toFixed(1)} kW AC</strong>
            </div>
            <div className="studio-hud-item">
              <span>Peak site demand</span>
              <strong>{Math.max(...hours.map(h => h.loadKw + h.evKw)).toFixed(1)} kW</strong>
            </div>
            <div className="studio-hud-item">
              <span>Grid import today</span>
              <strong>{Math.round(hours.reduce((acc, h) => acc + h.gridImportKw, 0))} kWh</strong>
            </div>
            <div className="studio-hud-item">
              <span>Battery minimum SOC</span>
              <strong>{Math.round(Math.min(...hours.map(h => h.socFrac)) * 100)}%</strong>
            </div>
          </div>
        </div>
      )}

      {tab === "sensitivity" && (
        <div className="studio-stack" role="tabpanel">
          <SensitivityTornado result={run.sensitivity} money={money} />
        </div>
      )}

      {tab === "monthly" && (
        <div className="studio-stack" role="tabpanel">
          <div className="studio-sld-toolbar">
            <p className="studio-note">
              Monthly solar generation versus facility demand across the simulated 8,760 hours.
            </p>
          </div>
          <figure className="studio-chart">
            <svg viewBox="0 0 720 230" role="img" aria-label="Monthly generation and load profile">
              {months.map((month, i) => {
                const solar = (month.solarKwh / monthMax) * 170;
                const demand = ((month.loadKwh + month.evKwh) / monthMax) * 170;
                return (
                  <g key={month.month}>
                    <rect x={28 + i * 57} y={190 - solar} width={22} height={solar} rx={2} className="studio-solar-bar" />
                    <rect x={52 + i * 57} y={190 - demand} width={22} height={demand} rx={2} className="studio-demand-bar" />
                    <text x={51 + i * 57} y={208} textAnchor="middle" className="studio-axis">
                      {MONTH_NAMES[i]?.slice(0, 3)}
                    </text>
                  </g>
                );
              })}
            </svg>
            <figcaption>
              <span className="studio-swatch studio-swatch-solar" /> Solar produced
              <span className="studio-swatch studio-swatch-demand" /> Power consumed
            </figcaption>
          </figure>
          <div className="studio-kpis">
            <div className="studio-hud-item">
              <span>Annual solar made</span>
              <strong>{Math.round(annual.solarKwh).toLocaleString("en-KE")} kWh/yr</strong>
            </div>
            <div className="studio-hud-item">
              <span>Specific yield</span>
              <strong>{Math.round(annual.solarKwh / Math.max(run.sizing.pv.actualKwp, 1e-9)).toLocaleString("en-KE")} kWh/kWp</strong>
            </div>
            <div className="studio-hud-item">
              <span>Self-consumption</span>
              <strong>{annual.selfConsumptionFrac !== null ? `${(annual.selfConsumptionFrac * 100).toFixed(1)}%` : "n/a"}</strong>
            </div>
            <div className="studio-hud-item">
              <span>Grid dependence</span>
              <strong>{Math.round(annual.gridImportKwh).toLocaleString("en-KE")} kWh bought</strong>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
