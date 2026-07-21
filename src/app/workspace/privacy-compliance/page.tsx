"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ConsentAnalyticsDashboard } from "@/features/privacy-consent/components/ConsentAnalyticsDashboard";
import { CookieScannerUI } from "@/features/privacy-consent/components/CookieScannerUI";
import { PolicyGeneratorWizard } from "@/features/privacy-consent/components/PolicyGeneratorWizard";
import { usePrivacyConsent } from "@/features/privacy-consent/context/PrivacyConsentContext";

export default function WorkspacePrivacyCompliancePage() {
  const [activeTab, setActiveTab] = useState<"analytics" | "scanner" | "generator">("analytics");
  const { openBanner, openPreferenceCenter, region } = usePrivacyConsent();

  return (
    <div className="space-y-6 max-w-6xl mx-auto p-6">
      {/* Top Banner / Hero */}
      <div className="p-8 rounded-3xl bg-gradient-to-br from-slate-900 via-[#0d1624] to-slate-950 border border-amber-500/20 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono text-xs uppercase tracking-wider">
                Privacy Suite v2.0
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono text-xs">
                Active Zone: {region}
              </span>
            </div>
            <h1 className="text-3xl font-bold text-white tracking-tight">
              GDPR &amp; CCPA Compliance Center
            </h1>
            <p className="text-slate-300 text-sm max-w-2xl leading-relaxed">
              Manage consent logs, run real-time cookie &amp; script auto-blocking scans, generate legal policies, and inspect Google Consent Mode v2 &amp; IAB TCF 2.3 signals.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={openBanner}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-lg shadow-amber-500/20"
            >
              👁️ Preview Cookie Banner
            </button>
            <button
              type="button"
              onClick={openPreferenceCenter}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium text-xs transition-all"
            >
              ⚙️ Preference Center
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800 gap-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className={`px-5 py-3 border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "analytics"
              ? "border-amber-400 text-amber-300 bg-slate-900/40 rounded-t-xl"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <span>📊</span> Consent Analytics &amp; Audit Logs
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("scanner")}
          className={`px-5 py-3 border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "scanner"
              ? "border-amber-400 text-amber-300 bg-slate-900/40 rounded-t-xl"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <span>🔎</span> Cookie &amp; Script Scanner
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("generator")}
          className={`px-5 py-3 border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "generator"
              ? "border-amber-400 text-amber-300 bg-slate-900/40 rounded-t-xl"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <span>📄</span> Policy Generators
        </button>
      </div>

      {/* Tab Panels */}
      <div className="pt-2">
        {activeTab === "analytics" && <ConsentAnalyticsDashboard />}
        {activeTab === "scanner" && <CookieScannerUI />}
        {activeTab === "generator" && <PolicyGeneratorWizard />}
      </div>
    </div>
  );
}
