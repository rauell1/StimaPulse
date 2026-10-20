import { describe, expect, it } from "vitest";
import { customerFormValues, customerInputSchema } from "./schemas";

describe("customerInputSchema", () => {
  it("needs only a name and stores blank details as null", () => {
    const parsed = customerInputSchema.parse({ name: "  Acme Dairy  ", contactName: "", phone: " ", email: "", notes: "" });
    expect(parsed).toEqual({ name: "Acme Dairy", contactName: null, phone: null, email: null, notes: null });
  });

  it("keeps filled in contact details", () => {
    const parsed = customerInputSchema.parse({ name: "Acme", contactName: "Jane", phone: "+254 700 000000", email: "jane@acme.co.ke", notes: "Prefers mornings" });
    expect(parsed.email).toBe("jane@acme.co.ke");
    expect(parsed.phone).toBe("+254 700 000000");
  });

  it("rejects a missing name and a malformed email", () => {
    expect(customerInputSchema.safeParse({ name: " " }).success).toBe(false);
    const bad = customerInputSchema.safeParse({ name: "Acme", email: "not-an-email" });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toBe("Enter a valid email address or leave it blank.");
  });

  it("reads absent form fields as blank", () => {
    const form = new FormData();
    form.set("name", "Acme");
    expect(customerInputSchema.parse(customerFormValues(form))).toEqual({ name: "Acme", contactName: null, phone: null, email: null, notes: null });
  });
});
