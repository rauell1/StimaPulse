import { describe, expect, it } from "vitest";
import { inspectWorkspace, summarizeChecks } from "./workspace-doctor.mjs";

const completeEnvironment = {
  NEON_AUTH_BASE_URL: "https://auth.example.test",
  NEON_AUTH_COOKIE_SECRET: "not-a-real-secret",
  DATABASE_URL: "postgresql://example.test/app",
  TEST_DATABASE_URL: "postgresql://example.test/test",
};

describe("workspace doctor", () => {
  it("passes a fully configured workspace without exposing values", () => {
    const checks = inspectWorkspace({
      nodeVersion: "24.1.0",
      environment: completeEnvironment,
      git: (args: string[]) => args[0] === "remote" ? "git@example.test:app.git" : "origin/main",
    });

    expect(summarizeChecks(checks)).toEqual({ failures: 0, warnings: 0 });
    expect(JSON.stringify(checks)).not.toContain("not-a-real-secret");
    expect(JSON.stringify(checks)).not.toContain("postgresql://");
  });

  it("warns for local configuration gaps and fails an unsupported Node version", () => {
    const checks = inspectWorkspace({ nodeVersion: "20.8.0", environment: {}, git: () => "" });

    expect(summarizeChecks(checks)).toEqual({ failures: 1, warnings: 6 });
  });

  it("fails missing Redis credentials in production mode", () => {
    const checks = inspectWorkspace({
      nodeVersion: "24.1.0",
      environment: { ...completeEnvironment, NODE_ENV: "production" },
      git: (args: string[]) => args[0] === "remote" ? "git@example.test:app.git" : "origin/main",
    });

    expect(summarizeChecks(checks)).toEqual({ failures: 2, warnings: 0 });
  });
});
