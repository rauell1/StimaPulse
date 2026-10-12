import { beforeEach, it, expect, vi } from "vitest";
const mocks=vi.hoisted(()=>({session:vi.fn(),receipt:vi.fn()}));
vi.mock("@/lib/auth",()=>({auth:{getSession:mocks.session}}));
vi.mock("@/features/legal/service",()=>({latestLegalReceipt:mocks.receipt}));
import {GET} from "./route";
beforeEach(()=>{vi.clearAllMocks();mocks.session.mockResolvedValue({data:{user:{id:"own-user"}}});mocks.receipt.mockResolvedValue({id:"receipt",metadata:{manifestHash:"historical",termsAccepted:true},createdAt:"2026-10-12T00:00:00Z"});});
it("exports only the authenticated identity with private download headers",async()=>{
 const response=await GET();expect(response.status).toBe(200);expect(mocks.receipt).toHaveBeenCalledWith("own-user");expect(response.headers.get("cache-control")).toContain("no-store");expect(response.headers.get("content-disposition")).toContain("attachment");expect(await response.json()).toHaveProperty("authUserId","own-user");
});
it("does not fabricate records and rejects unauthenticated requests",async()=>{
 mocks.session.mockResolvedValue({data:null});expect((await GET()).status).toBe(401);expect(mocks.receipt).not.toHaveBeenCalled();
 mocks.session.mockResolvedValue({data:{user:{id:"own-user"}}});mocks.receipt.mockResolvedValue(null);expect((await GET()).status).toBe(404);
});
it("never exposes database errors in a failed export",async()=>{
 mocks.receipt.mockRejectedValue(new Error("secret database string"));const response=await GET();expect(response.status).toBe(503);expect(await response.text()).not.toContain("secret database");
});
