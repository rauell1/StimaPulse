# Assistant troubleshooting

StimaPulse uses only two models: `AI_MODEL_LIGHT1` (default
`nvidia/nemotron-3.5-lightning-30b-a3b`) and `AI_MODEL_HEAVY1` (default
`nvidia/nemotron-3.5-super-vl-120b-a12b`), with spares in `AI_MODEL_LIGHT2` and
`AI_MODEL_HEAVY2`. The assistant uses `NVIDIA_API_KEY2` and the light model. Heavy
analysis uses `NVIDIA_API_KEY1` and the heavy model; each tier falls back to
the other key. Each retries once on the other model. Both call
`https://integrate.api.nvidia.com/v1`; no paid gateway fallback or automatic key
rotation is enabled. Document extraction uses the heavy model and key.

## Free NVIDIA endpoints

Set these on the Worker:

```dotenv
AI_BILLING_MODE=nvidia-free
AI_DAILY_REQUEST_LIMIT=100
AI_MODEL_HEAVY1=nvidia/nemotron-3.5-super-vl-120b-a12b
AI_MODEL_LIGHT1=nvidia/nemotron-3.5-lightning-30b-a3b
```

Bind `NVIDIA_API_KEY1` and `NVIDIA_API_KEY2` securely (one key in either works).
The older names `NVIDIA_HEAVY_API_KEY` and `NVIDIA_API_KEY` still work.
Free mode does not require monetary price/budget variables. It reserves one
request per attempt in the database, up to the configured organization limit per
UTC day; failed/interrupted attempts retain their reservation. Redis rate limits,
input/output bounds and timeouts remain active. The request limit may be 1 to
10000. This mode requires the NVIDIA hosted document endpoint too; it refuses
custom document endpoints. Free-mode configuration does not guarantee remaining
NVIDIA credits, access, service availability, or production-use rights.

## Metered endpoints

The default is `AI_BILLING_MODE=metered`. Set
`AI_INPUT_MICROUSD_PER_MILLION_TOKENS`,
`AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS` and `AI_DAILY_BUDGET_MICROUSD` to positive
integers up to 1,000,000,000. Missing prices block provider calls in this mode.
Use actual provider prices that bound all configured models.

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
| `ai_budget_not_configured` | Select nvidia-free for free NVIDIA endpoints or configure metered prices, then redeploy. |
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

For heavy-model verification, append `--heavy`.

This checks the usage settings and makes one small streaming request using the
same selected key/model/endpoint as chat. It can consume provider quota. It never
prints keys, generated text or raw error bodies. A pass verifies provider access;
then send a dashboard message to verify the complete authenticated request path.
Do not paste secrets into chat or logs. Old deployments retain their previous
environment bindings until redeployed.

## Provider success and usage evidence

The NVIDIA assistant card shows OK after a nonempty successful dashboard response
with the current model, endpoint and credential binding. The recorded model is
NVIDIA's returned response model ID, with the configured ID as a fallback. No
prompts, generated text or credentials are stored as health evidence. A later
failed provider request changes the card to ERROR. Evidence older than 24 hours
or belonging to changed settings shows WARNING until another message succeeds.
This observes real traffic; it does not create background test requests.

Streaming calls request `stream_options.include_usage`. Usage tracking stores
provider-reported token counts; missing values read Not reported, not zero.
Document and heavy-analysis responses also record their returned model IDs.
Historical zero placeholders cannot be reconstructed; the display identifies
legacy zero/zero counts as unreported while preserving any known total.
