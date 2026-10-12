import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { it, expect } from "vitest";
import { LEGAL_DOCUMENTS } from "./documents";
import { LEGAL_CONTENT_HASHES } from "./content-hashes";
it("keeps published document versions, archives and source fingerprints aligned", () => {
  for (const [id, path] of [["terms", "terms"], ["privacy", "privacy"], ["cookies", "cookie-policy"]] as const) {
    const doc = LEGAL_DOCUMENTS[id];
    const source = readFileSync(`src/app/(marketing)/${path}/page.tsx`);
    expect(createHash("sha256").update(source).digest("hex")).toBe(LEGAL_CONTENT_HASHES[id]);
    expect(readFileSync(`docs/legal/published/${doc.version}.tsx.txt`)).toEqual(source);
    expect(doc.version).toContain(doc.updated);
  }
});
