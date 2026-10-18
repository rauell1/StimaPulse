import { existsSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { ensureFbq, isRetargetingPath, parseMetaPixelId, RETARGETING_PATHS } from "./meta-pixel";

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
