"use client";

import { useState } from "react";
import { ConsentLoggerEngine } from "../engine/consent-logger";

export function ConsentAnalyticsDashboard() {
  const [logs] = useState(() => ConsentLoggerEngine.getLogs());

  const analytics = ConsentLoggerEngine.getAnalyticsSummary(logs);

  const downloadFile = (filename: string, content: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    const jsonStr = ConsentLoggerEngine.exportToJSON(logs);
    downloadFile(`consent-audit-logs-${Date.now()}.json`, jsonStr, "application/json");
  };

  const handleExportCSV = () => {
    const csvStr = ConsentLoggerEngine.exportToCSV(logs);
    downloadFile(`consent-audit-logs-${Date.now()}.csv`, csvStr, "text/csv");
  };

  const stats = [
    { label: "Consent records", value: String(analytics.total), note: "Timestamped records in this browser" },
    { label: "Full opt-in rate", value: `${analytics.optInRate}%`, note: "Analytics and marketing accepted" },
    { label: "Non-essential opt-out rate", value: `${analytics.optOutRate}%`, note: "Strictly necessary only" },
    { label: "Analytics acceptance rate", value: `${analytics.categoryRates.analytics || 0}%`, note: "Google Analytics and telemetry" },
  ];
  const decision = (granted: boolean) => (
    <span className={`privacy-decision ${granted ? "is-granted" : "is-denied"}`}>{granted ? "Granted" : "Denied"}</span>
  );

  return (
    <div className="privacy-records">
      <p className="ws-muted">These records describe this browser. They are not a site-wide compliance audit or a cookie security scan.</p>

      <div className="privacy-stats">
        {stats.map(stat => (
          <div key={stat.label} className="privacy-stat">
            <p className="privacy-stat-label">{stat.label}</p>
            <p className="privacy-stat-value">{stat.value}</p>
            <p className="privacy-stat-note">{stat.note}</p>
          </div>
        ))}
      </div>

      <section className="ws-card privacy-log">
        <div className="privacy-log-head">
          <div>
            <h2>Consent audit log</h2>
            <p className="ws-muted">Anonymized audit records with IAB TCF 2.3 strings and Google Consent Mode v2 signals.</p>
          </div>
          <div className="privacy-log-actions">
            <button type="button" onClick={handleExportCSV} className="secondary-button">Export CSV</button>
            <button type="button" onClick={handleExportJSON} className="secondary-button">Export JSON</button>
          </div>
        </div>

        {logs.length === 0 ? (
          <p className="ws-muted">No consent records in this browser yet.</p>
        ) : (
          <div className="subscription-table-wrap privacy-log-table">
            <table>
              <thead>
                <tr>
                  <th>Date and record</th>
                  <th>Region</th>
                  <th>Analytics</th>
                  <th>Marketing</th>
                  <th>Consent Mode v2</th>
                  <th>TCF 2.3 string</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <span className="privacy-log-date">{new Date(log.timestamp).toLocaleString()}</span>
                      <small className="privacy-log-id" title={log.id}>{log.id.slice(0, 8)}</small>
                    </td>
                    <td>{log.region}</td>
                    <td>{decision(Boolean(log.categories.analytics))}</td>
                    <td>{decision(Boolean(log.categories.marketing))}</td>
                    <td>ga: {log.gcmV2State.analytics_storage} | ad: {log.gcmV2State.ad_storage}</td>
                    <td className="privacy-log-tcf" title={log.tcf23TcString}>{log.tcf23TcString}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
