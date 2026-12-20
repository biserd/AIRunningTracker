import {language, summary} from "@shared/webLanguage";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, Check, ChevronRight, MessageCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type FeedRun } from "@shared/runningFeed";
import { formatRunDistance, runUnitLabels } from "@shared/runFormatting";
import { trainingToday, trialFinding, type Availability } from "@shared/memberDashboard";
import { type BasicRecoveryData } from "@shared/todayRunDecision";
import { useTrainingWeek } from "./ThisWeekPlan";

interface Props {
  userId: number;
  trial: boolean;
  trialEndsAt: Date | null;
  runs: FeedRun[];
  units: string;
  strava: boolean;
  today: string;
  availability?: Availability;
  recovery?: BasicRecoveryData;
  ask: () => void;
  syncing: boolean;
  feedFailed: boolean;
  weekly?: { weeklyTotalDistance: string; weeklyTotalActivities: number; weeklyTotalMinutes: number };
}
const dateLabel = (date: string) => new Date(date).toLocaleDateString(language, {month:"short", day:"numeric"});
const cta = "min-h-11 h-auto whitespace-normal bg-orange-700 px-3 sm:px-5 text-white hover:bg-orange-800 sm:w-auto";

function DistanceChart({runs, units}: Pick<Props,"runs"|"units">) {
  const recent = runs.slice(0,5).reverse();
  const max = Math.max(0,...recent.map(r=>Number.isFinite(r.distance) ? r.distance : 0));
  if (!max) return null;
  return <div className="rounded-xl border border-orange-100 bg-white p-3 sm:p-5">
    <div className="flex items-center justify-between text-sm font-semibold">
      <span>Recent distance · {runUnitLabels(units).distanceUnit}</span>
      <span className="text-xs text-orange-800">Latest on right</span>
    </div>
    <ol className="mt-3 flex justify-end gap-2 border-b border-gray-200">
      {recent.map((run, index) => {
        const latest = index === recent.length - 1;
        return <li key={run.id} className="min-w-0 flex-1">
          <Link href={run.detailUrl} className="flex flex-col items-center rounded focus-visible:outline focus-visible:outline-orange-700"
            aria-label={run.name + ", " + dateLabel(run.startDate) + (run.distance > 0 ? ", " + formatRunDistance(run.distance,units) + " " + runUnitLabels(units).distanceUnit : "")}>
            <span className={`text-xs tabular-nums ${latest ? "font-bold text-orange-800" : "text-gray-700"}`}>{run.distance > 0 ? formatRunDistance(run.distance,units,1) : "–"}</span>
            <span className="mt-1 flex h-12 w-7 items-end sm:h-20 sm:w-9">
              {run.distance > 0 && <span className={`w-full rounded-t-md ${latest ? "bg-orange-600" : "bg-teal-600"}`} style={{height:run.distance / max * 100 + "%"}}/>}
            </span>
            <span className={`my-1 text-center text-xs ${latest ? "font-semibold text-orange-800" : "text-gray-600"}`}>{dateLabel(run.startDate)}</span>
          </Link>
        </li>;
      })}
    </ol>
  </div>;
}

function WeekSummary({ weekly, units, plan, days, today }: Pick<Props,"weekly"|"units"|"today"> & {
  plan?: number; days: Array<{ date:string; status:string; title:string; workoutType:string }>;
}) {
  const workouts = days.filter(d=>d.workoutType !== "rest");
  const done = workouts.filter(d=>d.status === "completed").length;
  return <div className="rounded-xl border border-teal-100 bg-white p-4 sm:p-5" data-testid="member-week">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <h3 className="font-semibold">This week</h3>
      <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-800" href={plan ? "/training-plans/" + plan : "/training-plans"}>
        {plan ? "View plan" : "Set a goal"} <ChevronRight size={16}/>
      </Link>
    </div>
    {weekly && <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-gray-600">
      <strong className="text-2xl font-bold tabular-nums text-charcoal">{weekly.weeklyTotalDistance} {runUnitLabels(units).distanceUnit}</strong>
      {weekly.weeklyTotalActivities} {weekly.weeklyTotalActivities === 1 ? "run" : "runs"} · {weekly.weeklyTotalMinutes} min
    </p>}
    {workouts.length > 0 && <>
      <div className="my-2 flex gap-1.5" aria-hidden="true">
        {workouts.map(day => <div key={day.date} className={`flex h-2 flex-1 rounded-full ${day.status === "completed" ? "bg-teal-700" : day.date === today ? "bg-orange-600" : "bg-gray-200"}`}/>)}
      </div>
      <p className="flex items-center gap-1.5 text-sm text-gray-700"><Check size={16} className="text-teal-700" aria-hidden="true"/>{summary("{0} of {1} planned workouts complete", done, workouts.length)}</p>
    </>}
  </div>;
}

export default function MemberDashboard(props: Props) {
  const { trial, trialEndsAt, runs, strava, today, units, recovery, availability, ask, weekly } = props;
  const { activePlan, currentWeek, pending } = useTrainingWeek(props.userId);
  const days = activePlan?.status === "active" && currentWeek?.days?.some(d => d.date.slice(0,10) === today)
    ? currentWeek.days : [];
  const day = days.find(d => d.date.slice(0,10) === today);
  const latest = runs[0];
  const trialRun = trialFinding(runs,units,strava,summary);
  const stravaRuns = strava ? runs.filter(r=>r.source === "strava") : [];
  const loggedToday = runs.some(r=>new Date(r.startDate).toDateString() === new Date().toDateString());
  const focus = trainingToday(day,availability,stravaRuns,recovery,loggedToday,summary);
  const noData = !latest && !day;
  const empty = props.feedFailed ? "We couldn’t load your runs" : props.syncing ? "Your runs are syncing" :
    strava ? "Waiting for your first run" : "Start with a running goal";
  const emptyDetail = props.feedFailed ? "Retry the feed below, or ask your coach about your plan." :
    props.syncing ? "Your analysis will appear after the import. You can ask your coach a question now." :
    "Tell your coach what you’re working toward, or connect a running service below.";
  const trialDate = trialEndsAt && Number.isFinite(trialEndsAt.getTime()) ?
    trialEndsAt.toLocaleDateString(language, { month:"short", day:"numeric" }) : null;
  const useReport = trial && trialRun;
  return <section className="mb-5" data-testid={trial ? "trial-dashboard" : "paid-dashboard"}>
    <header className="mb-2 flex flex-wrap items-center justify-between gap-x-2 sm:mb-3">
      <h1 className="text-xl font-bold tracking-tight text-charcoal sm:text-3xl">
        {trial ? "Your Premium trial" : "Your training today"}
      </h1>
      {trial ? <Link href="/billing" className="inline-flex min-h-11 flex-col items-end justify-center text-xs text-gray-600 sm:flex-row sm:items-center sm:gap-1.5 sm:text-sm">
        {trialDate && <span>Ends {trialDate}<span className="hidden sm:inline"> ·</span> </span>}<span className="font-semibold text-teal-800 underline underline-offset-4">Manage trial</span>
      </Link> : <p className="flex items-center gap-1 py-2 text-xs sm:gap-2 sm:text-sm text-gray-600"><CalendarDays size={16} aria-hidden="true"/>
        {new Date().toLocaleDateString(language,{weekday:"short", month:"short", day:"numeric"})}
      </p>}
    </header>
    <div className={`grid items-center gap-4 rounded-2xl border p-4 sm:gap-6 sm:p-6 lg:grid-cols-[1.35fr_1fr] lg:gap-10 ${trial ? "border-orange-200 bg-orange-50" : "border-teal-200 bg-teal-50"}`}>
      <div className="min-w-0">
        <p className={`flex items-center gap-2 text-sm font-semibold ${trial ? "text-orange-900" : "text-teal-900"}`}>
          <Sparkles size={16} className="shrink-0" aria-hidden="true"/>
          <span className="min-w-0 break-words">{useReport ? latest.name + " · " + dateLabel(latest.startDate) :
            day ? summary("Training plan · Week {0}", currentWeek!.weekNumber) : "Your next step"}</span>
        </p>
        <h2 className="mt-2 break-words text-2xl font-bold leading-tight tracking-tight text-gray-950 sm:text-3xl">
          {useReport ? useReport.title : pending && !trial ? "Checking today’s plan…" : noData ? empty : focus.title}
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-gray-700 sm:text-base">
          {useReport ? useReport.detail : pending && !trial ? "Loading your training week." : noData ? emptyDetail : focus.detail}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 sm:mt-4 sm:gap-x-5 gap-y-1">
          {useReport ? <Button asChild className={cta}><Link href={useReport.href} data-testid="trial-open-analysis">
            {useReport.link}<ArrowRight size={16} aria-hidden="true"/>
          </Link></Button> :
          <Button className={cta} onClick={ask} data-testid="member-ask-coach"><MessageCircle size={17} aria-hidden="true"/>Ask my coach</Button>}
          {useReport ? <button onClick={ask} className="min-h-11 text-sm font-semibold text-teal-900 underline underline-offset-4">Ask my coach</button>
            : latest && <Link href={latest.detailUrl} className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-900 underline underline-offset-4">Review latest run</Link>}
        </div>
      </div>
      {useReport && runs.length >= 2 ? <DistanceChart units={units} runs={runs}/> :
        <WeekSummary weekly={weekly} units={units} plan={activePlan?.id} days={days} today={today}/>}
    </div>
  </section>;
}

export function MemberCoachNote({ run, userId, ask }: {run?: FeedRun;userId:number;ask:()=>void}) {
  const id = run?.source === "strava" ? run.stravaRecordId : null;
  const {data} = useQuery<{recap: { coachingCue?: string } | null}>({
    queryKey:["/api/activities/" + id + "/coach-recap",userId], enabled: !!id, staleTime: 30_000,
  });
  const cue = id && data?.recap?.coachingCue;
  if (!cue || !run) return null;
  return <section className="rounded-xl border bg-white p-5">
    <h2 className="flex items-center gap-2 font-bold text-charcoal"><Sparkles size={17} className="text-orange-700" aria-hidden="true"/>From your coach</h2>
    <p className="mt-2 break-words text-xs font-medium text-gray-600">{run.name} · {dateLabel(run.startDate)}</p>
    <p className="mt-2 text-sm leading-relaxed text-gray-800">{cue}</p>
    <button className="mt-1 min-h-11 text-sm font-semibold text-teal-800 underline underline-offset-4" onClick={ask}>Ask my coach</button>
  </section>;
}
