import { expect, test as setup } from "@playwright/test";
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
  expect(response.ok(), `E2E sign-in failed with HTTP ${response.status()}`).toBe(true);

  await mkdir(dirname(generatedAuthState), { recursive: true });
  await request.storageState({ path: generatedAuthState });
});
