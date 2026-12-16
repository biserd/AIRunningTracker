import test from "node:test";
import assert from "node:assert/strict";
import { summarizeYear } from "../../../shared/yearInReview";
import { compareMonths, yearChapters } from "./reviewInsights";

const run=(date:string,distance:number)=>({ startDate:date+"T10:20:00Z",distance,movingTime:distance/3 });
const now=new Date("2026-03-15T18:40:00Z");
test("only compare through the matching date, even when the month is incomplete",()=>{
  const r=summarizeYear([run("2025-03-14",7000),run("2025-03-16",50000),run("2026-01-03",10000),
    run("2026-03-14",2000),run("2026-03-14",4000)],2026,"km",now);
  assert.deepEqual(compareMonths(r,"distance").map(m=>m.value),[10000,0,6000]);
  assert.deepEqual(compareMonths(r,"runs").map(m=>m.value),[1,0,2]);
  assert.deepEqual(compareMonths(r,"cumulative").map(m=>[m.value,m.before,m.days]),[[10000,0,1],[10000,0,0],[16000,7000,1]]);
  assert.match(yearChapters(r)[0].detail,/9 km more/);
});
test("a timer is a real activity, not an invented distance, climb or pace",()=>{
  const r=summarizeYear([{...run("2026-02-01",0), movingTime:27}],2026,"miles",now);
  assert.equal(yearChapters(r).length,1);
  assert.equal(yearChapters(r)[0].value,"1 run");
  assert.equal(compareMonths(r,"runs")[1].before,null);
  assert.doesNotMatch(JSON.stringify(yearChapters(r)),/0 mi|NaN|pace|5K|[Ee]verest/);
});
test("chapters include a recorded effort, real weekly streak and ascent without guessing time",()=>{
  const r=summarizeYear([run("2026-01-06",12000),{...run("2026-01-12",18000),totalElevationGain:8848.86,
    reviewRecorded5k:1455},run("2026-01-23",6000)],2026,"miles",now);
  const chapters=yearChapters(r);
  assert.ok(chapters.some(c=>c.value==="24:15"));
  assert.ok(chapters.some(c=>c.value==="3 weeks"));
  assert.ok(chapters.some(c=>c.detail.includes("100%")));
  assert.equal(chapters.filter(c=>c.label.includes("month")).length,0);
  assert.ok(!JSON.stringify(chapters).includes("NaN"));
});
test("completed leap year, no previous history and tied peak months",()=>{
  const r=summarizeYear([run("2024-02-29",42195),run("2024-03-02",42195)],2024,"miles",now);
  assert.equal(compareMonths(r,"runs").length,12);
  assert.equal(compareMonths(r,"runs")[1].days,1);
  assert.match(yearChapters(r)[0].detail,/2×/);
  assert.ok(yearChapters(r).some(c=>c.detail.includes("tied")));
});

