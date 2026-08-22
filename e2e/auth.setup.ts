import { expect, test as setup } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { generatedAuthState, hasAuthCredentials } from "./auth-state";

setup("authenticate the E2E member", async ({ request }) => {
  setup.skip(!hasAuthCredentials, "Set both E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD to generate browser state.");

  const response = await request.post("/api/auth/sign-in/email", {
    data: {
      email: process.env.E2E_AUTH_EMAIL,
      password: process.env.E2E_AUTH_PASSWORD,
    },
  });
  expect(response.ok(), `E2E sign-in failed with HTTP ${response.status()}`).toBe(true);

  await mkdir(dirname(generatedAuthState), { recursive: true });
  await request.storageState({ path: generatedAuthState });
});
