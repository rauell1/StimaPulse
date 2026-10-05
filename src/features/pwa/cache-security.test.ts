import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

function worker(online = true) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const put = vi.fn();
  const remove = vi.fn();
  const match = vi.fn(async () => new Response("Public offline page"));
  const cache = { put, match: vi.fn(async () => undefined) };
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL, Response, self: { location: { origin: "https://app.example" },
      addEventListener: (name: string, fn: (event: unknown) => void) => { listeners[name] = fn; },
      clients: { claim: vi.fn() }, skipWaiting: vi.fn() },
    caches: { open: async () => cache, match, keys: async () => ["stimapulse-v1.0.0", "other-app"], delete: remove },
    fetch: async () => { if (!online) throw new Error("Offline"); return new Response("Private report"); },
  });
  return { listeners, put, remove, match };
}

describe("service worker tenant data protection", () => {
  it.each(["/workspace/projects/report", "/account", "/exchange/rfq/test", "/api/reports/private.json"])("never caches %s", async path => {
    const w = worker(); let response!: Promise<Response>;
    w.listeners.fetch({ request: { method: "GET", url: `https://app.example${path}`, mode: "navigate" }, respondWith: (p: Promise<Response>) => { response = p; } });
    expect((await response).status).toBe(200); expect(w.put).not.toHaveBeenCalled();
  });
  it("serves only the public offline page after a private navigation fails", async () => {
    const w = worker(false); let response!: Promise<Response>;
    w.listeners.fetch({ request: { method: "GET", url: "https://app.example/workspace", mode: "navigate" }, respondWith: (p: Promise<Response>) => { response = p; } });
    expect(await (await response).text()).toBe("Public offline page");
    expect(w.match).toHaveBeenCalledExactlyOnceWith("/offline.html");
  });
  it("purges the previous private cache without deleting another app's cache", async () => {
    const w = worker(); let done!: Promise<void>;
    w.listeners.activate({ waitUntil: (p: Promise<void>) => { done = p; } }); await done;
    expect(w.remove).toHaveBeenCalledExactlyOnceWith("stimapulse-v1.0.0");
  });
  it("does not use cached API paths disguised as static assets", async () => {
    const w = worker(false); let response!: Promise<Response>;
    w.listeners.fetch({ request: { method: "GET", url: "https://app.example/api/private.json", mode: "cors" }, respondWith: (p: Promise<Response>) => { response = p; } });
    expect((await response).status).toBe(503); expect(w.match).not.toHaveBeenCalled();
  });
});
