import { readCsv, csvNumber } from "./delimited-text";
import { monitoringReadingSchema } from "./solar-science";

/** Original readings remain in the uploaded file; null means missing, never zero. */
export function parseSolarReadings(csv: string) {
  if (csv.length > 2_000_000) throw new Error("Use a CSV smaller than 2 MB.");
  const rows = readCsv(csv);
  const header = rows[0] ?? [];
  if (new Set(header).size !== header.length || !["timestamp", "solar_kw"].every(key => header.includes(key))) throw new Error("CSV needs timestamp and solar_kw columns.");
  if (rows.length < 3 || rows.length > 35137) throw new Error("Provide 2 to 35,136 readings.");
  const cell = (row: string[], key: string) => row[header.indexOf(key)];
  return rows.slice(1).map(row => monitoringReadingSchema.parse({
    timestamp: cell(row, "timestamp"), solarKw: cell(row, "solar_kw") === "" ? null : csvNumber(cell(row, "solar_kw"), "solar_kw"),
    ...Object.fromEntries([["poa_wm2", "poaWm2"], ["ambient_temp_c", "ambientTempC"], ["wind_mps", "windMps"]].filter(([key]) => header.includes(key)).map(([key, name]) => [name, cell(row, key) === "" ? null : csvNumber(cell(row, key), key)])),
  }));
}
