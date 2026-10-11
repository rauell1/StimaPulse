# Assistant troubleshooting

Having two NVIDIA keys does not enable failover. The assistant currently selects
`NVIDIA_DOCUMENT_API_KEY`, `NVIDIA_DOCUMENT_MODEL` (default `openai/gpt-oss-20b`)
and `NVIDIA_DOCUMENT_BASE_URL` when the document key is present. Otherwise it uses
`NVIDIA_API_KEY` and `meta/llama-3.1-70b-instruct` at
`https://integrate.api.nvidia.com/v1`. Document extraction requires its dedicated
key. No paid gateway fallback is enabled. Keys are server secrets.

## Settings required before a provider call

Set these in Vercel for the deployment environment, then redeploy:

- `AI_INPUT_MICROUSD_PER_MILLION_TOKENS`
- `AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS`
- `AI_DAILY_BUDGET_MICROUSD`

All three must be positive integers no greater than 1,000,000,000. One USD is
1,000,000 micro-USD. Use prices that conservatively cover every configured AI
model and a daily budget that admits an individual reservation. For example,
$1 per million tokens is `1000000`; a $5 daily allowance is `5000000`.
These are unit examples, not NVIDIA pricing recommendations. Do not invent
provider prices or disable the budget guard to make chat work. Interrupted calls
retain their reservation because their usage may be unknown.

The authenticated workspace, database migrations, and production Redis rate
limiter must also be working. A configured credential does not prove access.

## Find the failure

The admin Environment Health page shows the selected assistant model/credential
and a separate AI usage budget check. Missing or invalid budget settings appear
as an error instead of allowing a configured key to suggest that chat is ready.

Send one short message in the deployed dashboard. If it fails, copy the reference
shown in the chat panel and search Vercel function logs for that reference.
`assistant generation failed` contains only the diagnostic code, phase, selected
model and provider HTTP status, without prompts, keys or provider bodies.

| Code | Action |
| --- | --- |
| `ai_budget_not_configured` | Set the three budget settings above and redeploy. |
| `ai_configuration_invalid` | Validate operational settings and numeric ranges. |
| `ai_credentials_missing` | Bind the selected provider credential and redeploy. |
| `provider_access_denied` | Check the selected key's validity and model access. |
| `provider_request_rejected` | Check model ID, endpoint ending in `/v1`, and request compatibility. |
| `provider_rate_limited` | Check provider quota and rate limits. |
| `provider_timeout` | Check provider latency and availability. Calls stop after 45 seconds. |
| `assistant_unavailable` | Check database reservations and provider connectivity using the logged phase. |

Errors after streaming begins use the same safe messages and reference. HTTP
status may already be 200 when a streaming provider fails. A daily application
budget rejection returns 429 and does not contact the provider.

## Small provider verification

On a trusted machine, configure the same settings as the deployment securely in
`.env.local` and run:

```powershell
node --env-file=.env.local scripts/check-assistant.mjs
```

This checks the budget settings and makes one small streaming request using the
same selected key/model/endpoint as chat. It can consume provider quota. It never
prints keys, generated text or raw error bodies. A pass verifies provider access;
then send a dashboard message to verify the complete authenticated request path.
Do not paste secrets into chat or logs. Old deployments retain their previous
environment bindings until redeployed.
