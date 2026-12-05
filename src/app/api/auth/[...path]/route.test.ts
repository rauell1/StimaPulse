import { beforeEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ post:vi.fn(), get:vi.fn(), legal:vi.fn(), record:vi.fn(), limit:vi.fn() }));
vi.mock("@/lib/auth",()=>({auth:{handler:()=>({POST:mocks.post,GET:mocks.get})}}));
vi.mock("@/features/legal/service",()=>({validateLegalAcceptance:mocks.legal,recordSignupAcceptance:mocks.record,LegalAcceptanceError:class extends Error { status=409; }}));
vi.mock("@/lib/observability/logger",()=>({logger:{info:vi.fn()}}));
vi.mock("@/lib/security/rate-limit",()=>({authRateLimiter:{check:mocks.limit},signUpRateLimiter:{check:mocks.limit},getClientIp:()=>"test",rateLimitKey:()=>"test",rateLimitUnavailableResponse:()=>new Response(null,{status:503}),tooManyRequestsResponse:()=>new Response(null,{status:429})}));
import {GET,POST} from "./route";
const payload={email:"new@example.test",name:"New User",password:"a-secure-password",legalAcceptance:{manifestHash:"b".repeat(64),termsAccepted:true,privacyAcknowledged:true},userId:"forged",emailVerified:true};
const request=(body:unknown=payload,path="sign-up/email",origin="https://app.example")=>new Request(`https://app.example/api/auth/${path}`,{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(body)});
const context={params:Promise.resolve({path:["sign-up","email"]})};
beforeEach(()=>{vi.clearAllMocks();mocks.limit.mockResolvedValue({allowed:true,available:true});mocks.legal.mockReturnValue({hash:"manifest"});mocks.post.mockResolvedValue(Response.json({user:{id:"provider-user"}},{headers:{"Set-Cookie":"session=value; HttpOnly"}}));mocks.record.mockResolvedValue(undefined);});
it("rejects cross-origin or stale registrations before reaching the provider",async()=>{
 expect((await POST(request(payload,"sign-up/email","https://attacker.test"),context)).status).toBe(403);
 mocks.legal.mockImplementation(()=>{throw new Error("stale");});expect((await POST(request(),context)).status).toBe(400);expect(mocks.post).not.toHaveBeenCalled();
});
it("passes canonical credentials and binds acceptance after a successful provider response",async()=>{
 const response=await POST(request(),context);expect(response.status).toBe(200);expect(response.headers.get("set-cookie")).toContain("session=");
 const forwarded=mocks.post.mock.calls[0][0] as Request;expect(await forwarded.json()).toEqual({email:payload.email,name:payload.name,password:payload.password,callbackURL:"https://app.example/workspace"});
 expect(mocks.legal).toHaveBeenCalledWith(payload.legalAcceptance);expect(mocks.record).toHaveBeenCalledWith(response,{hash:"manifest"},"email-signup");
});
it("keeps existing email sign-in working without creating legal evidence",async()=>{
 expect((await POST(request({},"sign-in/email"),context)).status).toBe(200);expect(mocks.legal).not.toHaveBeenCalled();expect(mocks.record).not.toHaveBeenCalled();
});
it("never reports completed signup or retries account creation after receipt persistence fails",async()=>{
 mocks.record.mockRejectedValue(new Error("database-secret"));const response=await POST(request(),context);expect(response.status).toBe(503);expect(response.headers.get("set-cookie")).toBeNull();expect(await response.text()).not.toContain("database-secret");expect(mocks.post).toHaveBeenCalledTimes(1);
});
it("does not record failed provider signup and rejects oversized input",async()=>{
 mocks.post.mockResolvedValue(Response.json({error:"no"},{status:400}));await POST(request(),context);expect(mocks.record).not.toHaveBeenCalled();mocks.post.mockClear();
 expect((await POST(request({...payload,name:"x".repeat(5000)}),context)).status).toBe(413);expect(mocks.post).not.toHaveBeenCalled();
});
it("answers cookieless get-session checks locally while forwarding cookie or verifier requests",async()=>{
 const getCtx={params:Promise.resolve({path:["get-session"]})};
 const anon=await GET(new Request("https://app.example/api/auth/get-session"),getCtx);
 expect(anon.status).toBe(200);expect(await anon.json()).toBeNull();
 expect(mocks.get).not.toHaveBeenCalled();expect(mocks.limit).not.toHaveBeenCalled();
 mocks.get.mockResolvedValue(Response.json({user:{id:"u"}}));
 const withCookie=await GET(new Request("https://app.example/api/auth/get-session",{headers:{cookie:"__Secure-neon-auth.session_token=tok"}}),getCtx);
 expect(withCookie.status).toBe(200);expect(mocks.get).toHaveBeenCalledTimes(1);
 const withVerifier=await GET(new Request("https://app.example/api/auth/get-session?neon_auth_session_verifier=v"),getCtx);
 expect(withVerifier.status).toBe(200);expect(mocks.get).toHaveBeenCalledTimes(2);
});
