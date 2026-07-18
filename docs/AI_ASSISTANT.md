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

The application uses Vercel AI Gateway through AI SDK. The default model is
`openai/gpt-5.6-terra` and can be changed with `AI_MODEL`. Vercel deployments
use OIDC. Local development may use `AI_GATEWAY_API_KEY`. Without Gateway, the
assistant fails closed while simulations and reports remain available.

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
