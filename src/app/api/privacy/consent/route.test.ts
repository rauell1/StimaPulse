import { beforeEach,expect,it,vi } from "vitest";
import { CONSENT_POLICY_VERSION } from "@/features/privacy-consent/receipt";
const mocks=vi.hoisted(()=>({session:vi.fn(),limit:vi.fn(),values:vi.fn(),rows:vi.fn()}));
vi.mock('@/lib/auth',()=>({auth:{getSession:mocks.session}}));
vi.mock('@/lib/security/rate-limit',()=>({apiRateLimiter:{check:mocks.limit},rateLimitUnavailableResponse:()=>Response.json({error:'Unavailable'},{status:503}),tooManyRequestsResponse:()=>Response.json({error:'Limit'},{status:429})}));
vi.mock('@/db',()=>({db:()=>({insert:()=>({values:mocks.values}),select:()=>({from:()=>({where:()=>({orderBy:()=>({limit:mocks.rows})})})})})}));
import { POST,GET } from './route';
const payload={policyVersion:CONSENT_POLICY_VERSION,categories:{necessary:true,functional:false,analytics:false,marketing:false,uncategorized:false}};
const request=(body:unknown=payload,origin='https://example.test')=>new Request('https://example.test/api/privacy/consent',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
beforeEach(()=>{
  vi.clearAllMocks();mocks.session.mockResolvedValue({data:{user:{id:'verified-user'}}});mocks.limit.mockResolvedValue({allowed:true,available:true});
  mocks.values.mockReturnValue({returning:async()=>[{id:'receipt'}]});mocks.rows.mockResolvedValue([]);
});
it('rejects cross-origin requests before inspecting a session',async()=>{
  expect((await POST(request(payload,'https://attacker.test'))).status).toBe(403);expect(mocks.session).not.toHaveBeenCalled();
});
it('requires authentication and rejects forged ownership',async()=>{
  expect((await POST(request({...payload,authUserId:'another-user'}))).status).toBe(400);
  mocks.session.mockResolvedValue({data:null});expect((await POST(request())).status).toBe(401);expect(mocks.values).not.toHaveBeenCalled();
});
it('persists the verified user and withdrawal choices and serves private reads',async()=>{
  expect((await POST(request())).status).toBe(200);expect(mocks.values).toHaveBeenCalledWith({...payload,authUserId:'verified-user'});
  const response=await GET(new Request('https://stimapulse.com/api/privacy/consent',{headers:{cookie:'session=test'}}));expect(response.headers.get('cache-control')).toContain('no-store');expect(await response.json()).toEqual({receipt:null});
});
it('does not accept a receipt when shared rate protection is unavailable',async()=>{
  mocks.limit.mockResolvedValue({available:false});expect((await POST(request())).status).toBe(503);expect(mocks.values).not.toHaveBeenCalled();
});
it('short-circuits cookie-less GET requests without calling Neon Auth',async()=>{
  const res=await GET(new Request('https://example.test/api/privacy/consent'));
  expect(res.status).toBe(401);expect(mocks.session).not.toHaveBeenCalled();
});
