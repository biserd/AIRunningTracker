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

test("poster highlights only use first-party recordings and contain no run dates or health details", () => {
  type Row = Parameters<typeof summarizeYear>[0][number];
  const may = (day: number, distance: number, seconds: number, source: Row["source"], sources: Row["sources"]): Row =>
    ({ ...run(`2026-05-${String(day).padStart(2, "0")}T11:00:00Z`, distance, seconds), source, sources });
  const five: Row = { ...may(4, 5000, 1411, "phone", ["phone"]), totalElevationGain: 16,
    reviewLocalStart: { date: "2026-05-04", minutes: 420 } };
  const ten: Row = { ...may(11, 10000, 3596, "phone", ["phone"]), totalElevationGain: 430,
    reviewHighestPoint: 84, reviewLocalStart: { date: "2026-05-11", minutes: 500 } };
  const thirdParty = [may(5, 5000, 900, "strava", ["strava"]),
    { ...may(6, 48400, 7000, "phone", ["phone", "strava"]), reviewHighestPoint: 2200 },
    { ...may(7, 10000, 1000, "garmin", ["garmin"]), totalElevationGain: 5000 },
    { ...may(8, 16000, 3100, "phone", undefined), reviewHighestPoint: 2000 }];
  const now = new Date("2026-05-30T00:00:00Z");
  const data = summarizeYear([five, ten, ...thirdParty, may(31, 40000, 5000, "phone", ["phone"])], 2026, "miles", now);
  assert.equal(data.story?.activity?.standouts.fastest5k?.value, 900);
  assert.deepEqual(data.story?.shareableHighlights, {
    longestRunMeters: 10000, fastest5kSeconds: 1411, fastest10kSeconds: 3596,
    biggestClimbMeters: 430, highestPointMeters: 84, averageRunMeters: 7500,
    paceSecondsPerKm: (1411 + 3596) * 1000 / 15000, favoriteWeekday: 1, earliestStartMinute: 420,
    movingSeconds: 5007,
  });
  assert.equal(summarizeYear(thirdParty, 2026, "km", now).story?.shareableHighlights, undefined);
});

test("timer-only activity keeps real time without a one-row poster or a zero-minute tile", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  const timer = (seconds: number): Parameters<typeof summarizeYear>[0][number] => ({
    ...run("2026-12-12T11:00:00Z", 0, seconds), source: "phone", sources: ["phone"],
    reviewLocalStart: { date: "2026-12-12", minutes: 360 },
  });
  for (const seconds of [0, 1, 59]) {
    const recap = summarizeYear([timer(seconds)], 2026, "miles", now);
    assert.equal(recap.movingSeconds, seconds);
    assert.equal(recap.story?.activity?.standouts.earliestLocalStart?.value, 360);
    assert.equal(recap.story?.shareableHighlights, undefined);
  }
  const timed = summarizeYear([timer(60)], 2026, "miles", now).story?.shareableHighlights;
  assert.equal(timed?.movingSeconds, 60);
  assert.equal(timed?.favoriteWeekday, null);
  assert.equal(timed?.earliestStartMinute, null);
});

test("short measured runs keep their chart and highlights without triggering the native time fallback", () => {
  const rows: Parameters<typeof summarizeYear>[0] = [
    { ...run("2026-02-01T11:00:00Z", 100, 20), source: "phone", sources: ["phone"] },
    { ...run("2026-03-01T11:00:00Z", 150, 39), source: "phone", sources: ["phone"] },
  ];
  const now = new Date("2026-12-15T12:00:00Z");
  const recap = summarizeYear(rows, 2026, "km", now);
  assert.equal(recap.movingSeconds, 59);
  assert.equal(recap.story?.shareableMileage?.runCount, 2);
  assert.equal(recap.story?.shareableHighlights?.longestRunMeters, 150);
  assert.equal(recap.story?.shareableHighlights?.movingSeconds, 0);
  const fullMinute = summarizeYear([...rows, { ...rows[0], movingTime: 1 }], 2026, "km", now);
  assert.equal(fullMinute.story?.shareableHighlights?.movingSeconds, 60);
});
