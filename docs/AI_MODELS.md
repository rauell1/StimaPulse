# AI models and resilience

How SafariCharge uses NVIDIA models, when each runs, and why AI can never take
the site down.

## Where AI runs

AI is confined to a few server routes (today: the energy assistant at
`src/app/api/assistant/route.ts`). No page render depends on AI. If AI is slow,
rate limited, or entirely down, those routes degrade or return a clean error and
the rest of the site is unaffected.

## Configuration

- `NVIDIA_API_KEY` - a comma-separated list of NVIDIA keys, e.g.
  `key1,key2,key3`. The free tier is rate limited, so multiple keys are rotated
  to spread load. Optional: with no keys, AI falls back to the gateway model.
- `AI_MODEL` / `AI_GATEWAY_API_KEY` - the Vercel AI Gateway fallback used only
  when `NVIDIA_API_KEY` is absent.

Endpoint: NVIDIA's OpenAI-compatible API at `https://integrate.api.nvidia.com/v1`
via `@ai-sdk/openai-compatible`.

## Roles (specialized instructions and when they operate)

Models are chosen by ROLE, defined in `src/lib/ai/models.ts`. Each role has an
ordered model list: primary first, then fallbacks.

| Role | When it runs | Model chain (primary first) |
| --- | --- | --- |
| `assistant` | Live: the in-app energy assistant chat | `nvidia/llama-3.3-nemotron-super-49b-v1.5` -> `meta/llama-3.3-70b-instruct` -> `nvidia/nvidia-nemotron-nano-9b-v2` |
| `draft` | Phase 3 broadcast automation (drafts marketing copy for human approval) | `nvidia/nemotron-3-super-120b-a12b` -> `nvidia/llama-3.3-nemotron-super-49b-v1.5` -> `meta/llama-3.3-70b-instruct` |
| `safety` | Optional pre-check on drafted copy | `nvidia/llama-3.1-nemotron-safety-guard-8b-v3` |

The `assistant` chain ends in a small, fast model so chat still answers under
load. The `draft` chain starts larger for richer copy. Confirm exact model ids
against the NVIDIA catalog if any are renamed; an unknown id simply falls through
to the next entry.

## Resilience (no downtime due to AI)

The resilient client (`src/lib/ai/nvidia.ts`) does failover at the HTTP layer,
before any bytes stream to the client, so it works for streaming responses:

1. For each request it starts at a rotating key and tries the primary model.
2. On a rate limit, auth error, timeout, or 5xx it moves to the next key.
3. On a 404 (model unavailable) it moves to the next model and resets keys.
4. A genuine 400-class request error is surfaced immediately (not retried).
5. Each attempt has a 30-second timeout so a hung key cannot block a response.
6. If every key and model fails, the assistant route returns a clean error and
   the site stays up.
7. If `NVIDIA_API_KEY` is unset, it falls back to the gateway `AI_MODEL`.

The SDK's own retry loop is disabled (`maxRetries: 0`); the client's fetch owns
all retries so behavior is centralized and predictable.

## No em or en dashes in AI output

Language models emit em dashes constantly. A prompt instruction is not enough.
Any AI text that becomes persisted or displayed product copy (for example
Phase 3 drafted email) must pass through `stripProhibitedDashes`
(`src/lib/ai/sanitize.ts`) before it is saved or shown. Streaming assistant chat
is exempt because it is transient and not brand copy.
