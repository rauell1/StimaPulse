import { test } from "node:test";
import assert from "node:assert/strict";
import { restoreDrill } from "./restore-drill.mjs";
function fake(corrupt=false) {
 const objects=new Map([["uploads/customer.txt",Buffer.from("private customer")]]); const deleted=[]; let puts=0;
 return {objects,deleted,client:{exists:async k=>objects.has(k),upload:async(k,b)=>{objects.set(k,Buffer.from(corrupt && ++puts>1 ? "bad" : b));},download:async k=>objects.get(k),remove:async k=>{deleted.push(k);objects.delete(k);},list:async({prefix})=>({hasMore:false,blobs:[...objects].filter(([k])=>k.startsWith(prefix)).map(([pathname,b])=>({pathname,size:b.length,uploadedAt:new Date(),etag:"probe"}))})}};
}
test("restores a unique probe and leaves customer objects untouched",async()=>{const f=fake();assert.equal((await restoreDrill(f.client)).status,"verified");assert.deepEqual([...f.objects.keys()],["uploads/customer.txt"]);assert.equal(f.deleted.length,2);assert.ok(f.deleted.every(k=>/^recovery-drills\/[a-f0-9-]+\/probe.txt$/.test(k)));});
test("failed restoration cleans the probe and reports failure",async()=>{const f=fake(true);await assert.rejects(restoreDrill(f.client),/probe_restore_failed/);assert.deepEqual([...f.objects.keys()],["uploads/customer.txt"]);});
