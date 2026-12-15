import assert from "node:assert/strict";
import test from "node:test";
import { summarizeYear } from "./yearInReview";
import { figmaReviewShareData, parsePosterEntries, reviewWeeks } from "./yearReviewFigma";

const ownRun=(date:string, distance=5_000)=>({startDate:date+"T08:00:00Z",distance,movingTime:1500,
  source:"phone" as const,sources:["phone" as const],totalElevationGain:40});
const now=new Date("2025-01-14T12:00:00Z");

test("daily counts and streaks handle double runs, separate weeks and the current cutoff",()=>{
  const recap=summarizeYear([
    ownRun("2024-12-31"),ownRun("2025-01-01"),ownRun("2025-01-02"),ownRun("2025-01-02"),
    ownRun("2025-01-03"),ownRun("2025-01-06"),ownRun("2025-01-14"),ownRun("2025-01-15"),
  ],2025,"km",now);
  const a=recap.story?.activity;
  assert.equal(recap.runCount,6);
  assert.equal(recap.activeDays,5);
  assert.deepEqual(a?.days.find(d=>d.date==="2025-01-02"),{date:"2025-01-02",runCount:2});
  assert.deepEqual(a?.longestDaily,{length:3,startDate:"2025-01-01",endDate:"2025-01-03"});
  assert.deepEqual(a?.longestWeekly,{length:3,startDate:"2025-01-01",endDate:"2025-01-14"});
  assert.equal(a?.activeCompletedWeeks,2);
  assert.equal(a?.completedWeeks,2);
  assert.equal(reviewWeeks(recap).length,53);
});

test("standouts use actual measurements and do not estimate 5K splits from longer runs",()=>{
  const recap=summarizeYear([
    {...ownRun("2025-01-01",5_020), movingTime:1900, reviewEffort:{activeKilocalories:500}},
    {...ownRun("2025-01-02",21_100),movingTime:3000,reviewHighestPoint:800,
      reviewLocalStart:{date:"2025-01-02",minutes:315}},
    {...ownRun("2025-01-03",10_010),movingTime:2800},
  ],2025,"km",now);
  const s=recap.story?.activity?.standouts;
  assert.deepEqual(s?.fastest5k,{date:"2025-01-01",value:1900});
  assert.equal(s?.fastest10k?.value,2800);
  assert.equal(s?.highestPoint?.value,800);
  assert.equal(s?.earliestLocalStart?.value,315);
  assert.equal(s?.mostCalories?.value,500);
});

test("a recorded 5K inside an oversize run uses its elapsed effort rather than whole-run pace",()=>{
  const recap=summarizeYear([
    {...ownRun("2025-01-01",5166),movingTime:1830,elapsedTime:1900,reviewRecorded5k:1730},
    {...ownRun("2025-01-02",5100),movingTime:1300},
    {...ownRun("2025-01-03"),movingTime:1690,elapsedTime:1810},
  ],2025,"km",now);
  assert.deepEqual(recap.story?.activity?.standouts.fastest5k,{date:"2025-01-01",value:1730});
});

test("public image allowlist excludes identifying fields, imported weekly patterns and imported elevation",()=>{
  const privateRun={...ownRun("2025-01-13"),source:"strava" as const,sources:["strava" as const],
    route:"secret-polyline",startLatitude:40.7845,startLongitude:-73.9746,
    name:"secret workout",totalElevationGain:5000,reviewLocalStart:{date:"2025-01-13",minutes:332}};
  const recap=summarizeYear([privateRun,ownRun("2025-01-01"),ownRun("2025-01-07")],2025,"miles",now);
  const data=figmaReviewShareData(recap);
  assert.equal(recap.story?.activity?.longestWeekly?.length,3);
  assert.equal(data.streakLength,2);
  assert.equal(data.weekMarks.filter(Boolean).length,2);
  assert.equal(data.elevation,"262 ft");
  assert.doesNotMatch(JSON.stringify(data),/secret|40\.7845|-73\.9746|2025-01-13|earliestLocalStart|route|startLatitude/i);
  const imported=figmaReviewShareData(summarizeYear([privateRun],2025,"km",now));
  assert.equal(imported.streakLength,0);
  assert.equal(imported.elevation,"—");
  assert.deepEqual(imported.monthly,[]);
});

test("synced runs get useful total-based stats, not imported standouts, dates, or a fake chart",()=>{
  const rows = (["garmin","strava"] as const).map((source,i) => ({
    ...ownRun(i ? "2025-01-07" : "2025-01-02", i ? 10100 : 5500), source, sources:[source],
    movingTime: 2100, totalElevationGain: 287, reviewRecorded5k: 1198,
  }));
  const recap = summarizeYear(rows,2025,"km",now);
  const data = figmaReviewShareData(recap);
  assert.equal(data.moving,"1h 10m");
  assert.deepEqual(data.highlights.map(h=>[h.source,h.value]),[["totals","7.8 km"],["totals","35m"]]);
  assert.equal(data.equivalent?.name,"5K");
  assert.equal(data.peak,null);
  assert.deepEqual(data.monthly,[]);
  assert.doesNotMatch(JSON.stringify(data), /19:58|10\.1 km|287 m|2025-01-02|2025-01-07/);
});

test("mixed years show recorded effort, pace, climb, streak and distance series only for eligible recordings",()=>{
  const mixed = {...ownRun("2025-01-01",42000), sources:["phone","strava"] as ("phone"|"strava")[]};
  const recap = summarizeYear([mixed,ownRun("2025-01-02"),ownRun("2025-01-10"),
    {...ownRun("2025-02-02",10000),movingTime:3000}],2025,"km",new Date("2025-02-12"));
  const data = figmaReviewShareData(recap);
  assert.deepEqual(data.monthly,[10000,10000]);
  assert.equal(data.chartRuns,3);
  assert.deepEqual(data.highlights.map(h=>h.value),["10 km","25:00","50:00","120 m","5:00/km","2 weeks"]);
  assert.ok(data.highlights.every(h=>h.source==="recorded"));
  assert.equal(data.headline,"62");
});

test("poster edits accept only checked numbers, mark provenance, and never modify the recap",()=>{
  const recap=summarizeYear([ownRun("2025-01-01"),ownRun("2025-01-10")],2025,"miles",now);
  const before=JSON.stringify(recap);
  const data=figmaReviewShareData(recap,{longest:"4.5",five:"24:34",ten:"1:08:30",climb:"3950"});
  assert.deepEqual(data.highlights.filter(h=>h.source==="entered").map(h=>h.value),["4.5 mi","24:34","1:08:30","3,950 ft"]);
  assert.equal(JSON.stringify(recap),before);
  assert.equal(figmaReviewShareData(recap).highlights[1].value,"25:00");
  const bad={longest:"10",five:"2:67",ten:"not a time",climb:"-200"};
  assert.equal(Object.keys(parsePosterEntries(bad,recap).errors).length,4);
  assert.deepEqual(figmaReviewShareData(recap,bad),figmaReviewShareData(recap));
});

test("a single short timer has no zero-minute tile, synthetic distance or equivalent",()=>{
  const data = figmaReviewShareData(summarizeYear([{...ownRun("2025-01-01",0),movingTime:27,totalElevationGain:0}],2025,"km",now));
  assert.equal(data.moving,"<1m");
  assert.deepEqual(data.highlights,[]);
  assert.equal(data.equivalent,null);
});
