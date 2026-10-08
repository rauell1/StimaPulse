import { describe, expect, it } from "vitest";
import { checkedJobResponse, readJobResponse } from "./kplc-cron-probe";

const now = Date.now();
const valid = { job: "kplc-tariff-sync", status: "ok", healthy: true, tariffCount: 9, version: 1,
  lastSuccessfulAt: new Date(now).toISOString(), lastRunId: "b1bfa24b-6f70-4847-b951-24d8fcc7bc53" };
describe("cron verification does not confuse HTTP 200 with success", () => {
  it("accepts recent durable job proof", () => {
    expect(checkedJobResponse(valid, "status", now).version).toBe(1);
  });
  it("rejects HTML error pages returned with HTTP 200", async () => {
    await expect(readJobResponse(new Response("<title>Page not found</title>", {
      status: 200, headers: { "Content-Type": "text/html" },
    }), "status")).rejects.toThrow("website page");
  });
  it("rejects generic health JSON, partial results, old successes and failures", () => {
    for (const body of [{ status: "ok" }, { ...valid, tariffCount: 8 }, { ...valid, status: "failed" },
      { ...valid, lastSuccessfulAt: "2020-01-01" }, { ...valid, healthy: false }]) {
      expect(() => checkedJobResponse(body, "status", now)).toThrow();
    }
  });
});
