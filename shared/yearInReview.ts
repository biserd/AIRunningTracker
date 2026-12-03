import type { FeedRun } from "./runningFeed";

export const yearInReviewPath = "/api/runs/year-in-review";
export const yearInReviewPagePath = "/year-in-review";

export function defaultReviewYear(now: Date) {
  const year = now.getUTCFullYear();
  return now.getUTCMonth() === 0 ? year - 1 : year;
}

export interface YearInReview {
  year: number;
  asOfDate: string;
  inProgress: boolean;
  unitPreference: "miles" | "km";
  runCount: number;
  activeDays: number;
  distanceMeters: number;
  movingSeconds: number;
  longestRunMeters: number;
  biggestMonth: number | null;
  months: { month: number; runCount: number; distanceMeters: number }[];
}

/** Owner-only statistics. Never include routes, dates of individual runs, identifiers, or titles. */
export function summarizeYear(
  rows: readonly Pick<FeedRun, "startDate" | "distance" | "movingTime">[],
  year: number,
  units: string,
  now: Date,
): YearInReview {
  const start = Date.UTC(year, 0, 1), end = Date.UTC(year + 1, 0, 1);
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, runCount: 0, distanceMeters: 0 }));
  const days = new Set<string>();
  let runCount = 0, distanceMeters = 0, movingSeconds = 0, longestRunMeters = 0;
  for (const row of rows) {
    const time = Date.parse(row.startDate);
    if (!Number.isFinite(time) || time < start || time >= end || time > now.getTime()) continue;
    const date = new Date(time), month = months[date.getUTCMonth()];
    const distance = Number.isFinite(row.distance) && row.distance > 0 ? row.distance : 0;
    const seconds = Number.isFinite(row.movingTime) && row.movingTime > 0 ? row.movingTime : 0;
    days.add(date.toISOString().slice(0, 10));
    month.runCount++;
    month.distanceMeters += distance;
    runCount++;
    distanceMeters += distance;
    movingSeconds += seconds;
    longestRunMeters = Math.max(longestRunMeters, distance);
  }
  const biggest = months.reduce((best, month) => month.distanceMeters > best.distanceMeters ? month : best);
  return {
    year, asOfDate: new Date(Math.min(now.getTime(), end - 1)).toISOString().slice(0, 10),
    inProgress: now.getTime() < end, unitPreference: units === "miles" ? "miles" : "km",
    runCount, activeDays: days.size, distanceMeters, movingSeconds, longestRunMeters,
    biggestMonth: biggest.distanceMeters > 0 ? biggest.month : null,
    months,
  };
}
