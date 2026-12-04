# StimaPulse AI assistant

The assistant is an optional explanation layer. It never replaces the domain
engine and never calculates energy, sizing, financial, tariff, weather or
equipment values itself.

## Grounding and tenancy

- `/api/assistant` requires a verified workspace session.
- A requested run is looked up through the caller's organization. A run ID from
  another tenant returns not found.
- Only immutable run inputs, outputs, warnings and engine metadata are supplied.
- Without a selected run, numerical performance or sizing claims are prohibited.
- Current regulations, tariffs and manufacturer claims require sourced data.

## Model and authentication

The application calls NVIDIA's hosted API directly via `@ai-sdk/openai-compatible`
at `https://integrate.api.nvidia.com/v1`. StimaPulse uses only two models (see
[AI models](AI_MODELS.md)). Chat uses `NVIDIA_API_KEY2` (light key, then the heavy key) and the light model
(`AI_MODEL_LIGHT1`), retrying once on the heavy model if the stream fails to start.
There is no paid gateway fallback or automatic key rotation.

## Heavy analysis

`resolveHeavyModel()` selects the heavy model (`AI_MODEL_HEAVY1`), then the light
model once, with `NVIDIA_API_KEY1` (heavy key, then the light key).
This helper is retained for separate analysis workloads; ordinary chat does not
start an extra heavy-model request. Document extraction uses the heavy model (it reads documents),
then the light model, on the same heavy key.

## Usage controls

Use `AI_BILLING_MODE=nvidia-free` for free NVIDIA hosted calls. A database-backed
`AI_DAILY_REQUEST_LIMIT` (default 100 per organization per UTC day) bounds attempts,
including failures. Metered mode remains the default and requires monetary price
and daily budget settings. Both modes keep Redis rate limits, bounded inputs,
1500-token chat output limits and a 45-second provider timeout.
See [Assistant troubleshooting](ASSISTANT_TROUBLESHOOTING.md) for setup and live checks.

## Report automation boundary

Client proposals are deterministic documents generated from persisted runs and
downloaded through print-to-PDF. AI is not required, so facts stay reproducible.

Background PDF generation, scheduled delivery and signed links remain gated on
the queue and private object storage decisions in ADR-0002 and ADR-0003. When
approved, the proposal page becomes the worker render source.

## Deterministic tools and knowledge ingestion

`/api/assistant` exposes four deterministic, zero-hallucination tools (`src/lib/ai/tools/sizing-tools.ts`, bounded by `stepCountIs(5)`):

- `calculateSolarBessSystem`: delegates hybrid PV/BESS sizing to the validated StimaPulse sizing engine (`src/domain/sizing/`).
- `calculateCableSizingIEC`: runs O(1) copper XLPE preliminary cable sizing with IEC 60364-5-52 thermal (`Ca`), grouping (`Cg`), and voltage-drop checks.
- `queryCatalogPricing`: queries the caller's active organization catalog (indicative figures, never live supplier quotes).
- `searchEngineeringStandards`: searches tenant-isolated, RLS-protected `engineering_knowledge_chunks` indexed via `POST /api/ingest/trigger` (`src/app/api/ingest/trigger/route.ts`).

Structured extraction (`supplier-pricelist`, `kplc-tariff`) triggered via `POST /api/ingest/trigger` validates verbatim source evidence on numeric token boundaries and saves review-only candidates (`status = 'review-required'`) without modifying active catalogs or tariffs.

## Next retrieval milestone

Provision a curated, versioned collection for approved standards, manufacturer
manuals and regional datasets. Answers must cite document title, version and
page. Unsourced web content must never be presented as design authority.
