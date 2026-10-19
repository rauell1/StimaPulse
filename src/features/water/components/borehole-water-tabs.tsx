/** Water demand and storage tabs of the borehole page. */

import { type BoreholeView, Kv, Section, fmt } from "./borehole-ui";
import { StorageScenarios } from "./storage-scenarios";
import { TankForm, WaterDemandForm } from "./water-forms";

export function BoreholeDemandTab({ view }: { view: BoreholeView }) {
  const { borehole, boreholeId, canWrite, dailySafeProduction, demandCoverageOk, maxHours, safeYield } = view;
  return (
    <Section
      title="Water demand"
      eyebrow="Planning"
      action={canWrite && (
        <details>
          <summary>{borehole.demandM3Day != null ? "Update demand" : "Set demand"}</summary>
          <WaterDemandForm
            boreholeId={boreholeId}
            existing={{
              demandM3Day: borehole.demandM3Day,
              demandCategory: borehole.demandCategory,
              demandNotes: borehole.demandNotes,
            }}
          />
        </details>
      )}
    >
      {borehole.demandM3Day != null ? (
        <>
          <dl className="borehole-dl-grid">
            <Kv label="Demand category" value={borehole.demandCategory ?? "-"} />
            <Kv label="Estimated daily demand" value={`${borehole.demandM3Day.toFixed(1)} m³/day`} />
            <Kv label="Safe design yield" value={fmt(safeYield, "m³/h")} />
            <Kv label="Max pumping hours" value={maxHours != null ? `${maxHours} h/day` : "-"} />
            <Kv label="Daily safe production" value={dailySafeProduction != null ? `${dailySafeProduction.toFixed(1)} m³/day` : "-"} />
            <Kv label="Capacity margin" value={
              dailySafeProduction != null
                ? `${(dailySafeProduction - borehole.demandM3Day).toFixed(1)} m³/day`
                : "-"
            } />
          </dl>
          {borehole.demandNotes && <p className="borehole-notes">{borehole.demandNotes}</p>}
          {demandCoverageOk === false && (
            <div className="water-alert water-alert-warn">
              <strong>Demand may exceed safe abstraction capacity.</strong> The estimated daily demand ({borehole.demandM3Day.toFixed(1)} m³/day) exceeds the daily safe production ({dailySafeProduction?.toFixed(1)} m³/day). Review the design yield, consider demand-side measures, or evaluate additional water sources.
            </div>
          )}
          {demandCoverageOk === true && (
            <div className="water-alert water-alert-ok">
              Estimated demand is within the confirmed safe abstraction capacity. Capacity margin: {(dailySafeProduction! - borehole.demandM3Day).toFixed(1)} m³/day.
            </div>
          )}
        </>
      ) : (
        <p className="ws-muted">
          Set the estimated daily water demand to compare it against the safe borehole abstraction capacity.
          {safeYield == null && " Complete a test pumping record first to establish the safe design yield."}
        </p>
      )}
    </Section>
  );
}

export function BoreholeStorageTab({ view }: { view: BoreholeView }) {
  const { borehole, canWrite, maxHours, pump, safeYield, tanks } = view;
  return (
    <>
      <Section
        title="Water storage tanks"
        eyebrow="Storage assets"
        action={canWrite && (
          <details>
            <summary>Add tank</summary>
            <TankForm siteId={borehole.siteId} />
          </details>
        )}
      >
        {tanks.length === 0 ? (
          <p className="ws-muted">No tanks registered for this site. Add water storage to enable autonomy modelling.</p>
        ) : (
          <div className="water-asset-grid">
            {tanks.map((tank) => (
              <article key={tank.id}>
                <header>
                  <div>
                    <h3>{tank.name}</h3>
                  </div>
                </header>
                <dl>
                  <div><dt>Total capacity</dt><dd>{tank.capacityM3} m³</dd></div>
                  <div><dt>Usable capacity</dt><dd>{(tank.capacityM3 * tank.usableFraction).toFixed(1)} m³</dd></div>
                  <div><dt>Elevation</dt><dd>{tank.elevationM != null ? `${tank.elevationM} m` : "-"}</dd></div>
                  {borehole.demandM3Day && (
                    <div>
                      <dt>Autonomy</dt>
                      <dd>{((tank.capacityM3 * tank.usableFraction) / borehole.demandM3Day * 24).toFixed(1)} h</dd>
                    </div>
                  )}
                </dl>
              </article>
            ))}
          </div>
        )}
      </Section>

      <Section title="Battery vs water-storage comparison" eyebrow="Scenario analysis">
        <p className="ws-muted is-spaced">
          Should you store electricity in batteries and pump later, or pump during daylight and store the resulting water? This analysis compares four strategies using your planning assumptions.
        </p>
        <StorageScenarios
          flowM3H={pump?.ratedFlowM3H ?? safeYield ?? 5}
          tdhM={95}
          hoursPerDay={maxHours ?? 8}
        />
      </Section>
    </>
  );
}
