import { afterEach, expect, it, vi } from "vitest";
import { streamText } from "ai";
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ NVIDIA_API_KEY: "test-key", NVIDIA_CHAT_MODEL: "meta/llama-3.2-11b-vision-instruct" }) }));
import { resolveModel } from "./nvidia";
afterEach(() => vi.unstubAllGlobals());
it("requests streamed usage and reads the model and token counts returned by NVIDIA", async () => {
  const chunk = (data: unknown) => `data: ${JSON.stringify(data)}\n\n`;
  const base = { id: "reply", created: 1791700000, model: "provider-returned-model" };
  const body = chunk({ ...base, choices: [{ index: 0, delta: { role: "assistant", content: "Hello" }, finish_reason: null }] })
    + chunk({ ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })
    + chunk({ ...base, choices: [], usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 } })
    + "data: [DONE]\n\n";
  const fetcher = vi.fn().mockResolvedValue(new Response(body, { headers: { "content-type": "text/event-stream" } }));
  vi.stubGlobal("fetch", fetcher);
  const result = streamText({ model: resolveModel(), prompt: "Hello", maxRetries: 0 });
  expect(await result.text).toBe("Hello");
  expect(await result.usage).toMatchObject({ inputTokens: 12, outputTokens: 3, totalTokens: 15 });
  expect((await result.response).modelId).toBe("provider-returned-model");
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({ model: "meta/llama-3.2-11b-vision-instruct", stream_options: { include_usage: true } });
});
