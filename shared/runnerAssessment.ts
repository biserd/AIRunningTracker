import { formatRunDistance, formatRunPace, runUnitLabels } from "./runFormatting";
import { previewCoachingTip } from "./previewCoachingTip";
import { englishSummary, heartSummary, type SummaryMessage } from "./summaryCopy";

export interface AssessmentInput {
  unitPreference?: "km" | "miles";
  sourceData: {
    activityId: number; name: string; startDate?: string | null;
    distanceMeters?: number; movingTimeSec?: number; averageHeartrate?: number | null;
  };
  comparison?: {
    sampleSize: number; baselinePaceSecondsPerUnit: number | null;
    paceDeltaSecondsPerUnit: number | null; heartRateDelta: number | null;
  } | null;
}

// Only totals available on the locked Story. No private streams, HR or route.
export interface NextRunSummary {
  id: number; startDate: string; distance: string; duration: string; pace: string;
  change: string;
}

function paceText(seconds: number) {
  const rounded = Math.round(seconds);
  return Math.floor(rounded / 60) + ":" + String(rounded % 60).padStart(2, "0");
}

export function runnerAssessment({ sourceData: run, comparison: c, unitPreference: units }: AssessmentInput, msg: SummaryMessage = englishSummary) {
  const { distanceUnit, paceUnit } = runUnitLabels(units);
  const distance = run.distanceMeters ?? 0;
  const time = run.movingTimeSec ?? 0;
  const length = formatRunDistance(distance, units) + " " + distanceUnit;
  const pace = formatRunPace(time, distance, units) + paceUnit;
  const tip = previewCoachingTip(run, c);
  const baseline = c?.baselinePaceSecondsPerUnit;
  const delta = c?.paceDeltaSecondsPerUnit;
  if (!c || c.sampleSize < 2 || !baseline || baseline <= 0 || !Number.isFinite(baseline)
      || delta == null || !Number.isFinite(delta) || distance <= 0 || time <= 0) {
    return {
      headline: distance > 0 && time > 0 ? msg("{0} at {1}", length, pace) : "Your first running benchmark",
      evidence: "This is your starting point. There aren’t enough similar runs to call it a trend.",
      tip,
    };
  }
  const same = Math.abs(delta) <= 5;
  const hr = c.heartRateDelta;
  const withHr = hr != null && Number.isFinite(hr) && (run.averageHeartrate ?? 0) > 0;
  const change = same ? "You matched your usual pace" : msg(delta < 0
    ? "{0} sec{1} faster than usual" : "{0} sec{1} slower than usual", Math.abs(delta), paceUnit);
  const heart = withHr ? " " + heartSummary(hr, msg) : "";
  const evidence = msg("{0} this time vs. {1} across {2} similar runs.", pace, paceText(baseline) + paceUnit, c.sampleSize) + heart;
  const headline = same && withHr && Math.abs(hr) >= 5
    ? msg(hr > 0 ? "Similar pace, {0} bpm higher" : "Similar pace, {0} bpm lower", Math.abs(hr))
    : change;
  let next = tip;
  if (time < 5400 && distance < 20000 && !same) {
    if (delta < 0 && withHr && hr >= 5) next = "At that higher heart rate, this may have taken more effort. Next time you run easy, aim for a pace where you can talk in full sentences.";
    else if (delta > 0 && withHr && hr <= -5) next = "You also ran at a lower heart rate. If this was an easy day, there’s no need to make up the time on your next run.";
    else if (delta > 0) next = "One slower run doesn’t mean you’ve lost fitness. Compare terrain and effort before changing your pace target.";
    else next = "Try repeating the effort on a similar route before making this your new pace target.";
  }
  return { headline, evidence, tip: next };
}
