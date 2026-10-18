"use client";

import React, { useState } from "react";
import { DEFAULT_POLICY_CONFIG, PolicyGeneratorEngine } from "../engine/policy-generators";
import { PolicyConfig } from "../types/consent";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";

export function PolicyGeneratorWizard() {
  const { cookies } = usePrivacyConsent();
  const [config, setConfig] = useState<PolicyConfig>(DEFAULT_POLICY_CONFIG);
  const [activeDoc, setActiveDoc] = useState<"privacy" | "cookie" | "terms">("privacy");
  const [copied, setCopied] = useState<string | null>(null);

  const engine = new PolicyGeneratorEngine();

  const privacyText = engine.generatePrivacyPolicy(config);
  const cookieText = engine.generateCookiePolicy(cookies, config);
  const termsText = engine.generateTermsOfService(config);

  const currentContent = 
    activeDoc === "privacy" ? privacyText :
    activeDoc === "cookie" ? cookieText : termsText;

  const handleCopy = (format: "markdown" | "text") => {
    navigator.clipboard.writeText(currentContent);
    setCopied(format);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleChange = <K extends keyof PolicyConfig,>(
    key: K,
    value: PolicyConfig[K],
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="privacy-stack">
      <div className="privacy-panel">
        <h2 className="privacy-panel-title">
          Policy templates
        </h2>
        <p className="ws-muted">
          Customize privacy document templates. Review them against actual processing and applicable requirements before publication.
        </p>

        {/* Configuration Form */}
        <div className="privacy-form-grid">
          <label className="privacy-field">
            <span>Company or app name</span>
            <input
              type="text"
              value={config.companyName}
              onChange={(e) => handleChange("companyName", e.target.value)}
            />
          </label>

          <label className="privacy-field">
            <span>Website domain</span>
            <input
              type="text"
              value={config.websiteDomain}
              onChange={(e) => handleChange("websiteDomain", e.target.value)}
            />
          </label>

          <label className="privacy-field">
            <span>Contact email</span>
            <input
              type="email"
              value={config.contactEmail}
              onChange={(e) => handleChange("contactEmail", e.target.value)}
            />
          </label>

          <label className="privacy-field">
            <span>DPO email</span>
            <input
              type="email"
              value={config.dpoEmail}
              onChange={(e) => handleChange("dpoEmail", e.target.value)}
            />
          </label>

          <label className="privacy-field">
            <span>Effective date</span>
            <input
              type="date"
              value={config.effectiveDate}
              onChange={(e) => handleChange("effectiveDate", e.target.value)}
            />
          </label>

          <label className="privacy-field">
            <span>Data retention (months)</span>
            <input
              type="number"
              value={config.dataRetentionMonths}
              onChange={(e) => handleChange("dataRetentionMonths", parseInt(e.target.value) || 24)}
            />
          </label>
        </div>
      </div>

      {/* Preview Section */}
      <div className="privacy-panel privacy-preview">
        {/* Sub Header */}
        <div className="privacy-panel-head">
          <div className="privacy-doc-tabs" role="group" aria-label="Document">
            <button
              type="button"
              onClick={() => setActiveDoc("privacy")}
              aria-pressed={activeDoc === "privacy"}
            >
              Privacy policy
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc("cookie")}
              aria-pressed={activeDoc === "cookie"}
            >
              Cookie statement
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc("terms")}
              aria-pressed={activeDoc === "terms"}
            >
              Terms of service
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={() => handleCopy("markdown")}
              className="secondary-button"
            >
              {copied === "markdown" ? "Markdown copied" : "Copy Markdown"}
            </button>
          </div>
        </div>

        {/* Content Render */}
        <div className="privacy-doc-text">
          {currentContent}
        </div>
      </div>
    </div>
  );
}
