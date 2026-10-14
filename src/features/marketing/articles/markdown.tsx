import Link from "next/link";
import type { ReactNode } from "react";
import styles from "../public.module.css";

/** A link target is allowed only as a site path or an https URL, never javascript:, data: or protocol-relative. */
export function safeHref(href: string): string | null {
  return /^\/(?!\/)/.test(href) || /^https:\/\/[^\s]+$/.test(href) ? href : null;
}

function inline(text: string, key: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const id = `${key}-${match.index}`;
    if (match[1] !== undefined) parts.push(<strong key={id}>{match[1]}</strong>);
    else {
      const href = safeHref(match[3]);
      if (!href) parts.push(match[2]);
      else if (href.startsWith("/")) parts.push(<Link key={id} href={href}>{match[2]}</Link>);
      else parts.push(<a key={id} href={href} rel="noopener noreferrer" target="_blank">{match[2]}</a>);
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map(cell => cell.trim());

/**
 * Renders the small Markdown subset used by articles straight to React
 * elements: `##`/`###` headings, paragraphs, `-` and `1.` lists, `>` notes,
 * pipe tables, `**bold**` and `[links](/path)`. Nothing is passed through as
 * HTML, and links must be site paths or https URLs, so article text cannot
 * inject markup or script URLs.
 */
export function renderMarkdown(source: string): ReactNode[] {
  const blocks = source.trim().split(/\n\s*\n/);
  return blocks.map((block, index) => {
    const lines = block.split("\n").map(line => line.trimEnd());
    const key = `b${index}`;
    const first = lines[0];
    if (first.startsWith("### ")) return <h3 key={key}>{inline(first.slice(4), key)}</h3>;
    if (first.startsWith("## ")) return <h2 key={key}>{inline(first.slice(3), key)}</h2>;
    if (lines.every(line => line.startsWith("- "))) return <ul key={key}>{lines.map((line, i) => <li key={i}>{inline(line.slice(2), `${key}-${i}`)}</li>)}</ul>;
    if (lines.every(line => /^\d+\. /.test(line))) return <ol key={key}>{lines.map((line, i) => <li key={i}>{inline(line.replace(/^\d+\. /, ""), `${key}-${i}`)}</li>)}</ol>;
    if (lines.every(line => line.startsWith(">"))) return <aside key={key}>{inline(lines.map(line => line.replace(/^>\s?/, "")).join(" "), key)}</aside>;
    if (lines.length >= 2 && lines.every(line => line.trim().startsWith("|")) && /^\|?\s*:?-+/.test(lines[1].trim())) {
      const [head, , ...rows] = lines;
      return <div key={key} className={styles.tableScroll}><table>
        <thead><tr>{cells(head).map((cell, i) => <th key={i} scope="col">{inline(cell, `${key}-h${i}`)}</th>)}</tr></thead>
        <tbody>{rows.map((row, r) => <tr key={r}>{cells(row).map((cell, i) => i === 0 ? <th key={i} scope="row">{inline(cell, `${key}-${r}-${i}`)}</th> : <td key={i}>{inline(cell, `${key}-${r}-${i}`)}</td>)}</tr>)}</tbody>
      </table></div>;
    }
    return <p key={key}>{inline(lines.join(" "), key)}</p>;
  });
}

/** Plain text of the article body, for descriptions, feeds and word counts. */
export function markdownText(source: string): string {
  return source.replace(/^\|?[\s:|-]+\|?$/gm, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "").replace(/^#+ |^> ?|^- |^\d+\. /gm, "").replace(/\|/g, " ").replace(/\s+/g, " ").trim();
}
