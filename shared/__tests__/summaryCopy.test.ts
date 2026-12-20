import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { languages, translate } from "../webLocale";
import { previewSentence, summaryMessages } from "../summaryCopy";
import { trialFinding, trainingToday } from "../memberDashboard";
import { runnerAssessment } from "../runnerAssessment";
import type { FeedRun } from "../runningFeed";

for (const lang of languages) test("dashboard and plan summaries: " + lang, () => {
  const catalog = lang === "en" ? {} : JSON.parse(readFileSync(new URL("../webLocales/" + lang + ".json", import.meta.url), "utf8"));
  const lookup = (key: string) => translate(key, catalog);
  const msg = summaryMessages(key => {
    const value = lookup(key);
    if (lang !== "en") {
      assert.ok(Object.hasOwn(catalog, key), key);
      assert.deepEqual(value.match(/\{\d+\}/g)?.sort(), key.match(/\{\d+\}/g)?.sort());
    }
    return value;
  });
  const run = { name: "My run", source:"strava", detailUrl:"/activity/8", distance:5000, movingTime:1500, averageHeartrate:148 } as FeedRun;
  for (const delta of [-15,0,15]) for (const hr of [null, -6, 0, 6]) {
    const other = {...run, movingTime:1500-5*delta, averageHeartrate: hr == null ? null : 148-hr};
    const trial = trialFinding([run,other,other],"km",true,msg)!;
    assert.equal(trial.href,"/activity/8?view=analysis");
    assert.match(trial.detail,/5:00\/km/);
    assert.equal(trial.detail.includes("6"),!!hr);
    const free = runnerAssessment({sourceData:{activityId:8, name:run.name, distanceMeters:5000,movingTimeSec:1500,averageHeartrate:148},
      comparison:{sampleSize:3,baselinePaceSecondsPerUnit:300-delta,paceDeltaSecondsPerUnit:delta,heartRateDelta:hr},unitPreference:"km"},msg);
    assert.match(free.evidence,/5:00\/km/);
    if (lang !== "en") assert.doesNotMatch([trial.detail,trial.title,trial.link,free.evidence,free.headline].map(lookup).join(" "),/recent Strava runs|heart rate was|See full analysis|this time vs|faster than usual|slower than usual|Similar pace/);
  }
  const day = {date:"2026-01-04",status:"pending",title:"Easy aerobic run",workoutType:"easy",plannedDurationMins:35};
  const paid = trainingToday(day,undefined,[run],undefined,false,msg);
  assert.match(paid.detail,/35/);
  for(const key of ["Training plan · Week {0}","{0} of {1} planned workouts complete","Week {0} of {1}","Week {0} Progress"]) {
    assert.match(msg(key,4,7),/4/);
  }
  for(const text of [
    "Garmin reported 42 m of elevation gain. Comparing routes with similar climbing can help you put pace in context.",
    "You averaged 149 bpm at 9:42/mi. This becomes your personal benchmark until more similar runs are available.",
    "Compared with 3 similar runs, your 5:00/km pace was 15 sec/km faster than your 5:15/km baseline, while average heart rate was 6 bpm higher.",
    "Your 160 spm cadence matched your 161 spm baseline across 5 similar runs.",
    "12 sec/mi slower",
  ]) {
    const localized=previewSentence(text,lookup);
    if (lang !== "en") assert.notEqual(localized,text);
    assert.deepEqual(localized.match(/\d+/g)?.sort(),text.match(/\d+/g)?.sort());
  }
  assert.equal(previewSentence("Personal note 47.5 km",lookup),"Personal note 47.5 km");
});
