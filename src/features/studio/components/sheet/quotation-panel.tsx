"use client";

import type { BuildableSystem } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { formatCurrencyAmount } from "@/lib/format";
import {
  addQuotationExtra,
  costPerKwpMajor,
  removeQuotationExtra,
  updateQuotationExtra,
} from "../../sheet-helpers";
import { Kpi } from "../kpi";

interface Props {
  draft: PlanDraft;
  onDraftChange: (patch: Partial<PlanDraft>) => void;
  sizing: BuildableSystem | null;
}

export function QuotationPanel({ draft, onDraftChange, sizing }: Props) {
  const currency = sizing?.cost.currency ?? "KES";
  const money = (amount: number) => formatCurrencyAmount(Math.round(amount), currency, "KE", 0);
  const extras = draft.quotationExtras ?? [];
  const coreLines = sizing?.bom.lineItems.filter(item => !item.itemId.startsWith("extra-") && item.total > 0) ?? [];
  const perKwp = sizing ? costPerKwpMajor(sizing.cost.total, sizing.pv.actualKwp) : null;

  return (
    <section id="sheet-panel-e" className="studio-sheet-panel" aria-labelledby="sheet-panel-e-title">
      <header className="studio-sheet-panel-head">
        <span className="studio-sheet-letter" aria-hidden="true">E</span>
        <div>
          <h3 id="sheet-panel-e-title">Quotation and bill of materials</h3>
          <p className="studio-note">
            Equipment quantities follow Panel C. Add extra scope lines below and watch the total, VAT and cost per kWp update.
          </p>
        </div>
      </header>

      {sizing ? (
        <>
          <div className="studio-kpis">
            <Kpi label="Subtotal before VAT" value={money(sizing.cost.preVat)} />
            <Kpi label="VAT (16%)" value={money(sizing.cost.vat)} />
            <Kpi label="Total with VAT" value={money(sizing.cost.total)} />
            <Kpi label="Cost per kWp of solar" value={perKwp !== null ? `${money(perKwp)} / kWp` : "n/a"} />
          </div>

          <div className="studio-sheet-extras">
            <div className="studio-sheet-extras-head">
              <h4>Additional quotation items</h4>
              <button
                type="button"
                className="studio-button-quiet"
                disabled={extras.length >= 30}
                onClick={() => onDraftChange({ quotationExtras: addQuotationExtra(extras) })}
              >
                + Add line item
              </button>
            </div>

            {extras.length > 0 ? (
              <div className="studio-sheet-extras-list">
                {extras.map(item => (
                  <div key={item.id} className="studio-sheet-extra-row">
                    <label className="studio-field">
                      <span>Description</span>
                      <input
                        aria-label="Extra item description"
                        value={item.description}
                        maxLength={240}
                        onChange={event =>
                          onDraftChange({
                            quotationExtras: updateQuotationExtra(extras, item.id, {
                              description: event.target.value || "Item",
                            }),
                          })
                        }
                      />
                    </label>
                    <label className="studio-field">
                      <span>Quantity</span>
                      <input
                        type="number"
                        aria-label="Extra item quantity"
                        min={0}
                        max={1_000_000}
                        step={1}
                        value={item.quantity}
                        onChange={event => {
                          const qty = Number(event.target.value);
                          if (Number.isFinite(qty) && qty >= 0) {
                            onDraftChange({
                              quotationExtras: updateQuotationExtra(extras, item.id, { quantity: qty }),
                            });
                          }
                        }}
                      />
                    </label>
                    <label className="studio-field">
                      <span>Unit</span>
                      <input
                        aria-label="Extra item unit"
                        value={item.unit}
                        maxLength={30}
                        onChange={event =>
                          onDraftChange({
                            quotationExtras: updateQuotationExtra(extras, item.id, {
                              unit: event.target.value || "lot",
                            }),
                          })
                        }
                      />
                    </label>
                    <label className="studio-field">
                      <span>Unit price (KES)</span>
                      <input
                        type="number"
                        aria-label="Extra item unit price"
                        min={0}
                        max={1_000_000_000}
                        step={500}
                        value={item.unitPrice}
                        onChange={event => {
                          const price = Number(event.target.value);
                          if (Number.isFinite(price) && price >= 0) {
                            onDraftChange({
                              quotationExtras: updateQuotationExtra(extras, item.id, { unitPrice: price }),
                            });
                          }
                        }}
                      />
                    </label>
                    <div className="studio-sheet-extra-total">
                      <span>Line total</span>
                      <strong>{money(item.quantity * item.unitPrice)}</strong>
                      <button
                        type="button"
                        className="studio-link"
                        onClick={() =>
                          onDraftChange({ quotationExtras: removeQuotationExtra(extras, item.id) })
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="studio-note">No extra scope items added yet.</p>
            )}
          </div>

          <details className="studio-details" open>
            <summary>Full bill of materials ({coreLines.length + extras.length} lines)</summary>
            <div className="studio-details-body studio-sheet-table-wrap">
              <table className="studio-table">
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col">Qty</th>
                    <th scope="col">Rate</th>
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {coreLines.map(line => (
                    <tr key={line.itemId}>
                      <td>
                        <strong>{line.description}</strong>
                        <small>{line.specification}</small>
                      </td>
                      <td>
                        {Math.round(line.quantity * 10) / 10} {line.unit}
                      </td>
                      <td>{money(line.unitPrice)}</td>
                      <td>{money(line.total)}</td>
                    </tr>
                  ))}
                  {extras.map(extra => (
                    <tr key={`extra-row-${extra.id}`}>
                      <td>
                        <strong>{extra.description}</strong>
                        <small>Custom scope item</small>
                      </td>
                      <td>
                        {extra.quantity} {extra.unit}
                      </td>
                      <td>{money(extra.unitPrice)}</td>
                      <td>{money(extra.quantity * extra.unitPrice)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={3}>Subtotal before VAT</th>
                    <td>{money(sizing.cost.preVat)}</td>
                  </tr>
                  <tr>
                    <th scope="row" colSpan={3}>VAT (16%)</th>
                    <td>{money(sizing.cost.vat)}</td>
                  </tr>
                  <tr>
                    <th scope="row" colSpan={3}>Total estimated cost</th>
                    <td>{money(sizing.cost.total)}</td>
                  </tr>
                  {perKwp !== null && (
                    <tr>
                      <th scope="row" colSpan={3}>Cost per kWp of solar</th>
                      <td>{money(perKwp)} / kWp</td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          </details>
        </>
      ) : (
        <p className="studio-note">Enter valid site power use and system settings above to build the quotation.</p>
      )}
    </section>
  );
}
