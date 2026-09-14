import { expect, it } from "vitest";
import { isExpectedDeployment } from "./deployment-probe";
it("requires a healthy response with the exact full commit, not a prefix or stale build", () => {
  const sha = "a".repeat(40);
  expect(isExpectedDeployment({ status: "ok", commit: sha }, sha)).toBe(true);
  for (const body of [null, {}, { status: "ok" }, { status: "ok", commit: sha.slice(0, 12) }, { status: "ok", commit: "b".repeat(40) }, { status: "error", commit: sha }]) {
    expect(isExpectedDeployment(body, sha)).toBe(false);
  }
  expect(isExpectedDeployment({ status: "ok", commit: "abc" }, "abc")).toBe(false);
});
