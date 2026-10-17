import { afterEach, expect, it, vi } from "vitest";
import { AutoBlockerEngine } from "./auto-blocker";

afterEach(() => vi.unstubAllGlobals());

it("deletes refused analytics cookies on parent domains as well as the current host", () => {
  const writes: string[] = [];
  vi.stubGlobal("window", { location: { hostname: "www.stimapulse.com" } });
  vi.stubGlobal("document", {
    get cookie() { return "_ga=GA1.1.1; __Secure-neon-auth.session_token=x"; },
    set cookie(value: string) { writes.push(value); },
  });
  new AutoBlockerEngine({ necessary: true, functional: false, analytics: false, marketing: false, uncategorized: false }).purgeUnconsentedCookies();
  expect(writes.some(w => w.startsWith("_ga=;") && w.endsWith("domain=.stimapulse.com"))).toBe(true);
  expect(writes.some(w => w.startsWith("_ga=;") && w.endsWith("domain=www.stimapulse.com"))).toBe(true);
  expect(writes.some(w => w.includes("domain=com") || w.includes("domain=.com"))).toBe(false);
  expect(writes.some(w => w.startsWith("__Secure-neon-auth"))).toBe(false);
});
