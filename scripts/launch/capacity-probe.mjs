import { pathToFileURL } from 'node:url';
export function probeOptions(origin, requests=100, concurrency=5, p95LimitMs=3000) {
  const url=new URL(origin);
  if(url.protocol!=='http:' || !['localhost','127.0.0.1','[::1]'].includes(url.hostname) || url.username || url.password || url.pathname!=='/' || url.search || url.hash) throw new Error('Use a loopback HTTP origin. This probe never targets production.');
  if(!Number.isInteger(requests) || requests<1 || requests>500 || !Number.isInteger(concurrency) || concurrency<1 || concurrency>20 || !Number.isFinite(p95LimitMs) || p95LimitMs<1 || p95LimitMs>60000) throw new Error('Invalid probe limits (1–500 requests, 1–20 workers, 1–60000 ms).');
  return {origin:url.origin,requests,concurrency,p95LimitMs};
}
export async function capacityProbe(options, request=fetch) {
  const started=performance.now(),samples=[],statuses={};let next=0,errors=0,inFlight=0,peak=0;
  await Promise.all(Array.from({length:Math.min(options.concurrency,options.requests)},async()=>{
    while(next<options.requests) {
      const index=next++,path=options.readiness!==false && index%2?'/api/ready':'/api/health',at=performance.now();inFlight++;peak=Math.max(peak,inFlight);
      try {
        const response=await request(options.origin+path,{redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});
        statuses[response.status]=(statuses[response.status]||0)+1;
        const body=await response.json();
        if(!response.ok || body.status!==(path==='/api/ready'?'ready':'ok')) errors++;
      } catch { errors++; } finally {samples.push(performance.now()-at);inFlight--;}
    }
  }));
  samples.sort((a,b)=>a-b);const percentile=p=>Math.round(samples[Math.max(0,Math.ceil(samples.length*p)-1)]);
  const p95Ms=percentile(.95);
  return {status:errors===0 && p95Ms<=options.p95LimitMs?'passed':'failed',scope:options.readiness===false?'loopback liveness only; readiness and calculation capacity are not verified':'loopback liveness/readiness only; does not certify calculation capacity',requests:options.requests,concurrency:options.concurrency,peak,errors,statuses,p50Ms:percentile(.5),p95Ms,p99Ms:percentile(.99),elapsedMs:Math.round(performance.now()-started)};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  void (async()=>{ try {const options=probeOptions(process.env.CAPACITY_PROBE_URL||'http://127.0.0.1:3000',Number(process.env.CAPACITY_REQUESTS||100),Number(process.env.CAPACITY_CONCURRENCY||5),Number(process.env.CAPACITY_P95_MS||3000));options.readiness=process.env.CAPACITY_READINESS!=='false';const result=await capacityProbe(options);console.log(JSON.stringify(result,null,2));if(result.status!=='passed') process.exitCode=1;}
  catch {console.error('Capacity probe failed. Use a local running server and valid bounded settings.');process.exitCode=1;} })();
}
