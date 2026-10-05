"use client";

import React, { useState } from "react";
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

  return (
    <div className="space-y-6">
      <p>These records describe this browser. They are not a site-wide compliance audit or a cookie security scan.</p>
      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <p className="text-xs text-slate-400 font-medium">Total Consent Logs</p>
          <p className="text-2xl font-bold text-white tracking-tight">{analytics.total}</p>
          <span className="text-[10px] text-amber-400">Timestamped Audit Log Records</span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <p className="text-xs text-slate-400 font-medium">Full Opt-In Rate</p>
          <p className="text-2xl font-bold text-emerald-400 tracking-tight">{analytics.optInRate}%</p>
          <span className="text-[10px] text-slate-400">Analytics &amp; Marketing Consented</span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <p className="text-xs text-slate-400 font-medium">Non-Essential Opt-Out Rate</p>
          <p className="text-2xl font-bold text-rose-400 tracking-tight">{analytics.optOutRate}%</p>
          <span className="text-[10px] text-slate-400">Strictly Necessary Only</span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <p className="text-xs text-slate-400 font-medium">Analytics Acceptance Rate</p>
          <p className="text-2xl font-bold text-amber-400 tracking-tight">{analytics.categoryRates.analytics || 0}%</p>
          <span className="text-[10px] text-slate-400">Google Analytics / Telemetry</span>
        </div>
      </div>

      {/* Audit Log Table Header & Actions */}
      <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <span>📊</span> Regulatory Consent Audit Logs
            </h3>
            <p className="text-xs text-slate-400">
              Anonymized audit records with IAB TCF 2.3 strings and Google Consent Mode v2 signals.
            </p>
          </div>

          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-all shadow-md shadow-amber-500/20"
            >
              📥 Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportJSON}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium"
            >
              📥 Export JSON
            </button>
          </div>
        </div>

        {/* Audit Log Table */}
        <div className="border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-950 text-slate-300 border-b border-slate-800">
              <tr>
                <th className="p-3">Log ID / Date</th>
                <th className="p-3">Region</th>
                <th className="p-3">Analytics</th>
                <th className="p-3">Marketing</th>
                <th className="p-3">GCM v2 State</th>
                <th className="p-3">TCF 2.3 String</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-950/40 font-mono text-[11px]">
                  <td className="p-3">
                    <span className="text-amber-300 font-bold block">{log.id}</span>
                    <span className="text-slate-400 text-[10px]">{new Date(log.timestamp).toLocaleString()}</span>
                  </td>
                  <td className="p-3 font-semibold text-slate-200">{log.region}</td>
                  <td className="p-3">
                    {log.categories.analytics ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Granted
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        Denied
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    {log.categories.marketing ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Granted
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        Denied
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-slate-300">
                    ga: {log.gcmV2State.analytics_storage} | ad: {log.gcmV2State.ad_storage}
                  </td>
                  <td className="p-3 text-slate-400 truncate max-w-[150px]">{log.tcf23TcString}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
