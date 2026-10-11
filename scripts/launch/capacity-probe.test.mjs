import {test} from 'node:test';import assert from 'node:assert/strict';
import {probeOptions,capacityProbe} from './capacity-probe.mjs';
test('refuses remote targets, redirects in the origin and unbounded load',()=>{
 for(const url of ['https://example.com','http://example.com','http://localhost/private','http://user:password@localhost','http://127.0.0.1?key=secret']) assert.throws(()=>probeOptions(url));
 assert.throws(()=>probeOptions('http://localhost',501));assert.throws(()=>probeOptions('http://localhost',10,21));
});
test('bounds concurrency and verifies the response body, not just HTTP 200',async()=>{
 const results=await capacityProbe(probeOptions('http://127.0.0.1:3030',30,3),async url=>{await new Promise(r=>setTimeout(r,1));return Response.json({status:url.endsWith('/ready')?'ready':'ok'});});
 assert.equal(results.status,'passed');assert.equal(results.requests,30);assert.equal(results.peak,3);assert.equal(results.statuses[200],30);
 const bad=await capacityProbe(probeOptions('http://localhost',2,1),async()=>Response.json({status:'unavailable'}));assert.equal(bad.status,'failed');assert.equal(bad.errors,2);
});
test('reports rejected and unavailable services as failed',async()=>{
 const result=await capacityProbe(probeOptions('http://localhost',4,2),async()=>{throw Error('secret');});
 assert.equal(result.status,'failed');assert.equal(result.errors,4);assert.ok(!JSON.stringify(result).includes('secret'));
});

test('liveness-only mode explicitly excludes readiness and never claims to verify it',async()=>{
 const urls=[];const result=await capacityProbe({...probeOptions('http://localhost',4,2),readiness:false},async url=>{urls.push(url);return Response.json({status:'ok'});});
 assert.equal(result.status,'passed');assert.ok(urls.every(url=>url.endsWith('/api/health')));assert.match(result.scope,/readiness.*not verified/);
});
