# AI models and resilience

**Two-model rule (owner's standing instruction, 25 November 2026):** StimaPulse
uses exactly two NVIDIA models, a heavy one and a light one, and no other. Do not
add a third model or a per-workload model setting. Bindings live in
`src/lib/ai/nvidia.ts`.

| Setting | Role | Default |
| --- | --- | --- |
| `AI_MODEL_HEAVY1` | Live heavy model | `nvidia/nemotron-3.5-super-vl-120b-a12b` |
| `AI_MODEL_LIGHT1` | Live light model | `nvidia/nemotron-3.5-lightning-30b-a3b` |
| `AI_MODEL_HEAVY2` | Spare heavy model, used only while slot 1 is empty | none |
| `AI_MODEL_LIGHT2` | Spare light model, used only while slot 1 is empty | none |

To rotate a model, change or clear slot 1 on the Worker.

| Workload | First model | Retried once on | Credential |
| --- | --- | --- | --- |
| Assistant chat | Light | Heavy (if the stream fails to start) | `NVIDIA_API_KEY2`, then `NVIDIA_API_KEY1` |
| Run analysis | Heavy | Light (on failure or a cut-off reply) | `NVIDIA_API_KEY1`, then `NVIDIA_API_KEY2` |
| Document extraction | Heavy | Light (on failure or a cut-off reply) | `NVIDIA_API_KEY1`, then `NVIDIA_API_KEY2` |

Every call goes to NVIDIA's hosted endpoint; there are no per-workload model,
key or endpoint settings beyond the two keys above. Only the first parsed key is used. No paid gateway fallback or key
rotation is enabled, and SDK retries are disabled for chat.

Chat has bounded context/output and a 45-second timeout. Provider failures return
safe diagnostic messages with a reference; simulations remain available.
Streaming responses may already have HTTP 200 when a provider error occurs.

Free NVIDIA calls use explicit `AI_BILLING_MODE=nvidia-free` and bounded daily
request reservations. Metered mode uses monetary reservations. Neither setting
proves provider access, remaining credits or model availability.

See [Assistant troubleshooting](ASSISTANT_TROUBLESHOOTING.md) for settings and
small streaming checks of each model. No keys or generated content are printed.
