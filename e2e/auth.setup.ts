import { test as setup } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { generatedAuthState, hasAuthCredentials, hasLiveAuthEndpoint, requireAuth } from "./auth-state";

setup("authenticate the E2E member", async ({ request }) => {
  if (requireAuth && !hasLiveAuthEndpoint) {
    throw new Error("E2E_REQUIRE_AUTH=true requires a live NEON_AUTH_BASE_URL.");
  }
  if (requireAuth && !hasAuthCredentials) {
    throw new Error(
      "E2E_REQUIRE_AUTH=true but E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD are not set. " +
        "Provide non-production credentials to generate authenticated browser state.",
    );
  }
  setup.skip(!hasAuthCredentials, "Set both E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD to generate browser state.");

  const response = await request.post("/api/auth/sign-in/email", {
    data: {
      email: process.env.E2E_AUTH_EMAIL,
      password: process.env.E2E_AUTH_PASSWORD,
    },
  });
  if (response.status() === 503) {
    if (requireAuth) throw new Error("Required authentication coverage failed: auth provider returned 503.");
    setup.skip(true, "Authentication service returned 503 (upstream auth provider unreachable).");
    return;
  }
  if (!response.ok()) {
    // Surface the provider's error code (never the credentials) so a broken
    // CI account is diagnosable from the log: an invalid-credentials code
    // means the E2E_AUTH_EMAIL / E2E_AUTH_PASSWORD secrets or the account in
    // the NEON_AUTH_BASE_URL project need fixing, not the application.
    const body = await response.json().catch(() => null) as { code?: unknown; error?: { code?: unknown; message?: unknown } } | null;
    const code = typeof body?.code === "string" ? body.code : typeof body?.error?.code === "string" ? body.error.code : "no error code";
    const message = typeof body?.error?.message === "string" ? body.error.message.slice(0, 160) : "";
    throw new Error(`E2E sign-in failed with HTTP ${response.status()} (${code}${message ? `: ${message}` : ""}). Check the CI E2E account and its secrets.`);
  }

  await mkdir(dirname(generatedAuthState), { recursive: true });
  await request.storageState({ path: generatedAuthState });
});
