import { afterEach, expect, it, vi } from "vitest";
import { generateText, streamText } from "ai";
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ NVIDIA_API_KEY: "test-key" }) }));
import { DEFAULT_HEAVY_MODEL, DEFAULT_LIGHT_MODEL, resolveHeavyModel, resolveModel } from "./nvidia";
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
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({ model: DEFAULT_LIGHT_MODEL, stream_options: { include_usage: true } });
});

it("starts the chat stream on the heavy model when the light model fails, and tries no third model", async () => {
  const chunk = (data: unknown) => `data: ${JSON.stringify(data)}\n\n`;
  const base = { id: "reply", created: 1791700000, model: DEFAULT_HEAVY_MODEL };
  const body = chunk({ ...base, choices: [{ index: 0, delta: { role: "assistant", content: "Heavy" }, finish_reason: "stop" }] }) + "data: [DONE]\n\n";
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response("busy", { status: 503 }))
    .mockResolvedValueOnce(new Response(body, { headers: { "content-type": "text/event-stream" } }));
  vi.stubGlobal("fetch", fetcher);
  const result = streamText({ model: resolveModel(), prompt: "Hello", maxRetries: 0 });
  expect(await result.text).toBe("Heavy");
  expect(fetcher.mock.calls.map((call) => JSON.parse(call[1].body).model)).toEqual([DEFAULT_LIGHT_MODEL, DEFAULT_HEAVY_MODEL]);
});

it("retries a cut-off heavy reply on the light model", async () => {
  const reply = (model: string, finish: string) => new Response(JSON.stringify({
    id: "r", created: 1791700000, model,
    choices: [{ index: 0, message: { role: "assistant", content: `from ${model}` }, finish_reason: finish }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  }), { headers: { "content-type": "application/json" } });
  const fetcher = vi.fn()
    .mockResolvedValueOnce(reply(DEFAULT_HEAVY_MODEL, "length"))
    .mockResolvedValueOnce(reply(DEFAULT_LIGHT_MODEL, "stop"));
  vi.stubGlobal("fetch", fetcher);
  const { text } = await generateText({ model: resolveHeavyModel(), prompt: "Long report", maxRetries: 0 });
  expect(text).toBe(`from ${DEFAULT_LIGHT_MODEL}`);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
