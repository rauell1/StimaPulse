import "server-only";

/**
 * Generated report files (keys under reports/) are kept in the Cloudflare R2
 * bucket bound to the Worker as REPORT_ARTIFACTS (wrangler.jsonc). R2 sits next
 * to the Worker, so storing and downloading a report needs no signed request to
 * another provider. Other objects (uploads) stay in object storage.
 *
 * Outside Cloudflare (local development, tests) there is no binding and
 * blob-compat.ts uses object storage for reports too.
 */

/** The parts of an R2 bucket binding used here. */
export interface ReportBucket {
  put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream<Uint8Array>; size: number; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string | string[]): Promise<void>;
}

export const REPORT_KEY_PREFIX = "reports/";

export function isReportKey(key: string): boolean {
  return key.startsWith(REPORT_KEY_PREFIX);
}

/** The REPORT_ARTIFACTS binding on Cloudflare Workers, or null elsewhere. */
export function reportBucket(): ReportBucket | null {
  const context = (globalThis as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")] as
    | { env?: { REPORT_ARTIFACTS?: ReportBucket } }
    | undefined;
  return context?.env?.REPORT_ARTIFACTS ?? null;
}
