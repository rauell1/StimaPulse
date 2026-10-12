import { createHash } from "node:crypto";
import { LEGAL_CONTENT_HASHES, LEGAL_SHARED_CONTENT } from "./content-hashes";
import { LEGAL_DOCUMENTS } from "./documents";
import type { LegalOperator } from "./operator";

/** Bind a receipt to the document versions AND the disclosed legal operator. */
export function legalManifest(operator: LegalOperator) {
  const content = { documents: LEGAL_DOCUMENTS, contentHashes: LEGAL_CONTENT_HASHES, sharedContent: LEGAL_SHARED_CONTENT, operator };
  return { ...content, hash: createHash("sha256").update(JSON.stringify(content)).digest("hex") };
}
