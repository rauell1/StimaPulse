import { expect, it } from "vitest";
import { baseFixture } from "@/domain/engine/fixtures";
import { assumptionFingerprint, evidenceIdentity, runIdempotencyKey } from "./calculation-identity";
import { calculationDatabaseCode } from "./calculation-errors";
it("ignores JSON key order and review attribution while detecting actual model changes", () => {
  const inputs = baseFixture();
  const reordered = Object.fromEntries(Object.entries(inputs).reverse()) as typeof inputs;
  expect(assumptionFingerprint(reordered)).toBe(assumptionFingerprint(inputs));
  expect(assumptionFingerprint({ ...inputs, inverter: { ...inputs.inverter, acKw: inputs.inverter.acKw + 1 } })).not.toBe(assumptionFingerprint(inputs));
  expect(assumptionFingerprint({ ...inputs, tariff: { ...inputs.tariff, evidence: { sourceUrl: "https://example.com/tariff", reviewedBy: "other", reviewedAt: "2026-10-12", effectiveFrom: "2026-10-01", effectiveTo: null } } })).toBe(assumptionFingerprint(inputs));
});
it("separates workspaces/scenarios and versions while keeping empty expiry forms equivalent", () => {
  const form = new FormData(); const blank = new FormData(); blank.set("tariffEffectiveTo", "");
  expect(evidenceIdentity(form)).toBe(evidenceIdentity(blank));
  blank.set("tariffSourceDescription", "  ");
  expect(evidenceIdentity(blank)).toBe(evidenceIdentity(form));
  const described = new FormData(); described.set("tariffSourceDescription", "KPLC bill for September 2026");
  expect(evidenceIdentity(described)).not.toBe(evidenceIdentity(form));
  expect(runIdempotencyKey("first", "set", "evidence")).not.toBe(runIdempotencyKey("second", "set", "evidence"));
  expect(runIdempotencyKey("first", "set", "evidence")).not.toBe(runIdempotencyKey("first", "new-set", "evidence"));
});
it("finds database conflict codes through driver wrappers without relying on SQL messages", () => {
  expect(calculationDatabaseCode({ cause: { code: "23505" } })).toBe("23505");
  expect(calculationDatabaseCode(new Error("not a database constraint"))).toBeNull();
});
