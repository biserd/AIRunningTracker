import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import express from 'express';
import type {AddressInfo} from 'node:net';
import type {AtomicSqlDatabase} from '../d1/jobStore';
import type {SqlStatement} from '../d1/activities';
import {RunningFeed,registerRunningFeed,runningOverview} from './runningFeed';
import {garminFeedRun,mergeRunningFeed,type FeedRun} from '../../shared/runningFeed';
import type {GarminRun} from '../../shared/garmin';
import {FREE_ACTIVITY_LIMIT} from '../../shared/entitlements';
import {recapLines,recapPeriods,summarizeYear} from '../../shared/yearInReview';
import {createYearReviewRecorded5k} from '../services/yearReviewRecorded5k';
const g=(id='g1',overrides:Partial<GarminRun>={}):GarminRun=>({id,name:'Garmin morning run',type:'RUNNING',startDate:'2026-11-07T12:00:00.000Z',offsetSeconds:-18000,distance:5000,duration:1800,averageSpeed:5000/1800,averageHeartRate:145,maxHeartRate:165,cadence:170,elevationGain:null,calories:350,device:'Garmin',manual:false,...overrides});
const s=(id='s1',overrides:Partial<FeedRun>={}):FeedRun=>({...garminFeedRun(g()),id,source:'strava',sources:['strava'],name:'Strava run',stravaRecordId:1,garminActivityId:null,detailUrl:'/activity/1',deleteUrl:'/api/activities/1',grade:'B',...overrides});
test('one run on both services counts once, retains the Strava link and both source IDs without modifying either input',()=>{
  const strava=s(),garmin=garminFeedRun(g()),before=JSON.stringify([strava,garmin]);
  const rows=mergeRunningFeed([strava],[garmin]);assert.equal(rows.length,1);assert.deepEqual(rows[0].sources,['strava','garmin']);assert.equal(rows[0].detailUrl,'/activity/1');assert.equal(rows[0].garminActivityId,'g1');assert.equal(rows[0].grade,'B');assert.equal(JSON.stringify([strava,garmin]),before);
  assert.deepEqual(mergeRunningFeed([strava],[garmin]),rows);
});
test('UTC start matching tolerates small timing/GPS differences and uses elapsed time when a run contains stops',()=>{
  const rows=mergeRunningFeed([s('s1',{startDate:'2026-11-07T12:00:30Z',distance:5070,movingTime:1600,elapsedTime:1800})],[garminFeedRun(g())]);assert.equal(rows.length,1);
  assert.equal(mergeRunningFeed([s('s1',{startDate:'2026-11-07T07:00:00-05:00'})],[garminFeedRun(g())]).length,1);
});
test('close but ambiguous candidates, distinct runs, manual entries and missing durations are not silently merged',()=>{
  const ambiguous=mergeRunningFeed([s('s1'),s('s2',{stravaRecordId:2})],[garminFeedRun(g())]);assert.equal(ambiguous.length,3);assert.ok(ambiguous.every(run=>run.possibleDuplicate));
  assert.equal(mergeRunningFeed([s()],[garminFeedRun(g('g2',{startDate:'2026-11-07T13:00:00Z'}))]).length,2);
  assert.equal(mergeRunningFeed([s()],[garminFeedRun(g('g2',{distance:6000}))]).length,2);
  assert.equal(mergeRunningFeed([s()],[garminFeedRun(g('g2',{manual:true}))]).length,2);
  assert.equal(mergeRunningFeed([s()],[garminFeedRun(g('g2',{duration:0}))]).length,2);
});
test('arrival order yields one displayed run and deleting either source reveals the remaining copy',()=>{
  const garmin=garminFeedRun(g());assert.equal(mergeRunningFeed([], [garmin])[0].source,'garmin');
  assert.equal(mergeRunningFeed([s()],[garmin])[0].source,'strava');
  assert.equal(mergeRunningFeed([], [garmin]).length,1);assert.equal(mergeRunningFeed([s()],[]).length,1);
});
function fixture(){
  const sqlite=new DatabaseSync(':memory:');sqlite.exec(`PRAGMA foreign_keys=ON;CREATE TABLE users(id INTEGER PRIMARY KEY,unit_preference TEXT,subscription_plan TEXT,subscription_status TEXT,strava_connected INTEGER);
    INSERT INTO users VALUES(1,'km','premium','active',1),(2,'miles','free','active',0);
    CREATE TABLE activities(id INTEGER PRIMARY KEY,user_id INTEGER,name TEXT,start_date TEXT,type TEXT,distance REAL,moving_time INTEGER,elapsed_time INTEGER,average_speed REAL,average_heartrate REAL,total_elevation_gain REAL,cached_grade TEXT,locked_for_free INTEGER,elev_high REAL,timezone TEXT,strava_id TEXT);
    CREATE TABLE garmin_connections(user_id INTEGER PRIMARY KEY,status TEXT,permissions TEXT);
    CREATE TABLE garmin_activity_summaries(user_id INTEGER,activity_id TEXT,start_date TEXT,summary TEXT,PRIMARY KEY(user_id,activity_id));
    INSERT INTO garmin_connections VALUES(1,'connected','["ACTIVITY_EXPORT"]'),(2,'connected','[]');`);
  sqlite.exec(readFileSync('apps/d1-migration/migrations/0039_garmin_run_display.sql','utf8'));
  sqlite.exec(readFileSync('apps/d1-migration/migrations/0042_account_first_ios.sql','utf8'));
  sqlite.exec(readFileSync('apps/d1-migration/migrations/0043_phone_run_details.sql','utf8'));
  const db:AtomicSqlDatabase={prepare(sql){let params:(string|number|null)[]=[];const statement:SqlStatement={bind(...values){params=values;return statement;},async first<T>(){return (sqlite.prepare(sql).get(...params)??null) as T|null;},async all<T>(){return {results:sqlite.prepare(sql).all(...params) as T[]};},async run(){const result=sqlite.prepare(sql).run(...params);return {meta:{changes:Number(result.changes)}};}};return statement;},async batch(statements){const results=[];for(const statement of statements)results.push(await statement.run());return results;}};
  const addG=(owner:number,run:GarminRun)=>sqlite.prepare('INSERT INTO garmin_activity_summaries VALUES(?,?,?,?)').run(owner,run.id,run.startDate,JSON.stringify(run));
  const addS=(owner:number,id:number,run=g(),locked=0)=>sqlite.prepare('INSERT INTO activities VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,owner,run.name,run.startDate,'Run',run.distance,run.duration,run.duration,run.averageSpeed,run.averageHeartRate,run.elevationGain,'A',locked,900,'(GMT-05:00) America/New_York',String(9000000+id));
  return {sqlite,db,addG,addS,feed:new RunningFeed(db)};
}
test('steps and energy use authorized run summaries only, without other users or matched provider duplicates',async()=>{
  const f=fixture();try{
    const date=new Date('2026-11-08T12:00:00Z');
    f.addG(1,g('both'));f.addS(1,1);
    f.addG(1,g('only',{startDate:'2026-11-06T12:00:00Z',elevationGain:8_849}));
    f.addG(2,g('no-grant'));
    const a=summarizeYear((await f.feed.read(1,2026)).all,2026,'km',date);
    assert.equal(a.runCount,2);
    assert.equal(a.story?.milestones?.ownClimb,null);
    assert.deepEqual(a.story?.milestones?.steps,{total:5100,recordedRuns:0,estimatedRuns:1});
    assert.deepEqual(a.story?.milestones?.energy,{kilocalories:350,runCount:1});
    const denied=summarizeYear((await f.feed.read(2,2026)).all,2026,'km',date);
    assert.equal(denied.story?.milestones?.steps,null);
    assert.equal(denied.story?.milestones?.energy,null);
    assert.equal((await f.feed.read(1)).all.find(r=>r.garminActivityId==='only')?.reviewEffort,undefined);
  }finally{f.sqlite.close();}
});
test('owner-scoped storage supports Garmin-only users, caps Strava before filters, and does not expose locked Strava analysis',async()=>{
  const f=fixture();try{
    f.addG(1,g());f.addS(1,1);f.addG(2,g('own'));f.addS(1,2,g('secret',{startDate:'2026-11-07T15:00:00Z'}));
    const onlyGarmin=await f.feed.read(2);assert.equal(onlyGarmin.visible.length,1);assert.equal(onlyGarmin.visible[0].garminActivityId,'own');assert.equal(onlyGarmin.visible[0].grade,null);assert.equal(onlyGarmin.stravaConnected,false);
    f.sqlite.prepare("UPDATE users SET subscription_plan='free' WHERE id=1").run();
    for(let i=0;i<FREE_ACTIVITY_LIMIT+3;i++)f.addS(1,100+i,g('n'+i,{startDate:new Date(Date.parse('2026-11-07T18:00:00Z')-i*86400000).toISOString()}));
    f.addG(1,g('locked',{startDate:'2026-11-07T20:00:00Z'}));f.addS(1,999,g('locked',{startDate:'2026-11-07T20:00:00Z'}),1);
    const feed=await f.feed.read(1);
    assert.equal(feed.visible.filter(run=>run.source==='strava').length,FREE_ACTIVITY_LIMIT+1);
    assert.ok(feed.freeTier);
    const latest=feed.visible[0];
    assert.equal(latest.stravaRecordId,999);
    assert.deepEqual(latest.sources,['strava','garmin']);
    assert.equal(latest.grade,null);
    assert.equal(latest.averageHeartrate,null);
    assert.match(latest.coachingTip!,/next easy run/);
    assert.equal(feed.visible.filter(run=>run.garminActivityId==='locked').length,1);
    f.sqlite.prepare("UPDATE garmin_connections SET status='disconnect_pending' WHERE user_id=2").run();assert.equal((await f.feed.read(2)).visible.length,0);
  }finally{f.sqlite.close();}
});
test('calendar totals exclude future/old-month rows and count shared runs once, including Garmin-only running time',()=>{
  const now=new Date('2026-11-07T21:00:00Z');
  const rows=mergeRunningFeed([s()],[garminFeedRun(g()),garminFeedRun(g('solo',{startDate:'2026-11-06T12:00:00Z'})),garminFeedRun(g('old',{startDate:'2026-10-01T12:00:00Z'})),garminFeedRun(g('future',{startDate:'2026-12-01T12:00:00Z'}))]);
  const result=runningOverview(rows,'km','30days',now);assert.equal(result.stats.monthlyTotalActivities,2);assert.equal(result.stats.monthlyTotalDistance,'10.0');assert.equal(result.stats.monthlyTotalMinutes,60);assert.equal(result.chartData.reduce((sum,point)=>sum+point.distance,0),10);
  assert.equal(runningOverview([garminFeedRun(g())],'miles','7days',now).stats.monthlyTotalDistance,'3.1');
});
test('history beyond a transport page is read completely and split preferences cascade when a source is deleted',async()=>{
  const f=fixture();try{
    f.sqlite.exec('BEGIN');for(let i=0;i<1002;i++)f.addS(1,i+1,g(String(i),{startDate:new Date(Date.parse('2026-11-07T12:00:00Z')-i*86400000).toISOString()}));f.sqlite.exec('COMMIT');
    const last=g('last',{startDate:new Date(Date.parse('2026-11-07T12:00:00Z')-1001*86400000).toISOString()});f.addG(1,last);
    const feed=await f.feed.read(1);assert.equal(feed.all.length,1002);assert.equal(feed.all.find(run=>run.garminActivityId==='last')?.sources.length,2);
    f.sqlite.prepare('INSERT INTO garmin_run_match_exclusions VALUES(?,?,?,?)').run(1,1002,'last','2026-11-07');assert.equal((await f.feed.read(1)).all.length,1003);
    f.sqlite.prepare('DELETE FROM garmin_activity_summaries WHERE user_id=1 AND activity_id=?').run('last');assert.equal(f.sqlite.prepare('SELECT count(*) n FROM garmin_run_match_exclusions').get()!.n,0);
  }finally{f.sqlite.close();}
});
test('feed routes authenticate, ignore a supplied owner, filter and paginate after matching, and keep Garmin details owner scoped',async()=>{
  const f=fixture(),app=express();app.use(express.json());f.addG(1,g());f.addS(1,1);f.addG(1,g('solo',{startDate:'2026-11-06T12:00:00Z'}));f.addG(2,g('private'));
  registerRunningFeed(app,{authenticate(req,res,next){if(req.get('authorization')!=='Bearer owner')return res.sendStatus(401);(req as any).user={id:1};next();},db:async()=>f.db,now:()=>new Date('2026-11-07T21:00:00Z')});
  const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));const origin='http://127.0.0.1:'+(server.address() as AddressInfo).port;
  const get=(path:string,auth=true)=>fetch(origin+path,{headers:auth?{Authorization:'Bearer owner'}:{}});
  try{
    for(const path of ['/api/runs','/api/runs/overview','/api/runs/calendar','/api/runs/garmin/g1'])assert.equal((await get(path,false)).status,401);
    const first=await(await get('/api/runs?userId=2&pageSize=1&minDistance=4.9&maxDistance=5.1')).json();assert.equal(first.total,2);assert.equal(first.activities.length,1);assert.deepEqual(first.activities[0].sources,['strava','garmin']);
    const next=await(await get('/api/runs?pageSize=1&page=2')).json();assert.equal(next.activities[0].garminActivityId,'solo');
    assert.equal((await get('/api/runs/garmin/private')).status,404);assert.equal((await get('/api/runs/garmin/g1')).status,200);
    const calendar=await(await get('/api/runs/calendar')).json();assert.equal(calendar.days.find((day:any)=>day.date==='2026-11-07')?.activities.length,1);
    for(const path of ['/api/runs?pageSize=1000','/api/runs?minDistance=-1','/api/runs?startDate=2026-02-31','/api/runs/overview?range=forever'])assert.equal((await get(path)).status,400);
    const preference=(method:string,garminActivityId='g1',auth=true)=>fetch(origin+'/api/runs/keep-separate',{method,headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer owner'}:{})},body:JSON.stringify({userId:2,stravaRecordId:1,garminActivityId})});
    assert.equal((await preference('POST','g1',false)).status,401);assert.equal((await preference('POST','private')).status,404);
    assert.equal((await preference('POST')).status,200);assert.equal((await preference('POST')).status,200);
    assert.equal((await(await get('/api/runs')).json()).total,3);
    assert.equal((await preference('DELETE')).status,200);assert.equal((await(await get('/api/runs')).json()).total,2);
    // Reads never merge, rewrite or delete either stored source or analysis grade.
    assert.equal(f.sqlite.prepare('SELECT count(*) n FROM activities').get()!.n,1);assert.equal(f.sqlite.prepare('SELECT count(*) n FROM garmin_activity_summaries').get()!.n,3);
  }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));f.sqlite.close();}
});
test('free Year in Review includes older saved and locked runs only as private, deduplicated totals',async()=>{
  const f=fixture(),app=express();
  f.sqlite.exec("UPDATE users SET subscription_plan='free' WHERE id=1");
  for(let i=0;i<FREE_ACTIVITY_LIMIT+3;i++)f.addS(1,100+i,g('private-title',{startDate:new Date(Date.parse('2026-11-07T12:00:00Z')-i*86400000).toISOString()}),i===0?1:0);
  f.addG(1,g('duplicate'));
  f.addG(1,g('distinct',{startDate:'2026-11-07T14:00:00Z',distance:6500}));
  f.addG(1,g('future',{startDate:'2026-12-01T12:00:00Z'}));
  f.addG(1,g('prior',{startDate:'2025-11-06T12:00:00Z',distance:3400}));
  f.addG(1,g('prior-after-cutoff',{startDate:'2025-11-25T12:00:00Z',distance:5800}));
  f.addG(2,g('another-owner',{distance:12000}));
  registerRunningFeed(app,{authenticate(req,res,next){
    const owner=req.get('authorization'); if(!['Bearer 1','Bearer 2'].includes(owner??''))return res.sendStatus(401);
    (req as any).user={id:owner==='Bearer 1'?1:2};next();
  },db:async()=>f.db,now:()=>new Date('2026-11-07T21:00:00Z')});
  const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
  const origin='http://127.0.0.1:'+(server.address() as AddressInfo).port;
  const get=(query='',owner=1)=>fetch(origin+'/api/runs/year-in-review'+query,{headers:owner?{Authorization:'Bearer '+owner}:{}});
  try{
    assert.equal((await get('',0)).status,401);
    for(const query of ['?year=2027','?year=2026.0','?year=2026&year=2025'])assert.equal((await get(query)).status,400);
    const response=await get('?year=2026&userId=2');
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control')??'',/private, no-store/);
    const body=await response.text(), review=JSON.parse(body);
    assert.doesNotMatch(body,/private-title|another-owner|stravaRecordId|reviewStravaActivityId|garminActivityId|detailUrl/);
    assert.equal(review.runCount,FREE_ACTIVITY_LIMIT+4);
    assert.equal(review.longestRunMeters,6500);
    assert.equal(review.distanceMeters,(FREE_ACTIVITY_LIMIT+3)*5000+6500);
    assert.equal(review.months.length,12);
    assert.equal(review.months.reduce((sum:number,month:{runCount:number})=>sum+month.runCount,0),review.runCount);
    assert.equal(review.story.previous.runCount,1);
    assert.equal(review.story.previous.distanceMeters,3400);
    assert.equal(review.story.previous.asOfDate,'2025-11-07');
    const other=await(await get('',2)).json();
    assert.equal(other.runCount,1);assert.equal(other.distanceMeters,12000);assert.equal(other.unitPreference,'miles');
    const empty=await(await get('?year=2024')).json();
    assert.equal(empty.runCount,0);assert.equal(empty.biggestMonth,null);assert.equal(empty.inProgress,false);
  }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));f.sqlite.close();}
});

test('mixed Year in Review keeps private totals but a brief timer cannot shrink the native poster to a weekday',async()=>{
  const f=fixture(), app=express();
  f.addS(1,101,g('imported',{distance:5166,duration:1820,elevationGain:68}));
  f.sqlite.prepare('INSERT INTO phone_runs(user_id,id,name,start_date,distance,moving_time,elapsed_time,created_at,metadata) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(1,'brief','Saturday timer','2026-11-07T08:00:00.000Z',0,24,24,'2026-11-07T08:01:00.000Z','{}');
  registerRunningFeed(app,{authenticate(req,res,next){
    if(req.get('authorization')!=='Bearer owner')return res.sendStatus(401);
    (req as any).user={id:1};next();
  },db:async()=>f.db,now:()=>new Date('2026-11-09T12:00:00Z')});
  const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
  try {
    const url='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api/runs/year-in-review?year=2026';
    const response=await fetch(url,{headers:{authorization:'Bearer owner'}});
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    const data=await response.json();
    assert.equal(data.runCount,2);
    assert.equal(data.distanceMeters,5166);
    assert.equal(data.movingSeconds,1844);
    assert.equal(data.story.activity.standouts.biggestClimb.value,68);
    assert.equal(data.story.posterStats.climbMeters,68);
    assert.equal(data.story.posterStats.highlights.longestRunMeters,5166);
    assert.equal(data.story.posterStats.highlights.movingSeconds,1844);
    assert.equal(data.story.weekdays[5].runCount,2);
    assert.equal(data.story.shareableWeeks.longest.length,1);
    // Both optional groups absent selects the full-width artwork in the shipping app.
    assert.equal(data.story.shareableMileage,undefined);
    assert.equal(data.story.shareableHighlights,undefined);
  } finally {
    server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));f.sqlite.close();
  }
});

test('authenticated recap uses the exact 5K effort from a 5.17K race without exposing the activity ID',async()=>{
  const f=fixture(),app=express();
  let reads=0;
  f.addS(1,100,g('race',{name:'5K race',distance:5166,duration:1820}),1);
  f.addS(2,99,g('other',{name:'Other 5K race',distance:5100,duration:1700}));
  const recorded5k=createYearReviewRecorded5k(async(owner,activity)=>{
    assert.equal(owner,1);assert.equal(activity,'9000100');reads++;
    return [{name:'5k',distance:5000,elapsed_time:1741,moving_time:1640}];
  });
  registerRunningFeed(app,{authenticate(req,res,next){
    const owner=req.get('authorization'); if(!['Bearer 1','Bearer 2'].includes(owner??''))return res.sendStatus(401);
    (req as any).user={id:owner==='Bearer 1'?1:2};next();
  },db:async()=>f.db,now:()=>new Date('2026-11-07T21:00:00Z'),recorded5k});
  const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api/runs/year-in-review';
  try {
    assert.equal((await fetch(url)).status,401);
    const disconnected=await(await fetch(url,{headers:{authorization:'Bearer 2'}})).json();
    assert.equal(disconnected.story.activity.standouts.fastest5k,null);
    assert.equal(reads,0);
    const response=await fetch(url+'?userId=2',{headers:{authorization:'Bearer 1'}});
    const body=await response.text(), recap=JSON.parse(body);
    assert.equal(response.status,200);
    assert.equal(recap.runCount,1);
    assert.deepEqual(recap.story.activity.standouts.fastest5k,{date:'2026-11-07',value:1741});
    assert.equal(recap.story.posterStats.highlights.fastest5kSeconds,1741);
    assert.doesNotMatch(JSON.stringify(recap.story.posterStats),/2026-11-07|latitude|longitude|route|activityId/i);
    assert.doesNotMatch(body,/9000100|reviewStravaActivityId|5K race/);
    await fetch(url,{headers:{authorization:'Bearer 1'}}).then(r=>r.json());
    assert.equal(reads,1);
  } finally {server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));f.sqlite.close();}
});

test("weekly and monthly cards are phone only, cross year safely, and respect selected fields",()=>{
 const now=new Date("2027-01-02T12:00:00Z");
 const phone={source:"phone",sources:["phone"],distance:4100,movingTime:1200,startDate:"2026-12-31T09:00:00Z"} as const;
 const a=recapPeriods([s(),garminFeedRun(g()),{...phone,sources:["phone","strava"]},{...phone,sources:["phone"]},
   {...phone,sources:["phone"],startDate:"2027-01-01T09:00:00Z"},{...phone,sources:["phone"],startDate:"2027-01-02T15:00:00Z"}],"km",now);
 assert.deepEqual(a,{week:{runs:2,meters:8200,days:2},month:{runs:1,meters:4100,days:1},miles:false});
 assert.deepEqual(recapLines(a,"week",["Runs"]),[{label:"Runs",value:"2"}]);
 assert.deepEqual(recapLines(a,"month",[]),[]);
});
test("free private recap requires authentication and never exports another owner's data or metadata",async()=>{
 const f=fixture(),app=express();
 for(const id of [1,2])f.sqlite.prepare("INSERT INTO phone_runs(user_id,id,name,start_date,distance,moving_time,elapsed_time,created_at,metadata) VALUES(?,?,?,?,?,?,?,?,?)")
 .run(id,"local-"+id,"Sensitive title","2026-11-06T08:00:00.000Z",1000*id,330,350,"2026-11-06T09:00:00.000Z",'{"notes":"private","averageHeartrate":140}');
 registerRunningFeed(app,{authenticate(req,res,next){if(req.get("authorization")!=="Bearer owner")return res.sendStatus(401);(req as any).user={id:2};next()},db:async()=>f.db,now:()=>new Date("2026-11-07T12:00:00Z")});
 const server=app.listen(0,"127.0.0.1");await new Promise<void>(resolve=>server.once("listening",resolve));
 try{
 const path="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/runs/training-recap?userId=1";
 assert.equal((await fetch(path)).status,401);
 const res=await fetch(path,{headers:{Authorization:"Bearer owner"}});
 assert.equal(res.status,200);assert.equal(res.headers.get("cache-control"),"private, no-store");
 assert.deepEqual(await res.json(),{week:{runs:1,meters:2000,days:1},month:{runs:1,meters:2000,days:1},miles:true});
 }finally{server.closeAllConnections();server.close();f.sqlite.close();}
});

test("Garmin recap requires export approval, consent, permission and ownership at each read",async()=>{
 const f=fixture(),app=express();
 let approved=false;
 app.use(express.json());
 f.addG(1,g("someone-else"));f.addG(2,g("mine",{device:"Garmin Forerunner 265"}));
 f.addG(2,g("manual",{manual:true}));f.addG(2,g("future",{startDate:"2026-11-09T08:00:00Z"}));
 registerRunningFeed(app,{authenticate(req,res,next){if(req.get("authorization")!=="Bearer owner")return res.sendStatus(401);(req as any).user={id:2};next()},
   db:async()=>f.db,garminExportApproved:()=>approved,now:()=>new Date("2026-11-07T13:00:00Z")});
 const server=app.listen(0,"127.0.0.1");await new Promise<void>(resolve=>server.once("listening",resolve));
 try {
   const path="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/runs/training-recap";
   const ask=(shareConsent=true,source="garmin",authorization="Bearer owner")=>fetch(path,{method:"POST",headers:{"Content-Type":"application/json",authorization},body:JSON.stringify({userId:1,shareConsent,source})});
   assert.equal((await ask(true,"garmin","")).status,401);
   assert.equal((await ask(false)).status,400);
   assert.equal((await ask(true,"strava")).status,400);
   assert.equal((await ask()).status,403);
   approved=true;
   assert.equal((await ask()).status,403);
   f.sqlite.prepare("UPDATE garmin_connections SET permissions=? WHERE user_id=2").run('["ACTIVITY_EXPORT"]');
   const result=await ask();
   assert.equal(result.headers.get("cache-control"),"private, no-store");
   const totals={runs:1,meters:5000,days:1,attribution:"Garmin Forerunner 265"};
   assert.deepEqual(await result.json(),{week:totals,month:totals,miles:true});
   approved=false;assert.equal((await ask()).status,403);
   approved=true;
   f.sqlite.prepare("UPDATE garmin_connections SET status='disconnect_pending' WHERE user_id=2").run();
   assert.equal((await ask()).status,403);
 }finally{server.closeAllConnections();server.close();f.sqlite.close();}
});
