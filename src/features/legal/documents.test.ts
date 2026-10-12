import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { it, expect } from "vitest";
import { LEGAL_DOCUMENTS } from "./documents";
import { LEGAL_CONTENT_HASHES, LEGAL_SHARED_CONTENT } from "./content-hashes";
it("keeps published document versions, archives and source fingerprints aligned", () => {
  for (const [id, path] of [["terms", "terms"], ["privacy", "privacy"], ["cookies", "cookie-policy"]] as const) {
    const doc = LEGAL_DOCUMENTS[id];
    const source = readFileSync(`src/app/(marketing)/${path}/page.tsx`);
    expect(createHash("sha256").update(source).digest("hex")).toBe(LEGAL_CONTENT_HASHES[id]);
    expect(readFileSync(`docs/legal/published/${doc.version}.tsx.txt`)).toEqual(source);
    expect(doc.version).toContain(doc.updated);
  }
});

it("covers archived shared disclosures in the acceptance fingerprint", () => {
  const source = readFileSync("src/features/legal/legal-page-shell.tsx");
  expect(createHash("sha256").update(source).digest("hex")).toBe(LEGAL_SHARED_CONTENT.sha256);
  expect(readFileSync(LEGAL_SHARED_CONTENT.archive)).toEqual(source);
});
