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
    <div className="space-y-6">
      <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-4">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <span>📄</span> Legal Policy Generator Wizard
        </h2>
        <p className="text-xs text-slate-400">
          Customize privacy document templates. Review them against actual processing and applicable requirements before publication.
        </p>

        {/* Configuration Form */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-slate-300 font-medium mb-1">Company / App Name</label>
            <input
              type="text"
              value={config.companyName}
              onChange={(e) => handleChange("companyName", e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-medium mb-1">Website Domain</label>
            <input
              type="text"
              value={config.websiteDomain}
              onChange={(e) => handleChange("websiteDomain", e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-medium mb-1">Contact Email</label>
            <input
              type="email"
              value={config.contactEmail}
              onChange={(e) => handleChange("contactEmail", e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-medium mb-1">DPO Email</label>
            <input
              type="email"
              value={config.dpoEmail}
              onChange={(e) => handleChange("dpoEmail", e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-medium mb-1">Effective Date</label>
            <input
              type="date"
              value={config.effectiveDate}
              onChange={(e) => handleChange("effectiveDate", e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-medium mb-1">Data Retention (Months)</label>
            <input
              type="number"
              value={config.dataRetentionMonths}
              onChange={(e) => handleChange("dataRetentionMonths", parseInt(e.target.value) || 24)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>
        </div>
      </div>

      {/* Preview Section */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden">
        {/* Sub Header */}
        <div className="p-4 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveDoc("privacy")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                activeDoc === "privacy"
                  ? "bg-amber-500 text-slate-950 border-amber-400"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800"
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc("cookie")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                activeDoc === "cookie"
                  ? "bg-amber-500 text-slate-950 border-amber-400"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800"
              }`}
            >
              Cookie Statement
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc("terms")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                activeDoc === "terms"
                  ? "bg-amber-500 text-slate-950 border-amber-400"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800"
              }`}
            >
              Terms of Service
            </button>
          </div>

          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleCopy("markdown")}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-medium"
            >
              {copied === "markdown" ? "✓ Copied Markdown!" : "Copy Markdown"}
            </button>
          </div>
        </div>

        {/* Content Render */}
        <div className="p-6 max-h-[500px] overflow-y-auto bg-slate-950 font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
          {currentContent}
        </div>
      </div>
    </div>
  );
}
