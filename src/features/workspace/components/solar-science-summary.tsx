import Image from "next/image";
import type { PreviewResult } from "@/domain/schema";
import { solarScienceSections } from "@/lib/reports/solar-science-sections";
import { renderFigure } from "@/lib/reports/figures";
import styles from "./solar-science-summary.module.css";

export function SolarScienceSummary({ outputs }: { outputs: PreviewResult }) {
  return solarScienceSections(outputs).map(section => <section className={styles.section} key={section.title}>
    <h2>{section.title}</h2>
    {section.paragraphs?.map(p=><p key={p}>{p}</p>)}
    <dl>{section.rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {section.figures?.map(figure=><figure key={figure.id}><Image src={`data:image/png;base64,${Buffer.from(renderFigure(figure,"#275D4A")).toString("base64")}`} alt={figure.title} width={1400} height={780} unoptimized className="proposal-document-figure" /><figcaption>{figure.caption}</figcaption></figure>)}
    {section.tables?.map(table=><div key={table.title} className="data-table-wrap"><table className="report-table"><caption>{table.title}</caption><thead><tr>{table.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{table.rows.map((row,n)=><tr key={n}>{row.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table></div>)}
    {section.note && <p className="report-note">{section.note}</p>}
  </section>);
}
