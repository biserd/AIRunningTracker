import type { FeedRun } from "./runningFeed";

export const yearInReviewPath = "/api/runs/year-in-review";
export const yearInReviewPagePath = "/year-in-review";
export const yearInReviewLandingPath = "/running-year-in-review";
export const yearInReviewSignInPath = `/auth?redirect=${encodeURIComponent(yearInReviewPagePath)}`;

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
export interface ReviewStreak { length: number; startDate: string; endDate: string }
interface ReviewMoment { value: number; date: string }
export interface ReviewActivity {
  days: { date: string; runCount: number }[];
  longestDaily: ReviewStreak | null;
  longestWeekly: ReviewStreak | null;
  completedWeeks: number;
  activeCompletedWeeks: number;
  standouts: {
    longestRun: ReviewMoment | null; fastest5k: ReviewMoment | null; fastest10k: ReviewMoment | null;
    biggestClimb: ReviewMoment | null; highestPoint: ReviewMoment | null; mostCalories: ReviewMoment | null;
    earliestLocalStart: ReviewMoment | null;
  };
}

export const trainingRecapPath="/api/runs/training-recap";
export function recapPeriods(rows:readonly ReviewRun[],units:string,now:Date){
  const week=reviewWeekStart(now.getTime());
  const month=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1);
  function period(start:number){
    const eligible=rows.filter(row=>isOwnReviewRecording(row)&&Date.parse(row.startDate)>=start&&Date.parse(row.startDate)<=now.getTime());
    // A Monday-based week can span two calendar years. Never expose the story or its dates.
    const current=summarizeReviewPeriod(eligible,now.getUTCFullYear(),units,now);
    const prev=start<Date.UTC(now.getUTCFullYear(),0,1)?summarizeReviewPeriod(eligible,now.getUTCFullYear()-1,units,now):null;
    return {runs:current.runCount+(prev?.runCount??0),meters:current.distanceMeters+(prev?.distanceMeters??0),days:current.activeDays+(prev?.activeDays??0)};
  }
  return {week:period(week),month:period(month),miles:units==="miles"};
}
export type TrainingRecap=ReturnType<typeof recapPeriods>;
export const recapFields=["Distance","Runs","Active days"] as const;
export type RecapField=typeof recapFields[number];
export function recapLines(data:TrainingRecap,period:"week"|"month",fields:readonly RecapField[]){
  const {meters,runs,days}=data[period];
  const values={"Distance":(meters/(data.miles?1609.344:1000)).toFixed(1)+(data.miles?" mi":" km"),"Runs":String(runs),"Active days":String(days)};
  return recapFields.filter(label=>fields.includes(label)).map(label=>({label,value:values[label]}));
}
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
  /** Export-safe values from Run Analytics recordings only; no dates, locations, or health metrics. */
  shareableHighlights?: {
    longestRunMeters: number | null; fastest5kSeconds: number | null; fastest10kSeconds: number | null;
    biggestClimbMeters: number | null; highestPointMeters: number | null; averageRunMeters: number | null;
    paceSecondsPerKm: number | null; favoriteWeekday: number | null; earliestStartMinute: number | null;
    movingSeconds: number | null;
  };
  /** Owner-generated posters only. Never use for reels, AI or public endpoints. */
  posterStats?: {
    highlights: NonNullable<YearReviewStory["shareableHighlights"]>;
    mileage: NonNullable<YearReviewStory["shareableMileage"]>;
    climbMeters: number | null;
    streakWeeks: number;
  };
  activity?: ReviewActivity;
  /** Export-safe weekly pattern. Only runs recorded solely in Run Analytics qualify. */
  shareableWeeks?: { activeWeekStarts: string[]; longest: ReviewStreak };
  previous: { year: number; asOfDate: string; runCount: number; activeDays: number; distanceMeters: number;
    months: YearInReview["months"] } | null;
}

type ReviewRun = Pick<FeedRun, "startDate" | "distance" | "movingTime"> &
  Partial<Pick<FeedRun, "elapsedTime" | "reviewRecorded5k" | "totalElevationGain" | "reviewEffort" | "reviewHighestPoint" | "reviewLocalStart" | "source" | "sources">>;
const isOwnReviewRecording = (row: ReviewRun) =>
  row.source === "phone" && row.sources?.length === 1 && row.sources[0] === "phone";
const dayMs = 86_400_000, weekMs = 7 * dayMs;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export function reviewWeekStart(ms: number) {
  const day = Math.floor(ms / dayMs) * dayMs;
  return day - (new Date(day).getUTCDay() + 6) % 7 * dayMs;
}
function streakOf(values: Iterable<number>, period: number, start: number, end: number): ReviewStreak | null {
  let length = 0, longest = 0, previous = -Infinity, first = 0, bestFirst = 0, bestLast = 0;
  for (const slot of Array.from(values).sort((a, b) => a - b)) {
    if (slot === previous + period) length++;
    else { length = 1; first = slot; }
    if (length > longest) { longest = length; bestFirst = first; bestLast = slot; }
    previous = slot;
  }
  return longest ? { length: longest, startDate: isoDay(Math.max(start, bestFirst)),
    endDate: isoDay(Math.min(end, bestLast + period - 1)) } : null;
}
const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

function posterHighlights(own: YearInReview, includeStartTime: boolean): YearReviewStory["shareableHighlights"] {
  const ownStory = own.story;
  const stats = ownStory?.activity?.standouts;
  // The installed poster renderer switches from full-width art to a small
  // thumbnail for even one detail row. A timer alone isn't a running pattern.
  // Keep the private recap, including every short recording, untouched.
  const hasPerformance = Boolean(stats?.longestRun || stats?.biggestClimb || stats?.highestPoint);
  const hasFullMinute = own.movingSeconds >= 60;
  if (ownStory && stats && (hasPerformance || hasFullMinute)) {
    const busiest = ownStory.weekdays.reduce((best, day) => day.runCount > best.runCount ? day : best);
    return {
      longestRunMeters: stats.longestRun?.value ?? null,
      fastest5kSeconds: stats.fastest5k?.value ?? null,
      fastest10kSeconds: stats.fastest10k?.value ?? null,
      biggestClimbMeters: stats.biggestClimb?.value ?? null,
      highestPointMeters: stats.highestPoint?.value ?? null,
      averageRunMeters: ownStory.averageRunMeters,
      paceSecondsPerKm: ownStory.paceSecondsPerKm,
      favoriteWeekday: hasPerformance && busiest.runCount > 0 ? busiest.weekday : null,
      earliestStartMinute: includeStartTime && hasPerformance ? stats.earliestLocalStart?.value ?? null : null,
      // iOS hides zero, but treats null as permission to fall back to the
      // raw total when every run is in the chart. Never render "0 min".
      movingSeconds: hasFullMinute ? own.movingSeconds : 0,
    };
  }
}

/** Owner-only counts and milestones. Never include individual timestamps, routes, coordinates, identifiers or titles. */
export function summarizeYear(
  rows: readonly ReviewRun[],
  year: number,
  units: string,
  now: Date,
): YearInReview {
  const recap = summarizeReviewPeriod(rows, year, units, now);
  const eligible = rows.filter(isOwnReviewRecording);
  if (recap.story && eligible.length) {
    const highlights = posterHighlights(summarizeReviewPeriod(eligible, year, units, now), true);
    if (highlights) recap.story.shareableHighlights = highlights;
  }
  // Check provenance per run, not per account. Never infer a source for
  // missing or merged records. Keep legacy exports first-party only.
  const synced = rows.filter(row => {
    if (row.source !== "strava" || row.sources?.length !== 1 || row.sources[0] !== "strava") return false;
    const time = Date.parse(row.startDate);
    return time >= Date.UTC(year, 0, 1) && time < Date.UTC(year + 1, 0, 1) && time <= now.getTime();
  });
  if (recap.story && synced.length) {
    const poster = summarizeReviewPeriod([...eligible, ...synced], year, units, now);
    const highlights = posterHighlights(poster, false);
    if (poster.story && highlights) {
      recap.story.posterStats = {
        highlights,
        mileage: { runCount: poster.runCount, months: poster.months.map(({ month, distanceMeters }) => ({ month, distanceMeters })) },
        climbMeters: poster.story.elevationGainMeters,
        streakWeeks: poster.story.longestWeekStreak,
      };
    }
  }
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
  const days = new Map<number, number>(), weeks = new Map<number, number>(), ownWeeks = new Set<number>();
  const cutoff = Math.min(now.getTime(), end - 1);
  const standouts: ReviewActivity["standouts"] = {
    longestRun: null, fastest5k: null, fastest10k: null, biggestClimb: null,
    highestPoint: null, mostCalories: null, earliestLocalStart: null,
  };
  function record(key: keyof typeof standouts, value: number, date: string, lowest = false) {
    const existing = standouts[key];
    if (!existing || (lowest ? value < existing.value : value > existing.value) || value === existing.value && date < existing.date) {
      standouts[key] = { value, date };
    }
  }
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
    const day = isoDay(dayStart);
    days.set(dayStart, (days.get(dayStart) ?? 0) + 1);
    weeks.set(weekStart, (weeks.get(weekStart) ?? 0) + distance);
    weekdays[weekday].runCount++;
    month.runCount++;
    month.distanceMeters += distance;
    runCount++;
    distanceMeters += distance;
    movingSeconds += seconds;
    longestRunMeters = Math.max(longestRunMeters, distance);
    const ownRecording = isOwnReviewRecording(row);
    if (ownRecording) ownWeeks.add(weekStart);
    if (ownRecording && distance > 0) {
      shareableDistance[date.getUTCMonth()] += distance;
      shareableRuns++;
    }
    if (distance > 0) {
      record("longestRun", distance, day);
      distanceRuns++;
      distanceBands[distance < 5_000 ? 0 : distance < 10_000 ? 1 : distance < 21_097.5 ? 2 : 3].runCount++;
      const whole5kTime = inRange(row.elapsedTime, seconds || 1, Number.MAX_SAFE_INTEGER) ? row.elapsedTime : seconds;
      if (inRange(row.reviewRecorded5k, 1, Number.MAX_SAFE_INTEGER)) {
        record("fastest5k", row.reviewRecorded5k, day, true);
      } else if (whole5kTime > 0 && Math.abs(distance - 5_000) <= 50) {
        record("fastest5k", whole5kTime, day, true);
      }
      if (seconds > 0) {
        // The 10K still uses only whole logged runs near the target.
        if (Math.abs(distance - 10_000) <= 100) record("fastest10k", seconds, day, true);
        paceRunCount++;
        pacedMeters += distance;
        pacedSeconds += seconds;
      }
    }
    if (typeof row.totalElevationGain === "number" && Number.isFinite(row.totalElevationGain) && row.totalElevationGain >= 0) {
      if (row.totalElevationGain > 0) record("biggestClimb", row.totalElevationGain, day);
      elevationRunCount++;
      elevationGainMeters += row.totalElevationGain;
      if (ownRecording && inRange(row.totalElevationGain, 0, 100_000)) {
        ownClimbRuns++;
        ownClimbMeters += row.totalElevationGain;
      }
    }
    if (inRange(row.reviewHighestPoint, -500, 9_500)) record("highestPoint", row.reviewHighestPoint!, day);
    if (row.reviewLocalStart && inRange(row.reviewLocalStart.minutes, 0, 1439)) {
      record("earliestLocalStart", row.reviewLocalStart.minutes, row.reviewLocalStart.date, true);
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
        record("mostCalories", effort.activeKilocalories!, day);
        calories += effort.activeKilocalories;
        calorieRuns++;
      }
    }
  }
  const biggest = months.reduce((best, month) => month.distanceMeters > best.distanceMeters ? month : best);
  const firstWeek = reviewWeekStart(start), cutoffWeek = reviewWeekStart(cutoff);
  const lastCompletedWeek = cutoffWeek - (new Date(cutoff).getUTCDay() === 0 ? 0 : weekMs);
  const completedWeeks = Math.max(0, Math.round((lastCompletedWeek - firstWeek) / weekMs) + 1);
  const shareableStreak = streakOf(ownWeeks, weekMs, start, cutoff);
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
      activity: {
        days: Array.from(days).sort(([a], [b]) => a - b).map(([ms, runCount]) => ({ date: isoDay(ms), runCount })),
        longestDaily: streakOf(days.keys(), dayMs, start, cutoff),
        longestWeekly: streakOf(weeks.keys(), weekMs, start, cutoff),
        completedWeeks, activeCompletedWeeks: Array.from(weeks.keys()).filter(week => week <= lastCompletedWeek).length,
        standouts,
      },
      ...(shareableStreak ? { shareableWeeks: { activeWeekStarts: Array.from(ownWeeks).sort((a, b) => a - b).map(isoDay), longest: shareableStreak } } : {}),
      ...(shareableDistance.filter(value => value > 0).length >= 2 ? {
        shareableMileage: {
          runCount: shareableRuns,
          months: shareableDistance.map((distanceMeters, index) => ({ month: index + 1, distanceMeters })),
        },
      } : {}),
    },
  };
}
