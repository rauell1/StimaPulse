import { expect, it } from "vitest";
import { readBoundedText } from "./request-body";
it("rejects streamed bytes without trusting Content-Length", async () => {
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("x".repeat(100))); controller.close(); } });
  const request = new Request("https://example.test", { method: "POST", body: stream, duplex: "half" } as RequestInit);
  await expect(readBoundedText(request, 10)).rejects.toMatchObject({ status: 413 });
});
it("counts Unicode bytes rather than characters", async () => {
  await expect(readBoundedText(new Request("https://example.test", { method: "POST", body: "ééé" }), 5)).rejects.toMatchObject({ status: 413 });
});
