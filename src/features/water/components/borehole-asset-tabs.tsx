/** Passport and pump system tabs of the borehole page. */

import { type BoreholeView, Kv, Section, fmt, fmtDate } from "./borehole-ui";
import { PumpingPlanner } from "./pumping-planner";
import { PumpAssetForm } from "./water-forms";

export function BoreholeOverviewTab({ view }: { view: BoreholeView }) {
  const { borehole, maxHours, safeYield, siteName } = view;
  return (
    <>
      <Section title="Identification" eyebrow="Asset passport">
        <dl className="borehole-dl-grid">
          <Kv label="Asset ID" value={borehole.assetCode} />
          <Kv label="Name" value={borehole.name} />
          <Kv label="Status" value={borehole.status} />
          <Kv label="Site" value={siteName} />
          <Kv label="County / region" value={borehole.countyRegion ?? "-"} />
          <Kv label="Intended use" value={borehole.intendedUse} />
          <Kv label="Commissioning date" value={fmtDate(borehole.commissioningDate)} />
          <Kv label="GPS" value={borehole.latitude != null && borehole.longitude != null ? `${borehole.latitude.toFixed(5)}, ${borehole.longitude.toFixed(5)}` : "-"} />
        </dl>
      </Section>

      <Section title="Borehole construction">
        <dl className="borehole-dl-grid">
          <Kv label="Drilled depth" value={fmt(borehole.drilledDepthM, "m", 1)} />
          <Kv label="Effective depth" value={fmt(borehole.effectiveDepthM, "m", 1)} />
          <Kv label="Borehole diameter" value={fmt(borehole.boreholeDiameterMm, "mm", 0)} />
          <Kv label="Casing diameter" value={fmt(borehole.casingDiameterMm, "mm", 0)} />
          <Kv label="Casing material" value={borehole.casingMaterial ?? "-"} />
          <Kv label="Casing depth" value={fmt(borehole.casingDepthM, "m", 1)} />
          <Kv label="Drilling date" value={fmtDate(borehole.drillingDate)} />
          <Kv label="Drilling contractor" value={borehole.drillingContractor ?? "-"} />
        </dl>
        {borehole.geologicalNotes && (
          <div className="borehole-notes">
            <p className="eyebrow is-tight"><span />Geological notes</p>
            <p>{borehole.geologicalNotes}</p>
          </div>
        )}
      </Section>

      <Section title="Hydrogeological information">
        <dl className="borehole-dl-grid">
          <Kv label="Recommended drilling depth" value={fmt(borehole.recommendedDrillingDepthM, "m", 0)} />
          <Kv label="Pre-drilling expected yield" value={fmt(borehole.expectedYieldM3H, "m³/h")} />
          <Kv label="Post-drilling tested yield" value={fmt(borehole.testedYieldM3H, "m³/h")} />
          <Kv label="Safe design yield" value={fmt(safeYield, "m³/h")} />
          <Kv label="Max pumping hours" value={maxHours != null ? `${maxHours} h/day` : "-"} />
          <Kv label="Groundwater potential" value={borehole.groundwaterPotential ?? "-"} />
        </dl>
        {borehole.aquiferInformation && (
          <div className="borehole-notes">
            <p className="eyebrow is-tight"><span />Aquifer information</p>
            <p>{borehole.aquiferInformation}</p>
          </div>
        )}
      </Section>
    </>
  );
}

export function BoreholePumpTab({ view }: { view: BoreholeView }) {
  const { boreholeId, canWrite, pump } = view;
  return (
    <>
      <Section
        title={pump ? "Installed pump" : "No pump registered"}
        eyebrow="Pump system"
        action={canWrite && (
          <details>
            <summary>{pump ? "Edit pump" : "Add pump"}</summary>
            <PumpAssetForm boreholeId={boreholeId} existing={pump} />
          </details>
        )}
      >
        {pump ? (
          <dl className="borehole-dl-grid">
            <Kv label="Manufacturer" value={pump.manufacturer ?? "-"} />
            <Kv label="Model" value={pump.model ?? "-"} />
            <Kv label="Serial number" value={pump.serialNumber ?? "-"} />
            <Kv label="Type" value={pump.pumpType} />
            <Kv label="Rated flow" value={fmt(pump.ratedFlowM3H, "m³/h")} />
            <Kv label="Rated head" value={fmt(pump.ratedHeadM, "m", 0)} />
            <Kv label="Rated power" value={fmt(pump.ratedPowerKw, "kW")} />
            <Kv label="Motor efficiency" value={pump.motorEfficiency != null ? `${(pump.motorEfficiency * 100).toFixed(0)}%` : "-"} />
            <Kv label="Installation depth" value={fmt(pump.installationDepthM, "m", 0)} />
            <Kv label="Installation date" value={fmtDate(pump.installationDate)} />
          </dl>
        ) : (
          <p className="ws-muted">Register the installed pump to enable energy modelling with real nameplate data.</p>
        )}
      </Section>

      <Section title="Pump energy planning" eyebrow="Engineering planning">
        <PumpingPlanner
          defaultFlow={pump?.ratedFlowM3H ?? undefined}
          defaultMotorEff={pump?.motorEfficiency != null ? pump.motorEfficiency * 100 : undefined}
        />
      </Section>
    </>
  );
}
