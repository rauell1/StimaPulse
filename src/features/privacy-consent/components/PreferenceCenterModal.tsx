"use client";

import React, { useState } from "react";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";
import { BannerTheme, CategoryKey, ConsentRegion } from "../types/consent";

export function PreferenceCenterModal() {
  const {
    isPreferenceCenterOpen,
    closePreferenceCenter,
    categories,
    saveCategories,
    cookies,
    t,
    region,
    setRegion,
    theme,
    setTheme,
  } = usePrivacyConsent();

  const [localCategories, setLocalCategories] = useState(categories);
  const [activeTab, setActiveTab] = useState<"categories" | "cookies" | "tcf" | "settings">("categories");

  if (!isPreferenceCenterOpen) return null;

  const handleToggle = (key: CategoryKey) => {
    if (key === "necessary") return;
    setLocalCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = () => {
    saveCategories(localCategories);
  };

  const categoryList: { key: CategoryKey; title: string; desc: string }[] = [
    { key: "necessary", title: t.categories.necessaryTitle, desc: t.categories.necessaryDesc },
    { key: "functional", title: t.categories.functionalTitle, desc: t.categories.functionalDesc },
    { key: "analytics", title: t.categories.analyticsTitle, desc: t.categories.analyticsDesc },
    { key: "marketing", title: t.categories.marketingTitle, desc: t.categories.marketingDesc },
    { key: "uncategorized", title: t.categories.uncategorizedTitle, desc: t.categories.uncategorizedDesc },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-2xl max-h-[85vh] bg-[#0d1520] border border-amber-500/20 text-slate-100 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight flex items-center gap-2">
              <span>🛡️</span> {t.cookieSettings}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Customize your privacy preference choices, review active cookies, or simulate regional compliance rules.
            </p>
          </div>
          <button
            type="button"
            onClick={closePreferenceCenter}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/50 px-4 pt-2 gap-1 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab("categories")}
            className={`px-4 py-2.5 font-medium border-b-2 transition-all ${
              activeTab === "categories"
                ? "border-amber-400 text-amber-300 bg-slate-900/50 rounded-t-lg"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            Category Toggles
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("cookies")}
            className={`px-4 py-2.5 font-medium border-b-2 transition-all ${
              activeTab === "cookies"
                ? "border-amber-400 text-amber-300 bg-slate-900/50 rounded-t-lg"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            Cookie Inventory ({cookies.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("tcf")}
            className={`px-4 py-2.5 font-medium border-b-2 transition-all ${
              activeTab === "tcf"
                ? "border-amber-400 text-amber-300 bg-slate-900/50 rounded-t-lg"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            IAB TCF 2.3 Framework
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`px-4 py-2.5 font-medium border-b-2 transition-all ${
              activeTab === "settings"
                ? "border-amber-400 text-amber-300 bg-slate-900/50 rounded-t-lg"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            Regional & Theme Settings
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          {activeTab === "categories" && (
            <div className="space-y-3">
              {categoryList.map(({ key, title, desc }) => {
                const count = cookies.filter((c) => c.category === key).length;
                const isChecked = key === "necessary" ? true : localCategories[key];

                return (
                  <div
                    key={key}
                    className="p-4 rounded-xl bg-slate-900/50 border border-slate-800/80 flex items-start justify-between gap-4 transition-all hover:border-slate-700"
                  >
                    <div className="space-y-1 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-100">{title}</span>
                        {count > 0 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                            {count} tracker{count > 1 ? "s" : ""}
                          </span>
                        )}
                        {key === "necessary" && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            {t.alwaysActive}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-400 leading-relaxed text-xs">{desc}</p>
                    </div>

                    {/* Switch Toggle */}
                    <button
                      type="button"
                      disabled={key === "necessary"}
                      onClick={() => handleToggle(key)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        isChecked ? "bg-amber-500" : "bg-slate-700"
                      } ${key === "necessary" ? "opacity-60 cursor-not-allowed" : ""}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-slate-950 shadow-lg ring-0 transition duration-200 ease-in-out ${
                          isChecked ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "cookies" && (
            <div className="space-y-3">
              <p className="text-slate-400 text-xs mb-3">
                Live inventory discovered by automated scanner on your current browser session:
              </p>
              <div className="border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-900 text-slate-300 border-b border-slate-800">
                    <tr>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Category</th>
                      <th className="p-2.5">Type</th>
                      <th className="p-2.5">Provider</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {cookies.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-900/40">
                        <td className="p-2.5 font-mono text-amber-300">{c.name}</td>
                        <td className="p-2.5 capitalize font-medium">{c.category}</td>
                        <td className="p-2.5 capitalize">{c.type}</td>
                        <td className="p-2.5">{c.provider}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "tcf" && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
                <h3 className="font-semibold text-amber-400 mb-1">IAB TCF unavailable</h3>
                <p className="text-slate-300 text-xs leading-relaxed">A registered, validated consent management platform is required before this site can emit TCF signals.</p>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-slate-200">Reference purposes (no vendor consent is emitted):</h4>
                <ul className="list-disc list-inside text-slate-400 space-y-1">
                  <li>Purpose 1: Store and/or access information on a device</li>
                  <li>Purpose 2: Use limited data to select advertising</li>
                  <li>Purpose 7: Measure advertising performance</li>
                  <li>Purpose 10: Develop and improve services</li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
                <h3 className="font-semibold text-amber-400">Regional Compliance Simulator</h3>
                <p className="text-slate-300 text-xs">
                  Switch the active geotargeting regulation mode to test banner behaviors:
                </p>
                <div className="flex gap-2">
                  {(["EU", "US-CA", "GLOBAL"] as ConsentRegion[]).map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => setRegion(reg)}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-all ${
                        region === reg
                          ? "bg-amber-500 text-slate-950 border-amber-400"
                          : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                      }`}
                    >
                      {reg === "EU" ? "EU GDPR (Opt-in)" : reg === "US-CA" ? "California (CCPA)" : "Global Notice"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
                <h3 className="font-semibold text-amber-400">Banner Design Theme</h3>
                <div className="grid grid-cols-2 gap-2">
                  {(["brand", "dark", "light", "glassmorphism"] as BannerTheme[]).map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => setTheme(th)}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold capitalize border transition-all ${
                        theme === th
                          ? "bg-amber-500 text-slate-950 border-amber-400"
                          : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                      }`}
                    >
                      {th}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={closePreferenceCenter}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-medium hover:bg-slate-700"
          >
            {t.close}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold shadow-lg shadow-amber-500/20"
          >
            {t.savePreferences}
          </button>
        </div>
      </div>
    </div>
  );
}
