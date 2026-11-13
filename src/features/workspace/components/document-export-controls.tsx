"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  serializeDocumentExportQuery,
  type DocumentExportOptions,
} from "@/lib/reports/run-document";
import styles from "./document-export-controls.module.css";

interface DocumentExportControlsProps {
  runId: string;
  initialOptions?: DocumentExportOptions;
  showSectionCustomization?: boolean;
  syncUrl?: boolean;
}

export function DocumentExportControls({
  runId,
  initialOptions = {},
  showSectionCustomization = true,
  syncUrl = false,
}: DocumentExportControlsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [options, setOptions] = useState<DocumentExportOptions>({
    hideUnitPrices: Boolean(initialOptions.hideUnitPrices),
    includeSld: initialOptions.includeSld !== false,
    includeSensitivity: initialOptions.includeSensitivity !== false,
    includeEngineeringAppendices: initialOptions.includeEngineeringAppendices !== false,
    includeAiCommentary: initialOptions.includeAiCommentary !== false,
  });

  const query = serializeDocumentExportQuery(options);
  const priceParam = options.hideUnitPrices ? "&hideUnitPrices=1" : "";

  function updateOption(key: keyof DocumentExportOptions, checked: boolean) {
    const next: DocumentExportOptions = { ...options, [key]: checked };
    setOptions(next);
    if (syncUrl && pathname) {
      const nextQuery = serializeDocumentExportQuery(next);
      router.replace(`${pathname}${nextQuery}`, { scroll: false });
    }
  }

  return (
    <section className={`${styles.bar} no-print`} aria-label="Spreadsheet exports and report sections">
      <div className={styles.group}>
        <span className={styles.label}>Spreadsheets:</span>
        <a
          className={styles.link}
          href={`/api/runs/${runId}/export/xlsx${options.hideUnitPrices ? "?hideUnitPrices=1" : ""}`}
          download
        >
          Excel (.xlsx)
        </a>
        <a className={styles.link} href={`/api/runs/${runId}/export/csv?sheet=bom${priceParam}`} download>
          BoM CSV
        </a>
        <a className={styles.link} href={`/api/runs/${runId}/export/csv?sheet=cashflows`} download>
          Cashflows CSV
        </a>
        <a className={styles.link} href={`/api/runs/${runId}/export/csv?sheet=dispatch`} download>
          Dispatch CSV
        </a>
        <a className={styles.link} href={`/api/runs/${runId}/export/csv?sheet=monthly`} download>
          Monthly CSV
        </a>
      </div>

      {showSectionCustomization && (
        <details className={styles.disclosure}>
          <summary className={styles.summary}>
            Customize proposal &amp; PDF/Word sections
          </summary>
          <div className={styles.checks}>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={Boolean(options.hideUnitPrices)}
                onChange={(e) => updateOption("hideUnitPrices", e.target.checked)}
              />
              Hide itemized unit prices
            </label>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={options.includeSld !== false}
                onChange={(e) => updateOption("includeSld", e.target.checked)}
              />
              Single-line diagram (SLD)
            </label>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={options.includeSensitivity !== false}
                onChange={(e) => updateOption("includeSensitivity", e.target.checked)}
              />
              Sensitivity tornado
            </label>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={options.includeEngineeringAppendices !== false}
                onChange={(e) => updateOption("includeEngineeringAppendices", e.target.checked)}
              />
              Engineering &amp; provenance appendices
            </label>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={options.includeAiCommentary !== false}
                onChange={(e) => updateOption("includeAiCommentary", e.target.checked)}
              />
              Saved AI commentary
            </label>
          </div>
          {query && (
            <div className={`${styles.group} ${styles.customGroup}`}>
              <span className={styles.label}>Export with selections:</span>
              <a className={styles.link} href={`/api/runs/${runId}/export/pdf${query}`} download>
                Custom PDF
              </a>
              <a className={styles.link} href={`/api/runs/${runId}/export/docx${query}`} download>
                Custom Word (.docx)
              </a>
            </div>
          )}
        </details>
      )}
    </section>
  );
}
