# SafariCharge AI assistant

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
(see `src/lib/ai/nvidia.ts`), authenticated with `NVIDIA_API_KEY`. The model is
pinned to `nvidia/nemotron-3.5-lightning-30b-a3b`, chosen for low latency on
NVIDIA's free endpoint tier. Output streams through a sanitizer that strips any
em or en dashes the model emits, matching the project's no-dash rule. Without a
configured key, the assistant fails closed while simulations and reports remain
available.

## Per-run deep analysis

Live chat always uses the fast Lightning model above. Separately, a heavier
model (`meta/llama-3.2-90b-vision-instruct`, via `resolveHeavyModel()`) can
produce a one-time deep-dive analysis of a calculation run's inputs, dispatch
and financial outputs. It authenticates with `NVIDIA_HEAVY_API_KEY` when set
(falling back to `NVIDIA_API_KEY` otherwise), so its key/quota can be managed
separately from the chat model's.

This runs at most once per run: `getOrCreateRunAnalysis()`
(`src/features/workspace/run-analysis.ts`) checks the run's cached
`ai_analysis` column first, and only invokes the heavy model when it's empty,
persisting the result immediately after. The assistant route reads this
cached text into the light model's context as `priorDeepAnalysis`, so only
the first assistant message on a given run pays the heavy model's latency -
every later message about that run stays on the fast model alone.

## Report automation boundary

Client proposals are deterministic documents generated from persisted runs and
downloaded through print-to-PDF. AI is not required, so facts stay reproducible.

Background PDF generation, scheduled delivery and signed links remain gated on
the queue and private object storage decisions in ADR-0002 and ADR-0003. When
approved, the proposal page becomes the worker render source.

## Next retrieval milestone

Provision a curated, versioned collection for approved standards, manufacturer
manuals and regional datasets. Answers must cite document title, version and
page. Unsourced web content must never be presented as design authority.
