"use client";

import {
  AutoFillButton,
  type ProjectDocumentExtraction,
} from "@/features/uploads/components/auto-fill-button";

export interface ProjectDocumentAsset {
  id: string;
  fileName: string;
  contentType: string;
}

export function ProjectDocuments({
  assets,
  onExtracted,
}: {
  assets: ProjectDocumentAsset[];
  onExtracted: (data: ProjectDocumentExtraction) => void;
}) {
  if (assets.length === 0) return null;

  return (
    <div className="calc-section" style={{ background: "var(--soft)", padding: "16px", borderRadius: "12px", border: "1px solid var(--line)" }}>
      <h3 style={{ fontSize: "14px", fontWeight: "600", marginBottom: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
        Project Documents
      </h3>
      <ul style={{ display: "flex", flexDirection: "column", gap: "8px", listStyle: "none", padding: 0, margin: 0 }}>
        {assets.map((asset) => (
          <li key={asset.id} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px", background: "#fff", padding: "12px", borderRadius: "6px", border: "1px solid var(--line)" }}>
            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingTop: "4px" }}>
              <p style={{ margin: 0, fontWeight: 500, fontSize: "13px" }}>{asset.fileName}</p>
            </div>
            {asset.contentType === "application/pdf" && (
              <AutoFillButton assetId={asset.id} onExtracted={onExtracted} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
