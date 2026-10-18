import { expect,it } from "vitest";
import { analyticsAllowed,CONSENT_POLICY_VERSION,marketingAllowed,receiptSchema } from "./receipt";
import { ConsentLoggerEngine } from "./engine/consent-logger";
const categories={necessary:true,functional:false,analytics:false,marketing:false,uncategorized:false};
it('records withdrawal choices under the current policy and refuses identity injection',()=>{
  expect(receiptSchema.parse({policyVersion:CONSENT_POLICY_VERSION,categories}).categories.analytics).toBe(false);
  expect(receiptSchema.safeParse({policyVersion:CONSENT_POLICY_VERSION,categories,authUserId:'another-user'}).success).toBe(false);
  expect(receiptSchema.safeParse({policyVersion:'old',categories}).success).toBe(false);
  expect(receiptSchema.safeParse({policyVersion:CONSENT_POLICY_VERSION,categories:{...categories,necessary:false}}).success).toBe(false);
});
it('does not invent visitor addresses or audit records',()=>{
  expect(ConsentLoggerEngine.getLogs()).toEqual([]);
  expect(ConsentLoggerEngine.logConsent(categories,'GLOBAL','en',false).anonymizedIp).toBe('Not collected');
});

it('blocks analytics after withdrawal, stale policy, and malformed storage',()=>{
  const choice=(analytics:boolean,policyVersion=CONSENT_POLICY_VERSION)=>JSON.stringify({policyVersion,categories:{...categories,analytics},receiptPending:true});
  expect(analyticsAllowed(choice(true))).toBe(true);
  expect(analyticsAllowed(choice(false))).toBe(false);
  expect(analyticsAllowed(choice(true,'old'))).toBe(false);
  for(const raw of [null,'{','null','{}']) expect(analyticsAllowed(raw)).toBe(false);
});

it('keeps marketing separate from analytics consent',()=>{
  const choice=(choices:Partial<typeof categories>,policyVersion=CONSENT_POLICY_VERSION)=>JSON.stringify({policyVersion,categories:{...categories,...choices}});
  expect(marketingAllowed(choice({marketing:true}))).toBe(true);
  expect(marketingAllowed(choice({analytics:true}))).toBe(false);
  expect(analyticsAllowed(choice({marketing:true}))).toBe(false);
  expect(marketingAllowed(choice({marketing:true},'2026-10-17'))).toBe(false);
  for(const raw of [null,'{','null','{}']) expect(marketingAllowed(raw)).toBe(false);
});
