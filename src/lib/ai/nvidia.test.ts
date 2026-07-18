import { describe, expect, it } from "vitest";
import { classifyStatus, parseKeys } from "./nvidia";
import { AI_ROLES } from "./models";

describe("parseKeys", () => {
  it("returns an empty list when unset", () => {
    expect(parseKeys(undefined)).toEqual([]);
    expect(parseKeys("")).toEqual([]);
  });

  it("splits a comma-separated list and trims", () => {
    expect(parseKeys("k1, k2 ,k3")).toEqual(["k1", "k2", "k3"]);
  });

  it("drops empty entries from stray commas", () => {
    expect(parseKeys("k1,,k2, ,")).toEqual(["k1", "k2"]);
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

  it("moves to the next model on 404", () => {
    expect(classifyStatus(404)).toBe("next-model");
  });

  it("surfaces genuine request errors", () => {
    expect(classifyStatus(400)).toBe("surface");
    expect(classifyStatus(422)).toBe("surface");
  });
});

describe("AI_ROLES", () => {
  it("gives every role a non-empty ordered model list", () => {
    for (const role of Object.values(AI_ROLES)) {
      expect(role.models.length).toBeGreaterThan(0);
      expect(new Set(role.models).size).toBe(role.models.length);
    }
  });

  it("keeps a fast fallback last in the assistant chain", () => {
    const models = AI_ROLES.assistant.models;
    expect(models[0]).toContain("nemotron-super");
    expect(models.at(-1)).toContain("nano");
  });
});
