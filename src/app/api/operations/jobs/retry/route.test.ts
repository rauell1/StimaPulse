import { beforeEach, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({session:vi.fn(),execute:vi.fn(),insert:vi.fn(()=>({values:vi.fn().mockResolvedValue({})})),denial:vi.fn()}));
vi.mock('@/lib/auth',()=>({auth:{getSession:mocks.session}}));
vi.mock('@/db',()=>({db:()=>({execute:mocks.execute,insert:mocks.insert})}));
vi.mock('@/lib/privileged-access',async original=>({...await original<typeof import('@/lib/privileged-access')>(),recordPrivilegedDenial:mocks.denial}));
import { POST } from './route';
const id='00000000-0000-4000-8000-000000000001';
function request(origin='https://example.test',body:unknown={id}) {
  return new Request('https://example.test/api/operations/jobs/retry',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
}
beforeEach(()=>{vi.resetAllMocks();mocks.session.mockResolvedValue({data:{user:{id:'admin',email:'royokola3@gmail.com',emailVerified:true},session:{createdAt:new Date()}}});mocks.execute.mockResolvedValue({rows:[{id:'audit'}]});});
it('rejects cross-origin retries before mutation',async()=>{
  expect((await POST(request('https://evil.example'))).status).toBe(403);
  expect(mocks.execute).not.toHaveBeenCalled();
});
it('requires a verified administrator with a fresh sign-in',async()=>{
  mocks.session.mockResolvedValue({data:{user:{id:'admin',email:'royokola3@gmail.com',emailVerified:true},session:{createdAt:new Date(0)}}});
  expect((await POST(request())).status).toBe(403);
  expect(mocks.execute).not.toHaveBeenCalled();
});
it('accepts a valid retry and rejects malformed IDs or nonfailed jobs',async()=>{
  expect((await POST(request())).status).toBe(200);
  expect((await POST(request(undefined,{id:'invalid'}))).status).toBe(400);
  mocks.execute.mockResolvedValue({rows:[]});
  expect((await POST(request())).status).toBe(409);
});
