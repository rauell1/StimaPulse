import { beforeEach, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({auth:vi.fn(),run:vi.fn(),allowed:true,reserve:vi.fn(),service:vi.fn(),execute:vi.fn()}));
vi.mock("@/lib/auth",()=>({auth:{getSession:mocks.auth}}));
vi.mock("@/features/workspace/queries",()=>({getWorkspaceContext:async()=>({organization:{id:"11111111-1111-4111-8111-111111111111"}})}));
vi.mock("@/lib/authz/membership",()=>({resolveActor:async()=>({})}));
vi.mock("@/lib/authz/policy",()=>({can:()=>mocks.allowed}));
vi.mock("@/features/workspace/run-queries",()=>({getRunRecord:mocks.run}));
vi.mock("@/lib/security/rate-limit",()=>({apiRateLimiter:{check:async()=>({allowed:true})},rateLimitUnavailableResponse:vi.fn(),tooManyRequestsResponse:vi.fn()}));
vi.mock("@/lib/security/reservations",()=>({reserveUsage:mocks.reserve,quotaFailure:()=>false}));
vi.mock("@/lib/services/solar-science",()=>({requestMonitoring:mocks.service}));
vi.mock("@/db",()=>({db:()=>({execute:mocks.execute})}));
import { POST } from "./route";
const params={params:Promise.resolve({runId:"22222222-2222-4222-8222-222222222222"})};
const request=(origin="https://example.test",csv="timestamp,solar_kw\n2026-01-01T10:00:00Z,2\n2026-01-01T11:00:00Z,3")=>new Request("https://example.test/api/runs/test/monitoring",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({csv})});
beforeEach(()=>{vi.clearAllMocks();mocks.allowed=true;mocks.auth.mockResolvedValue({data:{user:{id:"user"}}});mocks.run.mockResolvedValue({status:"succeeded",inputs:{},outputs:{}});mocks.execute.mockResolvedValue({rows:[{id:"audit"}]});mocks.service.mockResolvedValue({status:"available",provenance:{inputHash:"a".repeat(64)}});});
it("rejects cross-origin requests before authentication",async()=>{expect((await POST(request("https://other.test"),params)).status).toBe(403);expect(mocks.auth).not.toHaveBeenCalled();});
it("requires session, permission and an organization-scoped completed run",async()=>{
  mocks.auth.mockResolvedValueOnce({data:null});expect((await POST(request(),params)).status).toBe(401);
  mocks.allowed=false;expect((await POST(request(),params)).status).toBe(403);
  mocks.allowed=true;mocks.run.mockResolvedValueOnce(null);expect((await POST(request(),params)).status).toBe(404);
  expect(mocks.reserve).not.toHaveBeenCalled();expect(mocks.service).not.toHaveBeenCalled();
});
it("validates uploads before reserving quota and stores only acknowledged results",async()=>{
  expect((await POST(request("https://example.test","bad csv"),params)).status).toBe(400);expect(mocks.reserve).not.toHaveBeenCalled();
  const result=await POST(request(),params);expect(result.status).toBe(200);expect(result.headers.get("cache-control")).toBe("private, no-store");
  expect(mocks.service.mock.calls[0][0].reference).toBeNull();expect(mocks.execute).toHaveBeenCalledTimes(1);
  mocks.execute.mockResolvedValueOnce({rows:[]});expect((await POST(request(),params)).status).toBe(404);
});
it("does not overwrite a saved result when the service is unavailable",async()=>{
  mocks.service.mockResolvedValue({status:"unavailable",message:"Unavailable"});expect((await POST(request(),params)).status).toBe(503);expect(mocks.execute).not.toHaveBeenCalled();
});

it("saves generation and consumption summaries without depending on the weather service", async () => {
  const { baseFixture } = await import("@/domain/engine/fixtures"); const { runPreview } = await import("@/domain/engine");
  const inputs = baseFixture(), outputs = runPreview(inputs); const snapshot = JSON.stringify({ inputs, outputs });
  mocks.run.mockResolvedValue({ status: "succeeded", inputs, outputs });
  const req = new Request("https://example.test/api/runs/test/monitoring", { method: "POST", headers: { origin: "https://example.test", "content-type": "application/json" }, body: JSON.stringify({ mode: "summary", csv: "timestamp,solar_kw,load_kw\n2026-01-01T10:00:00+03:00,2,4\n2026-01-01T11:00:00+03:00,4,6" }) });
  const response = await POST(req, params); expect(response.status).toBe(200);
  const result = await response.json(); expect(result.summary.metrics[0].actualKwh).toBe(3); expect(result.summary.metrics[1].actualKwh).toBe(5);
  expect(mocks.service).not.toHaveBeenCalled(); expect(mocks.reserve).toHaveBeenCalledOnce(); expect(mocks.execute).toHaveBeenCalledOnce(); expect(JSON.stringify({ inputs, outputs })).toBe(snapshot);
});
it("rejects invalid summary CSV before quota or storage mutations", async () => {
  const req = new Request("https://example.test/api/runs/test/monitoring", { method: "POST", headers: { origin: "https://example.test", "content-type": "application/json" }, body: JSON.stringify({ mode: "summary", csv: "timestamp,load_kw\n2026-01-01T10:00:00Z,1\n2026-01-01T10:00:00Z,2" }) });
  expect((await POST(req, params)).status).toBe(400); expect(mocks.reserve).not.toHaveBeenCalled(); expect(mocks.execute).not.toHaveBeenCalled(); expect(mocks.service).not.toHaveBeenCalled();
});
