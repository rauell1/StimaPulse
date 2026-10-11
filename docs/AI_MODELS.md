# AI models and resilience

Actual workload bindings are selected in `src/lib/ai/nvidia.ts`:

| Workload | Default model | Credential |
| --- | --- | --- |
| Chat | `meta/llama-3.2-11b-vision-instruct` | `NVIDIA_API_KEY` |
| Heavy helper | `meta/llama-3.2-90b-vision-instruct` | `NVIDIA_HEAVY_API_KEY` or chat key |
| Document extraction | `openai/gpt-oss-20b` | `NVIDIA_DOCUMENT_API_KEY` |

Chat and heavy IDs are configurable with `NVIDIA_CHAT_MODEL` and
`NVIDIA_HEAVY_MODEL`. Document extraction has independent model/endpoint settings.
When no chat key exists, chat retains the document configuration if available.

The role registry is descriptive; it does not enable runtime fallbacks. Only the
first parsed key is used. No paid gateway fallback, key rotation or automatic
model failover is enabled. SDK retries are disabled for chat.

Chat has bounded context/output and a 45-second timeout. Provider failures return
safe diagnostic messages with a reference; simulations remain available.
Streaming responses may already have HTTP 200 when a provider error occurs.

Free NVIDIA calls use explicit `AI_BILLING_MODE=nvidia-free` and bounded daily
request reservations. Metered mode uses monetary reservations. Neither setting
proves provider access, remaining credits or model availability.

See [Assistant troubleshooting](ASSISTANT_TROUBLESHOOTING.md) for settings and
small streaming checks of each model. No keys or generated content are printed.
