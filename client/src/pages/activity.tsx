import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ArrowLeft, Activity, Clock, MapPin, Heart, TrendingUp, Zap, Flame, Thermometer, Timer, Trophy, Mountain, Pause, Flag, Users, BookOpen, BarChart2, ChevronDown, ChevronUp, Loader2, Sparkles, X } from "lucide-react";
import { Link } from "wouter";
import AppHeader from "@/components/AppHeader";
import RouteMap, { KeyMoment } from "@/components/RouteMap";
import DetailedSplitsAnalysis from "@/components/activity/DetailedSplitsAnalysis";
import CoachVerdict from "@/components/activity/CoachVerdict";
import TrainingConsistency from "@/components/activity/TrainingConsistency";
import KPIRibbon from "@/components/activity/KPIRibbon";
import RunTimeline from "@/components/activity/RunTimeline";
import NextSteps from "@/components/activity/NextSteps";
import UnifiedCoachCard from "@/components/activity/UnifiedCoachCard";
import InsightChips from "@/components/activity/InsightChips";
import BenchmarkDrawer from "@/components/activity/BenchmarkDrawer";
import EfficiencyDrawer from "@/components/activity/EfficiencyDrawer";
import CompareDrawer from "@/components/activity/CompareDrawer";
import { ChatPanel } from "@/components/ChatPanel";
import { CoachRecapCard } from "@/components/CoachRecapCard";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { ViewOnStravaLink, StravaPoweredBy } from "@/components/StravaConnect";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useSubscription } from "@/hooks/useSubscription";
import type { CoachRecap } from "@shared/schema";
import { normalizeZoneDurations } from "@shared/zoneCalculations";
import { STARTER_SOURCE } from "@shared/starterJourney";
import { trackStarterAction } from "@/lib/starterJourney";
import { useStarterVisibility } from "@/hooks/useStarterVisibility";
import { CoachingOffer, ContinueCoaching } from "@/components/dashboard/ContinueCoaching";
import { trackFunnelEvent } from "@/lib/analytics";
import { normalizeCadenceToSpm } from "@shared/cadenceNormalization";
import { formatRunDistance, formatRunPace, runUnitLabels } from "@shared/runFormatting";

import { RunCoachingTip } from "@/components/RunCoachingTip";
type ViewMode = "story" | "deep_dive";

function CappedKPIRibbon({
  distance,
  distanceUnit,
  duration,
  pace,
  paceUnit,
  avgHR,
  elevation,
  calories,
  power,
  cadence
}: {
  distance: string;
  distanceUnit: string;
  duration: string;
  pace: string;
  paceUnit: string;
  avgHR?: number | null;
  elevation?: number | null;
  calories?: number | null;
  power?: number | null;
  cadence?: number | null;
}) {
  const [showMore, setShowMore] = useState(false);

  const primaryStats = [
    { label: distance, sublabel: distanceUnit, icon: MapPin, color: "text-blue-600" },
    { label: duration, sublabel: "Time", icon: Clock, color: "text-green-600" },
    { label: pace, sublabel: paceUnit, icon: TrendingUp, color: "text-purple-600" },
    avgHR ? { label: `${Math.round(avgHR)}`, sublabel: "bpm", icon: Heart, color: "text-red-600" } : null,
    elevation ? { label: `${Math.round(elevation)}`, sublabel: "m ↑", icon: Mountain, color: "text-orange-600" } : null,
  ].filter(Boolean).slice(0, 5) as { label: string; sublabel: string; icon: any; color: string }[];

  const secondaryStats = [
    calories ? { label: `${Math.round(calories)}`, sublabel: "cal", icon: Flame, color: "text-amber-600" } : null,
    power ? { label: `${Math.round(power)}`, sublabel: "W", icon: Zap, color: "text-yellow-600" } : null,
    cadence ? { label: `${Math.round(cadence)}`, sublabel: "spm", icon: Activity, color: "text-indigo-600" } : null,
  ].filter(Boolean) as { label: string; sublabel: string; icon: any; color: string }[];

  return (
    <div className="bg-white rounded-lg shadow-sm px-4 py-3 mb-4" data-testid="kpi-ribbon">
      <div className="flex items-center gap-6 overflow-x-auto">
        {primaryStats.map((metric, index) => {
          const Icon = metric.icon;
          return (
            <div 
              key={index} 
              className="flex items-center gap-2 flex-shrink-0"
              data-testid={`kpi-${metric.sublabel.toLowerCase().replace(/[^a-z]/g, '')}`}
            >
              <Icon className={`h-4 w-4 ${metric.color} flex-shrink-0`} />
              <div className="flex items-baseline gap-1">
                <span className="font-bold text-gray-900 text-sm">{metric.label}</span>
                <span className="text-xs text-gray-500">{metric.sublabel}</span>
              </div>
              {index < primaryStats.length - 1 && (
                <div className="w-px h-4 bg-gray-200 ml-4" />
              )}
            </div>
          );
        })}
        
        {secondaryStats.length > 0 && (
          <button
            onClick={() => setShowMore(!showMore)}
            className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-md transition-colors flex-shrink-0"
            data-testid="button-more-stats"
          >
            {showMore ? 'Less' : 'More stats'}
            {showMore ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        )}
      </div>

      {showMore && secondaryStats.length > 0 && (
        <div className="flex items-center gap-6 mt-3 pt-3 border-t border-gray-100 overflow-x-auto">
          {secondaryStats.map((metric, index) => {
            const Icon = metric.icon;
            return (
              <div 
                key={index} 
                className="flex items-center gap-2 flex-shrink-0"
              >
                <Icon className={`h-4 w-4 ${metric.color} flex-shrink-0`} />
                <div className="flex items-baseline gap-1">
                  <span className="font-bold text-gray-900 text-sm">{metric.label}</span>
                  <span className="text-xs text-gray-500">{metric.sublabel}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface PremiumPreviewData {
  kind: "premium_preview";
  findings: [string, string];
  nextAction: string;
  comparison?: {
    sampleSize: number;
    baselinePaceSecondsPerUnit: number | null;
    paceDeltaSecondsPerUnit: number | null;
    baselineHeartRate: number | null;
    heartRateDelta: number | null;
    baselineCadence: number | null;
    cadenceDelta: number | null;
  } | null;
  sourceData: {
    activityId: number;
    name: string;
    startDate: string | null;
    distanceMeters: number;
    movingTimeSec: number;
    averageHeartrate: number | null;
    averageCadence: number | null;
    totalElevationGain: number | null;
  };
}

function PremiumAnalysisUpsell({ activityId, userId, locked, onBack }: {
  activityId: number; userId?: number; locked?: boolean; onBack: () => void;
}) {
  return (
    <Card className="border-amber-200 bg-amber-50" data-testid="activity-premium-upsell">
      <CardContent className="space-y-3 p-4 sm:p-6">
        <h2 className="text-xl font-bold text-gray-900">Get coaching for this run</h2>
        <p className="text-sm text-gray-700">Your free plan includes one full analysis. With Premium, you can compare your other runs and see where your pace changed.</p>
        <CoachingOffer userId={userId} activityId={activityId} nextRun source={locked ? "locked_activity" : "activity_deep_dive"} />
        <button type="button" className="min-h-11 text-sm font-semibold text-teal-800 underline" onClick={onBack}>
          Back to the free summary
        </button>
      </CardContent>
    </Card>
  );
}

function PremiumPreviewCard({ preview, createdAt, unitPreference, onOpenDeepDive }: {
  preview: PremiumPreviewData; createdAt?: string | null; unitPreference?: string; onOpenDeepDive: () => void;
}) {
  // Freshness: age (days) of the preview at the moment it's shown.
  const freshnessDays = createdAt
    ? Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000))
    : undefined;

  // Funnel: preview viewed once per session per activity.
  useEffect(() => {
    trackFunnelEvent(
      "preview_viewed",
      {
        source: "premium_preview",
        capability: "activity_deep_dive",
        activityId: preview.sourceData.activityId,
        freshnessDays,
      },
      { oncePerSession: true, dedupeParts: [preview.sourceData.activityId] },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview.sourceData.activityId]);

  const src = preview.sourceData;
  const durationMin = Math.floor(src.movingTimeSec / 60);
  const useMiles = unitPreference === "miles";
  const units = runUnitLabels(unitPreference);
  const preferredPace = formatRunPace(src.movingTimeSec, src.distanceMeters, unitPreference);
  const preferredPaceDisplay = preferredPace === "0:00" ? "Not available" : `${preferredPace}${units.paceUnit}`;

  const sourceStats = [
    { label: `${formatRunDistance(src.distanceMeters, unitPreference)} ${units.distanceUnit}`, sub: "Distance" },
    { label: `${durationMin} min`, sub: "Time" },
    { label: preferredPaceDisplay, sub: "Pace" },
    src.averageHeartrate ? { label: `${Math.round(src.averageHeartrate)} bpm`, sub: "Avg HR" } : null,
    src.averageCadence ? { label: `${Math.round(src.averageCadence)} spm`, sub: "Cadence" } : null,
    src.totalElevationGain ? { label: `${Math.round(useMiles ? src.totalElevationGain * 3.28084 : src.totalElevationGain)} ${useMiles ? "ft" : "m"}`, sub: "Climb" } : null,
  ].filter(Boolean) as { label: string; sub: string }[];
  const comparison = preview.comparison;
  const comparisonPace = comparison?.baselinePaceSecondsPerUnit == null
    ? null
    : `${Math.floor(comparison.baselinePaceSecondsPerUnit / 60)}:${String(comparison.baselinePaceSecondsPerUnit % 60).padStart(2, "0")}${units.paceUnit}`;

  return (
    <Card className="border-2 border-yellow-200 bg-gradient-to-br from-yellow-50 to-amber-50 mb-6" data-testid="premium-preview-card">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-yellow-600" />
          <span className="text-xs font-bold px-2 py-1 rounded bg-yellow-100 text-yellow-700 uppercase tracking-wide" data-testid="premium-preview-badge">
            Premium Preview
          </span>
        </div>
        <CardTitle className="text-lg text-gray-900 mt-2">
          {comparison ? `Compared with ${comparison.sampleSize} similar runs` : "Your first personal benchmark"}
        </CardTitle>
        <p className="text-xs text-gray-500">
          Two evidence-backed findings and one practical action from {src.name}.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          {preview.findings.map((finding, i) => (
            <div key={i} className="flex items-start gap-3 bg-white rounded-lg p-3 shadow-sm" data-testid={`premium-preview-finding-${i + 1}`}>
              <BarChart2 className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-gray-800">{finding}</p>
            </div>
          ))}
        </div>
        <div className="flex items-start gap-3 bg-white rounded-lg p-3 shadow-sm border-l-4 border-yellow-400" data-testid="premium-preview-next-action">
          <Flag className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-xs font-semibold text-yellow-700 uppercase mb-1">Your next action</p>
            <p className="text-sm text-gray-800">{preview.nextAction}</p>
          </div>
        </div>
        <div data-testid="premium-preview-source-data">
          <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Source data for this preview</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {sourceStats.map((s, i) => (
              <div key={i} className="flex items-baseline gap-1">
                <span className="text-sm font-bold text-gray-900">{s.label}</span>
                <span className="text-xs text-gray-500">{s.sub}</span>
              </div>
            ))}
          </div>
        </div>
        {comparison && (
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-yellow-200 bg-yellow-100/60 p-3 sm:grid-cols-4" data-testid="premium-preview-comparison">
            <div><p className="text-[10px] font-semibold uppercase text-yellow-700">Benchmark</p><p className="text-sm font-bold text-gray-900">{comparison.sampleSize} similar runs</p></div>
            {comparisonPace && <div><p className="text-[10px] font-semibold uppercase text-yellow-700">Usual pace</p><p className="text-sm font-bold text-gray-900">{comparisonPace}</p></div>}
            {comparison.baselineHeartRate !== null && <div><p className="text-[10px] font-semibold uppercase text-yellow-700">Usual HR</p><p className="text-sm font-bold text-gray-900">{comparison.baselineHeartRate} bpm</p></div>}
            {comparison.baselineCadence !== null && <div><p className="text-[10px] font-semibold uppercase text-yellow-700">Usual cadence</p><p className="text-sm font-bold text-gray-900">{comparison.baselineCadence} spm</p></div>}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-gray-500 flex items-center gap-1">
            <Sparkles className="h-3 w-3" aria-hidden="true" /> Deep Dive and Coach Insights are included for this run.
          </p>
          <Button variant="outline" size="sm" data-testid="premium-preview-deep-dive" onClick={() => {
              trackFunnelEvent("preview_cta_clicked", {
                source: "premium_preview",
                capability: "activity_deep_dive",
                activityId: preview.sourceData.activityId,
                freshnessDays,
              }, { dedupeParts: [preview.sourceData.activityId, Date.now()] });
              onOpenDeepDive();
          }}>
            Explore Deep Dive
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function FreeAnalysisResult({ preview, userId, recap, loading }: {
  preview: PremiumPreviewData; userId: number; recap?: CoachRecap | null; loading: boolean;
}) {
  const visible = useStarterVisibility(userId, "analysis_visible");
  const completed = useStarterVisibility(userId, "analysis_completed");
  return <section className="space-y-4" aria-label="Your free run analysis" data-testid="free-analysis-result">
    {recap ? <CoachRecapCard recap={recap} analysisRef={visible} /> : <>
      <div ref={visible} className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="text-lg font-bold text-gray-950">What stood out</h2>
        <ul className="mt-2 space-y-2 text-sm leading-relaxed text-gray-800">
          {preview.findings.map((finding, i) => <li key={i}>{finding}</li>)}
        </ul>
      </div>
      <div className="rounded-xl border border-teal-200 bg-teal-50 p-5">
        <h3 className="font-bold text-teal-950">Try this on your next run</h3>
        <p className="mt-1 text-sm leading-relaxed text-gray-800">{preview.nextAction}</p>
      </div>
      <p role="status" className="text-sm text-gray-600">{loading
        ? "Your coach is preparing the detailed recap. You can explore your metrics below."
        : "Your detailed coach recap isn’t available yet. You can return to this free analysis anytime."}</p>
    </>}
    <div className="space-y-3">
      <div ref={completed} className="text-sm font-semibold text-gray-800">You can revisit this analysis for free.</div>
      <ContinueCoaching userId={userId} activityId={preview.sourceData.activityId} />
    </div>
  </section>;
}

export default function ActivityPage() {
  const [match, params] = useRoute("/activity/:id");
  const activityId = params?.id;
  const fromStarter = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("from") === STARTER_SOURCE;
  const [requestedView, setRequestedView] = useState<{ id: string | undefined; mode: ViewMode } | null>(null);
  const [activeChip, setActiveChip] = useState<"drift" | "pacing" | "quality" | "benchmark" | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);

  const { isFree, isPremium, isLoading: subscriptionLoading } = useSubscription();

  const { data: userData } = useQuery<{ id?: number; activityViewMode?: string; unitPreference?: string; stravaConnected?: boolean; coachEnabled?: boolean }>({
    queryKey: ['/api/user'],
  });

  const analysisRequested = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "analysis";

  const updatePreferenceMutation = useMutation({
    mutationFn: async (newMode: ViewMode) => {
      return fetch('/api/user/preferences', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({ activityViewMode: newMode }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/user'] });
    }
  });

  const recap=new URLSearchParams(window.location.search).get("recap");
  const recordRecap=(event:"opened"|"viewed"|"advanced")=>{
    if(recap && /^[a-f0-9-]{36}$/.test(recap)) void apiRequest("/api/post-run/events","POST",{
      recap,activity:Number(activityId),platform:"web",event,
    }).catch(()=>{});
  };
  useEffect(()=>{ recordRecap("opened"); },[activityId,recap]);
  const handleViewModeChange = (newMode: string) => {
    if(newMode==="deep_dive") recordRecap("advanced");
    if (newMode && ['story', 'deep_dive'].includes(newMode)) {
      if (newMode === "deep_dive" && viewMode !== "deep_dive" && !canViewRunAnalysis && isFree) {
        trackStarterAction(userData?.id, "coaching_requested");
      }
      setRequestedView({ id: activityId, mode: newMode as ViewMode });
      if (isPremium) updatePreferenceMutation.mutate(newMode as ViewMode);
    }
  };

  const { data: activityData, isLoading } = useQuery({
    queryKey: ['/api/activities', activityId],
    queryFn: () => fetch(`/api/activities/${activityId}`, {
      headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
    }).then(res => res.json()),
    enabled: !!activityId
  });

  const isLocked = !!(activityData as any)?.locked || !!(activityData?.activity as any)?.locked;
  const freeRunAnalysis = activityData?.freeRunAnalysis === true && !isLocked;
  const canViewRunAnalysis = !isLocked && (isPremium || freeRunAnalysis);
  // A deep link affects presentation only. Never treat query parameters as a grant.
  const viewMode = requestedView && requestedView.id === activityId
    ? requestedView.mode
    : (analysisRequested && canViewRunAnalysis) || (isPremium && !fromStarter && userData?.activityViewMode === "deep_dive")
      ? "deep_dive" : "story";

  const needsPerformanceData =
    canViewRunAnalysis;
  
  const { data: performanceData, isLoading: performanceLoading } = useQuery({
    queryKey: ['/api/activities', activityId, 'performance'],
    queryFn: () => fetch(`/api/activities/${activityId}/performance`, {
      headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
    }).then(res => res.json()),
    enabled: !!activityId && needsPerformanceData
  });

  const subscriptionReady = !subscriptionLoading;

  const { data: verdictData, isLoading: verdictLoading, isError: verdictError } = useQuery({
    queryKey: ['/api/activities', activityId, 'verdict'],
    queryFn: async () => {
      const res = await fetch(`/api/activities/${activityId}/verdict`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
      });
      if (!res.ok) throw new Error('Failed to fetch verdict');
      return res.json();
    },
    enabled: !!activityId && subscriptionReady && canViewRunAnalysis,
    retry: false
  });

  const { data: efficiencyData } = useQuery({
    queryKey: ['/api/activities', activityId, 'efficiency'],
    queryFn: async () => {
      const res = await fetch(`/api/activities/${activityId}/efficiency`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!activityId && subscriptionReady && canViewRunAnalysis,
    retry: false
  });

  const { data: qualityData } = useQuery({
    queryKey: ['/api/activities', activityId, 'quality'],
    queryFn: async () => {
      const res = await fetch(`/api/activities/${activityId}/quality`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!activityId && subscriptionReady && canViewRunAnalysis,
    retry: false
  });

  const canPrepareRecap = userData?.coachEnabled !== false && (freeRunAnalysis ||
    (isPremium && userData?.stravaConnected && !!activityData?.activity?.stravaId &&
      /^(run|trail\s?run|virtual\s?run)$/i.test(activityData.activity.type || "")));
  const { data: coachRecapData, isLoading: coachRecapLoading, isFetching: coachRecapFetching,
    dataUpdatedAt: recapChecked, refetch: recheckRecap } = useQuery<{ recap: CoachRecap | null }>({
    queryKey: ['/api/activities', activityId, 'coach-recap'],
    queryFn: async () => {
      const res = await fetch(`/api/activities/${activityId}/coach-recap`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
      });
      if (!res.ok) return { recap: null };
      return res.json();
    },
    enabled: !!activityId && subscriptionReady && canViewRunAnalysis,
    refetchInterval: query => canPrepareRecap && !query.state.data?.recap && query.state.dataUpdateCount < 20 ? 3000 : false,
    retry: false
  });

  // One-time Premium Preview created after the user's first successful
  // Strava sync. Only fetched for non-premium users; rendered when the
  // preview was generated from this specific activity.
  const { data: premiumPreviewData, isLoading: previewLoading, refetch: retryPreview } = useQuery<{ preview: PremiumPreviewData | null; createdAt?: string | null }>({
    queryKey: ['/api/premium-preview', userData?.id],
    queryFn: async () => {
      const res = await fetch('/api/premium-preview', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
      });
      if (!res.ok) throw new Error("Failed to load this run’s analysis");
      return res.json();
    },
    enabled: subscriptionReady && isFree && freeRunAnalysis && !!userData?.id,
    retry: false
  });

  const premiumPreview =
    freeRunAnalysis && isFree && premiumPreviewData?.preview &&
    premiumPreviewData.preview.sourceData?.activityId === Number(activityId)
      ? premiumPreviewData.preview
      : null;

  const [isHydrating, setIsHydrating] = useState(false);
  const hydrationTriggered = useRef<number | null>(null);
  useEffect(() => {
    if (!isHydrating) return;
    const timeout = window.setTimeout(() => setIsHydrating(false), 45_000);
    return () => window.clearTimeout(timeout);
  }, [isHydrating, activityId]);

  const activity = activityData?.activity;
  useEffect(()=>{
    if(activity && String(activity.id)===activityId)recordRecap("viewed");
  },[activity?.id,activityId,recap]);
  useEffect(() => {
    if (fromStarter && activity?.id && !isLocked) trackStarterAction(userData?.id, "run_opened");
  }, [activity?.id, fromStarter, isLocked, userData?.id]);
  const needsHydration = canViewRunAnalysis && activity && (
    activity.hydrationStatus === 'pending' ||
    !activity.streamsData || activity.streamsData === 'null' || !activity.lapsData || activity.lapsData === 'null'
  );

  const hydrateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/activities/${activityId}/hydrate`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
      });
      if (!res.ok) throw new Error('Hydration failed');
      return res.json();
    },
    onSuccess: (data) => {
      setIsHydrating(Boolean(data.hydrationQueued));
      if (!data.hydrationQueued) {
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'performance'] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'verdict'] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'efficiency'] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'quality'] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'coach-recap'] });
      }
    },
    onError: () => {
      setIsHydrating(false);
    }
  });

  useQuery({
    queryKey: ['/api/activities', activityId, 'hydration-poll'],
    queryFn: async () => {
      const res = await fetch(`/api/activities/${activityId}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
      });
      const data = await res.json();
      
      if (['complete', 'partial', 'not_available'].includes(data.activity?.hydrationStatus)) {
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'performance'] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'verdict'] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'efficiency'] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'quality'] });
        queryClient.invalidateQueries({ queryKey: ['/api/activities', activityId, 'coach-recap'] });
        setIsHydrating(false);
      }
      return data;
    },
    enabled: isHydrating,
    refetchInterval: isHydrating ? 2000 : false,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    const missingRecap = canPrepareRecap && recapChecked && !coachRecapData?.recap;
    if (!activity || !canViewRunAnalysis || hydrationTriggered.current === activity.id || (!needsHydration && !missingRecap)) return;
    
    hydrationTriggered.current = activity.id;
    hydrateMutation.mutate();
  }, [activity, needsHydration, canPrepareRecap, recapChecked, coachRecapData, canViewRunAnalysis]);

  // Generate key moments from performance data (laps/splits)
  const keyMoments = useMemo((): KeyMoment[] => {
    const moments: KeyMoment[] = [];
    const laps = performanceData?.laps;
    const streams = performanceData?.streams;
    const useMiles = userData?.unitPreference === 'miles';
    
    if (!laps || !Array.isArray(laps) || laps.length < 2) return moments;
    
    // Find fastest and slowest laps by pace
    const lapsWithPace = laps.filter((lap: any) => lap.distance > 0 && lap.moving_time > 0);
    if (lapsWithPace.length < 2) return moments;
    
    // Sort by pace (lower = faster)
    const sortedByPace = [...lapsWithPace].sort((a: any, b: any) => {
      const paceA = a.moving_time / (a.distance / 1000);
      const paceB = b.moving_time / (b.distance / 1000);
      return paceA - paceB;
    });
    
    const fastestLap = sortedByPace[0];
    const slowestLap = sortedByPace[sortedByPace.length - 1];
    
    // Get coordinates from lap indices using streams
    const getLatLngForLap = (lap: any, lapIndex: number) => {
      if (!streams?.latlng?.data || streams.latlng.data.length === 0) {
        return null;
      }
      
      // Estimate the position in the stream based on lap distance
      const totalDistance = streams.distance?.data?.[streams.distance.data.length - 1] || 0;
      if (totalDistance === 0) return null;
      
      // Calculate cumulative distance up to this lap's midpoint
      let cumulativeDistance = 0;
      for (let i = 0; i < lapIndex; i++) {
        cumulativeDistance += laps[i].distance || 0;
      }
      cumulativeDistance += (lap.distance || 0) / 2; // midpoint of current lap
      
      // Find corresponding index in latlng stream
      const distanceData = streams.distance?.data || [];
      let streamIndex = 0;
      for (let i = 0; i < distanceData.length; i++) {
        if (distanceData[i] >= cumulativeDistance) {
          streamIndex = i;
          break;
        }
        streamIndex = i;
      }
      
      const coords = streams.latlng.data[streamIndex];
      return coords ? { lat: coords[0], lng: coords[1] } : null;
    };

    // Format pace based on user preference
    const formatPace = (movingTime: number, distanceMeters: number) => {
      const distanceKm = distanceMeters / 1000;
      const paceMinPerKm = movingTime / 60 / distanceKm;
      
      if (useMiles) {
        // Convert to min/mile
        const paceMinPerMile = paceMinPerKm / 0.621371;
        return `${Math.floor(paceMinPerMile)}:${String(Math.round((paceMinPerMile % 1) * 60)).padStart(2, '0')}/mi`;
      } else {
        return `${Math.floor(paceMinPerKm)}:${String(Math.round((paceMinPerKm % 1) * 60)).padStart(2, '0')}/km`;
      }
    };

    const splitLabel = useMiles ? 'Mile' : 'Km';
    
    // Add fastest lap moment
    const fastestIndex = laps.indexOf(fastestLap);
    const fastestCoords = getLatLngForLap(fastestLap, fastestIndex);
    if (fastestCoords) {
      const paceStr = formatPace(fastestLap.moving_time, fastestLap.distance);
      moments.push({
        type: 'fastest_km',
        label: `Fastest Split`,
        lat: fastestCoords.lat,
        lng: fastestCoords.lng,
        description: `${splitLabel} ${fastestIndex + 1}: ${paceStr} pace`,
        icon: '⚡'
      });
    }
    
    // Add slowest lap moment (only if noticeably slower)
    const slowestIndex = laps.indexOf(slowestLap);
    const slowestCoords = getLatLngForLap(slowestLap, slowestIndex);
    if (slowestCoords && slowestIndex !== fastestIndex) {
      const paceStr = formatPace(slowestLap.moving_time, slowestLap.distance);
      moments.push({
        type: 'slowest_km',
        label: `Slowest Split`,
        lat: slowestCoords.lat,
        lng: slowestCoords.lng,
        description: `${splitLabel} ${slowestIndex + 1}: ${paceStr} pace`,
        icon: '🐢'
      });
    }
    
    // Add HR spike if significant
    if (streams?.heartrate?.data && streams.latlng?.data) {
      const hrData = streams.heartrate.data;
      const avgHr = hrData.reduce((sum: number, hr: number) => sum + hr, 0) / hrData.length;
      const maxHr = Math.max(...hrData);
      
      if (maxHr > avgHr * 1.15) { // 15% above average
        const maxHrIndex = hrData.indexOf(maxHr);
        const coords = streams.latlng.data[maxHrIndex];
        if (coords) {
          moments.push({
            type: 'hr_spike',
            label: `Max HR`,
            lat: coords[0],
            lng: coords[1],
            description: `${maxHr} bpm - ${Math.round(((maxHr - avgHr) / avgHr) * 100)}% above average`,
            icon: '❤️'
          });
        }
      }
    }
    
    return moments;
  }, [performanceData?.laps, performanceData?.streams, userData?.unitPreference]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AppHeader />
        <main className="container mx-auto max-w-6xl px-4 py-8" aria-busy="true" aria-label="Loading activity">
          <div className="animate-pulse space-y-4">
            <div className="h-8 max-w-sm rounded bg-gray-200"></div>
            <div className="h-20 rounded-xl bg-white"></div>
            <div className="h-64 rounded-xl bg-gray-200"></div>
          </div>
        </main>
      </div>
    );
  }

  if (!activityData?.activity) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AppHeader />
        <main className="container mx-auto px-4 py-8">
          <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Activity Not Found</h1>
            <Button asChild><Link href="/dashboard">Back to Dashboard</Link></Button>
          </div>
        </main>
      </div>
    );
  }

  // Only the summary is free for later webhook imports. Keep it visible
  // even when the runner chooses to view the Premium option.
  const isLockedActivity = !!(activityData as any)?.locked || !!(activityData?.activity as any)?.locked;
  if (isLockedActivity) {
    const a = activityData.activity;
    const distanceDisplay = a.formattedDistance ? `${a.formattedDistance} ${a.distanceUnit || ""}`.trim() : "";
    const paceDisplay = a.formattedPace ? `${a.formattedPace} ${a.paceUnit || ""}`.trim() : "";
    return (
      <div className="min-h-screen bg-gray-50">
        <AppHeader />
        <div className="container mx-auto px-4 py-6 max-w-4xl">
          <Button asChild variant="ghost" size="sm" className="mb-4">
            <Link href="/dashboard">
              <ArrowLeft className="h-4 w-4 mr-1" /> Back
            </Link>
          </Button>
          <h1 className="text-2xl font-bold text-gray-900 mb-1" data-testid="locked-activity-title">{a.name}</h1>
          <p className="text-sm text-gray-500 mb-6">
            {a.startDate ? new Date(a.startDate).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : ""}
          </p>

          <Card className="mt-4">
            <CardContent className="space-y-4 pt-6">
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <div><dt className="text-gray-600">Distance</dt><dd className="font-semibold">{distanceDisplay || "Not available"}</dd></div>
                <div><dt className="text-gray-600">Time</dt><dd className="font-semibold">{a.formattedDuration || "Not available"}</dd></div>
                <div><dt className="text-gray-600">Pace</dt><dd className="font-semibold">{paceDisplay || "Not available"}</dd></div>
              </dl>
              <RunCoachingTip tip={a.coachingTip} />
              {viewMode === "story" ? (
                <Button variant="outline" className="min-h-11 h-auto whitespace-normal" onClick={() => handleViewModeChange("deep_dive")} data-testid="toggle-deep-dive">
                  Explore Deep Dive and Coach Insights with Premium
                </Button>
              ) : (
                <PremiumAnalysisUpsell activityId={Number(activityId)} userId={userData?.id} locked onBack={() => handleViewModeChange("story")} />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const hasLockedDeepDive = !canViewRunAnalysis;
  const pendingMemberRecap = isPremium && canViewRunAnalysis && canPrepareRecap && !coachRecapData?.recap && (
    <div className="mb-4 rounded-xl border bg-white px-4 py-3 text-sm text-gray-700" role="status">
      {hydrateMutation.isError ? "We couldn’t prepare your coaching recap." :
        "Coach Insights aren’t ready yet. You can explore the recorded data now."}
      <Button variant="link" className="min-h-11" disabled={hydrateMutation.isPending || coachRecapFetching || isHydrating}
        onClick={() => { if (hydrateMutation.isError) hydrateMutation.mutate(); else void recheckRecap(); }}>
        {hydrateMutation.isError ? "Try again" : "Check again"}
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader />
      
      {/* Sticky Header Section */}
      <div className={freeRunAnalysis ? "bg-white border-b md:sticky md:top-0 z-20 shadow-sm" : "bg-white border-b sticky top-0 z-20 shadow-sm"}>
        <div className="container mx-auto px-4 py-4 max-w-6xl">
          {/* Top Row: Back button + Title + Badges + Toggle */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-3">
            <div className="flex items-center gap-3 flex-wrap">
              <Button asChild variant="ghost" size="sm" className="px-2">
                <Link href="/dashboard" aria-label="Back to dashboard">
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
              <h1 className="text-2xl font-bold text-gray-900">{activity.name}</h1>
              {freeRunAnalysis && <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900" data-testid="free-run-analysis-badge">Free full run analysis</span>}
              {verdictData && (
                <TrainingConsistency
                  consistencyLabel={verdictData.consistencyLabel}
                  effortScore={verdictData.effortScore}
                  effortVsAverage={verdictData.comparison?.effortVsAvg || 0}
                  compact
                />
              )}
              {activity.prCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-amber-100 text-amber-800 rounded-full text-sm font-medium" data-testid="badge-pr-count">
                  <Trophy className="h-4 w-4" />
                  {activity.prCount} PR{activity.prCount > 1 ? 's' : ''}
                </span>
              )}
              {activity.workoutType !== null && activity.workoutType !== undefined && activity.workoutType !== 0 && activity.workoutType !== 10 && (
                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-sm font-medium ${
                  activity.workoutType === 1 || activity.workoutType === 11 ? 'bg-red-100 text-red-800' :
                  activity.workoutType === 2 || activity.workoutType === 12 ? 'bg-blue-100 text-blue-800' :
                  activity.workoutType === 3 || activity.workoutType === 13 ? 'bg-purple-100 text-purple-800' :
                  'bg-gray-100 text-gray-800'
                }`} data-testid="badge-workout-type">
                  {activity.workoutType === 1 || activity.workoutType === 11 ? <><Flag className="h-4 w-4" /> Race</> :
                   activity.workoutType === 2 || activity.workoutType === 12 ? <><Mountain className="h-4 w-4" /> Long Run</> :
                   activity.workoutType === 3 || activity.workoutType === 13 ? <><Zap className="h-4 w-4" /> Workout</> :
                   'Default'}
                </span>
              )}
              {activity.athleteCount > 1 && (
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium" data-testid="badge-group-run">
                  <Users className="h-4 w-4" />
                  Group ({activity.athleteCount})
                </span>
              )}
            </div>
            
            {/* View Mode Toggle */}
            <div className="flex bg-gray-100 rounded-xl p-1" data-testid="toggle-view-mode">
              <button
                onClick={() => handleViewModeChange('story')}
                className={`flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all duration-200 ${
                  viewMode === 'story'
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-lg scale-[1.02]'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200'
                }`}
                data-testid="toggle-story"
              >
                <BookOpen className="h-4 w-4" />
                The Story
              </button>
              <button
                onClick={() => handleViewModeChange('deep_dive')}
                className={`flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all duration-200 ${
                  viewMode === 'deep_dive'
                    ? 'bg-gradient-to-r from-blue-500 to-purple-600 text-white shadow-lg scale-[1.02]'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200'
                }`}
                data-testid="toggle-deep-dive"
              >
                <BarChart2 className="h-4 w-4" />
                The Deep Dive
              </button>
            </div>
          </div>
          
          {/* Middle Row: Date + Strava links */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3 text-sm">
            <span className="text-gray-600">
              {new Date(activity.startDate).toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}
            </span>
            <ViewOnStravaLink 
              activityId={activity.stravaActivityId || activity.id}
              className="text-sm"
            />
            <StravaPoweredBy variant="orange" size="sm" />
          </div>
          
          {/* Bottom Row: Key Stats - Always visible, no collapse */}
          <div className={`flex items-center gap-4 md:gap-6 py-2 border-t border-gray-100 ${freeRunAnalysis ? "flex-wrap" : "overflow-x-auto"}`} data-testid="header-stats">
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <MapPin className="h-4 w-4 text-blue-600" />
              <span className="text-base font-bold text-gray-900">{activity.formattedDistance}</span>
              <span className="text-xs text-gray-500">{activity.distanceUnit}</span>
            </div>
            <div className="w-px h-5 bg-gray-200" />
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <Clock className="h-4 w-4 text-green-600" />
              <span className="text-base font-bold text-gray-900">{activity.formattedDuration}</span>
              <span className="text-xs text-gray-500">Time</span>
            </div>
            <div className="w-px h-5 bg-gray-200" />
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <TrendingUp className="h-4 w-4 text-purple-600" />
              <span className="text-base font-bold text-gray-900">{activity.formattedPace}</span>
              <span className="text-xs text-gray-500">{activity.paceUnit}</span>
            </div>
            {activity.averageHeartrate && (
              <>
                <div className="w-px h-5 bg-gray-200" />
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Heart className="h-4 w-4 text-red-600" />
                  <span className="text-base font-bold text-gray-900">{Math.round(activity.averageHeartrate)}</span>
                  <span className="text-xs text-gray-500">bpm</span>
                </div>
              </>
            )}
            {activity.totalElevationGain > 0 && (
              <>
                <div className="w-px h-5 bg-gray-200" />
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Mountain className="h-4 w-4 text-orange-600" />
                  <span className="text-base font-bold text-gray-900">{Math.round(activity.totalElevationGain)}</span>
                  <span className="text-xs text-gray-500">m ↑</span>
                </div>
              </>
            )}
            {activity.calories > 0 && (
              <>
                <div className="w-px h-5 bg-gray-200" />
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Flame className="h-4 w-4 text-amber-600" />
                  <span className="text-base font-bold text-gray-900">{Math.round(activity.calories)}</span>
                  <span className="text-xs text-gray-500">cal</span>
                </div>
              </>
            )}
            {activity.averageCadence > 0 && (
              <>
                <div className="w-px h-5 bg-gray-200" />
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  <span className="text-base font-bold text-gray-900">{Math.round(activity.averageCadence)}</span>
                  <span className="text-xs text-gray-500">spm</span>
                </div>
              </>
            )}
            {activity.averageWatts > 0 && (
              <>
                <div className="w-px h-5 bg-gray-200" />
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Zap className="h-4 w-4 text-yellow-600" />
                  <span className="text-base font-bold text-gray-900">{Math.round(activity.averageWatts)}</span>
                  <span className="text-xs text-gray-500">W</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 max-w-6xl">

        {recap && <RunCoachingTip tip={activity.coachingTip} />}
        {/* One-time Premium Preview (free users, first-synced run only) */}
        {premiumPreview && viewMode === "story" && (
          <PremiumPreviewCard
            preview={premiumPreview}
            createdAt={premiumPreviewData?.createdAt}
            unitPreference={userData?.unitPreference}
            onOpenDeepDive={() => handleViewModeChange("deep_dive")}
          />
        )}

        {/* Story Mode: Simplified Layout */}
        {viewMode === 'story' && (
          <>
            {!recap && <RunCoachingTip tip={activity.coachingTip} />}
            {subscriptionReady && !canViewRunAnalysis && (
              <Button variant="outline" className="mb-4" onClick={() => handleViewModeChange("deep_dive")} data-testid="request-other-run-coach">
                Show Coach Insights for this run
              </Button>
            )}
            {/* 1. Unified Coach Card - Combines Verdict, Next 48 Hours, and Goal Alignment */}
            {(verdictData || verdictLoading) && !verdictError && (
              <div className="mb-6">
                <UnifiedCoachCard 
                  activityId={Number(activityId)}
                  verdictData={verdictData}
                  isLoading={verdictLoading && !verdictData}
                  onAskCoach={() => setIsChatOpen(true)}
                  mode="full"
                />
              </div>
            )}

            {pendingMemberRecap}
            {canViewRunAnalysis && coachRecapData?.recap && (
              <div className="mb-6" data-testid="coach-recap-section">
                <CoachRecapCard recap={coachRecapData.recap} />
              </div>
            )}
            {freeRunAnalysis && !coachRecapData?.recap && (
              <p className="mb-6 rounded-xl border bg-white p-4 text-sm text-gray-600" role="status">
                {coachRecapLoading || coachRecapFetching || isHydrating || hydrateMutation.isPending
                  ? "Preparing Coach Insights for this run."
                  : "Coach Insights are not ready yet. Check back shortly."}
              </p>
            )}
            
            {/* 2. Route Map - Always visible with better sizing and key moments */}
            <div className="mb-6">
              <Card className="overflow-hidden">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-lg font-bold">
                      <MapPin className="w-6 h-6 text-blue-600" />
                      Route
                    </CardTitle>
                    {keyMoments.length > 0 && (
                      <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                        {keyMoments.length} Key Moment{keyMoments.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="h-[450px] md:h-[500px]">
                    <RouteMap 
                      polyline={activity.polyline}
                      startLat={activity.startLatitude}
                      startLng={activity.startLongitude}
                      endLat={activity.endLatitude}
                      endLng={activity.endLongitude}
                      strokeWeight={5}
                      keyMoments={keyMoments}
                      fillContainer={true}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}

        {/* Deep Dive Mode: Scrollable Sections */}
        {viewMode === 'deep_dive' && (
          <div className="space-y-6">
            {hasLockedDeepDive && <PremiumAnalysisUpsell activityId={Number(activityId)} userId={userData?.id} onBack={() => handleViewModeChange("story")} />}
            {pendingMemberRecap}
            {isPremium && canViewRunAnalysis && coachRecapData?.recap && <CoachRecapCard recap={coachRecapData.recap} />}
            {freeRunAnalysis && isFree && userData?.id && (premiumPreview ?
              <FreeAnalysisResult key={activityId} preview={premiumPreview} userId={userData.id}
                recap={coachRecapData?.recap}
                loading={coachRecapLoading || coachRecapFetching || isHydrating || hydrateMutation.isPending} />
              : previewLoading ? <p role="status">Loading your analysis…</p>
              : <p role="status">We couldn’t load your coaching summary. <button className="min-h-11 underline" onClick={() => retryPreview()}>Try again</button></p>)}

            {/* Section 1: Performance Metrics - Drift, Pacing, Baseline */}
            {canViewRunAnalysis && efficiencyData ? (
              <Card className="overflow-hidden">
                <CardHeader className="pb-3 bg-gradient-to-r from-green-50 to-teal-50">
                  <CardTitle className="flex items-center gap-2 text-lg font-bold">
                    <TrendingUp className="w-5 h-5 text-green-600" />
                    Performance Metrics
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <div className="grid md:grid-cols-3 gap-4">
                    {/* Aerobic Decoupling / Drift */}
                    <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-4 border border-blue-100">
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
                          <Activity className="w-4 h-4 text-blue-600" />
                        </div>
                        <span className="font-semibold text-gray-900">Drift</span>
                      </div>
                      {efficiencyData.aerobicDecoupling !== null ? (
                        <>
                          <p className={`text-2xl font-bold ${
                            efficiencyData.decouplingLabel === 'excellent' ? 'text-emerald-600' :
                            efficiencyData.decouplingLabel === 'good' ? 'text-blue-600' :
                            efficiencyData.decouplingLabel === 'moderate' ? 'text-yellow-600' :
                            'text-red-600'
                          }`}>
                            {efficiencyData.aerobicDecoupling}%
                          </p>
                          <p className="text-sm text-gray-600 capitalize mt-1">{efficiencyData.decouplingLabel.replace('_', ' ')}</p>
                          {efficiencyData.firstHalfHr && efficiencyData.secondHalfHr && (
                            <p className="text-xs text-gray-500 mt-2">
                              HR: {efficiencyData.firstHalfHr} → {efficiencyData.secondHalfHr} bpm
                            </p>
                          )}
                          <p className="text-xs text-gray-400 mt-3 leading-relaxed">
                            Measures how much your heart rate rises relative to pace. Lower is better: under 5% means strong aerobic fitness.
                          </p>
                        </>
                      ) : (
                        <p className="text-sm text-gray-500">Insufficient data</p>
                      )}
                    </div>

                    {/* Pacing Stability */}
                    <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl p-4 border border-purple-100">
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center">
                          <Timer className="w-4 h-4 text-purple-600" />
                        </div>
                        <span className="font-semibold text-gray-900">Pacing</span>
                      </div>
                      <p className={`text-2xl font-bold ${
                        efficiencyData.pacingLabel === 'very_stable' ? 'text-emerald-600' :
                        efficiencyData.pacingLabel === 'stable' ? 'text-blue-600' :
                        efficiencyData.pacingLabel === 'variable' ? 'text-yellow-600' :
                        'text-red-600'
                      }`}>
                        {efficiencyData.pacingStability}%
                      </p>
                      <p className="text-sm text-gray-600 capitalize mt-1">{efficiencyData.pacingLabel.replace('_', ' ')}</p>
                      {efficiencyData.splitVariance > 0 && (
                        <p className="text-xs text-gray-500 mt-2">
                          Split CV: {efficiencyData.splitVariance}%
                        </p>
                      )}
                      <p className="text-xs text-gray-400 mt-3 leading-relaxed">
                        Shows how consistent your split times were. Higher scores mean even pacing: key for race efficiency.
                      </p>
                    </div>

                    {/* vs Baseline */}
                    <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-xl p-4 border border-amber-100">
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center">
                          <BarChart2 className="w-4 h-4 text-amber-600" />
                        </div>
                        <span className="font-semibold text-gray-900">vs Baseline</span>
                      </div>
                      {verdictData?.comparison ? (
                        <>
                          <p className={`text-2xl font-bold ${
                            verdictData.comparison.paceVsAvg >= 0 ? 'text-emerald-600' : 'text-red-600'
                          }`}>
                            {verdictData.comparison.paceVsAvg >= 0 ? '+' : ''}{verdictData.comparison.paceVsAvg}%
                          </p>
                          <p className="text-sm text-gray-600 mt-1">
                            {verdictData.comparison.paceVsAvg >= 0 ? 'Faster than avg' : 'Slower than avg'}
                          </p>
                          {verdictData.comparison.hrVsAvg !== undefined && (
                            <p className="text-xs text-gray-500 mt-2">
                              HR: {verdictData.comparison.hrVsAvg >= 0 ? '+' : ''}{verdictData.comparison.hrVsAvg}% vs avg
                            </p>
                          )}
                          <p className="text-xs text-gray-400 mt-3 leading-relaxed">
                            Compares this run to your 6-week rolling average pace and heart rate.
                          </p>
                        </>
                      ) : (
                        <p className="text-sm text-gray-500">Need more runs for baseline</p>
                      )}
                    </div>
                  </div>

                  {/* Data Quality indicator */}
                  {qualityData && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Data Quality</span>
                        <span className={`font-medium ${
                          qualityData.score >= 85 ? 'text-emerald-600' :
                          qualityData.score >= 70 ? 'text-blue-600' :
                          qualityData.score >= 50 ? 'text-amber-600' :
                          'text-red-600'
                        }`}>
                          {qualityData.score}/100
                        </span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : null}

            {/* Section 2: Run Timeline */}
            {canViewRunAnalysis && (
              <RunTimeline 
                streams={performanceData?.streams}
                unitPreference={activity.unitPreference}
                activityDistance={activity.distance}
                isHydrating={isHydrating}
              />
            )}

            {/* Section 3: Splits Analysis */}
            {canViewRunAnalysis && (
              <DetailedSplitsAnalysis
                loading={performanceLoading || isHydrating || hydrateMutation.isPending}
                streams={performanceData?.streams}
                laps={performanceData?.laps}
                unitPreference={userData?.unitPreference ?? activity.unitPreference}
              />
            )}

            {/* Section 4: Heart Rate, Cadence, Power - Side by Side Grid */}
            {canViewRunAnalysis && (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Heart Rate */}
              <Card className="overflow-hidden">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Heart className="w-5 h-5 text-red-600" />
                      <span className="text-base font-bold">Heart Rate</span>
                    </div>
                    {performanceData?.streams?.heartrate && (
                      <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">
                        Real Data
                      </span>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <HeartRateChart 
                    activity={activity}
                    streams={performanceData?.streams}
                  />
                </CardContent>
              </Card>

              {/* Cadence */}
              <Card className="overflow-hidden">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Activity className="w-5 h-5 text-purple-600" />
                      <span className="text-base font-bold">Cadence</span>
                    </div>
                    {performanceData?.streams?.cadence?.data && (
                      <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">
                        Real Data
                      </span>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CadenceChart activity={activity} streams={performanceData?.streams} />
                </CardContent>
              </Card>

              {/* Power */}
              <Card className="overflow-hidden md:col-span-2 lg:col-span-1">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Zap className="w-5 h-5 text-yellow-600" />
                      <span className="text-base font-bold">Power</span>
                    </div>
                    {performanceData?.streams?.watts?.data && (
                      <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">
                        Real Data
                      </span>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <PowerChart activity={activity} streams={performanceData?.streams} />
                </CardContent>
              </Card>
            </div>
            )}

            {/* Section 5: Activity Comparison (Premium only) */}
            {isPremium && (
              <Card className="overflow-hidden">
                <CardHeader className="pb-3 bg-gradient-to-r from-yellow-50 to-amber-50">
                  <CardTitle className="flex items-center gap-2 text-lg font-bold">
                    <Users className="w-5 h-5 text-amber-600" />
                    Activity Comparison
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <CompareDrawer
                    activityId={parseInt(activityId || '0')}
                    onClose={() => {}}
                    embedded={true}
                  />
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* AI Coach Chat Popup */}
      {isChatOpen && userData?.id && (
        <div 
          className="fixed top-0 right-0 h-full w-full sm:w-96 bg-white dark:bg-slate-900 shadow-2xl z-50 transition-transform duration-300 translate-x-0"
          aria-hidden={!isChatOpen}
        >
          <ChatPanel 
            userId={userData.id} 
            onClose={() => setIsChatOpen(false)}
            activityContext={activity ? {
              activityId: parseInt(activityId || '0'),
              activityName: activity.name
            } : undefined}
          />
        </div>
      )}

      {/* Chat overlay backdrop */}
      {isChatOpen && (
        <div 
          className="fixed inset-0 bg-black/30 z-40"
          onClick={() => setIsChatOpen(false)}
        />
      )}
    </div>
  );
}


// Heart Rate Chart Component
function HeartRateChart({ activity, streams }: { activity: any, streams?: any }) {
  const avgHR = activity.averageHeartrate;
  const hr = streams?.heartrate?.data;
  const times = streams?.time?.data;
  const peak = Array.isArray(hr) ? hr.reduce((high: number, v: number) =>
    Number.isFinite(v) ? Math.max(high, v) : high, 0) : 0;
  const maxHR = Number.isFinite(activity.maxHeartrate) && activity.maxHeartrate > 0 ? activity.maxHeartrate : peak;
  const zones = ["<60%", "60–70%", "70–80%", "80–90%", "90%+"].map((range, i) => ({
    zone: "Zone " + (i + 1), range, color: ["#22c55e","#3b82f6","#f59e0b","#ef4444","#7c3aed"][i],
  }));
  const seconds = [0, 0, 0, 0, 0];
  if (maxHR && Array.isArray(hr) && Array.isArray(times) && times.length === hr.length) {
    for (let i = 1; i < times.length; i++) {
      if (!Number.isFinite(times[i]) || !Number.isFinite(times[i-1]) || times[i] < times[i-1]) {
        seconds.fill(0);
        break;
      }
      if (!Number.isFinite(hr[i]) || hr[i] <= 0) continue;
      const fraction = hr[i] / maxHR;
      seconds[fraction >= .9 ? 4 : fraction >= .8 ? 3 : fraction >= .7 ? 2 : fraction >= .6 ? 1 : 0] += times[i] - times[i-1];
    }
  }
  const normalizedDisplay = normalizeZoneDurations(seconds, activity.movingTime);
  if (!normalizedDisplay.some(zone => zone.seconds > 0)) {
    return <div className="space-y-2 text-sm" data-testid="hr-summary-only">
      {avgHR > 0 && <p>Average HR: <strong>{Math.round(avgHR)} bpm</strong></p>}
      {maxHR > 0 && <p>Max HR: <strong>{Math.round(maxHR)} bpm</strong></p>}
      <p className="text-gray-600">Not enough recorded heart rate samples to show time in zones.</p>
    </div>;
  }
  const timeInZones = zones.map((zone, index) => ({
    ...zone,
    timeMinutes: normalizedDisplay[index].minutes,
    percentage: normalizedDisplay[index].percentage,
  }));

  // Create chart data with proper structure
  const chartData = timeInZones.map(zone => ({
    zone: zone.zone,
    time: zone.timeMinutes,
    color: zone.color
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <span className="font-medium">Average HR:</span>
          <span className="ml-2 text-red-600 font-bold">{avgHR > 0 ? Math.round(avgHR) + " bpm" : "Not recorded"}</span>
        </div>
        <div>
          <span className="font-medium">Max HR:</span>
          <span className="ml-2 text-red-600 font-bold">{Math.round(maxHR)} bpm</span>
        </div>
      </div>
      <p className="text-xs text-gray-600">Based on recorded samples as a percentage of this run’s peak heart rate, not your personal training zones.</p>

      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="zone" />
            <YAxis label={{ value: 'Minutes', angle: -90, position: 'insideLeft' }} />
            <Tooltip formatter={(value: any) => [`${value} min`, 'Time in Zone']} />
            <Bar dataKey="time" fill="#ef4444" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="space-y-2">
        {timeInZones.map((zone, index) => (
          <div key={index} className="flex items-center justify-between text-xs">
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded" style={{ backgroundColor: zone.color }}></div>
              <span>{zone.zone} ({zone.range})</span>
            </div>
            <span className="font-medium">{zone.timeMinutes}min ({zone.percentage}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Cadence Chart Component - Uses real streams data only
function CadenceChart({ activity, streams }: { activity: any, streams?: any }) {
  // Ingested cadence is already steps-per-minute (doubled at the API level);
  // normalize defensively so any stray single-leg value is corrected without
  // double-converting values that are already spm.
  const avgCadence = normalizeCadenceToSpm(activity.averageCadence);
  const maxCadence = activity.maxCadence
    ? normalizeCadenceToSpm(activity.maxCadence)
    : avgCadence * 1.1;
  
  // Build chart data from real streams
  const cadenceData: { time: string; cadence: number }[] = [];
  
  if (streams?.cadence?.data && streams?.time?.data) {
    const cadenceStream = streams.cadence.data;
    const timeStream = streams.time.data;
    const totalTime = activity.movingTime || timeStream[timeStream.length - 1];
    
    // Sample every ~5% of the activity for a cleaner chart
    const sampleInterval = Math.max(1, Math.floor(cadenceStream.length / 20));
    
    for (let i = 0; i < cadenceStream.length; i += sampleInterval) {
      const timeSeconds = timeStream[i] || 0;
      const timeMinutes = Math.round(timeSeconds / 60);
      
      cadenceData.push({
        time: `${timeMinutes}min`,
        cadence: Math.round(normalizeCadenceToSpm(cadenceStream[i])), // Already spm at API level
      });
    }
  }

  if (cadenceData.length === 0) {
    return <p className="text-gray-500 text-sm">No cadence data available</p>;
  }

  return (
    <div className="space-y-4">
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={cadenceData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="time" />
          <YAxis domain={['dataMin - 5', 'dataMax + 5']} />
          <Tooltip />
          <Line type="monotone" dataKey="cadence" stroke="#8b5cf6" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
      
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <span className="font-medium">Average:</span>
          <span className="ml-2 text-purple-600 font-bold">{Math.round(avgCadence)} spm</span>
        </div>
        <div>
          <span className="font-medium">Max:</span>
          <span className="ml-2 text-purple-600 font-bold">{Math.round(maxCadence)} spm</span>
        </div>
      </div>
      
      <div className="p-3 bg-purple-50 rounded-lg">
        <p className="text-xs text-purple-800">
          Cadence is individual and changes with pace and terrain. Use this chart to watch for a sustained late-run drop compared with your own similar runs.
        </p>
      </div>
    </div>
  );
}

// Power Chart Component - Uses real streams data only
function PowerChart({ activity, streams }: { activity: any, streams?: any }) {
  const avgWatts = activity.averageWatts || 0;
  const maxWatts = activity.maxWatts || avgWatts * 1.4;
  
  // Require real power data
  if (!streams?.watts?.data || !streams?.time?.data) {
    return <p className="text-gray-500 text-sm">No power data available</p>;
  }
  
  // Generate power zones based on FTP estimation
  const estimatedFTP = avgWatts * 0.85;
  
  let powerZones = [
    { zone: 'Zone 1', range: '<55% FTP', min: 0, max: estimatedFTP * 0.55, time: 0, color: '#22c55e' },
    { zone: 'Zone 2', range: '55-75% FTP', min: estimatedFTP * 0.55, max: estimatedFTP * 0.75, time: 0, color: '#3b82f6' },
    { zone: 'Zone 3', range: '75-90% FTP', min: estimatedFTP * 0.75, max: estimatedFTP * 0.90, time: 0, color: '#f59e0b' },
    { zone: 'Zone 4', range: '90-105% FTP', min: estimatedFTP * 0.90, max: estimatedFTP * 1.05, time: 0, color: '#ef4444' },
    { zone: 'Zone 5', range: '>105% FTP', min: estimatedFTP * 1.05, max: maxWatts, time: 0, color: '#7c3aed' }
  ];

  const powerData = streams.watts.data;
  const timeData = streams.time.data;
  const totalTime = activity.movingTime || timeData[timeData.length - 1];
  
  // Calculate actual time in each zone
  const zoneTimes = [0, 0, 0, 0, 0];
  let previousTime = 0;
  
  powerData.forEach((watts: number, index: number) => {
    if (watts > 0) {
      const currentTime = timeData[index] || 0;
      const timeDiff = index === 0 ? 0 : currentTime - previousTime;
      
      // Determine which zone this power falls into
      if (watts >= powerZones[4].min) zoneTimes[4] += timeDiff;
      else if (watts >= powerZones[3].min) zoneTimes[3] += timeDiff;
      else if (watts >= powerZones[2].min) zoneTimes[2] += timeDiff;
      else if (watts >= powerZones[1].min) zoneTimes[1] += timeDiff;
      else zoneTimes[0] += timeDiff;
      
      previousTime = currentTime;
    }
  });
  
  // Normalize measured seconds into bounded durations/percentages so no zone
  // can exceed the activity duration and percentages never total more than 100.
  const normalized = normalizeZoneDurations(zoneTimes, totalTime);
  powerZones = powerZones.map((zone, index) => ({
    ...zone,
    time: normalized[index].fraction,
  }));

  const timeInZones = powerZones.map((zone, index) => ({
    ...zone,
    timeMinutes: normalized[index].minutes,
    percentage: normalized[index].percentage,
  }));

  // Create chart data with proper structure
  const chartData = timeInZones.map(zone => ({
    zone: zone.zone,
    time: zone.timeMinutes,
    color: zone.color
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <span className="font-medium">Average:</span>
          <span className="ml-2 text-yellow-600 font-bold">{Math.round(avgWatts)}W</span>
        </div>
        <div>
          <span className="font-medium">Max:</span>
          <span className="ml-2 text-yellow-600 font-bold">{Math.round(maxWatts)}W</span>
        </div>
      </div>

      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="zone" />
            <YAxis label={{ value: 'Minutes', angle: -90, position: 'insideLeft' }} />
            <Tooltip formatter={(value: any) => [`${value} min`, 'Time in Zone']} />
            <Bar dataKey="time" fill="#eab308" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="space-y-2">
        {timeInZones.map((zone, index) => (
          <div key={index} className="flex items-center justify-between text-xs">
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded" style={{ backgroundColor: zone.color }}></div>
              <span>{zone.zone} ({zone.range})</span>
            </div>
            <span className="font-medium">{zone.timeMinutes}min ({zone.percentage}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
}
