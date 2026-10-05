import type { ConsentCategories, TCF23State } from "../types/consent";
declare global { interface Window { __tcfapi?: (command:string,version:number,callback:(data:unknown,success:boolean)=>void,parameter?:unknown)=>void } }
/** No registered CMP or validated encoder is configured; never fabricate a TC string. */
export function generateTCString(_categories: ConsentCategories): string { void _categories; return ""; }
export function buildTCFState(_categories: ConsentCategories,isEU:boolean): TCF23State {
  return {tcString:"",cmpId:0,cmpVersion:0,gdprApplies:isEU,purposeConsents:{},vendorConsents:{}};
}
/** Preserve an actual installed CMP. Unsupported commands cannot claim consent. */
export function initializeIABTCFStub(_categories:ConsentCategories,_isEU:boolean):void {
  void _categories; void _isEU;
  if(typeof window==='undefined' || window.__tcfapi) return;
  window.__tcfapi=(_command,_version,callback)=>callback(null,false);
}
