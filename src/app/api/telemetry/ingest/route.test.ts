import { describe, expect, it } from "vitest";
import { POST } from "./route";

describe("POST /api/telemetry/ingest", () => {
  it("fails closed with 501 Not Implemented and no-store headers", async () => {
    const request = new Request("https://stimapulse.com/api/telemetry/ingest", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer vendor-test-key",
      },
      body: JSON.stringify({ powerKw: 42.5 }),
    });

    const response = await POST(request);
    expect(response.status).toBe(501);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const json = await response.json();
    expect(json.code).toBe("NOT_IMPLEMENTED");
  });
});
