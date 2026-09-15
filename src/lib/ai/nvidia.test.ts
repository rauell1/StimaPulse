import { describe, expect, it, beforeEach } from "vitest";
import {
  classifyStatus,
  parseKeys,
  markKeyCooldown,
  isKeyCoolingDown,
  clearKeyCooldowns,
} from "./nvidia";
import { AI_ROLES } from "./models";

describe("parseKeys", () => {
  it("returns an empty list when unset", () => {
    expect(parseKeys(undefined)).toEqual([]);
    expect(parseKeys("")).toEqual([]);
  });

  it("splits comma, newline, and space separated lists with quotes and trims", () => {
    expect(parseKeys('k1, k2 , "k3"\nk4; k5')).toEqual(["k1", "k2", "k3", "k4", "k5"]);
  });

  it("drops empty entries and deduplicates stray keys", () => {
    expect(parseKeys("k1,,k2, k1, ,")).toEqual(["k1", "k2"]);
  });
});

describe("keyCooldowns", () => {
  beforeEach(() => {
    clearKeyCooldowns();
  });

  it("tracks key cooldown timestamps accurately", () => {
    expect(isKeyCoolingDown("key1")).toBe(false);
    markKeyCooldown("key1", 5000);
    expect(isKeyCoolingDown("key1")).toBe(true);
  });
});

describe("classifyStatus", () => {
  it("treats 2xx as success", () => {
    expect(classifyStatus(200)).toBe("ok");
    expect(classifyStatus(204)).toBe("ok");
  });

  it("rotates to the next key on rate limits, auth, and server errors", () => {
    for (const status of [401, 403, 408, 409, 425, 429, 500, 502, 503, 504]) {
      expect(classifyStatus(status)).toBe("retry-key");
    }
  });

  it("moves to the next model on 404, 400, 410, or 422 errors", () => {
    expect(classifyStatus(404)).toBe("next-model");
    expect(classifyStatus(400)).toBe("next-model");
    expect(classifyStatus(410)).toBe("next-model");
    expect(classifyStatus(422)).toBe("next-model");
  });
});

describe("AI_ROLES", () => {
  it("gives every role a non-empty ordered model list", () => {
    for (const role of Object.values(AI_ROLES)) {
      expect(role.models.length).toBeGreaterThan(0);
      expect(new Set(role.models).size).toBe(role.models.length);
    }
  });

  it("keeps a reliable fallback in the assistant chain", () => {
    const models = AI_ROLES.assistant.models;
    expect(models[0]).toContain("nemotron-super");
    expect(models).toContain("meta/llama-3.3-70b-instruct");
    expect(models.at(-1)).toContain("nemotron-nano");
  });
});
