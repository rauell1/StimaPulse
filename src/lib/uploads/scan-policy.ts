export const SCAN_MAX_ATTEMPTS = 3;
export const SCAN_LEASE_MS = 300_000;
export const SCAN_MAX_BYTES = 20 * 1024 * 1024;
/**
 * Status of an upload released without a malware scan while scanning is
 * disabled (src/lib/uploads/release-unscanned.ts). Kept separate from "clean"
 * so unscanned files can be found and rescanned later.
 */
export const UNSCANNED_STATUS = "unscanned";
/** True when an upload may be used: scanned clean, or released while scanning is disabled. */
export function isVerifiedClean(asset: { scanStatus: string; scanVerifiedAt?: Date | null }) {
  return (asset.scanStatus === "clean" || asset.scanStatus === UNSCANNED_STATUS) && Boolean(asset.scanVerifiedAt);
}
export function scanMessage(status: string) {
  if (status === "infected") return "This file was rejected by the malware scanner.";
  if (status === "failed") return "Security scanning failed after repeated attempts. Contact support or upload the file again.";
  return "Waiting for security scanning. Analysis will start after the file passes. The scanner may be offline.";
}
