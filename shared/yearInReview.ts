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
  story?: YearReviewStory;
}

export const reviewDistanceBands = ["under5k", "fiveTo10k", "tenToHalf", "halfPlus"] as const;
export type ReviewDistanceBand = typeof reviewDistanceBands[number];
export interface YearReviewStory {
  weekdays: { weekday: number; runCount: number }[]; // ISO Monday = 1
  activeWeeks: number;
  longestWeekStreak: number;
  biggestWeekMeters: number;
  averageRunMeters: number | null;
  distanceBands: { band: ReviewDistanceBand; runCount: number }[];
  paceSecondsPerKm: number | null;
  paceRunCount: number;
  elevationGainMeters: number | null;
  elevationRunCount: number;
  milestones?: {
    steps: { total: number; recordedRuns: number; estimatedRuns: number } | null;
    energy: { kilocalories: number; runCount: number } | null;
    ownClimb: { meters: number; runCount: number } | null;
  };
  /** Export-safe subset; only first-party recordings from this reporting period. */
  shareableMileage?: { runCount: number; months: { month: number; distanceMeters: number }[] };
  previous: { year: number; asOfDate: string; runCount: number; activeDays: number; distanceMeters: number;
    months: YearInReview["months"] } | null;
}

type ReviewRun = Pick<FeedRun, "startDate" | "distance" | "movingTime"> &
  Partial<Pick<FeedRun, "totalElevationGain" | "reviewEffort" | "source" | "sources">>;
const dayMs = 86_400_000, weekMs = 7 * dayMs;
const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

/** Owner-only statistics. Never include routes, dates of individual runs, identifiers, or titles. */
export function summarizeYear(
  rows: readonly ReviewRun[],
  year: number,
  units: string,
  now: Date,
): YearInReview {
  const recap = summarizeReviewPeriod(rows, year, units, now);
  const end = new Date(Math.min(now.getTime(), Date.UTC(year + 1, 0, 1) - 1));
  // Compare at the same UTC month/day/time. Feb 29 maps to Feb 28 in non-leap years.
  const previousYear = year - 1;
  const previousDay = Math.min(end.getUTCDate(), new Date(Date.UTC(previousYear, end.getUTCMonth() + 1, 0)).getUTCDate());
  const previousEnd = new Date(Date.UTC(previousYear, end.getUTCMonth(), previousDay,
    end.getUTCHours(), end.getUTCMinutes(), end.getUTCSeconds(), end.getUTCMilliseconds()));
  const previous = summarizeReviewPeriod(rows, previousYear, units, previousEnd);
  if (recap.story && previous.runCount > 0) {
    const { year, asOfDate, runCount, activeDays, distanceMeters, months } = previous;
    recap.story.previous = { year, asOfDate, runCount, activeDays, distanceMeters, months };
  }
  return recap;
}

function summarizeReviewPeriod(rows: readonly ReviewRun[], year: number, units: string, now: Date): YearInReview {
  const start = Date.UTC(year, 0, 1), end = Date.UTC(year + 1, 0, 1);
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, runCount: 0, distanceMeters: 0 }));
  const weekdays = Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, runCount: 0 }));
  const distanceBands = reviewDistanceBands.map(band => ({ band, runCount: 0 }));
  const days = new Set<number>(), weeks = new Map<number, number>();
  const shareableDistance = Array<number>(12).fill(0);
  let shareableRuns = 0;
  let runCount = 0, distanceMeters = 0, movingSeconds = 0, longestRunMeters = 0;
  let distanceRuns = 0, paceRunCount = 0, pacedMeters = 0, pacedSeconds = 0;
  let elevationRunCount = 0, elevationGainMeters = 0;
  let ownClimbRuns = 0, ownClimbMeters = 0, steps = 0, recordedSteps = 0, estimatedSteps = 0, calories = 0, calorieRuns = 0;
  for (const row of rows) {
    const time = Date.parse(row.startDate);
    if (!Number.isFinite(time) || time < start || time >= end || time > now.getTime()) continue;
    const date = new Date(time), month = months[date.getUTCMonth()];
    const distance = Number.isFinite(row.distance) && row.distance > 0 ? row.distance : 0;
    const seconds = Number.isFinite(row.movingTime) && row.movingTime > 0 ? row.movingTime : 0;
    const dayStart = Math.floor(time / dayMs) * dayMs, weekday = (date.getUTCDay() + 6) % 7;
    const weekStart = dayStart - weekday * dayMs;
    days.add(dayStart);
    weeks.set(weekStart, (weeks.get(weekStart) ?? 0) + distance);
    weekdays[weekday].runCount++;
    month.runCount++;
    month.distanceMeters += distance;
    runCount++;
    distanceMeters += distance;
    movingSeconds += seconds;
    longestRunMeters = Math.max(longestRunMeters, distance);
    const ownRecording = row.source === "phone" && row.sources?.length === 1 && row.sources[0] === "phone";
    if (ownRecording && distance > 0) {
      shareableDistance[date.getUTCMonth()] += distance;
      shareableRuns++;
    }
    if (distance > 0) {
      distanceRuns++;
      distanceBands[distance < 5_000 ? 0 : distance < 10_000 ? 1 : distance < 21_097.5 ? 2 : 3].runCount++;
      if (seconds > 0) {
        paceRunCount++;
        pacedMeters += distance;
        pacedSeconds += seconds;
      }
    }
    if (typeof row.totalElevationGain === "number" && Number.isFinite(row.totalElevationGain) && row.totalElevationGain >= 0) {
      elevationRunCount++;
      elevationGainMeters += row.totalElevationGain;
      if (ownRecording && inRange(row.totalElevationGain, 0, 100_000)) {
        ownClimbRuns++;
        ownClimbMeters += row.totalElevationGain;
      }
    }
    // Only first-party recordings and permitted Garmin-only workout summaries have effort metrics.
    const effort = row.reviewEffort;
    if (effort && (row.source === "phone" || row.source === "garmin") &&
      row.sources?.length === 1 && row.sources[0] === row.source) {
      if (inRange(effort.steps, 1, 500_000) && Number.isInteger(effort.steps)) {
        steps += effort.steps;
        recordedSteps++;
      } else if (inRange(effort.cadenceSpm, 40, 300) && seconds > 0) {
        steps += effort.cadenceSpm * seconds / 60;
        estimatedSteps++;
      }
      if (inRange(effort.activeKilocalories, 1, 200_000)) {
        calories += effort.activeKilocalories;
        calorieRuns++;
      }
    }
  }
  const biggest = months.reduce((best, month) => month.distanceMeters > best.distanceMeters ? month : best);
  let longestWeekStreak = 0, streak = 0, lastWeek = -Infinity, biggestWeekMeters = 0;
  for (const [week, meters] of Array.from(weeks).sort(([a], [b]) => a - b)) {
    streak = week - lastWeek === weekMs ? streak + 1 : 1;
    lastWeek = week;
    longestWeekStreak = Math.max(longestWeekStreak, streak);
    biggestWeekMeters = Math.max(biggestWeekMeters, meters);
  }
  return {
    year, asOfDate: new Date(Math.min(now.getTime(), end - 1)).toISOString().slice(0, 10),
    inProgress: now.getTime() < end, unitPreference: units === "miles" ? "miles" : "km",
    runCount, activeDays: days.size, distanceMeters, movingSeconds, longestRunMeters,
    biggestMonth: biggest.distanceMeters > 0 ? biggest.month : null,
    months,
    story: { weekdays, activeWeeks: weeks.size, longestWeekStreak, biggestWeekMeters,
      averageRunMeters: distanceRuns ? distanceMeters / distanceRuns : null,
      distanceBands, paceSecondsPerKm: pacedMeters ? pacedSeconds * 1000 / pacedMeters : null,
      paceRunCount, elevationGainMeters: elevationRunCount ? elevationGainMeters : null, elevationRunCount, previous: null,
      milestones: {
        steps: recordedSteps || estimatedSteps ? { total: Math.round(steps), recordedRuns: recordedSteps, estimatedRuns: estimatedSteps } : null,
        energy: calorieRuns ? { kilocalories: Math.round(calories), runCount: calorieRuns } : null,
        ownClimb: ownClimbRuns ? { meters: ownClimbMeters, runCount: ownClimbRuns } : null,
      },
      ...(shareableDistance.filter(value => value > 0).length >= 2 ? {
        shareableMileage: {
          runCount: shareableRuns,
          months: shareableDistance.map((distanceMeters, index) => ({ month: index + 1, distanceMeters })),
        },
      } : {}),
    },
  };
}
