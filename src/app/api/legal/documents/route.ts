import { currentLegalManifest, LegalAcceptanceError } from "@/features/legal/service";
export function GET() {
  try { return Response.json({ manifest: currentLegalManifest() }, { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return Response.json({ error: error instanceof LegalAcceptanceError ? error.message : "Legal documents are unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
