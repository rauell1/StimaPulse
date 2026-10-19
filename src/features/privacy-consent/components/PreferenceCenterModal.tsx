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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#13241f]/60 animate-in fade-in motion-reduce:animate-none">
      <div className="relative w-full max-w-2xl max-h-[85vh] bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] rounded-[var(--radius-md)] shadow-[var(--shadow-card)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-[var(--line)] flex items-center justify-between gap-4 bg-[var(--surface)]">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold! tracking-[-0.03em] text-[var(--ink)]">
              {t.cookieSettings}
            </h2>
            <p className="text-xs! text-[var(--muted)] mt-1 text-left!">
              Customize your privacy preference choices, review active cookies, or simulate regional compliance rules.
            </p>
          </div>
          <button
            type="button"
            onClick={closePreferenceCenter}
            className="grid h-11 w-11 place-items-center text-[var(--muted)] hover:text-[var(--ink)] rounded-[var(--radius-sm)] hover:bg-[var(--soft)] transition-colors"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex overflow-x-auto border-b border-[var(--line)] bg-[var(--surface-muted)] px-4 pt-2 gap-1 text-xs!">
          <button
            type="button"
            onClick={() => setActiveTab("categories")}
            className={`whitespace-nowrap px-4 py-2.5 font-semibold! border-b-2 transition-colors ${
              activeTab === "categories"
                ? "border-[var(--moss)] text-[var(--ink)] font-bold!"
                : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Category Toggles
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("cookies")}
            className={`whitespace-nowrap px-4 py-2.5 font-semibold! border-b-2 transition-colors ${
              activeTab === "cookies"
                ? "border-[var(--moss)] text-[var(--ink)] font-bold!"
                : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Cookie Inventory ({cookies.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("tcf")}
            className={`whitespace-nowrap px-4 py-2.5 font-semibold! border-b-2 transition-colors ${
              activeTab === "tcf"
                ? "border-[var(--moss)] text-[var(--ink)] font-bold!"
                : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            IAB TCF 2.3 Framework
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`whitespace-nowrap px-4 py-2.5 font-semibold! border-b-2 transition-colors ${
              activeTab === "settings"
                ? "border-[var(--moss)] text-[var(--ink)] font-bold!"
                : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Regional & Theme Settings
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs!">
          {activeTab === "categories" && (
            <div className="space-y-3">
              {categoryList.map(({ key, title, desc }) => {
                const count = cookies.filter((c) => c.category === key).length;
                const isChecked = key === "necessary" ? true : localCategories[key];

                return (
                  <div
                    key={key}
                    className="p-4 rounded-[var(--radius-sm)] bg-[var(--surface-muted)] border border-[var(--line)] flex items-start justify-between gap-4 transition-colors hover:border-[var(--line-input)]"
                  >
                    <div className="space-y-1 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold! text-sm! text-[var(--ink)]">{title}</span>
                        {count > 0 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface)] text-[var(--muted)] border border-[var(--line)]">
                            {count} tracker{count > 1 ? "s" : ""}
                          </span>
                        )}
                        {key === "necessary" && (
                          <span className="text-[10px] font-bold! px-2 py-0.5 rounded-full bg-[var(--success-surface)] text-[var(--success)] border border-[light-dark(#b9d2c7,#3d5a4e)]">
                            {t.alwaysActive}
                          </span>
                        )}
                      </div>
                      <p className="text-[var(--muted)] leading-relaxed text-xs! text-left!">{desc}</p>
                    </div>

                    {/* Switch Toggle */}
                    <button
                      type="button"
                      disabled={key === "necessary"}
                      onClick={() => handleToggle(key)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--moss)] ${
                        isChecked ? "bg-[var(--moss)]" : "bg-[var(--line-input)]"
                      } ${key === "necessary" ? "opacity-60 cursor-not-allowed" : ""}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[var(--surface)] shadow ring-0 transition duration-200 ease-in-out ${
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
              <p className="text-[var(--muted)] text-xs! text-left! mb-3">
                Live inventory discovered by automated scanner on your current browser session:
              </p>
              <div className="border border-[var(--line)] rounded-[var(--radius-sm)] overflow-x-auto">
                <table className="w-full text-left! text-xs! border-collapse">
                  <thead className="bg-[var(--soft)] text-[var(--ink)] border-b border-[var(--line)]">
                    <tr>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Category</th>
                      <th className="p-2.5">Type</th>
                      <th className="p-2.5">Provider</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)] text-[var(--ink)]">
                    {cookies.map((c) => (
                      <tr key={c.id} className="hover:bg-[var(--surface-muted)]">
                        <td className="p-2.5 font-mono text-[var(--moss)]">{c.name}</td>
                        <td className="p-2.5 capitalize font-medium!">{c.category}</td>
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
              <div className="p-4 bg-[var(--surface-muted)] border border-[var(--line)] rounded-[var(--radius-sm)]">
                <h3 className="font-bold! text-[var(--ink)] mb-1">IAB TCF unavailable</h3>
                <p className="text-[var(--muted)] text-xs! text-left! leading-relaxed">A registered, validated consent management platform is required before this site can emit TCF signals.</p>
              </div>
              <div className="space-y-2">
                <h4 className="font-bold! text-[var(--ink)]">Reference purposes (no vendor consent is emitted):</h4>
                <ul className="list-disc list-inside text-[var(--muted)] text-left! space-y-1">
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
              <div className="p-4 bg-[var(--surface-muted)] border border-[var(--line)] rounded-[var(--radius-sm)] space-y-3">
                <h3 className="font-bold! text-[var(--ink)]">Regional Compliance Simulator</h3>
                <p className="text-[var(--muted)] text-xs! text-left!">
                  Switch the active geotargeting regulation mode to test banner behaviors:
                </p>
                <div className="flex gap-2">
                  {(["EU", "US-CA", "GLOBAL"] as ConsentRegion[]).map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => setRegion(reg)}
                      className={`flex-1 py-2 rounded-lg text-xs! font-semibold! border transition-all ${
                        region === reg
                          ? "bg-[var(--panel)] text-white border-[var(--panel)]"
                          : "bg-[var(--surface)] text-[var(--ink)] border-[var(--line-input)] hover:bg-[var(--surface-muted)]"
                      }`}
                    >
                      {reg === "EU" ? "EU GDPR (Opt-in)" : reg === "US-CA" ? "California (CCPA)" : "Global Notice"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-[var(--surface-muted)] border border-[var(--line)] rounded-[var(--radius-sm)] space-y-3">
                <h3 className="font-bold! text-[var(--ink)]">Banner Design Theme</h3>
                <div className="grid grid-cols-2 gap-2">
                  {(["brand", "dark", "light", "glassmorphism"] as BannerTheme[]).map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => setTheme(th)}
                      className={`py-2 px-3 rounded-lg text-xs! font-semibold! capitalize border transition-all ${
                        theme === th
                          ? "bg-[var(--panel)] text-white border-[var(--panel)]"
                          : "bg-[var(--surface)] text-[var(--ink)] border-[var(--line-input)] hover:bg-[var(--surface-muted)]"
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
        <div className="p-4 border-t border-[var(--line)] bg-[var(--surface-muted)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={closePreferenceCenter}
            className="min-h-[44px] px-4 py-2 text-sm! rounded-[var(--radius-sm)] border border-[var(--line-input)] bg-[var(--surface)] text-[var(--ink)] font-bold! hover:bg-[var(--surface-muted)]"
          >
            {t.close}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[44px] px-6 py-2.5 text-sm! rounded-[var(--radius-sm)] bg-[var(--acid)] hover:brightness-95 text-[var(--on-acid)] font-extrabold!"
          >
            {t.savePreferences}
          </button>
        </div>
      </div>
    </div>
  );
}
