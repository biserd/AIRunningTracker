// Run only inside the network-disabled Linux test container. Retain a realistic
// warm-process memory reserve, then exercise real D1, rendering and job fixtures
// in parallel. All database mutations are in-memory test fixtures.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';

const cgroup = (name) => readFileSync(`/sys/fs/cgroup/${name}`, 'utf8').trim();
const expected = Number(process.env.EXPECTED_BYTES);
assert.ok([1536*1024**2,4096*1024**2].includes(expected));
assert.equal(Number(cgroup('memory.max')),expected,'Docker must enforce the requested memory limit');
const [quota,period]=cgroup('cpu.max').split(' ').map(Number);
assert.equal(quota/period,.5,'Docker must enforce half a CPU');
const initially=Object.fromEntries(cgroup('memory.events').split('\n').map(line=>line.split(' ')));
const tests=[
  'scripts/d1/activities.test.ts', 'scripts/d1/jobStore.test.ts',
  'scripts/d1/jobLeases.test.ts', 'scripts/d1/schedulerLeadership.test.ts',
  'scripts/d1/signup-reminders.test.ts', 'scripts/d1/apple-push.test.ts',
  'server/garmin/details.test.ts', 'server/garmin/garmin.test.ts',
  'server/garmin/health.test.ts', 'server/services/queue/stravaEvent.test.ts',
  'server/services/stravaWebhook.test.ts', 'server/services/postRun.test.ts',
  'server/services/signupReminders.test.ts', 'server/services/dashboardPeriods.test.ts',
  'server/ssr/shoePages.test.ts', 'server/ssr/reactToolRenderer.test.ts',
];
// The production warm process commonly consumes about 430-500 MiB. Fixture
// processes also occupy RAM; reserve 320 MiB to model simultaneous web traffic.
// Touch each page so the resident allocation is real, not virtual address space.
const reserve=Buffer.alloc(320*1024**2,0x5a);
assert.equal(reserve[reserve.length-1],0x5a);
const start=performance.now();
const result=await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--import','tsx','--test','--test-concurrency=2',...tests],{
    stdio:'inherit',env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',APP_ENV:'test',TZ:'UTC'},
  });
  child.on('error',reject);child.on('exit',(code,signal)=>resolve({code,signal}));
});
assert.equal(reserve[0],0x5a);
const peak=Number(cgroup('memory.peak'));
const events=Object.fromEntries(cgroup('memory.events').split('\n').map(line=>line.split(' ')));
console.log('CAPACITY_FIXTURE_RESULT',JSON.stringify({capMiB:expected/1024**2,cpu:quota/period,elapsedSeconds:+((performance.now()-start)/1000).toFixed(2),peakMiB:+(peak/1024**2).toFixed(1),peakPercent:+(peak/expected*100).toFixed(1),oomDelta:Number(events.oom)-Number(initially.oom),oomKillDelta:Number(events.oom_kill)-Number(initially.oom_kill),exit:result}));
assert.equal(result.code,0,'All fixture tests must pass');
assert.equal(Number(events.oom)-Number(initially.oom),0,'No out-of-memory event allowed');
assert.equal(Number(events.oom_kill)-Number(initially.oom_kill),0,'No out-of-memory kill allowed');
assert.ok(peak<=expected*.85,'At least 15% RAM headroom required under the synthetic workload');
