"use client";

import { useEffect } from "react";

export function PrintReportButton() {
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const expand = () => {
      opened = [
        ...document.querySelectorAll<HTMLDetailsElement>(
          ".report details:not([open])",
        ),
      ];
      opened.forEach((detail) => {
        detail.open = true;
      });
    };
    const restore = () => {
      opened.forEach((detail) => {
        detail.open = false;
      });
      opened = [];
    };
    window.addEventListener("beforeprint", expand);
    window.addEventListener("afterprint", restore);
    return () => {
      window.removeEventListener("beforeprint", expand);
      window.removeEventListener("afterprint", restore);
      restore();
    };
  }, []);
  return (
    <button
      className="primary-button"
      type="button"
      onClick={() => window.print()}
    >
      Download or print PDF
    </button>
  );
}
