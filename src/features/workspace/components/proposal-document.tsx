import Image from "next/image";
import type { CSSProperties } from "react";
import type { DocumentSection, DocumentTable, RunDocument } from "@/lib/reports/run-document";
import { renderDocumentFigures } from "@/lib/reports/figures";

function DataTable({ table }: { table: DocumentTable }) {
  if (!table.rows.length) return <div><h3>{table.title}</h3><p>No entries recorded in this assessment.</p></div>;
  const numbers = table.columns.map((column, n) => column === "Saved value" || table.rows.every(row => /^(?:-?\s*[A-Z]{3}\s*)?-?\d/.test(row[n].trim())));
  const weights = table.widths ?? table.columns.map((_, n) => table.columns.length === 2 ? (n === 0 ? 1.3 : 1) : 1);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const wide = table.columns.length > 4;
  return <div className="data-table-wrap proposal-document-table-wrap" tabIndex={0} role="region" aria-label={table.title}>
    {/* eslint-disable-next-line react/forbid-dom-props -- the minimum width depends on the column count of each saved table */}
    <table className={`report-table proposal-document-table${wide ? " proposal-document-table--wide" : ""}`} style={wide ? { "--proposal-table-min-width": `${table.columns.length * 155}px` } as CSSProperties : undefined}>
      <caption>{table.title}</caption>
      {/* eslint-disable-next-line react/forbid-dom-props -- column widths come from the saved document model */}
      <colgroup>{weights.map((weight, n) => <col key={n} style={{ width: `${weight / total * 100}%` }} />)}</colgroup>
      <thead><tr>{table.columns.map((column, n) => <th scope="col" className={numbers[n] ? "proposal-number" : undefined} key={n}>{column}</th>)}</tr></thead>
      <tbody>{table.rows.map((row, n) => <tr key={n}>{row.map((cell, k) => k === 0 ? <th scope="row" className={numbers[k] ? "proposal-number" : undefined} key={k}>{cell}</th> : <td className={numbers[k] ? "proposal-number" : undefined} key={k}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

/** The page presents exactly the same model, prose, tables and figures as exports. */
export async function ProposalDocument({ model, hero, figureSrc }: {
  model: RunDocument;
  /**
   * Where the web page loads each figure from. Without it, figures are
   * rendered here and embedded (as the export tests compare); with it, the
   * page stays small and figures load lazily as people scroll.
   */
  figureSrc?: (id: string) => string;
  /** Web-only plain summary for the cover: money first, then system size chips. */
  hero?: { figures: { label: string; value: string }[]; chips: string[] };
}) {
  const figures = figureSrc ? null : await renderDocumentFigures(model);
  const image = (id: string, alt: string) => <Image src={figureSrc ? figureSrc(id) : `data:image/png;base64,${Buffer.from(figures!.get(id)!).toString("base64")}`} alt={alt} width={1400} height={780} unoptimized loading="lazy" className="proposal-document-figure" />;
  const chapter = (section: DocumentSection, n: number) => <section id={`chapter-${n + 1}`} className="proposal-document-chapter" key={section.title}>
    <p className="eyebrow">Chapter {String(n + 1).padStart(2, "0")}</p>
    <h2>{section.title}</h2>
    {section.paragraphs?.map((paragraph, k) => <p key={k}>{paragraph}</p>)}
    {section.note && <p className="report-note">{section.note}</p>}
    {section.rows.length > 0 && <DataTable table={{ title: "Key figures", columns: ["Assessment detail", "Saved value"], rows: section.rows }} />}
    {section.figures?.map((figure, k) => <figure key={figure.id}>
      <h3>Figure {n + 1}.{k + 1} {figure.title}</h3>
      {image(figure.id, figure.title)}
      <figcaption>{figure.caption}</figcaption>
    </figure>)}
    {section.tables?.map((table, k) => <DataTable key={k} table={table} />)}
  </section>;
  // eslint-disable-next-line react/forbid-dom-props -- each organization's own brand colour, required on customer proposals
  return <article className="proposal-document" style={{ "--proposal-brand": `#${model.color}` } as CSSProperties}>
    <header className="proposal-cover">
      {model.logo && <Image src={model.logo.dataUrl} alt={`${model.issuer} logo`} width={model.logo.width} height={model.logo.height}
        unoptimized className="proposal-cover-logo" />}
      <p className="eyebrow">{model.issuer} proposal</p>
      <h1>{model.title}</h1>
      <p>Prepared for {model.recipient}</p>
      <p>Assessment date: {model.date.slice(0, 10)}</p>
      {hero ? <>
        <p className="eyebrow proposal-hero-estimate">Estimate</p>
        <dl className="proposal-hero-figures">{hero.figures.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
        <ul className="proposal-hero-chips" aria-label="System size">{hero.chips.map(chip => <li key={chip}>{chip}</li>)}</ul>
      </> : <div className="proposal-hero-kpis">{model.highlights?.map(h => <strong key={h.label}>{h.label}: {h.value}</strong>)}</div>}
    </header>
    <p className="report-preview-banner" role="note">{model.statusMessage}</p>
    {/* On wide screens the contents stay in view beside the chapters; on phones and in print they come first. */}
    <div className="proposal-document-body">
      <section className="proposal-document-contents" aria-label="Proposal contents">
        <h2>Inside this proposal</h2>
        <ol>{model.sections.map((section, n) => <li key={section.title}><a href={`#chapter-${n + 1}`}>{section.title}</a></li>)}</ol>
      </section>
      <div className="proposal-document-chapters">{model.sections.map((section, n) => chapter(section, n))}</div>
    </div>
  </article>;
}
