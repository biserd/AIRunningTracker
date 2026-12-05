import assert from "node:assert/strict";
import test from "node:test";
import { summarizeYear } from "./yearInReview";
import { buildReviewNarrative, posterFormats, recapDistance, reviewPosterData } from "./yearReviewNarrative";

const now = new Date("2026-12-05T12:00:00Z");
const run = (day: string, distance: number) => ({ startDate: day + "T08:00:00Z", distance, movingTime: 3_600,
  name: "Do not share this race", startLatitude: 40.8, averageHeartrate: 151 });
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
