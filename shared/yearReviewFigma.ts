import { reviewWeekStart, type ReviewStreak, type YearInReview } from "./yearInReview";
import { recapDistance } from "./yearReviewNarrative";

export const figmaRecapAssets = "/year-review-figma/";
export const yearReviewTrackArtwork = "/year-review-share-track-v1.jpg";
export const reviewDayMs = 86_400_000;
export const reviewWeekMs = reviewDayMs * 7;
export const reviewDayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const reviewNumber = (n: number) => n.toLocaleString("en-US");
const shortDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export const reviewShortDay = (date: string) => shortDay.format(Date.parse(date));
export const reviewLongDay = (date: string) => longDay.format(Date.parse(date));
export const reviewStreakRange = (streak: ReviewStreak) =>
  `${reviewShortDay(streak.startDate)} – ${reviewShortDay(streak.endDate)}`;
const longMonth = new Intl.DateTimeFormat("en-US", {month:"long",timeZone:"UTC"});
const shortMonth = new Intl.DateTimeFormat("en-US", {month:"short",timeZone:"UTC"});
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

/** The image renderer only receives this allowlisted model, not the private daily calendar. */
export function figmaReviewShareData(r: YearInReview) {
  const unit = reviewUnits(r);
  const streak = r.story?.shareableWeeks?.longest ?? null;
  const weeks = new Set(r.story?.shareableWeeks?.activeWeekStarts);
  const recordedElevation = r.story?.milestones?.ownClimb?.meters;
  const months = r.story?.shareableMileage?.months ?? [];
  const positiveMonths = months.filter(m=>m.distanceMeters>0);
  const peak = positiveMonths.reduce<(typeof positiveMonths)[number]|undefined>((best,m)=>!best || m.distanceMeters>best.distanceMeters ? m : best,undefined);
  const headline = r.distanceMeters > 0 ? recapDistance(r.distanceMeters,r).replace(/ (mi|km)$/,"") : "—";
  return {
    year:r.year, unit, headline, runs:reviewNumber(r.runCount), activeDays:reviewNumber(r.activeDays),
    moving:reviewDuration(r.movingSeconds),
    elevation:typeof recordedElevation==="number" ? reviewElevation(recordedElevation,r) : "—",
    streakText:streak ? `${streak.length}-WEEK STREAK` : "WEEKLY STREAK",
    streakDates:streak ? reviewStreakRange(streak).toUpperCase() : "",
    streakLength:streak?.length ?? 0,
    weekMarks:reviewWeeks(r).map(week=>{
      const date=reviewDayKey(week);
      if(!weeks.has(date)) return 0;
      return streak && reviewDayKey(week+6*reviewDayMs)>=streak.startDate && date<=streak.endDate ? 2 : 1;
    }),
    peak:peak ? {month:reviewMonth(peak.month),distance:recapDistance(peak.distanceMeters,r)} : null,
    monthly:months.map(m=>m.distanceMeters),
  };
}
