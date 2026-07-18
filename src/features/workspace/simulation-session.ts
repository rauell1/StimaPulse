import { normalizePlanDraft, type PlanDraft } from "./plan-draft";

export const SIMULATION_SESSION_STORAGE_KEY = "safaricharge:simulation-session:v1";
export const SIMULATION_SESSION_TTL_MS = 30 * 60 * 1000;

interface StoredSimulationSession {
  version: 1;
  updatedAt: number;
  draft: PlanDraft;
}

export interface RestoredSimulationSession {
  draft: PlanDraft;
  expiresAt: number;
}

export function serializeSimulationSession(draft: PlanDraft, updatedAt: number): string {
  return JSON.stringify({ version: 1, updatedAt, draft } satisfies StoredSimulationSession);
}

export function restoreSimulationSession(value: string | null, now: number): RestoredSimulationSession | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Partial<StoredSimulationSession>;
    if (parsed.version !== 1 || typeof parsed.updatedAt !== "number") return null;
    if (now - parsed.updatedAt >= SIMULATION_SESSION_TTL_MS) return null;
    const draft = normalizePlanDraft(parsed.draft);
    if (!draft) return null;
    return { draft, expiresAt: parsed.updatedAt + SIMULATION_SESSION_TTL_MS };
  } catch {
    return null;
  }
}
