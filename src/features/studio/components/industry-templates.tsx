"use client";

import { INDUSTRY_TEMPLATES, type IndustryTemplate } from "../industry-templates";

export function IndustryTemplatesBar({
  onSelect,
  activeId,
}: {
  onSelect: (template: IndustryTemplate) => void;
  activeId?: string | null;
}) {
  return (
    <section className="studio-templates-section" aria-labelledby="studio-templates-title">
      <div className="studio-templates-head">
        <h3 id="studio-templates-title">1-Click Commercial Templates</h3>
        <p>Pick an East African commercial typology to populate load shapes, sizing presets, and system architecture in one click.</p>
      </div>
      <div className="studio-templates-grid" role="group" aria-label="Commercial solar templates">
        {INDUSTRY_TEMPLATES.map((template) => {
          const isSelected = activeId === template.id;
          return (
            <button
              key={template.id}
              type="button"
              className={`studio-template-card${isSelected ? " is-active" : ""}`}
              onClick={() => onSelect(template)}
              aria-pressed={isSelected}
            >
              <div className="studio-template-top">
                <span className="studio-template-category">{template.category}</span>
                <span className="studio-template-badge">{template.badge}</span>
              </div>
              <strong className="studio-template-name">{template.name}</strong>
              <p className="studio-template-desc">{template.description}</p>
              <div className="studio-template-specs">
                <span>{template.peakKw} kW peak</span>
                <span>{template.dailyKwh} kWh/day</span>
                <span>{template.architecture === "grid-tied" ? "Grid-tied" : `${template.backupHours}h backup`}</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
