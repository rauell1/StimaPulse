import { existsSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { ensureFbq, isRetargetingLocation, isRetargetingPath, parseMetaPixelId, RETARGETING_PATHS } from "./meta-pixel";

afterEach(() => vi.unstubAllGlobals());

it("sends events from public pages only", () => {
  for (const path of ["/", "/pricing", "/articles/solar-payback-period-kenya", "/solar/nakuru", "/tools/solar-calculator", "/auth/sign-in", "/auth/register"]) {
    expect(isRetargetingPath(path), path).toBe(true);
  }
  for (const path of [
    null, "", "/workspace", "/workspace/projects/abc", "/account", "/exchange/rfq/abc", "/api/contact",
    "/auth/reset-password", "/auth/invite", "/team-invitation", "/newsletter/confirm", "/newsletter/unsubscribe",
    "/waitlist/confirm", "/privacy", "/pricingx", "/solarx",
  ]) {
    expect(isRetargetingPath(path), String(path)).toBe(false);
  }
});

it("lists only routes that exist", () => {
  for (const path of RETARGETING_PATHS) {
    const dir = path.startsWith("/auth/") ? `src/app${path}` : `src/app/(marketing)${path === "/" ? "" : path}`;
    expect(existsSync(`${dir}/page.tsx`), path).toBe(true);
  }
});

it("accepts numeric pixel IDs only", () => {
  expect(parseMetaPixelId(" 123456789012345 ")).toBe("123456789012345");
  for (const value of [undefined, "", "your-pixel-id", "\"123456789\"", "123"]) expect(parseMetaPixelId(value)).toBeNull();
});

it("queues commands as arguments objects until fbevents.js loads, then forwards them", () => {
  vi.stubGlobal("window", {} as Window);
  const fbq = ensureFbq();
  expect(ensureFbq()).toBe(fbq);
  fbq("init", "123456789");
  const [queued] = fbq.queue as IArguments[];
  expect(Object.prototype.toString.call(queued)).toBe("[object Arguments]");
  expect([...queued]).toEqual(["init", "123456789"]);
  const callMethod = vi.fn();
  fbq.callMethod = callMethod;
  fbq("track", "PageView");
  expect(callMethod).toHaveBeenCalledWith("track", "PageView");
});

it("sends nothing when the URL carries anything but campaign tags", () => {
  expect(isRetargetingLocation("/pricing", "")).toBe(true);
  expect(isRetargetingLocation("/pricing", "?utm_source=facebook&utm_campaign=oct&fbclid=abc")).toBe(true);
  expect(isRetargetingLocation("/auth/sign-in", "?next=%2Fexchange%2Frfq%2Fabc%3Ftoken%3Dsecret")).toBe(false);
  expect(isRetargetingLocation("/auth/sign-in", "?next=%2Fteam-invitation")).toBe(false);
  expect(isRetargetingLocation("/contact", "?email=someone%40example.com")).toBe(false);
  expect(isRetargetingLocation("/workspace", "")).toBe(false);
});
