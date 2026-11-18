import type { ReactNode } from "react";
import { connection } from "next/server";

/**
 * These pages use the per-request CSP nonce set in src/proxy.ts, so they are
 * rendered at request time. The public marketing pages are prerendered and
 * cached instead (the root layout no longer forces request-time rendering).
 */
export default async function RequestTimeLayout({ children }: { children: ReactNode }) {
  await connection();
  return children;
}
