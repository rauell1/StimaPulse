import Image from "next/image";
import type { CSSProperties } from "react";
import type { DocumentSection, DocumentTable, RunDocument } from "@/lib/reports/run-document";
import { renderDocumentFigures } from "@/lib/reports/figures";

function DataTable({ table }: { table: DocumentTable }) {
  if (!table.rows.length) return <div><h3>{table.title}</h3><p>No entries recorded in this assessment.</p></div>;
  return <div className="data-table-wrap" tabIndex={0} role="region" aria-label={table.title}>
    <table className="report-table proposal-document-table">
      <caption>{table.title}</caption>
      <thead><tr>{table.columns.map((column, n) => <th scope="col" key={n}>{column}</th>)}</tr></thead>
      <tbody>{table.rows.map((row, n) => <tr key={n}>{row.map((cell, k) => k === 0 ? <th scope="row" key={k}>{cell}</th> : <td key={k}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

/** The page presents exactly the same model, prose, tables and figures as exports. */
export function ProposalDocument({ model }: { model: RunDocument }) {
  const figures = renderDocumentFigures(model);
  const image = (id: string, alt: string) => <Image src={`data:image/png;base64,${Buffer.from(figures.get(id)!).toString("base64")}`} alt={alt} width={1400} height={780} unoptimized className="proposal-document-figure" />;
  const chapter = (section: DocumentSection, n: number) => <section id={n < 4 ? `chapter-${n + 1}` : undefined} className="proposal-document-chapter" key={section.title}>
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
  return <article className="proposal-document" style={{ "--proposal-brand": `#${model.color}` } as CSSProperties}>
    <header className="proposal-cover">
      <p className="eyebrow">{model.issuer} proposal</p>
      <h1>{model.title}</h1>
      <p>Prepared for {model.recipient}</p>
      <p>Assessment date: {model.date.slice(0, 10)}</p>
      <div className="proposal-hero-kpis">{model.highlights?.map(h => <strong key={h.label}>{h.label}: {h.value}</strong>)}</div>
    </header>
    <p className="report-preview-banner" role="note">{model.statusMessage}</p>
    {figures.has("system-diagram") && <figure>{image("system-diagram", "Conceptual system overview")}</figure>}
    <section className="proposal-document-contents" aria-label="Proposal contents">
      <h2>Inside this proposal</h2>
      <ol>{model.sections.map((section, n) => <li key={section.title}><a href={`#chapter-${n + 1}`}>{section.title}</a></li>)}</ol>
    </section>
    {model.sections.map((section, n) => n < 4 ? chapter(section, n) : <details id={`chapter-${n + 1}`} className="proposal-document-details" key={section.title}>
      <summary>{section.title}</summary>{chapter(section, n)}
    </details>)}
  </article>;
}
