import { Suspense } from "react";
import { describe, expect, it, vi } from "vitest";

// Any server session access reproduces the production cookie-write failure.
vi.mock("@/lib/auth", () => {
  throw new Error("Cookies can only be modified in a Server Action or Route Handler.");
});
vi.mock("@/lib/config/env", () => ({
  serverEnv: () => ({ PUBLIC_REGISTRATIONS_ENABLED: false }),
}));
vi.mock("@/features/authentication/components/auth-form", () => ({
  AuthForm: () => null,
}));

import SignInPage from "@/app/auth/sign-in/page";
import { AuthForm } from "@/features/authentication/components/auth-form";

describe("sign-in server rendering", () => {
  it("renders the form without invoking cookie-mutating server authentication", () => {
    const page = SignInPage();
    expect(page.type).toBe(Suspense);
    expect(page.props.children.type).toBe(AuthForm);
  });
});
