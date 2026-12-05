import assert from "node:assert/strict";
import test from "node:test";
import { summarizeYear } from "./yearInReview";
import { buildReviewNarrative, climbMilestone, everestHeightMeters, isReviewCityScene, posterFormats, recapDistance, reviewCityScenes, reviewPosterData } from "./yearReviewNarrative";

const now = new Date("2026-12-05T12:00:00Z");
const run = (day: string, distance: number) => ({ startDate: day + "T08:00:00Z", distance, movingTime: 3_600,
  name: "Do not share this race", startLatitude: 40.8, averageHeartrate: 151 });
test("climb story covers private totals, but poster uses only eligible elevation or a labeled manual total",()=>{
  const own = {...run("2026-01-01",5000),source:"phone",sources:["phone"],totalElevationGain:everestHeightMeters,
    reviewEffort:{steps:6000,cadenceSpm:190,activeKilocalories:400}} as const;
  const external = {...run("2026-01-02",5000),source:"strava",sources:["strava"],totalElevationGain:2*everestHeightMeters,
    reviewEffort:{steps:1,activeKilocalories:40_000}} as const;
  const summary=summarizeYear([{...own,sources:["phone"]},{...external,sources:["strava"]}],2026,"km",now);
  const scene=buildReviewNarrative(summary).find(frame=>frame.id==="effort");
  assert.equal(scene?.milestones?.[0].value,"3× Everest");
  assert.match(scene?.milestones?.[0].detail ?? "",/26,547 m/);
  assert.equal(scene?.milestones?.[1].value,"6,000");
  assert.match(scene?.milestones?.[2].detail ?? "",/1 of 2 runs/);
  assert.equal(reviewPosterData(summary).climb?.value,"≈ 1× Everest");
  assert.doesNotMatch(JSON.stringify(reviewPosterData(summary)),/calories|steps|40,000|3×/i);
  const importedOnly=summarizeYear([{...external,sources:["strava"]}],2026,"km",now);
  assert.equal(reviewPosterData(importedOnly).climb,null);
  assert.equal(reviewPosterData(importedOnly,3*everestHeightMeters).climb?.label,"SELF-REPORTED CLIMB");
  assert.equal(climbMilestone(270,"miles")?.everests,null);
  assert.equal(isReviewCityScene("nyc"),true);
  assert.equal(isReviewCityScene("__proto__"),false);
  assert.equal(new Set(Object.values(reviewCityScenes).map(item=>item.artwork)).size,5);
});
test("no completed story for an empty log; a single run still feels meaningful", () => {
  assert.deepEqual(buildReviewNarrative(summarizeYear([], 2026, "miles", now)), []);
  const one = summarizeYear([run("2026-11-20", 5_000)], 2026, "miles", now);
  const story = buildReviewNarrative(one);
  assert.deepEqual(story.map(s => s.id), ["open", "finish"]);
  assert.equal(story[0].title, "One run. Yours.");
  assert.equal(story[0].fact?.value, "3.1 mi");
  assert.equal(recapDistance(1, one), "<0.01 mi");
});
test("labels partial years and only compares like periods", () => {
  const rows = [run("2025-01-01", 2_000), run("2025-12-26", 20_000),
    run("2026-03-30", 2_000), run("2026-04-18", 2_000)];
  const recap = summarizeYear(rows, 2026, "km", now);
  assert.match(buildReviewNarrative(recap)[0].body, /2 km more than at this point in 2025/);
  assert.match(buildReviewNarrative(recap)[1].body, /tied/);
  assert.match(reviewPosterData(recap).period, /2026 SO FAR \/ THROUGH DEC 5 UTC/);
  const comparable = summarizeYear([run("2025-01-01", 2_000), run("2026-01-01", 2_000)], 2026, "km", now);
  assert.doesNotMatch(buildReviewNarrative(comparable)[0].body, /more than/);
});
test("distinct chapters and poster contain only curated totals", () => {
  const rows = Array.from({ length: 7 }, (_, index) => run(new Date(Date.UTC(2026, 0, 5 + index * 7)).toISOString().slice(0, 10), index === 5 ? 21_500 : 7_000));
  const recap = summarizeYear(rows, 2026, "km", now);
  const narrative = buildReviewNarrative(recap, "forward");
  assert.deepEqual(narrative.map(s => s.id), ["open", "momentum", "moment", "finish"]);
  assert.equal(narrative[1].title, "7 weeks in a row.");
  assert.equal(narrative[2].fact?.value, "21.5 km");
  assert.match(narrative[3].body, /want to head out again/);
  const poster = reviewPosterData(recap);
  assert.equal(poster.headline, "I kept showing up.");
  assert.equal(poster.primary.value, "63.5 km");
  assert.deepEqual(poster.stats.map(s => s.value), ["7", "7"]);
  assert.doesNotMatch(JSON.stringify(poster), /Do not share|40\.8|151|2026-01-05/);
  assert.deepEqual(Object.values(posterFormats).map(({ width, height }) => [width, height]), [[1080, 1350], [1080, 1920]]);
});
