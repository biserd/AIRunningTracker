const reviewLocale=()=>typeof document==="undefined"?"en-US":document.documentElement.lang||"en-US";
import { reviewWeekStart, type ReviewStreak, type YearInReview } from "./yearInReview";
import { recapDistance } from "./yearReviewNarrative";

export const figmaRecapAssets = "/year-review-figma/";
export const yearReviewTrackArtwork = "/year-review-share-track-v1.jpg";
export const annualPosterSizes = {
  feed: { width: 2160, height: 2700 },
  stories: { width: 2160, height: 3840 },
} as const;
export const reviewDayMs = 86_400_000;
export const reviewWeekMs = reviewDayMs * 7;
export const reviewDayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const reviewNumber = (n: number) => n.toLocaleString(reviewLocale());
const shortDay = new Intl.DateTimeFormat(reviewLocale(), { month: "short", day: "numeric", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat(reviewLocale(), { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export const reviewShortDay = (date: string) => shortDay.format(Date.parse(date));
export const reviewLongDay = (date: string) => longDay.format(Date.parse(date));
export const reviewStreakRange = (streak: ReviewStreak) =>
  `${reviewShortDay(streak.startDate)} – ${reviewShortDay(streak.endDate)}`;
const longMonth = new Intl.DateTimeFormat(reviewLocale(), {month:"long",timeZone:"UTC"});
const shortMonth = new Intl.DateTimeFormat(reviewLocale(), {month:"short",timeZone:"UTC"});
export const reviewMonth = (n: number, short = false) => (short ? shortMonth : longMonth).format(Date.UTC(2024,n-1,1));
export const reviewUnits = (r: YearInReview) => r.unitPreference === "miles" ? "mi" : "km";
export const reviewDistance = (meters: number, r: YearInReview) => recapDistance(meters, r);
export const reviewElevation = (meters: number, r: YearInReview) => r.unitPreference === "miles"
  ? `${reviewNumber(Math.round(meters * 3.28084))} ft`
  : `${reviewNumber(Math.round(meters))} m`;
export function reviewDuration(seconds: number) {
  if (seconds <= 0) return "—";
  const min = Math.max(1, Math.floor(seconds / 60));
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2,"0")}m`;
}
export function reviewClock(seconds: number) {
  const s = Math.round(seconds);
  return s >= 3600 ? `${Math.floor(s/3600)}:${String(Math.floor(s/60)%60).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`
    : `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
}
export function reviewLocalClock(minutes: number) {
  const h = Math.floor(minutes/60);
  return `${h%12 || 12}:${String(minutes%60).padStart(2,"0")} ${h < 12 ? "AM" : "PM"}`;
}
export function reviewWeeks(r: Pick<YearInReview, "year"|"asOfDate">) {
  const first = reviewWeekStart(Date.UTC(r.year,0,1));
  const end = reviewWeekStart(Date.UTC(r.year,11,31));
  return Array.from({length:Math.round((end-first)/reviewWeekMs)+1}, (_,i)=>first+i*reviewWeekMs);
}

export const posterFields = ["longest", "five", "ten", "climb", "pace"] as const;
type PosterField = typeof posterFields[number];
export type PosterEntries = Partial<Record<PosterField, string>>;
type Highlight = { label: string; value: string; source: "entered" | "recorded" | "totals" };

/** Optional local values are never filled from the private recap. Only validated numbers can be printed. */
export function parsePosterEntries(entries: PosterEntries, r: YearInReview) {
  const values: Partial<Record<PosterField, number>> = {};
  const errors: PosterEntries = {};
  for (const key of posterFields) {
    const raw = entries[key]?.trim();
    if (!raw) continue;
    if (key === "five" || key === "ten" || key === "pace") {
      const match = /^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)$/.exec(raw);
      const seconds = match && Number(match[2]) < 60 && Number(match[1] ?? 0) < 24
        ? Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) : 0;
      if (seconds > 0) values[key] = seconds;
      else errors[key] = "Use m:ss or h:mm:ss, for example 25:10.";
    } else {
      const n = /^\d{1,8}(?:\.\d{1,2})?$/.test(raw) ? Number(raw) : 0;
      const meters = n * (key === "longest" ? (reviewUnits(r) === "mi" ? 1609.344 : 1000)
        : (reviewUnits(r) === "mi" ? 0.3048 : 1));
      if (key === "longest" && (meters <= 0 || meters > r.distanceMeters + 81)) {
        errors[key] = "Enter a positive distance within your total, without commas.";
      } else if (key === "climb" && (n < 1 || meters > 5_000_000)) {
        errors[key] = "Enter a climb of at least 1 without commas.";
      } else values[key] = meters;
    }
  }
  return { values, errors };
}

/** The image renderer only receives this allowlisted model, not the private daily calendar. */
export function figmaReviewShareData(r: YearInReview, entries: PosterEntries = {}, includeSynced = true) {
  const synced = includeSynced ? r.story?.posterStats : undefined;
  const unit = reviewUnits(r);
  const streak = r.story?.shareableWeeks?.longest ?? null;
  const weeks = new Set(r.story?.shareableWeeks?.activeWeekStarts);
  const recordedElevation = synced?.climbMeters ?? r.story?.milestones?.ownClimb?.meters;
  const lastMonth = r.inProgress ? Number(r.asOfDate.slice(5,7)) : 12;
  const series = synced?.mileage ?? r.story?.shareableMileage;
  const byMonth = new Map((series?.months ?? []).filter(m => Number.isInteger(m.month) &&
    m.month >= 1 && m.month <= lastMonth && Number.isFinite(m.distanceMeters) && m.distanceMeters >= 0)
    .map(m => [m.month, m]));
  const months = Array.from(byMonth.values()).sort((a,b) => a.month - b.month);
  const positiveMonths = months.filter(m=>m.distanceMeters>0);
  const peak = positiveMonths.reduce<(typeof positiveMonths)[number]|undefined>((best,m)=>!best || m.distanceMeters>best.distanceMeters ? m : best,undefined);
  const headline = r.distanceMeters > 0 ? recapDistance(r.distanceMeters,r).replace(/ (mi|km)$/,"") : "—";
  const { values } = parsePosterEntries(entries, r);
  const h = synced?.highlights ?? r.story?.shareableHighlights;
  const highlights: Highlight[] = [];
  function highlight(key: PosterField, label: string, recorded: number | null | undefined,
    format: (n: number) => string) {
    const n = values[key] ?? recorded;
    if (n && Number.isFinite(n) && n > 0) highlights.push({
      label, value: format(n), source: values[key] ? "entered" : "recorded",
    });
  }
  highlight("longest", "Longest run", h?.longestRunMeters, n => recapDistance(n, r));
  highlight("five", "Fastest 5K", h?.fastest5kSeconds, reviewClock);
  highlight("ten", "Fastest 10K", h?.fastest10kSeconds, reviewClock);
  highlight("climb", "Elevation gain", recordedElevation, n => reviewElevation(n, r));
  highlight("pace", "Avg. pace", h?.paceSecondsPerKm && h.paceSecondsPerKm * (unit === "mi" ? 1.609344 : 1),
    seconds => reviewClock(seconds) + "/" + unit);
  const recorded = (label:string, value:string) => highlights.push({label, value, source:"recorded"});
  if (h?.biggestClimbMeters && h.biggestClimbMeters > 0) recorded("Biggest climb", reviewElevation(h.biggestClimbMeters,r));
  if (h?.highestPointMeters != null && Number.isFinite(h.highestPointMeters)) recorded("Highest point", reviewElevation(h.highestPointMeters,r));
  if (h?.favoriteWeekday && h.favoriteWeekday >= 1 && h.favoriteWeekday <= 7 && Number.isInteger(h.favoriteWeekday)) {
    recorded("Favorite day", ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"][h.favoriteWeekday-1]);
  }
  if (h?.earliestStartMinute != null && h.earliestStartMinute >= 0 && h.earliestStartMinute < 1440) {
    recorded("Earliest start", reviewLocalClock(h.earliestStartMinute));
  }
  const streakWeeks = synced?.streakWeeks ?? streak?.length ?? 0;
  if (streakWeeks > 1 && streakWeeks <= 54) {
    highlights.push({ label: "Longest streak", value: streakWeeks + " weeks", source: "recorded" });
  }
  // Derived values use only the printed totals, never imported dates or private run details.
  const elapsedDays = Math.floor((Date.parse(r.asOfDate) - Date.UTC(r.year,0,1)) / reviewDayMs) + 1;
  const validDays = elapsedDays > 0 && elapsedDays <= 366 && r.activeDays > 0 &&
    r.activeDays <= elapsedDays && r.activeDays <= r.runCount;
  const fraction = validDays ? r.activeDays / elapsedDays : 0;
  const oneDecimal = (n:number) => n.toLocaleString(reviewLocale(),{maximumFractionDigits:1});
  const totals = (label:string,value:string) => highlights.push({label,value,source:"totals"});
  if (r.runCount > 1) {
    if (r.distanceMeters > 0) totals("Distance / run", recapDistance(r.distanceMeters / r.runCount, r));
    if (r.movingSeconds > 0) totals("Time / run", posterDuration(r.movingSeconds / r.runCount));
    if (validDays && elapsedDays >= 7) {
      const weeks = elapsedDays / 7;
      if (r.distanceMeters > 0) totals("Dist. / week", recapDistance(r.distanceMeters / weeks, r));
      const frequency = r.runCount / weeks;
      totals("Runs / week", frequency.toFixed(frequency < .1 ? 2 : 1));
    }
    if (validDays && r.activeDays < r.runCount && r.distanceMeters > 0) {
      totals("Per active day", recapDistance(r.distanceMeters / r.activeDays, r));
    }
  }
  const yardstick = r.distanceMeters >= 42195 ? [42195, "marathon"] as const
    : r.distanceMeters >= 5000 ? [5000, "5K"] as const : [400, "400 m lap"] as const;
  const equivalent = r.distanceMeters >= 400 ? { value: r.distanceMeters / yardstick[0], name: yardstick[1] } : null;
  const chart = positiveMonths.length >= 2;
  return {
    year:r.year, unit, headline, runs:reviewNumber(r.runCount), activeDays:reviewNumber(r.activeDays),
    includesStrava: !!synced,
    moving:posterDuration(synced ? synced.highlights.movingSeconds ?? 0 : r.movingSeconds), highlights:highlights.slice(0,12), equivalent,
    alternate:r.distanceMeters >= 100 ? (unit === "mi" ? oneDecimal(r.distanceMeters/1000)+" km"
      : oneDecimal(r.distanceMeters/1609.344)+" mi") : null,
    trackLaps:r.distanceMeters >= 5000 ? oneDecimal(r.distanceMeters/400) : null,
    coverage:validDays ? { fraction, percent:oneDecimal(100*fraction)+"%", text:r.activeDays+" of "+elapsedDays+" days" } : null,
    period:r.inProgress ? "Through " + reviewShortDay(r.asOfDate) + " UTC" : "Jan – Dec " + r.year,
    elapsedDays,
    elevation:typeof recordedElevation==="number" ? reviewElevation(recordedElevation,r) : "—",
    streakText:streak ? `${streak.length}-WEEK STREAK` : "WEEKLY STREAK",
    streakDates:streak ? reviewStreakRange(streak).toUpperCase() : "",
    streakLength:streak?.length ?? 0,
    weekMarks:reviewWeeks(r).map(week=>{
      const date=reviewDayKey(week);
      if(!weeks.has(date)) return 0;
      return streak && reviewDayKey(week+6*reviewDayMs)>=streak.startDate && date<=streak.endDate ? 2 : 1;
    }),
    peak:chart && peak ? {month:reviewMonth(peak.month),distance:recapDistance(peak.distanceMeters,r)} : null,
    monthly:chart ? months.map(m=>m.distanceMeters) : [],
    monthLabels:chart ? months.map(m=>reviewMonth(m.month,true)) : [],
    chartRuns:chart ? series?.runCount : undefined,
  };
}

function posterDuration(seconds: number) {
  return seconds > 0 && seconds < 60 ? "<1m" : reviewDuration(seconds);
}
