import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import AppHeader from "@/components/AppHeader";
import QuickStats from "@/components/dashboard/QuickStats";
import PerformanceChart from "@/components/dashboard/PerformanceChart";
import ActivityHeatmap from "@/components/dashboard/ActivityHeatmap";
import AIInsights from "@/components/dashboard/AIInsights";
import TrainingRecommendations from "@/components/dashboard/TrainingRecommendations";
import RunnerScoreRadar from "@/components/dashboard/RunnerScoreRadar";
import PremiumPreviewTeaser from "@/components/dashboard/PremiumPreviewTeaser";
import { DAY_ONE_COACH_SOURCE, DAY_ONE_COACH_TOOL } from "@shared/dayOneCoach";
import TodayRunDecision from "@/components/dashboard/TodayRunDecision";
import ThisWeekPlan from "@/components/dashboard/ThisWeekPlan";
import MemberDashboard, { MemberCoachNote } from "@/components/dashboard/MemberDashboard";
import { SyncProgress } from "@/components/SyncProgress";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { StravaConnectButton } from "@/components/StravaConnect";
import {GarminDashboardConnection} from '@/components/GarminConnect';
import {GarminOnboarding} from '@/components/GarminOnboarding';
import {RecentFeedRuns,RunFeedNotice} from '@/components/RunningFeed';
import type {FeedRun} from '@shared/runningFeed';
import type {runningOverview} from '../../../server/garmin/runningFeed';
import { FloatingAICoach } from "@/components/FloatingAICoach";
import RecentConversations from "@/components/RecentConversations";
import { CheckCircle2 } from "lucide-react";
import EmailCaptureModal from "@/components/EmailCaptureModal";
import { VerifiedEmailForm } from "@/components/VerifiedEmailForm";
import { useStarterVisibility } from "@/hooks/useStarterVisibility";
import { Link } from "wouter";
import { useFeatureAccess, useSubscription } from "@/hooks/useSubscription";
import { buildUpgradeUrl } from "@shared/upgradeIntent";
import { useStravaConnect } from "@/hooks/useStravaConnect";
import { StarterActions } from "@/components/dashboard/StarterActions";
import { STARTER_SOURCE } from "@shared/starterJourney";
import { trackStarterAction } from "@/lib/starterJourney";
import { publicCoachSource } from "@shared/publicCoach";

function getLocalCalendarDateKey(date: Date = new Date()) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function getLocalIsoDateKey(date: Date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function VerifyAfterInsight({ userId }: { userId: number }) {
  const visible = useStarterVisibility(userId, "email_prompt_visible");
  return <section className="mx-auto max-w-lg rounded-xl border bg-white p-5" data-testid="verify-after-insight">
    <div ref={visible} className="mb-4">
      <h2 className="text-xl font-bold">Verify your email to continue</h2>
      <p className="mt-1 text-sm text-gray-600">Return here for your free dashboard and run analysis. No card needed.</p>
    </div>
    <VerifiedEmailForm />
  </section>;
}

export default function Dashboard() {
  const { user, isLoading: authLoading } = useAuth();
  const { canAccessAICoachChat, canAccessAdvancedInsights } = useFeatureAccess();
  const { isFree, isPremium, status, trialEndsAt, isLoading: subscriptionLoading, error: subscriptionError } = useSubscription();
  const stravaConnect = useStravaConnect();
  const [chartTimeRange, setChartTimeRange] = useState<string>("30days");
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [fromDayOne, setFromDayOne] = useState(false);
  const [fromStarter, setFromStarter] = useState(false);
  const [publicEntry, setPublicEntry] = useState<ReturnType<typeof publicCoachSource>>();
  const [dashboardCalendarDate, setDashboardCalendarDate] = useState(getLocalCalendarDateKey);
  const [selectedConversationId, setSelectedConversationId] = useState<number | undefined>();
  const [syncProgress, setSyncProgress] = useState<{
    current: number;
    total: number;
    activityName: string;
    status: 'syncing' | 'insights' | 'complete' | 'error';
    errorMessage?: string;
  } | null>(null);
  const { toast } = useToast();
  const [location] = useLocation();

  // Check for openChat query parameter
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const chatId = params.get('openChat');
    if (chatId) {
      setFromDayOne(chatId === "new" && params.get("source") === DAY_ONE_COACH_SOURCE);
      setPublicEntry(chatId === "new" ? publicCoachSource(params.get("source")) : undefined);
      if (chatId === 'new' || chatId === 'true') {
        setSelectedConversationId(undefined);
      } else {
        setSelectedConversationId(parseInt(chatId));
      }
      setIsChatOpen(true);
      // Clean up URL
      window.history.replaceState({}, '', '/dashboard');
    }
  }, []);

  // Send heartbeat to track user activity and record activation
  useEffect(() => {
    if (user?.id) {
      // Send heartbeat for lastSeen tracking
      apiRequest(`/api/users/${user.id}/heartbeat`, "POST")
        .then((result) => {
          const params = new URLSearchParams(window.location.search);
          if (result?.reactivated || params.get("account") === "reactivate") {
            toast({
              title: "Account reactivated",
              description: "New Strava activities will be processed again.",
            });
            params.delete("account");
            const query = params.toString();
            window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
          }
        })
        .catch(() => {});

      // Record activation when user views dashboard (one-time event)
      const activationKey = `activation_recorded_${user.id}`;
      if (!localStorage.getItem(activationKey)) {
        apiRequest(`/api/users/${user.id}/activation`, "POST", { activationType: 'dashboard_view' })
          .then(() => localStorage.setItem(activationKey, 'true'))
          .catch(() => {});
      }
    }
  }, [user?.id, toast]);

  // Sync status is shown in context. Avoid covering the first insight with a welcome toast.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("welcome") === "1") {
      url.searchParams.delete("welcome");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }, []);

  // NOTE: All hooks must be declared before any conditional return. Early
  // returns for authLoading / !user live just above the render section below:
  // putting them here (before the hooks that follow) changes the hook count
  // between renders and crashes React the moment auth or data state shifts.

  // Dashboard data query with polling when insights are generating or new user is waiting for first sync
  const { data: dashboardData, isLoading, error } = useQuery<any>({
    queryKey: [`/api/dashboard/${user?.id}`, dashboardCalendarDate],
    enabled: !!user?.id,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      // New user: Strava connected but sync not yet finished: poll every 3s until activities land
      if (data?.user?.stravaConnected && !data?.user?.lastSyncAt) return 3000;
      // Also poll when sync is actively running
      if (data?.insightsStatus === 'syncing') return 3000;
      // Poll every 5s while AI insights are generating
      if (data?.insightsStatus === 'generating') return 5000;
      return false;
    },
  });

  // Roll the query key at local midnight so an open dashboard cannot keep
  // yesterday's week/month totals under today's labels.
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now);
    nextMidnight.setHours(24, 0, 1, 0);
    const timeout = window.setTimeout(
      () => setDashboardCalendarDate(getLocalCalendarDateKey()),
      Math.max(1000, nextMidnight.getTime() - now.getTime()),
    );
    return () => window.clearTimeout(timeout);
  }, [dashboardCalendarDate]);

  // When activities first land (0 → N), every other query on the page was
  // fetched while the account was still empty and, with the app-wide
  // staleTime of Infinity: will never refetch on its own. Invalidate the
  // whole cache (except the dashboard query that just delivered the fresh
  // data) so all sub-components repopulate immediately.
  const activitiesCount = dashboardData?.activities?.length ?? 0;
  const prevActivitiesCount = useRef<number>(0);
  useEffect(() => {
    if (prevActivitiesCount.current === 0 && activitiesCount > 0) {
      queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] !== `/api/dashboard/${user?.id}`,
      });
    }
    prevActivitiesCount.current = activitiesCount;
  }, [activitiesCount, user?.id]);

  // Recovery status query
  const { data: recoveryData } = useQuery<{
    daysSinceLastRun: number;
    freshnessScore: number;
    riskLevel: string;
    riskReduced: boolean;
    originalRiskLevel: string;
    readyToRun: boolean;
    recommendedNextStep: string;
    statusMessage: string;
    recoveryMessage: string;
  }>({
    queryKey: [`/api/performance/recovery/${user?.id}`],
    enabled: !!user?.id && canAccessAdvancedInsights,
    staleTime: 30000,
  });

  // Chart data query with time range
  const runningFeed=useQuery<ReturnType<typeof runningOverview>&{recent:FeedRun[];garminConnected:boolean;stravaConnected:boolean;unitPreference:string}>({
    queryKey: ['/api/runs/overview', chartTimeRange, user?.id],
    queryFn: () => apiRequest(`/api/runs/overview?range=${chartTimeRange}`, "GET"),
    refetchInterval:30_000,
    staleTime:0,
    enabled: !!user?.id,
  });

  const handleTimeRangeChange = (range: string) => {
    setChartTimeRange(range);
  };

  const updateTodayAvailability = async (availability: "available" | "limited" | "unavailable") => {
    if (!user?.id) return;
    try {
      await apiRequest(`/api/users/${user.id}/coach-preferences`, "PATCH", {
        coachDailyAvailability: availability,
        coachTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
      await queryClient.invalidateQueries({ queryKey: [`/api/dashboard/${user.id}`] });
      toast({ title: "Coach updated", description: availability === "unavailable" ? "Today will be treated as a no-run day." : availability === "limited" ? "Today's recommendation will stay short." : "Today's plan can use your normal availability." });
    } catch (error: any) {
      toast({ title: "Could not update availability", description: error?.message || "Please try again.", variant: "destructive" });
    }
  };



  useEffect(() => {
    // Handle URL parameters for Strava connection feedback
    if (!user?.id) return;
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('connected') === 'true') {
      toast({
        title: "Strava Connected!",
        description: urlParams.get('sync') === 'upgrade_required'
          ? "Your connection is restored. Your one-time Free sync has already been used; an eligible trial or Premium subscription is needed to sync new runs."
          : urlParams.get('sync') === 'queued'
          ? "Your connection is restored and an activity sync has been queued. Runs will appear as it finishes."
          : "Your connection is restored, but automatic sync could not be confirmed. Please contact support if your runs do not appear.",
      });
      // Clear URL parameters and refresh data
      window.history.replaceState({}, document.title, window.location.pathname);
      queryClient.invalidateQueries({ queryKey: [`/api/dashboard/${user.id}`] });
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      queryClient.invalidateQueries({ queryKey: [`/api/activities/heatmap?range=3m`] });
      queryClient.invalidateQueries({ queryKey: [`/api/activities/heatmap?range=6m`] });
    } else if (urlParams.get('error')) {
      toast({
        title: "Connection Failed",
        description: urlParams.get('error') === 'strava_already_connected'
          ? "This Strava athlete is linked to a different RunAnalytics account. Sign in to that account or contact support."
          : urlParams.get('error') === 'strava_read_permission'
          ? "Activity-read permission was not granted. Reconnect and allow activity access to sync runs."
          : urlParams.get('error') === 'strava_state_invalid'
          ? "This connection request expired or could not be verified. Press Connect with Strava to start again."
          : urlParams.get('error') === 'strava_denied'
          ? "Strava authorization was cancelled. Your saved running data is unchanged."
          : "Failed to connect to Strava. Please try again.",
        variant: "destructive",
      });
      // Clear URL parameters
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [user?.id]);

  const handleSyncActivities = async () => {
    if (!user) return;

    // Reset progress state
    setSyncProgress({
      current: 0,
      total: 0,
      activityName: 'Starting sync...',
      status: 'syncing'
    });

    try {
      // First, get a short-lived SSE nonce (cryptographic random, NOT a JWT)
      const nonceResponse = await apiRequest(`/api/strava/sync/${user.id}/start-stream`, "POST", { maxActivities: 200 });
      const nonce = nonceResponse.sseNonce;

      // Use EventSource with secure nonce (cannot be used for other API calls)
      const eventSource = new EventSource(
        `/api/strava/sync/${user.id}/stream?nonce=${encodeURIComponent(nonce)}`
      );

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'complete') {
            // No new activities - show quick success message and close immediately
            if (data.syncedCount === 0) {
              eventSource.close();
              setSyncProgress({
                current: 0,
                total: 0,
                activityName: 'Already up to date!',
                status: 'complete'
              });
              // Refresh dashboard and heatmap to update last sync time
              queryClient.invalidateQueries({ queryKey: [`/api/dashboard/${user.id}`] });
              queryClient.invalidateQueries({ queryKey: [`/api/activities/heatmap?range=3m`] });
              queryClient.invalidateQueries({ queryKey: [`/api/activities/heatmap?range=6m`] });
              setTimeout(() => {
                setSyncProgress(null);
              }, 2000);
            } else {
              // New activities synced - keep connection open for insights
              setSyncProgress({
                current: data.syncedCount,
                total: data.totalActivities,
                activityName: `Synced ${data.syncedCount} new activities`,
                status: 'complete'
              });
            }
          } else if (data.type === 'insights') {
            setSyncProgress(prev => prev ? { ...prev, status: 'insights' } : null);
          } else if (data.type === 'insights_complete') {
            eventSource.close();
            // Refresh data, heatmap, and close progress
            queryClient.invalidateQueries({ queryKey: [`/api/dashboard/${user.id}`] });
            queryClient.invalidateQueries({ queryKey: [`/api/activities/heatmap?range=3m`] });
            queryClient.invalidateQueries({ queryKey: [`/api/activities/heatmap?range=6m`] });
            setTimeout(() => {
              setSyncProgress(null);
              window.location.reload();
            }, 1500);
          } else if (data.type === 'error') {
            eventSource.close();
            setSyncProgress({
              current: 0,
              total: 0,
              activityName: '',
              status: 'error',
              errorMessage: data.message
            });
          } else {
            // Progress update
            setSyncProgress({
              current: data.current,
              total: data.total,
              activityName: data.activityName,
              status: 'syncing'
            });
          }
        } catch (parseError) {
          console.error('Error parsing SSE data:', parseError);
        }
      };

      eventSource.onerror = (error) => {
        console.error('EventSource error:', error);
        eventSource.close();
        setSyncProgress({
          current: 0,
          total: 0,
          activityName: '',
          status: 'error',
          errorMessage: 'Connection to server lost'
        });
      };
    } catch (error: any) {
      console.error('Sync error:', error);
      const code = error?.data?.code || error?.code;
      if (code === 'TRIAL_REQUIRED' || /TRIAL_REQUIRED/i.test(error?.message || '')) {
        setSyncProgress(null);
        toast({
          title: "Upgrade to keep syncing",
          description: "Free accounts get one Strava sync. Start a free Premium trial to keep importing new activities.",
          variant: "destructive",
          action: (
            <Link href={buildUpgradeUrl({
              source: "dashboard_sync_limit",
              capability: "unlimited_sync",
              benefitKey: "unlimited_sync",
              returnTo: "/dashboard",
            })}>
              <Button size="sm" className="bg-orange-600 hover:bg-orange-700 text-white">
                Start trial
              </Button>
            </Link>
          ),
        });
        return;
      }
      setSyncProgress({
        current: 0,
        total: 0,
        activityName: '',
        status: 'error',
        errorMessage: error.message || 'Failed to sync activities'
      });
    }
  };



  // A slow chart feed must not hold up the first Strava insight or verification.
  const waitingForFeed = runningFeed.isPending && !(isFree && dashboardData?.user?.stravaConnected);
  const dashboardReady = !!dashboardData && !waitingForFeed && !isLoading && !subscriptionLoading && !error;
  useEffect(() => {
    if (!dashboardReady || !user?.id) return;
    const record = () => {
      if (document.visibilityState !== "visible") return;
      if (!isFree || fromDayOne) return trackStarterAction(user.id, "dashboard_return");
      trackStarterAction(user.id, "dashboard_started", {
        device: window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop",
      });
      // The combined feed may finish later. Never delay the impression or guess a connection.
      if (runningFeed.data) {
        const { stravaConnected, garminConnected } = runningFeed.data;
        trackStarterAction(user.id, "dashboard_context", {
          provider: stravaConnected ? (garminConnected ? "both" : "strava") : garminConnected ? "garmin" : "none",
        });
      }
    };
    record();
    document.addEventListener("visibilitychange", record);
    return () => document.removeEventListener("visibilitychange", record);
  }, [dashboardReady, user?.id, isFree, fromDayOne, runningFeed.data]);

  // Early returns: safe here because every hook above has already run.
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-strava-orange mx-auto mb-4"></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (isLoading || subscriptionLoading || (waitingForFeed && !error)) {
    return (
      <div className="min-h-screen bg-light-grey">
        <AppHeader />
        <main className="max-w-7xl mx-auto px-4 py-6 sm:px-6 sm:py-8" aria-busy="true" aria-label="Loading dashboard">
          <div className="animate-pulse">
            <div className="mb-6 space-y-2">
              <div className="h-8 max-w-xs rounded bg-gray-300"></div>
              <div className="h-4 max-w-md rounded bg-gray-200"></div>
            </div>
            <div className="mb-6 h-32 rounded-xl border border-blue-100 bg-white"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="bg-white rounded-xl p-6 shadow-sm">
                  <div className="h-4 bg-gray-300 rounded w-3/4 mb-2"></div>
                  <div className="h-8 bg-gray-300 rounded w-1/2 mb-2"></div>
                  <div className="h-3 bg-gray-300 rounded w-1/3"></div>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (error || subscriptionError || !dashboardData?.user) {
    console.error('Dashboard error:', error);
    return (
      <div className="min-h-screen bg-light-grey flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-charcoal mb-4">Error loading dashboard</h1>
          <p className="text-gray-600 mb-4">We couldn’t load your runs. Please try again.</p>
          <Button onClick={() => window.location.reload()}>Refresh</Button>
        </div>
      </div>
    );
  }

  const showEmailCaptureModal =
    !!dashboardData?.user?.stravaConnected && !dashboardData?.user?.email && !user.email;
  const freeDashboard = isFree && !subscriptionLoading && !fromDayOne;
  const freeStrava = freeDashboard && dashboardData.user.stravaConnected;
  const member = isPremium && !fromDayOne;
  const watchOnly = runningFeed.data?.garminConnected && !dashboardData.user.stravaConnected;
  // On mixed accounts keep the normal Strava verification flow. When activity
  // access is off, email setup can still proceed without requesting more data.
  const appHandoff = typeof window!=='undefined' && new URLSearchParams(window.location.search).get('setup')==='garmin-email';
  const openMemberCoach = () => {
    setFromStarter(false);
    setSelectedConversationId(undefined);
    setIsChatOpen(true);
  };
  const today = dashboardData.user?.stravaConnected && (
    <TodayRunDecision
      recoveryData={recoveryData}
      isStravaConnected={!!dashboardData?.user?.stravaConnected}
      recentRuns={dashboardData?.activities?.length || 0}
      latestRunAt={dashboardData?.activities?.[0]?.startDate}
      availability={dashboardData?.user?.coachDailyAvailabilityDate === getLocalIsoDateKey() ? dashboardData?.user?.coachDailyAvailability : null}
      onAvailabilityChange={canAccessAICoachChat ? updateTodayAvailability : undefined}
      availabilityOnly={member && status !== "trialing"}
    />
  );
  const connections = (
        <section aria-label="Your running connections" className="mb-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="mb-3 font-semibold text-charcoal">Strava</h3>
          {!dashboardData?.user?.stravaConnected ? (
            <StravaConnectButton
              onClick={stravaConnect.connect}
              loading={stravaConnect.isConnecting}
              variant="orange"
              size="default"
            />
          ) : isFree ? (
            <div className="flex items-start gap-2 text-sm text-gray-600" data-testid="status-strava-connected">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
              <div>
                <p className="font-medium text-charcoal">Strava connected</p>
                <p>Your free preview uses your initial activity window.</p>
                <Link href="/settings" className="underline underline-offset-2">Manage connection</Link>
                {dashboardData?.user?.lastSyncAt && (
                  <p className="mt-0.5 text-xs text-gray-500">Last update: {new Date(dashboardData.user.lastSyncAt).toLocaleString()}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col w-full">
              <Button
                onClick={handleSyncActivities}
                disabled={syncProgress !== null}
                variant="outline"
                data-testid="button-sync-activities"
                className="w-fit"
              >
                {syncProgress !== null ? "Syncing..." : "Sync Activities"}
              </Button>
              {dashboardData?.user?.lastSyncAt && !syncProgress && (
                <span className="text-xs text-gray-500 mt-1" data-testid="text-last-sync">
                  Last sync: {new Date(dashboardData.user.lastSyncAt).toLocaleString()}
                </span>
              )}
            </div>
          )}
          </div>
          <GarminDashboardConnection/>
        </section>
  );

  // Members can use the coach while waiting for the first Strava import.
  const showSyncingScreen =
    !fromDayOne &&
    !showEmailCaptureModal &&
    !!dashboardData?.user?.stravaConnected &&
    !dashboardData?.user?.lastSyncAt &&
    (dashboardData?.activities?.length ?? 0) === 0 && !runningFeed.data?.recent.length && !runningFeed.data?.garminConnected;


  return (
    <div className="min-h-screen bg-light-grey">
      <AppHeader />

      <EmailCaptureModal open={showEmailCaptureModal && !subscriptionLoading && !freeStrava} />

      <main className={`max-w-7xl mx-auto px-4 sm:px-6 sm:py-8 ${member ? "py-3" : "py-6"}`}>
        {appHandoff && !watchOnly && !showEmailCaptureModal && (
          <section className="mb-5 rounded-xl border bg-white p-5" aria-label="Use your account in the app">
            {dashboardData.user.email || user.email
              ? <p role="status">This account already has an email. Return to the app and sign in with that same address.</p>
              : <><h2 className="mb-3 text-xl font-bold">Verify your email to sign in on iPhone or iPad</h2><VerifiedEmailForm /></>}
          </section>
        )}
        {member ? <MemberDashboard
          userId={user.id} trial={status === "trialing"} trialEndsAt={trialEndsAt}
          runs={runningFeed.data?.recent ?? []} weekly={runningFeed.data?.stats}
          units={runningFeed.data?.unitPreference ?? dashboardData.user.unitPreference}
          strava={!!dashboardData.user.stravaConnected} today={getLocalIsoDateKey()}
          availability={dashboardData.user.coachDailyAvailabilityDate === getLocalIsoDateKey() ? dashboardData.user.coachDailyAvailability : undefined}
          recovery={recoveryData} ask={openMemberCoach} syncing={showSyncingScreen} feedFailed={runningFeed.isError}
        /> : <>
        <div className={freeStrava ? "sr-only" : "mb-6"}>
          <h1 className="text-2xl font-bold text-charcoal sm:text-3xl">{freeStrava ? "Your running insights" : "Your running today"}</h1>
          {!freeDashboard && <p className="mt-1 text-sm text-gray-500">{!dashboardData.user.stravaConnected ? "Your run summaries, totals and recent progress." : "One next step, your latest evidence, and this week’s progress."}</p>}
        </div>
        {!freeDashboard && (
        <a href="/year-in-review" className="mb-5 flex min-h-11 items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-orange-950">
          <span>Year in Review <span className="ml-2 font-normal">Your distance, milestones and biggest month</span></span>
          <span aria-hidden>→</span>
        </a>
        )}
        {isFree && showSyncingScreen && <p className="mb-4 rounded-lg border bg-white p-3 text-sm text-gray-600" role="status">We’re importing your first Strava runs. You can explore the free tools while we sync.</p>}

        {!runningFeed.data?.garminConnected&&!dashboardData?.user?.stravaConnected&&!runningFeed.data?.recent.length && (
          <div className="mb-6">
            <p className="rounded-xl border bg-white p-5 text-sm text-gray-600">Connect Garmin or Strava below to bring your runs into RunAnalytics. Strava is optional.</p>
          </div>
        )}

        {/* Show the runner's own first insight as soon as Strava data lands. */}
        {fromDayOne ? (
          <section className="mb-6 rounded-xl border border-teal-200 bg-white p-4" data-testid="day-one-dashboard">
            <h2 className="font-semibold text-charcoal">Make your next three runs count</h2>
            <p className="mt-1 text-sm text-gray-700">Ask your running coach for a starting point, or estimate a race time using a recent effort.</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" onClick={() => { setSelectedConversationId(undefined); setIsChatOpen(true); }}>Open your running coach</Button>
              <a href={DAY_ONE_COACH_TOOL} className="text-sm font-semibold text-teal-800 underline">Try the race predictor</a>
            </div>
          </section>
        ) : <>
          {dashboardData?.user?.stravaConnected && <PremiumPreviewTeaser userId={user.id}
            verification={freeStrava && showEmailCaptureModal ? <VerifyAfterInsight userId={user.id} /> : null} />}
          {!dashboardData?.user?.stravaConnected&&<GarminOnboarding/>}
        </>}

        </>}
        {member && <div className="mb-5 grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
          {runningFeed.data?.recent.length ? <RecentFeedRuns runs={runningFeed.data.recent} units={runningFeed.data.unitPreference}/> : connections}
          <div className="space-y-4">
            {dashboardData.user.stravaConnected && <MemberCoachNote run={runningFeed.data?.recent[0]} userId={user.id} ask={openMemberCoach}/>}
            {status === "trialing" ? <ThisWeekPlan userId={user.id} /> : today}
            {!dashboardData.user.coachOnboardingCompleted && <Link className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-teal-800 underline" href="/coach/onboarding">Personalize your coach (optional)</Link>}
          </div>
        </div>}
        {member && !dashboardData.user.stravaConnected && <GarminOnboarding/>}
        {!(freeStrava && showEmailCaptureModal) && <>
        {freeDashboard && <StarterActions
          hasStrava={!!dashboardData?.user?.stravaConnected}
          watchOnly={watchOnly}
          runs={runningFeed.data?.recent ?? []}
          units={runningFeed.data?.unitPreference}
          onOpenCoach={() => { setFromStarter(true); setSelectedConversationId(undefined); setIsChatOpen(true); }}
        />}
        {freeStrava || (member && status === "trialing" && today) ? (
          <details className="mb-4">
            <summary className="w-fit cursor-pointer py-3 text-sm font-semibold text-teal-800">Today’s run decision</summary>
            {today}
          </details>
        ) : !member && today && <div className="mb-6">{today}</div>}
        {!member && !freeStrava && (watchOnly ?
          <details className="mb-5 rounded-xl border bg-white px-4">
            <summary className="cursor-pointer py-3 text-sm font-semibold text-teal-800">Manage running connections</summary>
            {connections}
          </details> : connections)}
        {member && !!runningFeed.data?.recent.length && <details className="mb-5 rounded-xl border bg-white px-4">
          <summary className="cursor-pointer py-3 text-sm font-semibold text-teal-800">Sync &amp; manage running connections</summary>
          {connections}
          <RunFeedNotice/>
        </details>}

        {/* Sync Progress Indicator */}
        {syncProgress && (
          <div className="mb-8">
            <SyncProgress
              current={syncProgress.current}
              total={syncProgress.total}
              activityName={syncProgress.activityName}
              status={syncProgress.status}
              errorMessage={syncProgress.errorMessage}
            />
          </div>
        )}

        <div className="mb-6">
          {!member && (!freeStrava || runningFeed.data?.garminConnected) && <RunFeedNotice/>}
          {runningFeed.isPending ? <p role="status">Loading your running totals…</p>
            : runningFeed.data ? <QuickStats stats={runningFeed.data.stats}/>
            : <p role="alert">Your combined running feed could not load. <Button variant="link" onClick={()=>runningFeed.refetch()}>Try again</Button></p>}
          {!member && runningFeed.data&&<RecentFeedRuns runs={runningFeed.data.recent} units={runningFeed.data.unitPreference}/>}
        </div>

        {freeStrava && <details className="mb-6 rounded-xl border bg-white px-4">
          <summary className="cursor-pointer py-3 text-sm font-semibold text-gray-700">Strava connected · Manage running connections</summary>
          {connections}
        </details>}
        {!member && dashboardData?.user?.stravaConnected && <ThisWeekPlan hideEmpty={isFree} />}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <PerformanceChart
            data={runningFeed.data?.chartData || []}
            unitPreference={dashboardData?.user?.unitPreference}
            onTimeRangeChange={handleTimeRangeChange}
            currentTimeRange={chartTimeRange}
          />
          {dashboardData?.user?.stravaConnected&&<div><p className="mb-2 text-xs text-gray-500">Runner Score uses Strava analysis. Garmin summary data is excluded.</p><RunnerScoreRadar /></div>}
        </div>

        {!isFree && dashboardData?.user?.stravaConnected && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2">
            <AIInsights insights={dashboardData?.insights || {}} userId={user.id} insightsStatus={dashboardData?.insightsStatus} />
            <TrainingRecommendations recommendations={dashboardData?.insights?.recommendations || []} userId={user.id} insightsStatus={dashboardData?.insightsStatus} />
          </div>
        )}

        <section className="mt-8 space-y-8" aria-label="Activity analytics">
          <ActivityHeatmap />
          {user && (
            <RecentConversations
              onOpenConversation={(id) => {
                setSelectedConversationId(id);
                setIsChatOpen(true);
              }}
            />
          )}
        </section>
        </>}
      </main>

      {user && !(freeStrava && showEmailCaptureModal) && (
        <div className={member && !isChatOpen ? "hidden sm:contents" : "contents"}>
        <FloatingAICoach
          userId={user.id}
          isOpen={isChatOpen}
          onOpenChange={(open) => { setIsChatOpen(open); if (!open) { setFromStarter(false); setPublicEntry(undefined); } }}
          initialConversationId={selectedConversationId}
          pageContext={{
            pageName: "Dashboard",
            ...(fromDayOne ? { entrySource: DAY_ONE_COACH_SOURCE } : fromStarter ? { entrySource: STARTER_SOURCE } : publicEntry ? { entrySource: publicEntry } : {}),
            pageDescription: "Main dashboard showing running performance overview, charts, and quick stats",
            relevantData: {
              totalDistance: dashboardData?.stats?.totalDistance,
              avgPace: dashboardData?.stats?.avgPace,
              runningTimeMinutes: dashboardData?.stats?.runningTimeMinutes,
              recovery: dashboardData?.stats?.recovery,
              recentActivities: dashboardData?.activities?.length || 0
            }
          }}
        />
        </div>
      )}
    </div>
  );
}
