import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { CalendarDays, CheckCircle2, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getQueryFn } from "@/lib/queryClient";
import { summary } from "@shared/webLanguage";

interface PlanSummary {
  id: number;
  status: string;
  goalType: string;
}

export interface PlanDay {
  id: number;
  date: string;
  title: string;
  workoutType: string;
  status: string;
  plannedDurationMins?: number | null;
}

interface CurrentWeek {
  weekNumber: number;
  days: PlanDay[];
}

export function useTrainingWeek(userId?: number) {
  const plansQuery = useQuery<PlanSummary[]>({
    queryKey: ["/api/training/plans", userId],
    queryFn: getQueryFn({ on401: "returnNull" }), staleTime: 30_000, refetchOnWindowFocus: true,
  });
  const planList = Array.isArray(plansQuery.data) ? plansQuery.data : [];
  const activePlan = planList.find(p => p.status === "active") ?? planList.find(p => p.status === "draft");
  const weekQuery = useQuery<CurrentWeek | null>({
    queryKey: [`/api/training/plans/${activePlan?.id}/current-week`, userId],
    queryFn: getQueryFn({ on401: "returnNull" }),
    enabled: Boolean(activePlan), staleTime: 30_000, refetchOnWindowFocus: true,
  });
  return {
    activePlan, currentWeek: weekQuery.data,
    pending: plansQuery.isLoading || weekQuery.isLoading,
    failed: plansQuery.isError || weekQuery.isError,
  };
}

export default function ThisWeekPlan({ hideEmpty = false, userId }: { hideEmpty?: boolean; userId?: number } = {}) {
  const { activePlan, currentWeek, pending, failed } = useTrainingWeek(userId);
  if (pending) return hideEmpty ? null : <p role="status">Loading your training week…</p>;
  if (failed) return hideEmpty ? null : <Link className="text-teal-800 underline" href="/training-plans">Check your training plan</Link>;

  if (!activePlan) {
    if (hideEmpty) return null;
    return (
      <Card data-testid="card-this-week-plan-empty">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
            <div>
              <h2 className="font-semibold text-charcoal">Set a race or weekly goal</h2>
              <p className="mt-1 text-sm text-gray-500">Turn the dashboard into a simple plan-versus-actual view.</p>
            </div>
          </div>
          <Button asChild variant="outline"><Link href="/training-plans">Set my goal <ChevronRight className="ml-1 h-4 w-4" /></Link></Button>
        </CardContent>
      </Card>
    );
  }

  if (!currentWeek) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="font-semibold text-charcoal">Your training plan</h2>
            <p className="text-sm text-gray-500">Open the plan to see or adjust your next week.</p>
          </div>
          <Button asChild variant="outline"><Link href={`/training-plans/${activePlan.id}`}>View plan</Link></Button>
        </CardContent>
      </Card>
    );
  }

  const workouts = currentWeek.days.filter((day) => day.workoutType !== "rest");
  const completed = workouts.filter((day) => day.status === "completed").length;
  const nextWorkout = workouts
    .filter((day) => day.status === "pending" && day.date.slice(0, 10) >= new Date().toLocaleDateString("sv-SE"))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0];
  const progress = workouts.length ? (completed / workouts.length) * 100 : 0;

  return (
    <Card data-testid="card-this-week-plan">
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">This week vs plan</p>
            <h2 className="mt-1 text-lg font-bold text-charcoal">{summary("{0} of {1} runs completed", completed, workouts.length)}</h2>
          </div>
          <Button asChild size="sm" variant="ghost"><Link href={`/training-plans/${activePlan.id}`}>View plan <ChevronRight className="ml-1 h-4 w-4" /></Link></Button>
        </div>
        <Progress value={progress} className="mt-3 h-2" />
        <div className="mt-4 flex items-start gap-2 text-sm">
          {nextWorkout ? (
            <>
              <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <p><span className="font-medium text-charcoal">Next:</span> {nextWorkout.title}{nextWorkout.plannedDurationMins ? ` · ${nextWorkout.plannedDurationMins} min` : ""}</p>
            </>
          ) : (
            <>
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
              <p className="font-medium text-green-700">{completed === workouts.length && workouts.length ? "This week’s planned runs are complete." : "No more scheduled workouts this week."}</p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
