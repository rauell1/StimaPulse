/** Test pumping and monitoring tabs of the borehole page. */

import { type BoreholeView, Kv, Section, fmt } from "./borehole-ui";
import { ManualReadingForm, TestPumpingForm } from "./water-forms";

export function BoreholeTestsTab({ view }: { view: BoreholeView }) {
  const { borehole, boreholeId, canWrite, latestTest, tests } = view;
  return (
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
              <p className="eyebrow is-snug"><span />Latest test · {latestTest.testDate}</p>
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
              <p className="eyebrow is-section"><span />All test records</p>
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
  );
}

export function BoreholeMonitoringTab({ view }: { view: BoreholeView }) {
  const { boreholeId, canWrite, latestTest, readings } = view;
  return (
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
              <p className="eyebrow is-snug"><span />Planned vs actual</p>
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
  );
}
