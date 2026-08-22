import { resolve } from "node:path";

export const generatedAuthState = resolve("test-results/.auth/member.json");
export const hasAuthCredentials = Boolean(
  process.env.E2E_AUTH_EMAIL?.trim() && process.env.E2E_AUTH_PASSWORD?.trim(),
);
export const authenticatedStorageState = process.env.E2E_AUTH_STORAGE_STATE?.trim()
  || (hasAuthCredentials ? generatedAuthState : undefined);
