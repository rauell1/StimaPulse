"use client";

export function PrintReportButton() {
  return <button className="primary-button" type="button" onClick={() => window.print()}>Download or print PDF</button>;
}
