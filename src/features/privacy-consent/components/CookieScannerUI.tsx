"use client";

import React, { useState } from "react";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";

export function CookieScannerUI() {
  const { cookies, rescanCookies } = usePrivacyConsent();
  const [filter, setFilter] = useState<string>("");

  const filteredCookies = cookies.filter(
    (c) =>
      c.name.toLowerCase().includes(filter.toLowerCase()) ||
      c.provider.toLowerCase().includes(filter.toLowerCase()) ||
      c.category.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <span>🔎</span> Automatic Cookie &amp; Script Scanner Inspector
          </h3>
          <p className="text-xs text-slate-400">
            Real-time automated inspection of client cookies, local storage items, and third-party scripts.
          </p>
        </div>

        <button
          type="button"
          onClick={rescanCookies}
          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-md shadow-amber-500/20"
        >
          🔄 Re-Scan Inventory
        </button>
      </div>

      {/* Filter Input */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          placeholder="Filter by name, provider, or category..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full max-w-sm bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none focus:ring-1 focus:ring-amber-500"
        />
        <span className="text-xs text-slate-400 font-mono">
          Showing {filteredCookies.length} of {cookies.length} items
        </span>
      </div>

      {/* Inventory Table */}
      <div className="border border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-950 text-slate-300 border-b border-slate-800">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Type</th>
              <th className="p-3">Category</th>
              <th className="p-3">Provider</th>
              <th className="p-3">Duration</th>
              <th className="p-3">Security</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 text-slate-300">
            {filteredCookies.map((item) => (
              <tr key={item.id} className="hover:bg-slate-950/40">
                <td className="p-3 font-mono font-semibold text-amber-300">{item.name}</td>
                <td className="p-3 capitalize">{item.type}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                      item.category === "necessary"
                        ? "bg-slate-800 text-slate-300 border border-slate-700"
                        : item.category === "analytics"
                        ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                        : item.category === "marketing"
                        ? "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                        : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {item.category}
                  </span>
                </td>
                <td className="p-3">{item.provider}</td>
                <td className="p-3">{item.duration}</td>
                <td className="p-3 text-[11px] font-mono text-slate-400">
                  {item.security ? (
                    <span>
                      {item.security.secure ? "Secure " : ""}
                      {item.security.sameSite ? `SameSite=${item.security.sameSite}` : ""}
                    </span>
                  ) : (
                    "N/A"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
