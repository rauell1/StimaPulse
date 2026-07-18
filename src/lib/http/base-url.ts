import { serverEnv } from "@/lib/config/env";

/**
 * Resolves the public origin for building absolute links in emails.
 *
 * Prefers the configured APP_BASE_URL (stable and correct behind proxies);
 * otherwise reconstructs it from forwarded headers so links still work in
 * preview deployments where APP_BASE_URL is not set.
 */
export function baseUrlFromHeaders(headers: Headers): string {
  const configured = serverEnv().APP_BASE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const proto = headers.get("x-forwarded-proto") ?? "https";
  const host =
    headers.get("x-forwarded-host") ?? headers.get("host") ?? "localhost:3000";
  return `${proto}://${host}`;
}
