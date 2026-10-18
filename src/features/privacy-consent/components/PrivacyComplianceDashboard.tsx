"use client";

import { useState } from "react";
import { ConsentAnalyticsDashboard } from "@/features/privacy-consent/components/ConsentAnalyticsDashboard";
import { CookieScannerUI } from "@/features/privacy-consent/components/CookieScannerUI";
import { PolicyGeneratorWizard } from "@/features/privacy-consent/components/PolicyGeneratorWizard";
import { usePrivacyConsent } from "@/features/privacy-consent/context/PrivacyConsentContext";

export function PrivacyComplianceDashboard() {
  const [activeTab, setActiveTab] = useState<"analytics" | "scanner" | "generator">("analytics");
  const { openBanner, openPreferenceCenter, region } = usePrivacyConsent();

  const tabs = [
    { id: "analytics", label: "Consent records" },
    { id: "scanner", label: "Cookie and script scan" },
    { id: "generator", label: "Policy templates" },
  ] as const;

  return (
    <div className="privacy-dashboard">
      <header className="ws-header">
        <p className="eyebrow"><span /> Privacy</p>
        <h1>Privacy and consent</h1>
        <p className="ws-muted">
          Inspect this browser’s consent choices and visible storage. HttpOnly cookies and cookie attributes are not observable here. Policy templates require review. IAB TCF is unavailable without a validated CMP. Detected region: {region}.
        </p>
        <div className="privacy-dashboard-actions">
          <button type="button" onClick={openBanner} className="primary-button">Preview cookie banner</button>
          <button type="button" onClick={openPreferenceCenter} className="secondary-button">Open preferences</button>
        </div>
      </header>

      <div className="privacy-dashboard-tabs" role="tablist" aria-label="Privacy tools">
        {tabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="privacy-dashboard-panel" role="tabpanel">
        {activeTab === "analytics" && <ConsentAnalyticsDashboard />}
        {activeTab === "scanner" && <CookieScannerUI />}
        {activeTab === "generator" && <PolicyGeneratorWizard />}
      </div>
    </div>
  );
}
