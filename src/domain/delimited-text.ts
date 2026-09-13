/** Bounded CSV reader supporting quoted delimiters, newlines and escaped quotes. */
export function readCsv(text: string): string[][] {
  if (text.length > 10_000_000) throw new Error("CSV exceeds the 10 MB text limit.");
  const input = text.replace(/^\uFEFF/, "");
  const delimiter = input.slice(0, input.indexOf("\n") < 0 ? undefined : input.indexOf("\n")).includes(";") ? ";" : ",";
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === delimiter || c === "\n")) {
      row.push(cell.trim()); cell = "";
      if (c === "\n") { if (row.some(Boolean)) rows.push(row); row = []; }
    } else cell += c;
  }
  if (quoted) throw new Error("Unclosed CSV quote.");
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  if (rows.length > 110_000) throw new Error("CSV exceeds 110,000 rows.");
  if (rows.some(r => r.length !== rows[0].length)) throw new Error("CSV rows must have the same number of columns.");
  return rows;
}

export function csvNumber(value: string, label: string): number {
  const normalized = value.trim().replace(",", ".");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) throw new Error(`${label}: invalid number.`);
  const number = Number(normalized);
  if (!Number.isFinite(number)) throw new Error(`${label}: invalid number.`);
  return number;
}
