import { beforeEach, it, expect, vi } from "vitest";
const mocks=vi.hoisted(()=>({legal:vi.fn(),batch:vi.fn(),values:vi.fn()}));
vi.mock("@/lib/auth",()=>({auth:{getSession:async()=>({data:{user:{id:"authenticated-user"}}})}}));
vi.mock("@/features/legal/service",()=>({requireCurrentLegalAcceptance:mocks.legal,LegalAcceptanceError:class extends Error {}}));
vi.mock("./queries",()=>({getWorkspaceContext:async()=>({organizations:[],organization:null})}));
vi.mock("@/db",()=>({db:()=>({batch:mocks.batch,insert:()=>({values:mocks.values})})}));
vi.mock("next/cache",()=>({revalidatePath:vi.fn()}));
vi.mock("next/navigation",()=>({redirect:(path:string)=>{throw new Error(`redirect:${path}`);}}));
import {createOrganizationAction} from "./actions";
import {LegalAcceptanceError} from "@/features/legal/service";
beforeEach(()=>{vi.clearAllMocks();mocks.legal.mockResolvedValue({hash:"current"});mocks.values.mockReturnValue("insert");mocks.batch.mockResolvedValue(undefined);});
it("does not create workspace, membership or audit data when current acceptance is missing",async()=>{
 mocks.legal.mockRejectedValue(new LegalAcceptanceError("Review current terms"));const form=new FormData();form.set("name","Test company");
 expect(await createOrganizationAction({},form)).toEqual({error:"Review current terms"});expect(mocks.legal).toHaveBeenCalledWith("authenticated-user");expect(mocks.batch).not.toHaveBeenCalled();expect(mocks.values).not.toHaveBeenCalled();
});
it("admits onboarding only after checking the authenticated identity",async()=>{
 const form=new FormData();form.set("name","Test company");form.set("authUserId","forged");
 await expect(createOrganizationAction({},form)).rejects.toThrow("redirect:/workspace");expect(mocks.legal).toHaveBeenCalledWith("authenticated-user");expect(mocks.batch).toHaveBeenCalledTimes(1);
 expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({authUserId:"authenticated-user",role:"owner"}));
});
