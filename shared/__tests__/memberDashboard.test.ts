import { test } from "node:test";
import assert from "node:assert/strict";
import { trainingToday, trialFinding } from "../memberDashboard";
import type { FeedRun } from "../runningFeed";

const run: FeedRun = {
  id: "strava:7", stravaRecordId: 7, source:"strava", sources:["strava"], name:"Morning run",
  type:"Run", startDate:"2026-12-10T15:00:00Z", distance:5000, movingTime:1500, elapsedTime:1500,
  averageSpeed:5000/1500, averageHeartrate:145, totalElevationGain:null, grade:null,
  garminActivityId:null, detailUrl:"/activity/7", deleteUrl:"/activity/7",
};
const day = {date:"2026-12-11",status:"pending",title:"Long run",workoutType:"long",plannedDurationMins:65};
const comparison = {...run,id:"strava:8",movingTime:1550,averageHeartrate:149};
const third = {...comparison,id:"strava:9"};
const garmin: FeedRun = {...run,id:"garmin:9",source:"garmin",sources:["garmin"],detailUrl:"/runs/garmin/9",stravaRecordId:null};

test("trial compares similar distances only with enough recorded runs and reports the HR tradeoff",()=>{
  const runs=[run, comparison, third,{...comparison,distance:12000},garmin];
  const result=trialFinding(runs,"km",true)!;
  assert.equal(result.title,"10 sec/km faster");
  assert.match(result.detail,/2 recent Strava runs/);
  assert.match(result.detail,/4 bpm lower/);
  assert.equal(result.href,"/activity/7?view=analysis");
  assert.equal(trialFinding(runs,"miles",true)?.title,"16 sec/mi faster");
  assert.doesNotMatch(trialFinding([run,comparison,{...third,averageHeartrate:null}],"km",true)!.detail,/bpm/);
});

test("trial never invents comparisons or opens Strava Deep Dive for another source",()=>{
  assert.equal(trialFinding([],"miles",true),null);
  for(const excluded of [garmin,{...third,movingTime:0},{...third,possibleDuplicate:true},{...third,distance:7000}])
    assert.match(trialFinding([run,comparison,excluded],"km",true)!.detail,/benchmark/);
  assert.equal(trialFinding([garmin,run],"km",true)?.href,garmin.detailUrl);
  assert.equal(trialFinding([run],"km",false)?.href,run.detailUrl);
});

test("paid runners see their plan only when today is open and the workout is still due",()=>{
  const focus=trainingToday(day,"available",[run]);
  assert.equal(focus.title,day.title);
  assert.match(focus.detail,/65 min/);
  assert.match(trainingToday(day,"limited",[run]).title,/Short on time/);
  assert.equal(trainingToday(day,"unavailable",[run]).title,"Rest day");
  assert.equal(trainingToday({...day,workoutType:"rest"},"available",[run]).title,"Rest day");
  assert.match(trainingToday(day,"available",[run],{readyToRun:false,daysSinceLastRun:1}).title,/recovery day/);
  assert.match(trainingToday(day,"available",[run],undefined,true).title,/logged today/);
  assert.match(trainingToday({...day,status:"completed"},"available",[run]).title,/done/);
  assert.match(trainingToday(undefined,undefined,[]).title,/training for/);
});
