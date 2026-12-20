import type { FeedRun } from "./runningFeed";
import { englishSummary, heartSummary, type SummaryMessage } from "./summaryCopy";
import { formatRunDistance, formatRunPace, runUnitLabels } from "./runFormatting";
import { getTodayRunDecision, type BasicRecoveryData } from "./todayRunDecision";

export type MemberDay = {
  date: string; status: string; title: string; workoutType: string;
  plannedDurationMins?: number | null;
};
export type Availability = "available" | "limited" | "unavailable";
const timed = (run: FeedRun) => Number.isFinite(run.distance) && run.distance > 0 &&
  Number.isFinite(run.movingTime) && run.movingTime > 0;

export function trialFinding(runs: FeedRun[], units: string, stravaConnected: boolean, msg: SummaryMessage = englishSummary) {
  const latest = runs[0];
  if (!latest) return null;
  const strava = latest.source === "strava" && stravaConnected;
  const { distanceUnit, paceUnit } = runUnitLabels(units);
  const distance = formatRunDistance(latest.distance, units) + " " + distanceUnit;
  const title = timed(latest) ? msg("{0} at {1}", distance, formatRunPace(latest.movingTime,latest.distance,units) + paceUnit) : latest.name;
  const href = latest.detailUrl + (strava ? "?view=analysis" : "");
  const link = msg(strava ? "See full analysis" : "View my run");
  if (!strava || !timed(latest)) return { title, href, link, detail: latest.source === "garmin"
    ? "Review your Garmin summary. Garmin activity data isn’t used for AI coaching."
    : "Open your latest run to see the details you recorded." };
  const matches = runs.slice(1).filter(r => r.source === "strava" && timed(r) &&
    !r.possibleDuplicate && Math.abs(r.distance - latest.distance) <= latest.distance * 0.2);
  if (matches.length < 2) return { title, href, link,
    detail: "Your first benchmark. Open Deep Dive for the recorded details and coaching for your next run." };
  const factor = units === "miles" ? 1609.344 : 1000;
  const mean = matches.reduce((sum, r) => sum + factor * r.movingTime / r.distance, 0) / matches.length;
  const delta = Math.round(factor * latest.movingTime / latest.distance - mean);
  const effort = matches.filter(r => r.averageHeartrate && r.averageHeartrate > 0);
  const hrDelta = latest.averageHeartrate && latest.averageHeartrate > 0 && effort.length === matches.length
    ? Math.round(latest.averageHeartrate - effort.reduce((sum, r) => sum + r.averageHeartrate!, 0) / effort.length) : null;
  const heart = hrDelta === null ? msg("Hills and effort can change pace.") : heartSummary(hrDelta, msg);
  return {
    title: Math.abs(delta) <= 5 ? msg("You held a similar pace") :
      msg(delta < 0 ? "{0} sec{1} faster" : "{0} sec{1} slower", Math.abs(delta), paceUnit),
    detail: msg("{0}, compared with {1} recent Strava runs of similar distance.", title, matches.length) + " " + heart, href, link,
  };
}

export function trainingToday(day: MemberDay | undefined, availability: Availability | undefined,
  strava: FeedRun[], recovery?: BasicRecoveryData, ranToday = false, msg: SummaryMessage = englishSummary) {
  if (day?.status === "completed" || day?.status === "partial")
    return { title: day.status === "partial" ? "Workout partially complete" : "Today’s workout is done", detail: msg(day.title) + ". " + msg("Review your run or ask your coach about the next session.") };
  if (ranToday) return {title:"Run logged today", detail:"Review your latest run before deciding whether to add another session."};
  if (day?.workoutType === "rest" || availability === "unavailable" || day?.status === "skipped" || day?.status === "missed")
    return { title:"Rest day", detail: day?.workoutType === "rest" ? "Rest is on your plan today. Check your week for the next workout." : "No run today. Your saved plan hasn’t changed." };
  if (strava.length && recovery && (!recovery.readyToRun || recovery.daysSinceLastRun >= 14)) {
    const decision = getTodayRunDecision({isStravaConnected:true,recentRuns:strava.length,recoveryData:recovery});
    return {title:decision.title, detail:decision.action};
  }
  if (availability === "limited") return { title:"Short on time today?", detail:"Ask your coach for a shorter option. Your plan won’t change unless you choose to adjust it." };
  if (day?.status === "pending") return { title:day.title || "Today’s workout",
    detail: day.plannedDurationMins
      ? msg("{0} min on your plan. Ask your coach how to pace it or adapt it to your schedule.", day.plannedDurationMins)
      : msg("On your plan today. Ask your coach how to pace it or adapt it to your schedule.") };
  if (!strava.length) return {title:"What are you training for?",detail:"Tell your coach your goal and how many days you have to run."};
  const decision = getTodayRunDecision({isStravaConnected:true,recentRuns:strava.length,latestRunAt:strava[0].startDate,recoveryData:recovery});
  return {title:decision.title,detail:decision.action};
}
