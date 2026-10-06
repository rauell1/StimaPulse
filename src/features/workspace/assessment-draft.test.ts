import { expect, it } from "vitest";
import { defaultDraft } from "./plan-draft";
import { assessmentDraftValueSchema, draftWriteSchema, serializeAssessmentDraft } from "./assessment-draft";
const siteId="11111111-1111-4111-8111-111111111111";
const value={draft:defaultDraft(),siteId,name:"",step:0};
it("allows unnamed working copies but bounds inputs and scope",()=>{
  expect(assessmentDraftValueSchema.safeParse(value).success).toBe(true);
  expect(draftWriteSchema.safeParse({key:`new:${siteId}`,revision:0,value}).success).toBe(true);
  expect(draftWriteSchema.safeParse({key:`new:${siteId}`,revision:0,value,organizationId:'foreign'}).success).toBe(false);
  expect(draftWriteSchema.safeParse({key:'anything',revision:-1,value}).success).toBe(false);
  expect(assessmentDraftValueSchema.safeParse({...value,name:'x'.repeat(201)}).success).toBe(false);
});
it("recognizes the same saved work regardless of JSONB key order",()=>{
  const reordered={step:0,name:"",siteId,draft:Object.fromEntries(Object.entries(value.draft).reverse())} as typeof value;
  expect(serializeAssessmentDraft(reordered)).toBe(serializeAssessmentDraft(value));
  expect(serializeAssessmentDraft(assessmentDraftValueSchema.parse(value))).toBe(serializeAssessmentDraft(value));
});
