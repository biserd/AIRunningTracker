import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Footprints, MessageSquare } from "lucide-react";
import { Link } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { formatRunDistance, formatRunPace, runUnitLabels } from "@shared/runFormatting";
import type { FeedRun } from "@shared/runningFeed";
import { STARTER_GOALS, STARTER_SOURCE, STARTER_WEEK_URL, starterWeekWorkouts, type SavedStarterWeek } from "@shared/starterJourney";

const exploreRunHref = (href: string) => `${href}${href.includes("?") ? "&" : "?"}from=${STARTER_SOURCE}`;

export function StarterActions({ runs, units, onOpenCoach, hasStrava, watchOnly }: {
  watchOnly?: boolean;
  hasStrava: boolean;
  runs: FeedRun[];
  units?: string;
  onOpenCoach: () => void;
}) {
  const saved = useQuery<{ week: SavedStarterWeek | null }>({
    queryKey: ["/api/onboarding/starter-week"], queryFn: () => apiRequest("/api/onboarding/starter-week"), staleTime: 60_000,
  });
  const week = saved.data?.week;
  const run = runs[0];
  const runUrl = run?.detailUrl;
  const baseline = run && run.distance > 0 && run.movingTime > 0
    ? runs.slice(1).find(other => other.source === run.source && other.movingTime > 0 && Math.abs(other.distance - run.distance) <= run.distance * 0.2)
    : undefined;
  const { distanceUnit, paceUnit } = runUnitLabels(units);
  const linkClass = "inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2";
  return (
    <section aria-label="Free running tools" className="mb-6">
      <div className="flex flex-wrap items-center gap-x-3 rounded-xl border bg-white px-2 py-1 sm:px-3">
        {!watchOnly && <Link className={linkClass} href={hasStrava ? "/activities" : runUrl ? exploreRunHref(runUrl) : `/tools/race-predictor?source=${STARTER_SOURCE}`} data-testid="starter-explore">
          <Footprints className="h-4 w-4" aria-hidden="true" />
          {hasStrava ? "Browse runs" : runUrl ? "Explore my last run" : "Predict my race time"}
        </Link>}
        <Link className={linkClass} href={STARTER_WEEK_URL} data-testid="starter-plan">
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          {week ? "Open my saved week" : "Preview my first week"}
        </Link>
        <button type="button" className={linkClass} onClick={onOpenCoach} data-testid="starter-coach">
          <MessageSquare className="h-4 w-4" aria-hidden="true" />Ask the coach
        </button>
      </div>
      {baseline && !watchOnly && <details className="mt-4 rounded-xl border bg-white p-4">
        <summary className="cursor-pointer font-semibold">Compare with a run of a similar distance</summary>
        <p className="mt-2 text-sm text-gray-600">Your latest run and the most recent displayed run within 20% of its distance, from the same source. These times don’t account for terrain or effort.</p>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {[run, baseline].map(item => <li key={item.id}><Link className="font-semibold underline" href={exploreRunHref(item.detailUrl)}>{item.name}</Link>
            <span className="block">{formatRunDistance(item.distance, units)} {distanceUnit} · {formatRunPace(item.movingTime,item.distance,units)} {paceUnit}</span>
          </li>)}
        </ul>
      </details>}
      {week && <div className="mt-4 rounded-xl border bg-white p-4" data-testid="dashboard-saved-week">
        <h3 className="font-semibold">Your saved Week 1 · {STARTER_GOALS[week.goalType]}</h3>
        <ul className="mt-2 grid gap-2 text-sm text-gray-700 sm:grid-cols-2">
          {starterWeekWorkouts(week.preferredDays, week.includeSpeedwork, week.includeLongRuns).map(({ day, workout }) => <li key={day}><strong>{day}:</strong> {workout}</li>)}
        </ul>
      </div>}
    </section>
  );
}
