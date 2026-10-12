import { describe, it, expect } from "vitest";
import { legalOperatorConfiguration } from "./operator";
import { legalManifest } from "./manifest";
const individual = { LEGAL_OPERATOR_TYPE: "individual", LEGAL_OPERATOR_NAME: "Example founder", LEGAL_OPERATOR_ADDRESS: "Approved correspondence address", LEGAL_CONTACT_EMAIL: "privacy@example.com" };
describe("legal operator setup", () => {
  it("does not invent incorporation from a brand or missing environment", () => {
    expect(legalOperatorConfiguration({}).operator).toBeNull();
    expect(legalOperatorConfiguration(individual).operator?.type).toBe("individual");
    expect(legalOperatorConfiguration({ ...individual, LEGAL_OPERATOR_TYPE: "company" }).missing).toContain("registrationNumber");
  });
  it("binds receipts to identity as well as document versions", () => {
    const operator = legalOperatorConfiguration(individual).operator!;
    const manifest = legalManifest(operator);
    expect(legalManifest(operator)).toEqual(manifest);
    expect(legalManifest({ ...operator, type: "company", name: "Example Limited", registrationNumber: "PVT-EXAMPLE" }).hash).not.toBe(manifest.hash);
    expect(legalManifest({ ...operator, email: "new@example.com" }).hash).not.toBe(manifest.hash);
  });
  it("rejects missing addresses, wrong types and malformed contacts", () => {
    expect(legalOperatorConfiguration({ ...individual, LEGAL_OPERATOR_ADDRESS: " " }).operator).toBeNull();
    expect(legalOperatorConfiguration({ ...individual, LEGAL_CONTACT_EMAIL: "not-email" }).operator).toBeNull();
    expect(legalOperatorConfiguration({ ...individual, LEGAL_OPERATOR_TYPE: "limited" }).operator).toBeNull();
  });
});
