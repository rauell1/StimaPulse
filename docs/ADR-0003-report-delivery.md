# ADR-0003: Report Delivery Without Object Storage

Date: 2026-07-17 · Status: **Accepted** (Phase 6)

## Context

Phase 6 requires professional reports generated from persisted authoritative runs. The design target (background jobs → private object storage → expiring signed URLs) needs an object-storage provider; none is provisioned (Vercel Blob requires a store + token on the project). Report content, however, is a **pure function of a stored calculation run** — the run row already carries exact inputs, outputs, warnings, and engine/schema/data versions.

## Decision

1. **Server-rendered report document now**: `/workspace/projects/[scenarioId]/report/[runId]` renders the full engineering report from the persisted run (org-fenced, `report.read`). Print stylesheet makes browser print-to-PDF the delivery mechanism. Regenerating from the same run id yields the same document by construction — reproducibility comes from immutability of the run, not from storing a rendered artifact.
2. **Machine-readable export now**: `GET /api/runs/[runId]/export` streams the complete run record (inputs, outputs, versions) as JSON with a content-disposition filename — the reproducibility artifact for external tooling. Requires `report.generate` and writes an audit event.
3. **Private reproducibility artifacts**: when `REPORT_ARTIFACTS_MODE=blob`, a successful run enqueues a separate signed QStash job. The worker writes an immutable private JSON run record to Vercel Blob, records its status in `generated_reports`, and exposes it only through an org-authorized streaming route. Dynamic exports remain the fallback. Background PDF rendering and retention automation remain future format-specific work.

## Consequences

- No storage account is required to ship reports; nothing pretends to be "stored" that isn't.
- Very large future reports (portfolio, multi-scenario) must not use the on-demand path — they are gated on the storage/queue decision (ADR-0002).
- PDF fidelity depends on the browser's print engine until server-side rendering lands with the storage milestone.
