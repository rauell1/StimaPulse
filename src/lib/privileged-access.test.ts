import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: vi.fn() }));
import { privilegedDenial, PRIVILEGED_REAUTH_MAX_AGE_MS } from "./privileged-access";

const admin = { id: "a", email: "royokola3@gmail.com", emailVerified: true };
const now = Date.parse("2026-09-29T05:00:00Z");
it.each([
  [null, "unauthenticated"],
  [{ user: { ...admin, email: "someone@example.com" }, session: { createdAt: new Date(now) } }, "not_admin"],
  [{ user: { ...admin, emailVerified: false }, session: { createdAt: new Date(now) } }, "email_unverified"],
  [{ user: admin }, "reauthentication_required"],
  [{ user: admin, session: { createdAt: new Date(now - PRIVILEGED_REAUTH_MAX_AGE_MS - 1) } }, "reauthentication_required"],
  [{ user: admin, session: { createdAt: new Date(now + 10 * 60_000) } }, "reauthentication_required"],
  [{ user: admin, session: { createdAt: "not a date" } }, "reauthentication_required"],
  [{ user: admin, session: { createdAt: new Date(now - 60_000).toISOString() } }, null],
])("privilegedDenial(%j) is %s", (session, expected) => {
  expect(privilegedDenial(session as never, now)).toBe(expected);
});
