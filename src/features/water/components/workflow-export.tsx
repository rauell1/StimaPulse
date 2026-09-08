"use client";

export function WaterRecordExport({ csv, id }: { csv: string; id: string }) {
  function download() {
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `water-record-${id}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="water-record-export"><button type="button" className="primary-button" onClick={() => window.print()}>Print / save PDF</button>{" "}<button type="button" className="secondary-button" onClick={download}>Download CSV</button></div>;
}
