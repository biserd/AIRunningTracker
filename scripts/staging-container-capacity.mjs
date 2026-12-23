// Bounded, anonymous load test of the existing read-only staging environment.
// Never target production, authenticate, create provider sessions, or send writes.
import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';

const origin = 'https://aitracker-api-staging.biser-d.workers.dev';
const mode = process.argv[2];
assert.ok(['probe', 'baseline', 'candidate'].includes(mode), 'Use probe, baseline, or candidate');
const output = resolve('output/container-rightsize');
const paths = [
  {path:'/health', type:'health'},
  {path:'/auth?redirect=%2Fdashboard',type:'html'},
  {path:'/dashboard',type:'html'},
  {path:'/sample-run-analysis',type:'html'},
  {path:'/tools/race-predictor',type:'html'},
  {path:'/tools/marathon-fueling',type:'html'},
  {path:'/tools/aerobic-decoupling-calculator',type:'html'},
  {path:'/tools/race-split-calculator',type:'html'},
  {path:'/ios-app',type:'html'},
  {path:'/training-recap',type:'html'},
];
// Staging's legacy read-only PostgreSQL password is currently invalid. Its shoe
// and database-driven endpoints fail even on standard-1; never count those
// known baseline failures as successful database tests. D1 fixture suites run
// separately under both container resource limits, and production DB endpoints
// receive a single read-only smoke probe before/after promotion.
const headers = {'Cookie':'cf_migration_shard=0','Accept-Language':'en-US','Cache-Control':'no-cache','User-Agent':'RunAnalytics authorized staging capacity check (GET only)'};
const started = new Date().toISOString();
const samples = [];
let errors = 0;
const maxErrors = 3;

async function request(route, phase, timeout=15000) {
  const start = performance.now();
  let status = 0, reason = null, bytes = 0;
  try {
    const response = await fetch(origin+route.path,{method:'GET',headers,redirect:'manual',signal:AbortSignal.timeout(timeout)});
    status = response.status;
    const body = await response.text();
    bytes = Buffer.byteLength(body);
    if (status !== 200) throw new Error(`HTTP ${status}`);
    if (route.type === 'html') {
      if (!response.headers.get('content-type')?.includes('text/html') || !body.includes('<meta name="app-environment" content="staging">')) throw new Error('Missing staging HTML marker');
    } else {
      const data = JSON.parse(body);
      if (route.type === 'health') {
        if(data.status !== 'ok') throw new Error('Unhealthy container');
      } else if (route.type === 'array') {
        if(!Array.isArray(data) || !data.length) throw new Error('Expected non-empty public catalogue');
      } else if (route.type === 'object' && (!data || typeof data !== 'object' || data.error)) throw new Error('Expected public shoe detail');
    }
  } catch(error) { reason = error instanceof Error ? error.message : String(error); }
  const row = {path:route.path,phase,status,ms:Math.round(performance.now()-start),bytes,error:reason};
  if (reason) { errors++; console.error('Request error:', JSON.stringify(row)); }
  if (phase !== 'warmup') samples.push(row);
  return row;
}

const pct = (values, p) => values.length ? [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1] : 0;
function summarize(rows, elapsed) {
  const good = rows.filter(r=>!r.error);
  const times = good.map(r=>r.ms);
  return {requests:rows.length,success:good.length,errors:rows.length-good.length,p50:pct(times,.5),p95:pct(times,.95),p99:pct(times,.99),max:Math.max(0,...times),elapsedMs:Math.round(elapsed),rps:+(good.length*1000/Math.max(elapsed,1)).toFixed(2)};
}

try {
  // Allow the one staging shard to cold start, then prime identical routes.
  for (const route of paths) {
    const row = await request(route, mode === 'probe' ? 'probe' : 'warmup',60000);
    console.log('Preflight',route.path,row.status,row.ms+'ms',row.error||'OK');
    if (row.error) throw new Error(`Staging route failed preflight: ${route.path}`);
  }
  if (mode === 'probe') process.exit(0);

  // 120 requests at 3 starts/second, capped at 8 in flight. No retry storm.
  const sustainedStart = performance.now();
  const pending = new Set();
  for(let i=0;i<120;i++) {
    if(errors>=maxErrors) break;
    while(pending.size>=8) await Promise.race(pending);
    const delay = sustainedStart + i*1000/3 - performance.now();
    if(delay>0) await sleep(delay);
    const task = request(paths[i%paths.length],'sustained').finally(()=>pending.delete(task));
    pending.add(task);
  }
  await Promise.all(pending);
  const sustainedElapsed=performance.now()-sustainedStart;
  const sustained = summarize(samples.filter(x=>x.phase==='sustained'),sustainedElapsed);
  console.log('Sustained:',JSON.stringify(sustained));

  // Four short waves of eight simultaneous requests, with a recovery gap.
  const burstStart = performance.now();
  for(let wave=0;wave<4&&errors<maxErrors;wave++) {
    await Promise.all(Array.from({length:8},(_,i)=>request(paths[(wave*8+i)%paths.length],'burst')));
    if(wave<3) await sleep(1500);
  }
  const burstElapsed=performance.now()-burstStart;
  const burst = summarize(samples.filter(x=>x.phase==='burst'),burstElapsed);
  console.log('Burst:',JSON.stringify(burst));

  const all=summarize(samples,sustainedElapsed+burstElapsed);
  const routes=Object.fromEntries(paths.map(r=>[r.path,summarize(samples.filter(s=>s.path===r.path),sustainedElapsed+burstElapsed)]));
  const result={mode,started,finished:new Date().toISOString(),target:origin,shard:0,sustained,burst,all,routes,samples};
  await mkdir(output,{recursive:true});
  await writeFile(resolve(output,mode+'.json'),JSON.stringify(result,null,2));
  assert.equal(errors,0,'No errors, unexpected statuses or timeouts allowed');
  assert.equal(all.requests,152,'Entire bounded test must complete');
  if(mode==='candidate') {
    const baseline=JSON.parse(await readFile(resolve(output,'baseline.json'),'utf8'));
    assert.equal(baseline.all.errors,0,'Baseline must have zero errors');
    const checks={
      sustainedP95:all.errors===0 && sustained.p95<=baseline.sustained.p95*1.25+100,
      burstP95:burst.p95<=baseline.burst.p95*1.25+100,
      overallP99:all.p99<=baseline.all.p99*1.5+200,
      throughput:sustained.rps>=baseline.sustained.rps*.95,
      routeP95:Object.entries(routes).every(([path,stats])=>stats.p95<=baseline.routes[path].p95*1.5+200),
    };
    console.log('Candidate acceptance:',JSON.stringify(checks));
    assert.ok(Object.values(checks).every(Boolean),'Candidate regressed against baseline; do not promote');
  }
  console.log('Complete:',JSON.stringify(all));
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
