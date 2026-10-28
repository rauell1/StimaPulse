import { describe, expect, it, vi } from "vitest";
import { createRender, getRender, HyperframesCloudError } from "./hyperframes-cloud";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("HyperFrames Cloud client", () => {
  it("submits the zipped project, variables and callback with the API key", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({ data: { render_id: "hfr_1" } }));
    const id = await createRender({ apiKey: "hg_key", baseUrl: "https://api.example.test/", fetchImpl }, {
      projectZip: new Uint8Array([1, 2, 3]), aspectRatio: "9:16", variables: { customerName: "Amani" }, title: "SP-1 vertical",
      callbackId: "video-1", callbackUrl: "https://app.example.test/api/webhooks/proposal-videos/token", idempotencyKey: "video-1-1",
    });
    expect(id).toBe("hfr_1");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.example.test/v3/hyperframes/renders");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ "x-api-key": "hg_key", "Idempotency-Key": "video-1-1", "content-type": "application/json" });
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      project: { type: "base64", media_type: "application/zip", data: "AQID" },
      aspect_ratio: "9:16", format: "mp4", fps: 30, variables: { customerName: "Amani" },
      callback_id: "video-1", callback_url: "https://app.example.test/api/webhooks/proposal-videos/token",
    });
  });

  it("reads a completed render", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({ data: { render_id: "hfr_1", status: "completed", video_url: "https://cdn.example.test/v.mp4", format: "mp4" } }));
    await expect(getRender({ apiKey: "k", baseUrl: "https://api.example.test", fetchImpl }, "hfr_1")).resolves.toMatchObject({ status: "completed", video_url: "https://cdn.example.test/v.mp4" });
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.example.test/v3/hyperframes/renders/hfr_1");
  });

  it("reports the provider's error message without the key", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({ error: { code: "invalid", message: "Zip must contain index.html" } }, 400));
    const failure = createRender({ apiKey: "hg_secret", baseUrl: "https://api.example.test", fetchImpl }, {
      projectZip: new Uint8Array(), aspectRatio: "16:9", variables: {}, title: "t", callbackId: "c", callbackUrl: "https://a.test/x", idempotencyKey: "i",
    });
    await expect(failure).rejects.toBeInstanceOf(HyperframesCloudError);
    await expect(failure).rejects.toThrow("Zip must contain index.html");
    await failure.catch((error: Error) => expect(error.message).not.toContain("hg_secret"));
  });

  it("rejects a response that is not a render", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({ data: { status: "done" } }));
    await expect(getRender({ apiKey: "k", baseUrl: "https://api.example.test", fetchImpl }, "x")).rejects.toThrow(/unexpected render/);
  });
});
