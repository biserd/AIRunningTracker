import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultReviewYear, summarizeYear } from "./yearInReview";

const run = (startDate: string, distance: number, movingTime: number, totalElevationGain: number | null = null) =>
  ({ startDate, distance, movingTime, totalElevationGain });

test("six-chapter statistics count partial weeks, distance bands, and recorded metric coverage", () => {
  const rows = [
    run("2026-01-01T12:00:00Z", 4_000, 1_600, 0),
    run("2026-01-05T13:00:00Z", 5_000, 1_500, 60),
    run("2026-01-05T16:00:00Z", 10_000, 0),
    run("2026-01-12T13:00:00Z", 21_097.5, 7_000, 200),
    run("2026-01-26T13:00:00Z", 0, 1_200),
    run("2026-02-02T13:00:00Z", 5_000, 1_500), // Future: excluded.
    run("not a date", 10_000, 2_000),
  ];
  const data = summarizeYear(rows, 2026, "miles", new Date("2026-01-30T16:00:00Z"));
  assert.equal(data.runCount, 5);
  assert.equal(data.activeDays, 4);
  assert.equal(data.longestRunMeters, 21_097.5);
  assert.equal(data.story?.activeWeeks, 4);
  assert.equal(data.story?.longestWeekStreak, 3);
  assert.equal(data.story?.biggestWeekMeters, 21_097.5);
  assert.equal(data.story?.averageRunMeters, 40_097.5 / 4);
  assert.deepEqual(data.story?.distanceBands.map(b => b.runCount), [1, 1, 1, 1]);
  assert.equal(data.story?.weekdays[0].runCount, 4);
  assert.equal(data.story?.weekdays[3].runCount, 1);
  assert.equal(data.story?.paceRunCount, 3);
  assert.equal(data.story?.paceSecondsPerKm, 10100 * 1000 / 30097.5);
  assert.equal(data.story?.elevationGainMeters, 260);
  assert.equal(data.story?.elevationRunCount, 3);
  assert.equal(data.story?.previous, null);
});

test("comparison uses the same UTC point in the prior year, including leap-day handling", () => {
  const data = summarizeYear([
    run("2024-02-29T08:00:00Z", 5_000, 1_500),
    run("2023-02-28T06:00:00-05:00", 6_000, 1_600),
    run("2023-02-28T15:00:00Z", 9_000, 2_800),
    run("2023-03-01T01:00:00Z", 9_000, 2_800),
  ], 2024, "km", new Date("2024-02-29T12:00:00Z"));
  assert.equal(data.story?.previous?.asOfDate, "2023-02-28");
  assert.equal(data.story?.previous?.runCount, 1);
  assert.equal(data.story?.previous?.distanceMeters, 6_000);
  assert.equal(data.story?.previous?.months[1].distanceMeters, 6_000);
  assert.equal(data.story?.elevationGainMeters, null);
});

test("past years compare complete years; the previous January remains the default in January", () => {
  const now = new Date("2026-01-01T01:00:00Z");
  assert.equal(defaultReviewYear(now), 2025);
  const data = summarizeYear([
    run("2025-12-31T23:59:59Z", 10_000, 3_000, 0),
    run("2024-12-31T23:59:59Z", 9_000, 3_000),
  ], 2025, "km", now);
  assert.equal(data.inProgress, false);
  assert.equal(data.story?.previous?.asOfDate, "2024-12-31");
  assert.equal(data.story?.previous?.distanceMeters, 9_000);
  assert.equal(data.story?.elevationGainMeters, 0);
  assert.equal(data.story?.elevationRunCount, 1);
});
