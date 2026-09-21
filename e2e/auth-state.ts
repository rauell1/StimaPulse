import { resolve } from "node:path";

export const generatedAuthState = resolve("test-results/.auth/member.json");
export const hasLiveAuthEndpoint = Boolean(
  process.env.NEON_AUTH_BASE_URL
  && !process.env.NEON_AUTH_BASE_URL.includes("placeholder")
  && !process.env.NEON_AUTH_BASE_URL.includes(".example"),
);
export const hasAuthCredentials = Boolean(
  hasLiveAuthEndpoint
  && process.env.E2E_AUTH_EMAIL?.trim()
  && process.env.E2E_AUTH_PASSWORD?.trim(),
);
export const authenticatedStorageState = process.env.E2E_AUTH_STORAGE_STATE?.trim()
  || (hasAuthCredentials ? generatedAuthState : undefined);

/**
 * When E2E_REQUIRE_AUTH=true the CI run explicitly requires authenticated
 * coverage. Any test that would skip due to missing credentials must instead
 * fail with a clear message so the absence of credentials is surfaced rather
 * than silently omitted.
 */
export const requireAuth = process.env.E2E_REQUIRE_AUTH === "true";
