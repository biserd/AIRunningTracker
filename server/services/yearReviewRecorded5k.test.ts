import {test} from "node:test";
import assert from "node:assert/strict";
import type {FeedRun} from "../../shared/runningFeed";
import {createYearReviewRecorded5k, recordedStrava5k} from "./yearReviewRecorded5k";

const race = (id: number, overrides: Partial<FeedRun> = {}): FeedRun => ({
  id:`strava:${id}`, source:"strava", sources:["strava"], name:"5K race",
  reviewStravaActivityId:String(id), stravaRecordId:id, garminActivityId:null,
  startDate:"2026-11-01T13:00:00Z", type:"Run", distance:5165, movingTime:1710,
  elapsedTime:1750, averageSpeed:3, averageHeartrate:null, totalElevationGain:null,
  grade:null, detailUrl:"", deleteUrl:"", ...overrides,
});
const today = new Date("2026-12-05T00:00:00Z");
const five = {name:"5k", distance:5000, elapsed_time:1650};

test("extracts an exact provider 5K elapsed time, never estimated splits or unrelated efforts", () => {
  assert.equal(recordedStrava5k([null,false,{...five,name:"1 mile"},
    {...five,distance:4500},{...five,elapsed_time:0},{...five,elapsed_time:"420"},
    {...five,elapsed_time:undefined,moving_time:900},{...five,elapsed_time:1700},five]),1650);
  assert.equal(recordedStrava5k([{...five,name:"10k",distance:10000}]),undefined);
  assert.equal(recordedStrava5k(undefined),undefined);
});

test("race priority and request caps allow historic over-distance racing and avoid unrelated rows", async () => {
  const calls: Array<[number,string]> = [];
  const get = createYearReviewRecorded5k(async (owner,id) => {calls.push([owner,id]);return [five];});
  const field = race(1), old = race(2,{startDate:"2025-11-20"}), future = race(3,{startDate:"2026-12-25"});
  const otherSource = race(4,{source:"garmin"});
  const longer = [10,11,12,13,14,15].map(id=>race(id,{name:"Long run",distance:7900,elapsedTime:1880}));
  await get(1,[...longer,old,future,otherSource,field],2026,today);
  assert.equal(calls.length,4);
  assert.deepEqual(calls[0],[1,"1"]);
  assert.ok(calls.every(([owner,id])=>owner===1&&!["2","3","4"].includes(id)));
  assert.equal(field.reviewRecorded5k,1650);
});

test("parallel loads share owner-specific cache, fail softly, and do not use invalid duration", async () => {
  let count=0;
  const get = createYearReviewRecorded5k(async (owner) => {
    count++;
    if(owner===3) throw Error("provider unavailable");
    return [{...five,elapsed_time:owner===2?1550:1650}];
  });
  const one=race(1),repeated=race(1),other=race(1),uncaptured=race(1),tooShort=race(2,{elapsedTime:900});
  await Promise.all([get(1,[one,tooShort],2026,today),get(1,[repeated],2026,today),get(2,[other],2026,today),get(3,[uncaptured],2026,today)]);
  assert.equal(count,4);
  assert.equal(one.reviewRecorded5k,1650);
  assert.equal(repeated.reviewRecorded5k,1650);
  assert.equal(other.reviewRecorded5k,1550);
  assert.equal(uncaptured.reviewRecorded5k,undefined);
  assert.equal(tooShort.reviewRecorded5k,undefined);
  await get(3,[uncaptured],2026,today);
  assert.equal(count,4);
});
