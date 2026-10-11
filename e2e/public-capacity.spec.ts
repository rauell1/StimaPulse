import { expect, test } from "@playwright/test";
test("local application serves a bounded concurrent liveness burst",async({request,baseURL})=>{
  test.setTimeout(60000);
  // Never turn a remote browser acceptance run into a load test.
  const origin=new URL(baseURL!);
  test.skip(!['localhost','127.0.0.1','[::1]'].includes(origin.hostname),'Capacity probe is local-only.');
  expect((await request.get('/api/health')).status()).toBe(200);
  for(let batch=0;batch<10;batch++) {
    const responses=await Promise.all(Array.from({length:3},()=>request.get('/api/health',{timeout:10000,maxRedirects:0})));
    for(const response of responses) {
      expect(response.status()).toBe(200);
      expect((await response.json()).status).toBe('ok');
    }
  }
});
