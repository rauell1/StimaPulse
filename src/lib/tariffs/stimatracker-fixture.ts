/** Synthetic fixture matching the table labels in the supplied PDF, not captured live HTML. */
export function tariffFixture(monthly = false) {
  const rows = [
    ["DC (Domestic Lifeline)", "12.14", "n/a"], ["DC1 (Domestic)", "16.50", "n/a"],
    ["DC2 (Domestic) and IT", "18.57", "n/a"], ["SC1 (Small Commercial)", "12.28", "n/a"],
    ["SC2 (Small Commercial)", "16.30", "n/a"], ["SC3 (Small Commercial)", "Regular: 19.00 TOU: 9.50", "n/a"],
    ["CI1 (Commercial)", "Regular: 13.44 TOU: 6.72", "1,100"],
    ["CI2 (Commercial)", "Regular: 12.16 TOU: 6.08", "700"],
    ["CI3 (Commercial)", "Regular: 11.68 TOU: 5.84", "370"],
  ];
  const monthlyRows = [["FCC", "3.51", "KES/kWh"], ["FERFA", "1.1777", "KES/kWh"],
    ["INFA", "0.48", "KES/kWh"], ["ERC", "0.08", "KES/kWh"], ["WARMA", "0.015", "KES/kWh"],
    ["REP", "5", "%"], ["VAT", "16", "%"]];
  const rowHtml = (values: string[][]) => values.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("");
  return `<h1>Electricity costs in Kenya</h1><p>The current schedule of tariffs is effective from July 2025. Historic tariffs are available here.</p>
    <table><thead><tr><th rowspan="2">Tariff</th><th colspan="2">Charges (KES)</th></tr><tr><th>Energy charge (per kWh)</th><th>Demand charge (per kVA)</th></tr></thead>
    <tbody>${rowHtml(rows)}</tbody></table>
    ${monthly ? `<table><caption>Monthly surcharges October 2026</caption><tr><th>Charge</th><th>Rate</th><th>Unit</th></tr>${rowHtml(monthlyRows)}</table>` : ""}`;
}

/**
 * The /historic monthly table as StimaTracker serves it (November 2026): two
 * heading rows and body cells that are not closed. Values for October and
 * September 2026 are the published ones.
 */
export function historicFixture(rows: Array<[string, string, string, string, string]> = [
  ["2026-10", "3.22", "0.87", "0.48", "0.01"],
  ["2026-09", "3.00", "1.14", "0.48", "0.01"],
]): string {
  const body = rows.map(row => `<tr>${row.map(cell => `\n<td>${cell}`).join("")}\n</tr>`).join("\n");
  return `<html><body><h2 id="monthly-surcharges">Values of FCC, FERFA, IA and WARMA surcharges</h2>
  <table class="table"><thead><tr><th>Period</th><th colspan="4">Surcharge (KES)</th></tr>
  <tr><th></th><th>Fuel Cost Charge</th><th>Foreign Exchange Fluctuation Adjustment</th><th>Inflation Adjustment</th><th>WARMA Levy</th></tr></thead>
  <tbody id="elec-data">${body}</tbody></table></body></html>`;
}
