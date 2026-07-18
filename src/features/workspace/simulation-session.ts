import { normalizePlanDraft, type PlanDraft } from "./plan-draft";

export const SIMULATION_SESSION_STORAGE_KEY = "safaricharge:simulation-session:v1";
export const SIMULATION_SESSION_TTL_MS = 30 * 60 * 1000;

interface StoredSimulationSession {
  version: 1;
  updatedAt: number;
  draft: PlanDraft;
  dayNumber?: number;
}

export interface RestoredSimulationSession {
  draft: PlanDraft;
  expiresAt: number;
  dayNumber: number;
}

export function serializeSimulationSession(draft: PlanDraft, updatedAt: number, dayNumber = 1): string {
  return JSON.stringify({ version: 1, updatedAt, draft, dayNumber } satisfies StoredSimulationSession);
}

export function restoreSimulationSession(value: string | null, now: number): RestoredSimulationSession | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Partial<StoredSimulationSession>;
    if (parsed.version !== 1 || typeof parsed.updatedAt !== "number") return null;
    if (now - parsed.updatedAt >= SIMULATION_SESSION_TTL_MS) return null;
    const draft = normalizePlanDraft(parsed.draft);
    if (!draft) return null;
    const dayNumber = typeof parsed.dayNumber === "number" && Number.isInteger(parsed.dayNumber) && parsed.dayNumber > 0
      ? parsed.dayNumber
      : 1;
    return { draft, expiresAt: parsed.updatedAt + SIMULATION_SESSION_TTL_MS, dayNumber };
  } catch {
    return null;
  }
}

export function freshSimulationDraft(draft: PlanDraft, seedValues: readonly [number, number, number]): PlanDraft {
  const toSeed = (value: number) => (value >>> 0) % 2_147_483_646 + 1;
  return {
    ...draft,
    loadSeed: toSeed(seedValues[0]),
    solarSeed: toSeed(seedValues[1]),
    evSeed: toSeed(seedValues[2]),
  };
}
