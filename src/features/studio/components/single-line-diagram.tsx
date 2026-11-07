"use client";

import { useMemo, useState } from "react";
import type { BuildableSystem } from "@/domain/sizing";
import { formatCurrencyAmount } from "@/lib/format";
import { layoutSld, sldChecks, SLD_COLORS, type SldContext, type SldFill, type SldPrimitive } from "../sld";
import { sldToPdf, sldToSvg } from "../sld-export";
import { TenderPanel, type TenderScenario } from "./tender-panel";

const fill = (value: SldFill | undefined) => value === undefined ? "none" : SLD_COLORS[value];

function Primitive({ item }: { item: SldPrimitive }) {
  switch (item.kind) {
    case "line":
      return <line x1={item.x1} y1={item.y1} x2={item.x2} y2={item.y2} stroke={SLD_COLORS[item.stroke]} strokeWidth={item.width ?? 2} strokeDasharray={item.dashed ? "6 4" : undefined} strokeLinecap="square" />;
    case "rect":
      return <rect x={item.x} y={item.y} width={item.w} height={item.h} fill={fill(item.fill)} stroke={SLD_COLORS[item.stroke]} strokeWidth={item.width ?? 1.5} />;
    case "circle":
      return <circle cx={item.cx} cy={item.cy} r={item.r} fill={fill(item.fill)} stroke={SLD_COLORS[item.stroke]} strokeWidth={1.5} />;
    case "text":
      return <text x={item.x} y={item.y} fontSize={item.size} fill={SLD_COLORS[item.tone ?? "ink"]} fontWeight={item.bold ? 700 : 400} textAnchor={item.anchor ?? "start"}>{item.text}</text>;
  }
}

function download(bytes: BlobPart, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "stimapulse-studio";

/** Vector SLD with validation and bill-of-materials drawers, exports and the tender hand-off. */
export function SingleLineDiagram({
  sizing,
  context,
  scenarios,
  canTender,
  defaultScenarioId,
}: {
  sizing: BuildableSystem;
  context: SldContext;
  scenarios: TenderScenario[];
  canTender: boolean;
  defaultScenarioId?: string;
}) {
  const layout = useMemo(() => layoutSld(sizing, context), [sizing, context]);
  const checks = useMemo(() => sldChecks(sizing), [sizing]);
  const [drawer, setDrawer] = useState<"checks" | "bom" | "tender" | null>("checks");
  const [exporting, setExporting] = useState(false);
  const failing = checks.filter(check => check.status === "fail").length;
  const warnings = checks.filter(check => check.status === "warn").length;
  const problems = checks.filter(check => check.status !== "pass");
  const passed = checks.filter(check => check.status === "pass");
  const title = `${context.projectName || "StimaPulse Studio"} single-line diagram`;
  const money = (value: number) => formatCurrencyAmount(value, sizing.bom.currency, "KE", 0);

  return (
    <div className="studio-sld">
      <div className="studio-sld-toolbar">
        <div className="studio-segmented" role="group" aria-label="Diagram panels">
          <button type="button" aria-pressed={drawer === "checks"} onClick={() => setDrawer(drawer === "checks" ? null : "checks")}>{problems.length ? `Wiring checks (${problems.length} to check)` : "Wiring checks (all passed)"}</button>
          <button type="button" aria-pressed={drawer === "bom"} onClick={() => setDrawer(drawer === "bom" ? null : "bom")}>Equipment list</button>
          <button type="button" aria-pressed={drawer === "tender"} onClick={() => setDrawer(drawer === "tender" ? null : "tender")}>Get supplier quotes</button>
        </div>
        <div className="studio-actions">
          <button type="button" className="studio-button-quiet" onClick={() => download(sldToSvg(layout, title), "image/svg+xml", `${slug(context.projectName)}-sld.svg`)}>Download SVG</button>
          <button
            type="button"
            className="studio-button"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              try { download(await sldToPdf(layout, title) as BlobPart, "application/pdf", `${slug(context.projectName)}-sld.pdf`); } finally { setExporting(false); }
            }}
          >
            {exporting ? "Preparing PDF..." : "Download PDF"}
          </button>
        </div>
      </div>

      <div className="studio-sld-body" data-drawer={drawer ?? undefined}>
        <div className="studio-sld-sheet" tabIndex={0} aria-label="Wiring diagram, scrolls sideways on small screens">
          <svg viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label={`${title}. ${checks.length} checks, ${failing} failing, ${warnings} to review.`} fontFamily="Helvetica, Arial, sans-serif">
            <rect width={layout.width} height={layout.height} fill={SLD_COLORS.paper} />
            {layout.primitives.map((item, index) => <Primitive key={index} item={item} />)}
          </svg>
        </div>
        <p className="studio-note studio-sld-hint">Swipe sideways to see the whole drawing, or download the PDF.</p>

        {drawer === "checks" && (
          <aside className="studio-drawer" aria-label="Wiring checks">
            <p className="studio-answer studio-answer-small" data-tone={failing ? "bad" : warnings ? "warn" : "good"}>
              {failing ? `${failing} thing${failing === 1 ? "" : "s"} to fix before buying equipment.` : warnings ? `${warnings} thing${warnings === 1 ? "" : "s"} to check with your electrician.` : "Every check passed."}
              {" "}{passed.length} of {checks.length} checks passed.
            </p>
            {problems.length > 0 && (
              <ul className="studio-checks">
                {problems.map(check => (
                  <li key={check.id} data-status={check.status}>
                    <span className="studio-check-badge">{check.status === "warn" ? "Check" : "Fix"}</span>
                    <div>
                      <strong>{check.label}</strong><small>{check.detail}</small>
                      {check.items && (
                        <details className="studio-details">
                          <summary>Which ratings</summary>
                          <ul className="studio-check-items">{check.items.map(item => <li key={item}>{item}</li>)}</ul>
                        </details>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {passed.length > 0 && (
              <details className="studio-details">
                <summary>Show the {passed.length} checks that passed</summary>
                <ul className="studio-checks studio-details-body">
                  {passed.map(check => (
                    <li key={check.id} data-status="pass">
                      <span className="studio-check-badge">Pass</span>
                      <div><strong>{check.label}</strong><small>{check.detail}</small></div>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </aside>
        )}

        {drawer === "bom" && (
          <aside className="studio-drawer" aria-label="Equipment list">
            <table className="studio-table">
              <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Amount</th></tr></thead>
              <tbody>
                {sizing.bom.lineItems.map(item => (
                  <tr key={item.itemId}>
                    <td><strong>{item.description}</strong><small>{item.specification}</small></td>
                    <td>{item.quantity} {item.unit}</td>
                    <td>{money(item.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th scope="row" colSpan={2}>Subtotal before VAT</th><td>{money(sizing.cost.preVat)}</td></tr>
                <tr><th scope="row" colSpan={2}>Total with VAT</th><td>{money(sizing.cost.total)}</td></tr>
              </tfoot>
            </table>
            <p className="studio-note">Estimated prices from our catalog ({sizing.bom.version}). Suppliers confirm the final price.</p>
            <button type="button" className="studio-button" onClick={() => setDrawer("tender")}>Ask suppliers to quote for this list</button>
          </aside>
        )}

        {drawer === "tender" && (
          <aside className="studio-drawer" aria-label="Supplier quotes">
            <TenderPanel sizing={sizing} projectName={context.projectName} scenarios={scenarios} canTender={canTender} defaultScenarioId={defaultScenarioId} />
          </aside>
        )}
      </div>
    </div>
  );
}
