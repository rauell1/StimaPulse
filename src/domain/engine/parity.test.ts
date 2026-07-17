import { describe, expect, it } from "vitest";
import { runPreview, runAuthoritativeServer } from "./index";
import { allFixtures } from "./fixtures";

/**
 * Cross-engine parity gate (ADR-0002): the browser preview engine and the
 * authoritative server engine must produce IDENTICAL physics and finance
 * for identical inputs — only the metadata stamp may differ. When a Python
 * engine arrives it must pass this same suite within the per-output
 * tolerances of docs/V1_FEATURE_PARITY.md.
 */

describe("preview ↔ authoritative server parity", () => {
  for (const fixture of allFixtures()) {
    it(`${fixture.id} ${fixture.name}: outputs identical, stamps differ`, () => {
      const preview = runPreview(fixture.inputs);
      const server = runAuthoritativeServer(fixture.inputs);

      expect(server.hours).toEqual(preview.hours);
      expect(server.dispatch).toEqual(preview.dispatch);
      expect(server.financial).toEqual(preview.financial);
      expect(server.warnings).toEqual(preview.warnings);

      expect(preview.metadata.authority).toBe("preview");
      expect(server.metadata.authority).toBe("authoritative");
      expect(server.metadata.engineName).toBe("safaricharge-server-ts");
      expect(server.metadata.engineVersion).toBe(preview.metadata.engineVersion);
      expect(server.metadata.schemaVersion).toBe(preview.metadata.schemaVersion);
    });
  }
});
