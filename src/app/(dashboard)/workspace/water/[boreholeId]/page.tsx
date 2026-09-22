import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { getBoreholeDetail } from "@/features/water/queries";
import {
  DocumentForm,
  EventForm,
  ManualReadingForm,
  PumpAssetForm,
  TankForm,
  TestPumpingForm,
  WaterDemandForm,
} from "@/features/water/components/water-forms";
import { PumpingPlanner } from "@/features/water/components/pumping-planner";
import { StorageScenarios } from "@/features/water/components/storage-scenarios";
import { WaterWorkflowPanel } from "@/features/water/components/workflow-panel";

export const dynamic = "force-dynamic";

type Params = Promise<{ boreholeId: string }>;
type SearchParams = Promise<{ tab?: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  await params;
  return { title: "Borehole" };
}

const TABS = [
  { key: "records", label: "Engineering records" },
  { key: "overview", label: "Overview" },
  { key: "pump", label: "Pump system" },
  { key: "demand", label: "Water demand" },
  { key: "storage", label: "Storage & scenarios" },
  { key: "tests", label: "Test pumping" },
  { key: "monitoring", label: "Monitoring" },
  { key: "timeline", label: "Timeline" },
  { key: "documents", label: "Documents" },
] as const;

type Tab = (typeof TABS)[number]["key"];

function fmt(value: number | null | undefined, unit: string, decimals = 2) {
  return value == null ? "-" : `${value.toFixed(decimals)} ${unit}`;
}

function fmtDate(value: string | null | undefined) {
  return value ?? "-";
}

function Kv({ label, value }: { label: string; value: string }) {
  return (
    <div className="borehole-kv">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Section({ title, eyebrow, children, action }: {
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="ws-card">
      <div className="water-section-head">
        <div>
          {eyebrow && <p className="eyebrow"><span />{eyebrow}</p>}
          <h2>{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default async function BoreholePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { boreholeId } = await params;
  const { tab: rawTab } = await searchParams;
  const tab: Tab = (TABS.map((t) => t.key).includes(rawTab as Tab) ? rawTab : "overview") as Tab;

  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!organization) redirect("/auth/sign-in");

  const result = await safeQuery("borehole detail", () => getBoreholeDetail(organization.id, boreholeId));
  if (!result.ok) return <main><DegradedNotice /></main>;
  if (!result.data) notFound();

  const { borehole, siteName, tests, pump, tanks, events, documents, readings } = result.data;
  const canWrite = organization.role !== "viewer";

  const base = `/workspace/water/${boreholeId}`;
  const tabUrl = (key: string) => `${base}?tab=${key}`;

  const latestTest = tests[0] ?? null;
  const safeYield = borehole.safeDesignYieldM3H ?? latestTest?.safeDesignYieldM3H ?? null;
  const maxHours = borehole.maxPumpingHoursDay ?? latestTest?.maxPumpingHoursDay ?? null;
  const dailySafeProduction = safeYield && maxHours ? safeYield * maxHours : null;
  const demandCoverageOk = dailySafeProduction && borehole.demandM3Day
    ? borehole.demandM3Day <= dailySafeProduction
    : null;

  return (
    <main>
      <header className="ws-header water-header">
        <div>
          <p className="eyebrow">
            <Link href="/workspace/water">← Water & Pumping</Link>
            <span style={{ margin: "0 6px" }}>·</span>
            {siteName}
          </p>
          <h1>{borehole.name}</h1>
          <p className="ws-muted">{borehole.assetCode}{borehole.countyRegion ? ` · ${borehole.countyRegion}` : ""}</p>
        </div>
        <span className={`ws-badge ws-badge-${borehole.status}`}>{borehole.status}</span>
      </header>

      {/* Quick KPI strip */}
      <div className="borehole-kpi-strip">
        <div className="borehole-kpi">
          <span>Drilled depth</span>
          <strong>{fmt(borehole.drilledDepthM, "m", 0)}</strong>
        </div>
        <div className="borehole-kpi">
          <span>Tested yield</span>
          <strong>{fmt(borehole.testedYieldM3H, "m³/h")}</strong>
        </div>
        <div className="borehole-kpi">
          <span>Safe design yield</span>
          <strong>{fmt(safeYield, "m³/h")}</strong>
        </div>
        <div className="borehole-kpi">
          <span>Daily safe production</span>
          <strong>{dailySafeProduction != null ? `${dailySafeProduction.toFixed(1)} m³/day` : "-"}</strong>
        </div>
        <div className="borehole-kpi">
          <span>Daily demand</span>
          <strong>{fmt(borehole.demandM3Day, "m³/day", 1)}</strong>
        </div>
        <div className={`borehole-kpi${demandCoverageOk === false ? " borehole-kpi-warn" : demandCoverageOk === true ? " borehole-kpi-ok" : ""}`}>
          <span>Capacity margin</span>
          <strong>
            {dailySafeProduction != null && borehole.demandM3Day != null
              ? `${(dailySafeProduction - borehole.demandM3Day).toFixed(1)} m³/day`
              : "-"}
          </strong>
        </div>
      </div>

      {/* Tab navigation */}
      <nav className="borehole-tabs" aria-label="Borehole sections">
        {TABS.map(({ key, label }) => (
          <Link key={key} href={tabUrl(key)} aria-current={tab === key ? "page" : undefined} className={tab === key ? "active" : undefined}>
            {label}
          </Link>
        ))}
      </nav>

      {tab === "records" && <WaterWorkflowPanel organizationId={organization.id} boreholeId={boreholeId} canWrite={canWrite} />}

      {/* ------------------------------------------------------------------ */}
      {/* OVERVIEW TAB                                                        */}
      {/* ------------------------------------------------------------------ */}
      {tab === "overview" && (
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
                <p className="eyebrow" style={{ marginBottom: 4 }}><span />Geological notes</p>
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
                <p className="eyebrow" style={{ marginBottom: 4 }}><span />Aquifer information</p>
                <p>{borehole.aquiferInformation}</p>
              </div>
            )}
          </Section>
        </>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* PUMP SYSTEM TAB                                                     */}
      {/* ------------------------------------------------------------------ */}
      {tab === "pump" && (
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
      )}

      {/* ------------------------------------------------------------------ */}
      {/* WATER DEMAND TAB                                                    */}
      {/* ------------------------------------------------------------------ */}
      {tab === "demand" && (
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
      )}

      {/* ------------------------------------------------------------------ */}
      {/* STORAGE & SCENARIOS TAB                                             */}
      {/* ------------------------------------------------------------------ */}
      {tab === "storage" && (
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
            <p className="ws-muted" style={{ marginBottom: 16 }}>
              Should you store electricity in batteries and pump later, or pump during daylight and store the resulting water? This analysis compares four strategies using your planning assumptions.
            </p>
            <StorageScenarios
              flowM3H={pump?.ratedFlowM3H ?? safeYield ?? 5}
              tdhM={95}
              hoursPerDay={maxHours ?? 8}
            />
          </Section>
        </>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* TEST PUMPING TAB                                                    */}
      {/* ------------------------------------------------------------------ */}
      {tab === "tests" && (
        <Section
          title="Test pumping"
          eyebrow="Field records"
          action={canWrite && (
            <details>
              <summary>Record test</summary>
              <TestPumpingForm boreholes={[{ id: boreholeId, name: borehole.name, assetCode: borehole.assetCode }]} />
            </details>
          )}
        >
          {tests.length === 0 ? (
            <p className="ws-muted">No test-pumping records. Derived values are calculated from valid SWL, PWL and discharge measurements.</p>
          ) : (
            <>
              {latestTest && (
                <div className="test-pumping-summary">
                  <p className="eyebrow" style={{ marginBottom: 8 }}><span />Latest test · {latestTest.testDate}</p>
                  <dl className="borehole-dl-grid">
                    <Kv label="Test discharge" value={fmt(latestTest.pumpingRateM3H, "m³/h")} />
                    <Kv label="SWL" value={fmt(latestTest.staticWaterLevelM, "m")} />
                    <Kv label="PWL" value={fmt(latestTest.pumpingWaterLevelM, "m")} />
                    <Kv label="Drawdown" value={fmt(latestTest.drawdownM, "m")} />
                    <Kv label="Specific capacity" value={fmt(latestTest.specificCapacityM3HPerM, "m³/h/m", 3)} />
                    <Kv label="Duration" value={latestTest.durationHours != null ? `${latestTest.durationHours} h` : "-"} />
                    <Kv label="Recovery time" value={latestTest.recoveryTimeMinutes != null ? `${latestTest.recoveryTimeMinutes} min` : "-"} />
                    <Kv label="Transmissivity" value={fmt(latestTest.transmissivityM2Day, "m²/day", 3)} />
                    <Kv label="Safe design yield" value={fmt(latestTest.safeDesignYieldM3H, "m³/h")} />
                    <Kv label="Max pumping" value={latestTest.maxPumpingHoursDay != null ? `${latestTest.maxPumpingHoursDay} h/day` : "-"} />
                  </dl>
                  {latestTest.comments && <p className="borehole-notes">{latestTest.comments}</p>}
                  <p className="report-note">
                    Drawdown = PWL − SWL. Specific capacity = discharge / drawdown. Verify against the test-pumping report before finalising the design yield.
                  </p>
                </div>
              )}
              {tests.length > 1 && (
                <>
                  <p className="eyebrow" style={{ margin: "20px 0 8px" }}><span />All test records</p>
                  <div className="water-table-wrap">
                    <table className="report-table">
                      <thead>
                        <tr>
                          <th>Date</th><th>Discharge</th><th>SWL</th><th>PWL</th><th>Drawdown</th><th>Sp. capacity</th><th>Safe yield</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tests.map((t) => (
                          <tr key={t.id}>
                            <td>{t.testDate}</td>
                            <td>{t.pumpingRateM3H.toFixed(2)} m³/h</td>
                            <td>{t.staticWaterLevelM.toFixed(2)} m</td>
                            <td>{t.pumpingWaterLevelM.toFixed(2)} m</td>
                            <td>{t.drawdownM.toFixed(2)} m</td>
                            <td>{t.specificCapacityM3HPerM.toFixed(3)} m³/h/m</td>
                            <td>{t.safeDesignYieldM3H != null ? `${t.safeDesignYieldM3H} m³/h` : "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </Section>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* MONITORING TAB                                                      */}
      {/* ------------------------------------------------------------------ */}
      {tab === "monitoring" && (
        <Section
          title="Manual readings"
          eyebrow="Monitoring foundation"
          action={canWrite && (
            <details>
              <summary>Add reading</summary>
              <ManualReadingForm boreholeId={boreholeId} />
            </details>
          )}
        >
          {readings.length === 0 ? (
            <div className="water-monitoring-empty">
              <p>No readings recorded. Add validated manual or device readings to establish baselines for Pump Health and Borehole Health.</p>
              <p className="ws-muted">Real-time IoT telemetry can be connected in a future monitoring phase. Manual readings work immediately.</p>
            </div>
          ) : (
            <>
              <div className="water-table-wrap">
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>Date</th><th>SWL (m)</th><th>PWL (m)</th><th>Flow (m³/h)</th><th>Power (kW)</th><th>Tank (m³)</th><th>SEC (kWh/m³)</th><th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {readings.map((r) => {
                      const sec = r.flowM3H && r.powerKw && r.flowM3H > 0
                        ? r.powerKw / r.flowM3H
                        : null;
                      return (
                        <tr key={r.id}>
                          <td>{r.readingDate}</td>
                          <td>{r.staticWaterLevelM?.toFixed(2) ?? "-"}</td>
                          <td>{r.pumpingWaterLevelM?.toFixed(2) ?? "-"}</td>
                          <td>{r.flowM3H?.toFixed(2) ?? "-"}</td>
                          <td>{r.powerKw?.toFixed(2) ?? "-"}</td>
                          <td>{r.tankLevelM3?.toFixed(1) ?? "-"}</td>
                          <td>{sec?.toFixed(3) ?? "-"}</td>
                          <td>{r.notes ?? "-"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Planned vs actual comparison */}
              {latestTest && readings.some((r) => r.flowM3H != null) && (
                <div className="planned-vs-actual">
                  <p className="eyebrow" style={{ marginBottom: 8 }}><span />Planned vs actual</p>
                  {(() => {
                    const latestReading = readings.find((r) => r.flowM3H != null);
                    if (!latestReading?.flowM3H) return null;
                    const expectedFlow = latestTest.safeDesignYieldM3H ?? latestTest.pumpingRateM3H;
                    const actualFlow = latestReading.flowM3H;
                    const variance = ((actualFlow - expectedFlow) / expectedFlow) * 100;
                    const sec = latestReading.powerKw && actualFlow > 0 ? latestReading.powerKw / actualFlow : null;
                    return (
                      <dl className="borehole-dl-grid">
                        <Kv label="Expected flow" value={`${expectedFlow.toFixed(2)} m³/h`} />
                        <Kv label="Actual flow (latest)" value={`${actualFlow.toFixed(2)} m³/h`} />
                        <Kv label="Flow variance" value={`${variance > 0 ? "+" : ""}${variance.toFixed(1)}%`} />
                        {sec != null && <Kv label="Latest SEC" value={`${sec.toFixed(3)} kWh/m³`} />}
                      </dl>
                    );
                  })()}
                  <p className="report-note">Variance is informational. Investigate significant flow deviations against pump condition, dynamic water level and system restrictions before drawing conclusions.</p>
                </div>
              )}
            </>
          )}
        </Section>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* TIMELINE TAB                                                        */}
      {/* ------------------------------------------------------------------ */}
      {tab === "timeline" && (
        <Section
          title="Asset timeline"
          eyebrow="Engineering history"
          action={canWrite && (
            <details>
              <summary>Add event</summary>
              <EventForm boreholeId={boreholeId} />
            </details>
          )}
        >
          {events.length === 0 ? (
            <p className="ws-muted">No events recorded. Build a permanent engineering history by adding key milestones: drilling, test pumping, pump installation, inspections and maintenance.</p>
          ) : (
            <ol className="asset-timeline">
              {events.map((event) => (
                <li key={event.id} className="timeline-entry">
                  <div className="timeline-date">{event.eventDate}</div>
                  <div className="timeline-dot" />
                  <div className="timeline-body">
                    <span className={`timeline-type timeline-type-${event.eventType}`}>{event.eventType.replace(/-/g, " ")}</span>
                    <p className="timeline-title">{event.title}</p>
                    {event.notes && <p className="timeline-notes">{event.notes}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Section>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* DOCUMENTS TAB                                                       */}
      {/* ------------------------------------------------------------------ */}
      {tab === "documents" && (
        <Section
          title="Document vault"
          eyebrow="Records"
          action={canWrite && (
            <details>
              <summary>Register document</summary>
              <DocumentForm boreholeId={boreholeId} />
            </details>
          )}
        >
          {documents.length === 0 ? (
            <p className="ws-muted">No documents registered. Link engineering records, reports, datasheets and permits to maintain a complete asset file.</p>
          ) : (
            <div className="water-table-wrap">
              <table className="report-table">
                <thead>
                  <tr><th>Category</th><th>Title</th><th>Registered</th><th>Link</th></tr>
                </thead>
                <tbody>
                  {documents.map((doc) => (
                    <tr key={doc.id}>
                      <td>{doc.category.replace(/-/g, " ")}</td>
                      <td>{doc.title}</td>
                      <td>{new Date(doc.createdAt).toLocaleDateString("en-KE")}</td>
                      <td>
                        <a href={doc.objectKey} target="_blank" rel="noopener noreferrer" className="water-doc-link">
                          Open ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      )}
    </main>
  );
}
