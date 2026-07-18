import { describe, expect, it } from "vitest";
import { defaultDraft } from "./plan-draft";
import { freshSimulationDraft, restoreSimulationSession, serializeSimulationSession, SIMULATION_SESSION_TTL_MS } from "./simulation-session";

describe("temporary simulation sessions", () => {
  it("restores a valid seeded draft before the inactivity deadline", () => {
    const now = 10_000;
    const draft = { ...defaultDraft(), loadSeed: 42, solarSeed: 91 };
    const restored = restoreSimulationSession(serializeSimulationSession(draft, now, 4), now + 1_000);
    expect(restored?.draft.loadSeed).toBe(42);
    expect(restored?.draft.solarSeed).toBe(91);
    expect(restored?.expiresAt).toBe(now + SIMULATION_SESSION_TTL_MS);
    expect(restored?.dayNumber).toBe(4);
  });

  it("turns fresh entropy into valid reproducible engine seeds", () => {
    const draft = defaultDraft();
    const first = freshSimulationDraft(draft, [0, 2_147_483_646, 4_294_967_295]);
    const second = freshSimulationDraft(draft, [0, 2_147_483_646, 4_294_967_295]);

    expect(first).toEqual(second);
    expect([first.loadSeed, first.solarSeed, first.evSeed]).toEqual([1, 1, 4]);
    expect(first).not.toBe(draft);
  });

  it("rejects a session at or beyond the inactivity deadline", () => {
    const now = 10_000;
    const stored = serializeSimulationSession(defaultDraft(), now);
    expect(restoreSimulationSession(stored, now + SIMULATION_SESSION_TTL_MS)).toBeNull();
    expect(restoreSimulationSession(stored, now + SIMULATION_SESSION_TTL_MS + 1)).toBeNull();
  });

  it("rejects malformed or invalid stored data", () => {
    expect(restoreSimulationSession("not json", Date.now())).toBeNull();
    expect(restoreSimulationSession(JSON.stringify({ version: 2 }), Date.now())).toBeNull();
    expect(restoreSimulationSession(JSON.stringify({ version: 1, updatedAt: Date.now(), draft: {} }), Date.now())).toBeNull();
  });
});
