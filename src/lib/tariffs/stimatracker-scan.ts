import { TariffSourceError } from "./stimatracker-parser";

export const STIMATRACKER_URL = "https://www.stimatracker.com/";
const MAX_BYTES = 1_000_000;

export async function fetchStimaTracker(fetcher: typeof fetch = fetch) {
  const response = await fetcher(STIMATRACKER_URL, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000),
    headers: { Accept: "text/html", "User-Agent": "StimaPulse-TariffMonitor/1.0" },
  });
  if (!response.ok) throw new TariffSourceError("source_unavailable");
  if (!response.headers.get("content-type")?.includes("text/html")) throw new TariffSourceError("source_format_invalid");
  if (!response.body) throw new Error("Empty source");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) throw new Error("Source too large");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks).toString("utf8");
}
