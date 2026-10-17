"use client";

import {
  AutoFillButton,
  type ProjectDocumentExtraction,
} from "@/features/uploads/components/auto-fill-button";
import styles from "./project-documents.module.css";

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
    <section className={styles.documents} aria-labelledby="project-documents-title">
      <h4 id="project-documents-title" className={styles.heading}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
        Uploaded documents
      </h4>
      <ul className={styles.list}>
        {assets.map((asset) => (
          <li key={asset.id} className={styles.item}>
            <p className={styles.fileName}>{asset.fileName}</p>
            {asset.contentType === "application/pdf" && (
              <div className={styles.analysis}>
                <AutoFillButton assetId={asset.id} onExtracted={onExtracted} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
