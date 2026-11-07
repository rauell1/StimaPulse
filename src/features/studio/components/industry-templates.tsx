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
    <div className="studio-templates-compact" role="group" aria-label="Start from a typical site">
      <span>Start from a typical site:</span>
      {INDUSTRY_TEMPLATES.map((template) => (
        <button
          key={template.id}
          type="button"
          className="studio-template-chip"
          onClick={() => onSelect(template)}
          aria-pressed={activeId === template.id}
          title={`${template.description} (${template.peakKw} kW peak, ${template.dailyKwh} kWh a day)`}
        >
          {template.name}
        </button>
      ))}
    </div>
  );
}
