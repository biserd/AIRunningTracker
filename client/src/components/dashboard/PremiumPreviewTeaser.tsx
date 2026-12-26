import { display, language, summary } from "@shared/webLanguage";
import { previewSentence } from "@shared/summaryCopy";
import { useEffect } from "react";
import { useStarterVisibility } from "@/hooks/useStarterVisibility";
import { trackStarterAction } from "@/lib/starterJourney";
import { ContinueCoaching } from "./ContinueCoaching";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowUpRight, Loader2, Sparkles } from "lucide-react";
import { useSubscription } from "@/hooks/useSubscription";
import { trackFunnelEvent } from "@/lib/analytics";
import { freeAnalysisPath, STARTER_SOURCE } from "@shared/starterJourney";
import { formatRunDistance, formatRunDuration, formatRunPace, runUnitLabels } from "@shared/runFormatting";
import { runnerAssessment, type AssessmentInput, type NextRunSummary } from "@shared/runnerAssessment";
import { isReadOnlyStaging } from '@/lib/runtime';

interface Report extends AssessmentInput {
  findings?: string[];
  nextAction?: string;
}

interface PremiumPreviewTeaserData {
  preview: Report | null;
  nextRun?: NextRunSummary | null;
  createdAt?: string | null;
  status?: "ready" | "preparing" | "waiting_for_run" | "not_connected" | "not_eligible" | "failed";
  reason?: string | null;
}

function PreviewShell({ children, testId }: { children: React.ReactNode; testId: string }) {
  return (
    <Card className="border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 mb-8" data-testid={testId}>
      <CardContent className="p-4 sm:p-6">{children}</CardContent>
    </Card>
  );
}

function runDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString(language, { month: "short", day: "numeric" }) : null;
}

function FollowUp({ userId, run, original }: { userId: number; run: NextRunSummary; original: AssessmentInput }) {
  const visible = useStarterVisibility(userId, "next_run_visible");
  const { distanceMeters, movingTimeSec, activityId, startDate } = original.sourceData;
  const units = original.unitPreference;
  const { distanceUnit, paceUnit } = runUnitLabels(units);
  return <PreviewShell testId="new-run-comparison">
    <div ref={visible}>
      <p className="text-sm font-semibold text-orange-800">New Strava run · {runDate(run.startDate)}</p>
      <h2 className="mt-2 text-2xl font-bold text-gray-950">{summary("{0} vs. your first analyzed run", previewSentence(run.change, display))}</h2>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-amber-200 bg-white p-4">
          <p className="text-sm text-gray-600">New run · {run.duration}</p>
          <p className="mt-1 font-bold tabular-nums">{run.distance} · {run.pace}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-4">
          <p className="text-sm text-gray-600">First · {runDate(startDate)} · {formatRunDuration(movingTimeSec!)}</p>
          <p className="mt-1 font-bold tabular-nums">{formatRunDistance(distanceMeters!, units)} {distanceUnit} · {formatRunPace(movingTimeSec!, distanceMeters!, units)}{paceUnit}</p>
        </div>
      </div>
    </div>
    <p className="my-4 text-sm text-gray-700">These totals don’t account for hills or effort. Your original report is still free.</p>
    <ContinueCoaching key={run.id} userId={userId} activityId={run.id} nextRun />
    <Link className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline"
      href={freeAnalysisPath(activityId)} onClick={() => trackStarterAction(userId,"analysis_requested")}>
      Reopen my free analysis
    </Link>
  </PreviewShell>;
}

export default function PremiumPreviewTeaser({ userId }: { userId: number }) {
  const visible = useStarterVisibility(userId, "insight_visible");
  const { isFree, isLoading: subscriptionLoading } = useSubscription();
  const queryClient = useQueryClient();
  const query = useQuery<PremiumPreviewTeaserData>({
    queryKey: ["/api/premium-preview", userId],
    queryFn: async () => {
      const res = await fetch("/api/premium-preview", {
        headers: { Authorization: `Bearer ${localStorage.getItem("auth_token")}` },
      });
      if (!res.ok) throw new Error("Failed to prepare preview");
      return res.json();
    },
    // The endpoint is authoritative for connection and eligibility state.
    // Do not silently suppress recovery because a second user query is stale.
    enabled: !subscriptionLoading && isFree,
    retry: 1,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: (state) => state.state.data?.status === "preparing" ? 4000 : false,
  });

  const retry = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/premium-preview/retry", {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("auth_token")}` },
      });
      if (!res.ok) throw new Error("Retry failed");
      return res.json();
    },
    onSuccess: (data) => queryClient.setQueryData(["/api/premium-preview", userId], data),
  });

  const preview = !subscriptionLoading && isFree ? query.data?.preview : null;
  const activityId = preview?.sourceData?.activityId;

  useEffect(() => {
    if (!activityId) return;
    trackFunnelEvent(
      "preview_viewed",
      { source: "premium_preview_dashboard", capability: "activity_deep_dive", activityId },
      { oncePerSession: true, dedupeParts: ["dashboard", activityId] },
    );
  }, [activityId]);

  if (subscriptionLoading || !isFree) return null;
  return renderPreview();

  function renderPreview() {

    if (query.data?.status === "not_connected") return null;

    if (isReadOnlyStaging && !preview) return (
      <PreviewShell testId="premium-preview-staging">
        <h3 className="font-bold text-gray-900">Preview generation is paused in staging</h3>
        <p className="mt-1 text-sm text-gray-700">You can explore your saved runs. Generating new analysis is disabled on this test site.</p>
        <Button asChild variant="outline" className="mt-3"><Link href="/activities">View saved runs</Link></Button>
      </PreviewShell>
    );

    if (query.isError || retry.isError || query.data?.status === "failed") {
      return (
        <PreviewShell testId="premium-preview-failed">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-700 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-bold text-gray-900">We couldn't prepare your preview</h3>
              <p className="text-sm text-gray-700 mt-1">Your activity is safe. Try generating the preview again, or sync a newer run.</p>
              <div className="flex flex-wrap gap-2 mt-4">
                <Button size="sm" onClick={() => retry.mutate()} disabled={retry.isPending}>
                  {retry.isPending ? "Trying again…" : "Try again"}
                </Button>
                <Button asChild size="sm" variant="outline"><Link href="/activities">View activities</Link></Button>
              </div>
            </div>
          </div>
        </PreviewShell>
      );
    }

    const predictor = <Button asChild className="mt-4 min-h-11 bg-orange-700 hover:bg-orange-800">
      <Link href={`/tools/race-predictor?source=${STARTER_SOURCE}`}>Predict my race time</Link>
    </Button>;

    if (query.isLoading || query.data?.status === "preparing") {
      return (
        <PreviewShell testId="premium-preview-preparing">
          <div className="flex items-start gap-3">
            <Loader2 className="h-5 w-5 text-amber-700 animate-spin mt-0.5" />
            <div>
              <h3 className="font-bold text-gray-900">Finding your first run insight</h3>
              <p className="text-sm text-gray-700 mt-1" role="status">Your run and coaching tip will appear here after import. You can come back later.</p>
              {query.data?.status === "preparing" && predictor}
            </div>
          </div>
        </PreviewShell>
      );
    }

    if (query.data?.status === "waiting_for_run") {
      return (
        <PreviewShell testId="premium-preview-waiting-for-run">
          <div className="flex items-start gap-3">
            <Sparkles className="h-5 w-5 text-amber-700 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-bold text-gray-900">Ready for your first run</h3>
              <p className="text-sm text-gray-700 mt-1">We need a Strava run of at least 1 km for your free report. In the meantime, use a past finish time to predict your next race.</p>
              {predictor}
            </div>
          </div>
        </PreviewShell>
      );
    }

    if (!preview || !activityId) {
      return (
        <PreviewShell testId="premium-preview-unavailable">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-700 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-bold text-gray-900">Your preview isn't ready yet</h3>
              <p className="text-sm text-gray-700 mt-1">You have eligible running data, so we'll try preparing it again without affecting your activities.</p>
              <Button size="sm" className="mt-4" onClick={() => retry.mutate()} disabled={retry.isPending}>
                {retry.isPending ? "Trying again…" : "Prepare my preview"}
              </Button>
            </div>
          </div>
        </PreviewShell>
      );
    }

    const { distanceMeters = 0, movingTimeSec = 0, name, startDate } = preview.sourceData;
    if (query.data?.nextRun && distanceMeters > 0 && movingTimeSec > 0) {
      return <FollowUp userId={userId} run={query.data.nextRun} original={preview} />;
    }
    const assessment = runnerAssessment(preview, summary);
    return <PreviewShell testId="premium-preview-teaser">
      <div ref={visible} data-testid="premium-preview-first-insight">
        <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{[name,runDate(startDate),"Strava"].filter(Boolean).join(" · ")}</span>
        </p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-gray-950 sm:text-3xl">{assessment.headline}</h2>
        <p className="mt-2 max-w-4xl leading-relaxed text-gray-800">{assessment.evidence}</p>
      </div>
      <InlineReport userId={userId} preview={preview} />
    </PreviewShell>;
  }
}

// Read only the already-authorized run. Never start a second analysis or send
// activity data to another service when the dashboard opens.
function InlineReport({userId, preview}: {userId:number; preview:Report}) {
  const { activityId, distanceMeters = 0, movingTimeSec = 0, averageHeartrate } = preview.sourceData;
  const units = preview.unitPreference;
  const { distanceUnit, paceUnit } = runUnitLabels(units);
  const viewed = useStarterVisibility(userId, "analysis_visible");
  const completed = useStarterVisibility(userId, "analysis_completed");
  const {data} = useQuery<{recap: {recapBullets?:string[]; coachingCue?:string; nextStepRationale?:string} | null}>({
    queryKey:["/api/activities", activityId, "coach-recap", userId],
    queryFn:async ({signal})=>{
      const res=await fetch("/api/activities/"+activityId+"/coach-recap",{
        signal, headers:{Authorization:"Bearer "+localStorage.getItem("auth_token")}
      });
      if (!res.ok) return {recap:null};
      return res.json();
    },
    retry:false, staleTime:60_000,
  });
  const recap = data?.recap;
  const findings = (recap?.recapBullets?.length ? recap.recapBullets : preview.findings)?.filter(Boolean) ?? [];
  const cue = recap?.coachingCue || preview.nextAction || runnerAssessment(preview).tip;
  const metrics = [
    ["Time", movingTimeSec > 0 && formatRunDuration(movingTimeSec)],
    ["Distance", distanceMeters > 0 && formatRunDistance(distanceMeters,units)+" "+distanceUnit],
    ["Avg. pace", distanceMeters > 0 && movingTimeSec > 0 && formatRunPace(movingTimeSec,distanceMeters,units)+paceUnit],
    ["Avg. HR", !!averageHeartrate && averageHeartrate > 0 && Math.round(averageHeartrate)+" bpm"],
  ].filter(([,value])=>value);
  return <section className="mt-4 space-y-4" aria-label="Your free run analysis" data-testid="dashboard-analysis">
    <dl className="grid grid-cols-2 gap-3 border-y border-amber-200 py-3 sm:grid-cols-4">
      {metrics.map(([label,value])=><div key={String(label)}><dt className="text-sm text-gray-600">{label}</dt>
        <dd className="text-lg font-bold tabular-nums">{value}</dd></div>)}
    </dl>
    <div className="grid gap-4 md:grid-cols-2">
      {findings.length>0 && <div>
        <h3 className="font-bold text-gray-950">What stood out</h3>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-800 marker:text-orange-700">
          {findings.map((finding,index)=><li key={index} ref={index===0?viewed:undefined}>{previewSentence(finding, display)}</li>)}
        </ul>
      </div>}
      <div className="rounded-xl border border-teal-200 bg-teal-50 p-4" data-testid="free-coaching-tip">
        <h3 className="font-bold text-teal-950">For your next run</h3>
        <p ref={findings.length?undefined:viewed} className="mt-1 text-sm leading-relaxed text-gray-800">{previewSentence(cue, display)}</p>
        {recap?.nextStepRationale && recap.nextStepRationale!==cue && <p className="mt-2 text-sm text-teal-950">{recap.nextStepRationale}</p>}
      </div>
    </div>
    <ContinueCoaching userId={userId} activityId={activityId} dashboard minutes={Number.isFinite(movingTimeSec) && movingTimeSec >= 600 ? Math.round(movingTimeSec / 60) : undefined} />
    <div ref={completed}>
      <Link href={freeAnalysisPath(activityId)} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-teal-800 underline" onClick={()=>trackStarterAction(userId,"analysis_requested")} data-testid="free-analysis-link">
        Explore this run in Deep Dive <ArrowUpRight className="h-4 w-4" aria-hidden="true"/>
      </Link>
    </div>
  </section>;
}
