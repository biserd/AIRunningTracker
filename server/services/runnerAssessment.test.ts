import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { runnerAssessment, type AssessmentInput } from "../../shared/runnerAssessment";
import { freeAnalysisPath } from "../../shared/starterJourney";
import { nextRunSummary } from "./nextRunSummary";
import type { AtomicSqlDatabase } from "../d1/jobStore";

const run = { activityId: 101, name: "Run", distanceMeters: 5000, movingTimeSec: 1500, averageHeartrate: 150 };
function assessment(delta: number, hr: number | null, extra: Partial<AssessmentInput> = {}) {
  return runnerAssessment({ sourceData: run, unitPreference: "km",
    comparison: { sampleSize: 3, baselinePaceSecondsPerUnit: 300 - delta, paceDeltaSecondsPerUnit: delta, heartRateDelta: hr },
    ...extra });
}

test("pace and effort lead to distinct, qualified observations, not a generic improvement claim", () => {
  assert.equal(assessment(-15, 6).headline,"15 sec/km faster than usual");
  assert.match(assessment(-15,6).tip,/higher heart rate/);
  assert.match(assessment(5,-6).headline,/Similar pace, 6 bpm lower/);
  assert.match(assessment(8,-8).tip,/no need to make up/);
  assert.match(assessment(10,null).headline,/slower/);
  assert.match(assessment(0,null).headline,/matched/);
  assert.doesNotMatch(assessment(-12,null).evidence,/heart|bpm/);
  assert.match(assessment(0,null,{comparison:null}).evidence,/starting point/);
  assert.match(assessment(-18,2,{unitPreference:"miles",sourceData:{...run,distanceMeters:8047}}).evidence,/5:00\/mi/);
  assert.match(assessment(-16,3,{sourceData:{...run,movingTimeSec:9600}}).tip,/short and conversational/);
  assert.equal(freeAnalysisPath(101),"/activity/101?from=dashboard_starter&view=analysis");
});

test("only newer qualifying locked Strava summaries can be compared, for the owner",async()=>{
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`CREATE TABLE users(id INTEGER, strava_connected INTEGER,created_at TEXT);
      CREATE TABLE activities(id INTEGER,user_id INTEGER,start_date TEXT,strava_id TEXT,type TEXT,distance REAL,moving_time INTEGER,locked_for_free INTEGER);
      INSERT INTO users VALUES(1,1,'2026-12-02'),(2,1,'2026-12-02');
      INSERT INTO activities VALUES
        (1,1,'2026-12-01','a','Run',5000,1500,0),
        (2,1,'2026-12-01T11:00:00Z','b','Run',5000,1600,1),
        (3,2,'2026-12-12','c','Run',5000,1400,1),
        (4,1,'2026-12-11',NULL,'Run',5000,1400,1),
        (5,1,'2026-12-10','d','Ride',40000,3000,1),
        (6,1,'2026-12-09','e','Run',200,80,1),
        (7,1,'2026-12-08','f','Run',5000,1400,0);`);
    const adapter = {prepare:(sql:string)=>({bind:(...args:number[])=>({first:async()=>db.prepare(sql).get(...args)??null})})} as unknown as AtomicSqlDatabase;
    assert.equal(await nextRunSummary(adapter,1,1,"km"),null);
    db.exec("INSERT INTO activities VALUES(8,1,'2026-12-03','g','Trail Run',5000,1440,1)");
    assert.deepEqual(await nextRunSummary(adapter,1,1,"km"),{
      id:8,startDate:"2026-12-03",distance:"5.00 km",duration:"24:00",pace:"4:48/km",change:"12 sec/km faster",
    });
    assert.equal(await nextRunSummary(adapter,2,1,"km"),null);
    db.exec("INSERT INTO activities VALUES(9,1,'2026-12-04','h','Run',10000,3333,1)");
    assert.equal((await nextRunSummary(adapter,1,1,"miles"))?.change,"3.11 mi longer");
    db.exec("UPDATE users SET strava_connected=0");
    assert.equal(await nextRunSummary(adapter,1,1,"km"),null);
  } finally {db.close();}
});
