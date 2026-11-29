import { TariffSourceError } from "./stimatracker-parser";

export const STIMATRACKER_URL = "https://www.stimatracker.com/";
/** Page that carries the monthly FCC, FERFA, IA and WARMA table. */
export const STIMATRACKER_HISTORIC_URL = "https://www.stimatracker.com/historic";
const MAX_BYTES = 1_000_000;

export async function fetchStimaTracker(fetcher: typeof fetch = fetch, url = STIMATRACKER_URL) {
  const response = await fetcher(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
    headers: {
      Accept: "text/html",
      "Cache-Control": "no-cache",
      "User-Agent": "StimaPulse-TariffMonitor/1.0",
    },
  });
  if (response.status >= 300 && response.status < 400) throw new TariffSourceError("source_unavailable");
  if (!response.ok) throw new TariffSourceError("source_unavailable");
  if (!response.headers.get("content-type")?.includes("text/html")) throw new TariffSourceError("source_format_invalid");
  if (!response.body) throw new Error("Empty source");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let finished = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      size += value.byteLength;
      if (size > MAX_BYTES) throw new Error("Source too large");
      chunks.push(value);
    }
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function fetchStimaTrackerHistoric(fetcher: typeof fetch = fetch) {
  return fetchStimaTracker(fetcher, STIMATRACKER_HISTORIC_URL);
}
