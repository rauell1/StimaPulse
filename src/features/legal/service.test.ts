import { afterEach, beforeEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ rows: vi.fn(), values: vi.fn() }));
vi.mock("@/db", () => ({ db: () => ({ select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: mocks.rows }) }) }) }), insert: () => ({ values: mocks.values }) }) }));
import { currentLegalManifest, validateLegalAcceptance, requireCurrentLegalAcceptance, recordSignupAcceptance } from "./service";
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("LEGAL_OPERATOR_TYPE", "individual"); vi.stubEnv("LEGAL_OPERATOR_NAME", "Example founder"); vi.stubEnv("LEGAL_OPERATOR_ADDRESS", "Business address"); vi.stubEnv("LEGAL_CONTACT_EMAIL", "legal@example.com");
  mocks.rows.mockResolvedValue([]); mocks.values.mockReturnValue({ returning: async () => [{createdAt:new Date()}] });
});
afterEach(() => vi.unstubAllEnvs());
it("requires exact current explicit acceptance and rejects client ownership", () => {
  const manifest = currentLegalManifest();
  expect(validateLegalAcceptance({manifestHash:manifest.hash,termsAccepted:true,privacyAcknowledged:true})).toEqual(manifest);
  expect(() => validateLegalAcceptance({manifestHash:manifest.hash,termsAccepted:false,privacyAcknowledged:true})).toThrow();
  expect(() => validateLegalAcceptance({manifestHash:manifest.hash,termsAccepted:true,privacyAcknowledged:true,userId:"forged"})).toThrow();
  expect(() => validateLegalAcceptance({manifestHash:"0".repeat(64),termsAccepted:true,privacyAcknowledged:true})).toThrow("Documents changed");
});
it("fails closed for missing, stale or unavailable acceptance", async () => {
  await expect(requireCurrentLegalAcceptance("user")).rejects.toThrow("Account settings");
  mocks.rows.mockResolvedValue([{metadata:{manifestHash:"stale"}}]); await expect(requireCurrentLegalAcceptance("user")).rejects.toThrow();
  mocks.rows.mockRejectedValue(new Error("secret database error")); await expect(requireCurrentLegalAcceptance("user")).rejects.toThrow("could not be checked");
});
it("admits a current server receipt and invalidates it when the operator changes", async () => {
  const manifest = currentLegalManifest(); mocks.rows.mockResolvedValue([{metadata:{manifestHash:manifest.hash}}]);
  await expect(requireCurrentLegalAcceptance("user")).resolves.toEqual(manifest);
  vi.stubEnv("LEGAL_OPERATOR_NAME", "New operator"); await expect(requireCurrentLegalAcceptance("user")).rejects.toThrow();
});
it("binds signup evidence to the provider's identity, never to submitted claims", async () => {
  const manifest = currentLegalManifest(); await recordSignupAcceptance(Response.json({user:{id:"provider-user",emailVerified:false}}),manifest,"private-invitation");
  expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({authUserId:"provider-user",metadata:expect.objectContaining({channel:"private-invitation",emailVerified:false})}));
  mocks.values.mockClear(); await recordSignupAcceptance(Response.json({error:"no"},{status:400}),manifest,"email-signup"); expect(mocks.values).not.toHaveBeenCalled();
});
it("never records acceptance for an unknown identity or reports success after storage failure", async () => {
  const manifest = currentLegalManifest(); await expect(recordSignupAcceptance(Response.json({}),manifest,"email-signup")).rejects.toThrow();
  mocks.values.mockImplementation(()=>{throw new Error("database down");}); await expect(recordSignupAcceptance(Response.json({user:{id:"user"}}),manifest,"email-signup")).rejects.toThrow();
});
