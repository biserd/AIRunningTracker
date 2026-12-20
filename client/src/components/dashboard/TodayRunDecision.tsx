import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Footprints, Moon, RotateCcw } from "lucide-react";
import { language, summary } from "@shared/webLanguage";
import { getTodayRunDecision } from "@shared/todayRunDecision";
import { Button } from "@/components/ui/button";

interface RecoveryData {
  daysSinceLastRun: number;
  readyToRun: boolean;
}

interface TodayRunDecisionProps {
  recoveryData?: RecoveryData;
  isStravaConnected: boolean;
  availabilityOnly?: boolean;
  recentRuns: number;
  latestRunAt?: string | Date | null;
  availability?: "available" | "limited" | "unavailable" | null;
  onAvailabilityChange?: (availability: "available" | "limited" | "unavailable") => void;
}

export default function TodayRunDecision({ recoveryData, isStravaConnected, recentRuns, latestRunAt, availability, onAvailabilityChange, availabilityOnly }: TodayRunDecisionProps) {
  const controls = onAvailabilityChange && (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-charcoal">Can you run today?</legend>
      <div className="flex flex-wrap gap-2">
        {([['available', 'Yes'], ['limited', 'Briefly'], ['unavailable', 'Not today']] as const).map(([value, label]) => (
          <Button key={value} type="button" size="sm" variant={availability === value ? "default" : "outline"}
            aria-pressed={availability === value} className="min-h-11" onClick={() => onAvailabilityChange(value)}>{label}</Button>
        ))}
      </div>
    </fieldset>
  );
  if (availabilityOnly) return controls ? <section className="rounded-xl border bg-white p-5">{controls}</section> : null;
  const decision = getTodayRunDecision({
    recoveryData,
    isStravaConnected,
    recentRuns,
    latestRunAt,
  });
  const Icon = decision.kind === "recovery" ? Moon : decision.kind === "return" ? RotateCcw : Footprints;

  const latestLabel = latestRunAt
    ? new Date(latestRunAt).toLocaleDateString(language, { month: "short", day: "numeric" })
    : null;

  return (
    <Card className="border-blue-200 bg-gradient-to-r from-blue-50 to-white" data-testid="card-today-run-decision">
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="flex gap-3">
          <div className="mt-0.5 hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 sm:flex">
            <Icon className="h-5 w-5 text-blue-700" />
          </div>
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Today’s run decision</p>
              <Badge variant="outline" className="border-blue-200 bg-white text-[10px] text-blue-700">
                Recent running only
              </Badge>
            </div>
            <h2 className="text-lg font-bold text-charcoal sm:text-xl">{decision.title}</h2>
            <p className="mt-1 max-w-2xl text-sm text-gray-600">{decision.action}</p>
          </div>
        </div>
        <div className="shrink-0 text-xs text-gray-500 sm:max-w-[220px] sm:text-right">
          <p>{recentRuns > 0 ? summary("Recently imported runs: {0}", recentRuns) + (latestLabel ? " · " + summary("Latest: {0}", latestLabel) : "") : "Waiting for your first imported run."}</p>
          <p className="mt-1">Not based on sleep, soreness, illness, or injury data.</p>
          {controls && <div className="mt-3">{controls}</div>}
        </div>
      </CardContent>
    </Card>
  );
}
