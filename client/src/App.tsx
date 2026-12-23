import { sanitizeReturnTo as safeLoginTarget } from "@shared/upgradeIntent";

function protectedPath() {
  const {pathname,search}=window.location;
  return /^\/activity\/\d+$/.test(pathname) && /^\?recap=[a-f0-9-]{36}$/.test(search)
    ? pathname+search : pathname;
}
import {comparisonPaths,guidePaths} from "@shared/runnerGuides";
import { paceGuides } from "@shared/acquisition";
import { lazy, Suspense, useEffect } from "react";
import { Switch, Route, Redirect, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import PWAInstallPrompt from "@/components/PWAInstallPrompt";
import { ExternalLinkPolicy } from "@/components/ExternalLinkPolicy";
import { ToolJourneyTracker } from "@/components/ToolJourneyTracker";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { MigrationNotice } from '@/components/MigrationNotice';
import { PublicYearInReviewAnnouncement } from '@/components/PublicYearInReviewAnnouncement';
import { yearInReviewLandingPath, yearInReviewPagePath } from '@shared/yearInReview';

// Code-split every route into its own chunk so visiting any single page
// no longer downloads/parses code for every other page. Huge LCP win on
// mobile (initial bundle drops from ~2.7MB monolith to a small shell + the
// per-route chunk).
const MaintenancePage = lazy(() => import("@/pages/maintenance"));
const Dashboard = lazy(() => import("@/pages/dashboard"));
const YearInReviewPage = lazy(() => import("@/pages/year-in-review"));
const YearReviewLandingPage = lazy(() => import("@/pages/year-review-landing"));
const SettingsPage = lazy(() => import("@/pages/settings"));
const RecoveryPage = lazy(() => import('@/pages/recovery'));
const MigrationChecks = lazy(() => import("@/pages/migration-checks"));
const ActivityPage = lazy(() => import("@/pages/activity"));
const ActivitiesPage = lazy(() => import("@/pages/activities"));
const CoachInsightsPage = lazy(() => import("@/pages/coach-insights"));
const PaceGuide=lazy(()=>import("@/pages/pace-guides"));
const PeriodRecap=lazy(()=>import("@/pages/training-recap"));
const PacePage=lazy(()=>import("@/pages/running-pace-calculator"));
const SampleAnalysis=lazy(()=>import("@/pages/sample-run-analysis"));
const LandingPage = lazy(() => import("@/pages/landing"));
const AuthPage = lazy(() => import("@/pages/auth"));
const ForgotPasswordPage = lazy(() => import("@/pages/forgot-password"));
const ResetPasswordPage = lazy(() => import("@/pages/reset-password"));
const MagicLinkPage = lazy(() => import("@/pages/magic-link"));
const CheckoutCompletePage = lazy(() => import("@/pages/checkout-complete"));
const PrivacyPage = lazy(() => import("@/pages/privacy"));
const IosAppPage = lazy(() => import("@/pages/ios-app"));
const IntegrationsPage = lazy(() => import("@/pages/integrations"));
const GarminLandingPage = lazy(() => import("@/pages/integrations").then(m => ({default:m.GarminLandingPage})));
const GarminRecoveryPage = lazy(() => import("@/pages/garmin-guides").then(m => ({default:m.GarminRecoveryPage})));
const GarminSetupPage = lazy(() => import("@/pages/garmin-guides").then(m => ({default:m.GarminSetupPage})));
const StravaLandingPage = lazy(() => import("@/pages/integrations").then(m => ({default:m.StravaLandingPage})));
const IosAppPrivacyPage = lazy(() => import("@/pages/ios-app-privacy"));
const ContactPage = lazy(() => import("@/pages/contact"));
const FAQPage = lazy(() => import("@/pages/faq"));
const RunnerScorePage = lazy(() => import("@/pages/runner-score"));
const AdminPage = lazy(() => import("@/pages/admin"));
const AdminPerformanceLogsPage = lazy(() => import("@/pages/admin-performance-logs"));
const AdminShoesPage = lazy(() => import("@/pages/admin-shoes"));
const QueueDashboard = lazy(() => import("@/pages/admin/queue-dashboard"));
const AboutPage = lazy(() => import("@/pages/about"));
const TermsPage = lazy(() => import("@/pages/terms"));
const FeaturesPage = lazy(() => import("@/pages/features"));
const PricingPage = lazy(() => import("@/pages/pricing"));
const BillingPage = lazy(() => import("@/pages/billing"));
const ToolsPage = lazy(() => import("@/pages/tools"));
const AerobicDecouplingCalculator = lazy(() => import("@/pages/tools/aerobic-decoupling-calculator"));
const TrainingSplitAnalyzer = lazy(() => import("@/pages/tools/training-split-analyzer"));
const MarathonFuelingPlanner = lazy(() => import("@/pages/tools/marathon-fueling"));
const RacePredictor = lazy(() => import("@/pages/tools/race-predictor"));
const CadenceAnalyzer = lazy(() => import("@/pages/tools/cadence-analyzer"));
const TrainingPaceCalculator = lazy(() => import("@/pages/tools/training-pace-calculator"));
const RaceSplitCalculator = lazy(() => import("@/pages/tools/race-split-calculator"));
const RunningHeatmap = lazy(() => import("@/pages/tools/heatmap"));
const ShoeDatabase = lazy(() => import("@/pages/tools/shoes"));
const ShoeDetail = lazy(() => import("@/pages/tools/shoe-detail"));
const ShoeCompare = lazy(() => import("@/pages/tools/shoe-compare"));
const ShoeComparisonList = lazy(() => import("@/pages/tools/shoe-comparison-list"));
const ShoeComparisonDetail = lazy(() => import("@/pages/tools/shoe-comparison-detail"));
const ShoeFinder = lazy(() => import("@/pages/tools/shoe-finder"));
const RotationPlanner = lazy(() => import("@/pages/tools/rotation-planner"));
const ChatHistory = lazy(() => import("@/pages/chat-history"));
const BlogIndex = lazy(() => import("@/pages/blog/index"));
const AIRunningCoachGuide = lazy(() => import("@/pages/blog/ai-running-coach-complete-guide-2026"));
const BestStravaTools = lazy(() => import("@/pages/blog/best-strava-analytics-tools-2026"));
const ImproveRunningPace = lazy(() => import("@/pages/blog/how-to-improve-running-pace"));
const HowToPickTrainingPlan = lazy(() => import("@/pages/blog/how-to-pick-a-training-plan"));
const AICoachLanding = lazy(() => import("@/pages/ai-running-coach"));
const AICoachingGuidePage = lazy(() => import("@/pages/ai-coaching-guide"));
const ChromeExtensionLanding = lazy(() => import("@/pages/chrome-extension"));
const AIAgentCoachLanding = lazy(() => import("@/pages/ai-agent-coach"));
const ProactiveRunningCoachLanding = lazy(() => import("@/pages/proactive-running-coach"));
const AIAgentCoachBlogPost = lazy(() => import("@/pages/blog/ai-agent-coach-proactive-coaching"));
const EditorialArticlePage = lazy(() => import("@/pages/blog/editorial-article"));
const DevelopersPage = lazy(() => import("@/pages/developers"));
const ApiDocsPage = lazy(() => import("@/pages/developers/api-docs"));
const McpServerLandingPage = lazy(() => import("@/pages/mcp-server"));
const McpDocsPage = lazy(() => import("@/pages/developers/mcp-docs"));
const YearRecapPage = lazy(() => import("@/pages/year-recap"));
const TrainingPlansPage = lazy(() => import("@/pages/training-plans"));
const TrainingPlanDetailPage = lazy(() => import("@/pages/training-plan-detail"));
const CoachOnboardingPage = lazy(() => import("@/pages/coach-onboarding"));
const CoachSettingsPage = lazy(() => import("@/pages/coach-settings"));
const NotFound = lazy(() => import("@/pages/not-found"));
const GarminRunPage=lazy(()=>import('@/pages/garmin-run'));
const GarminSendPage=lazy(()=>import('@/pages/garmin-send'));

// Pick up Strava OAuth JWT from short-lived cookie (_sta) set by the server callback.
// Runs synchronously at module load so useAuth sees the token on first render.
(function () {
  const match = document.cookie.match(/(?:^|;\s*)_sta=([^;]+)/);
  if (match) {
    const token = decodeURIComponent(match[1]);
    localStorage.setItem("auth_token", token);
    document.cookie = "_sta=; Max-Age=0; path=/; SameSite=Lax";
    // Forward the freshly-minted Strava OAuth token to the Chrome extension.
    // Dynamic import keeps the bridge out of the critical bootstrap path.
    import("@/lib/extensionBridge")
      .then(({ notifyExtensionAuth }) => notifyExtensionAuth(token, {}))
      .catch(() => {});
  }

  // Auto-sync an already-stored auth token to the Chrome extension on every
  // page load. Lets a user who's already signed in (and just installed the
  // extension) get the token forwarded without having to log out and back in.
  // Safe no-op when the extension or VITE_EXTENSION_ID isn't present.
  const existing = localStorage.getItem("auth_token");
  if (existing) {
    import("@/lib/extensionBridge")
      .then(({ notifyExtensionAuth }) => notifyExtensionAuth(existing, {}))
      .catch(() => {});
  }
})();

// Minimal, neutral fallback shown while a route chunk is loading. Kept
// background-only (no spinner text) so it doesn't become the LCP element
// or cause layout shift.
function RouteFallback() {
  return <div className="min-h-screen bg-light-grey" aria-hidden="true" />;
}

function ProtectedRoute({ component: Component, signInRedirect }: { component: React.ComponentType; signInRedirect?: string; requiresSubscription?: boolean }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-strava-orange mx-auto mb-4"></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    window.location.replace("/auth?redirect=" + encodeURIComponent(safeLoginTarget(signInRedirect) ?? safeLoginTarget(protectedPath()) ?? "/dashboard"));
    return null;
  }

  return <Component />;
}

function YearInReviewRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <RouteFallback />;
  return isAuthenticated ? <YearInReviewPage /> : <Redirect to={yearInReviewLandingPath} replace />;
}

function PremiumProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { hasActiveSubscription, isLoading: subLoading } = useSubscription();

  if (isLoading || subLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-strava-orange mx-auto mb-4"></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    window.location.replace("/auth?redirect=" + encodeURIComponent(safeLoginTarget(protectedPath()) ?? "/dashboard"));
    return null;
  }

  // Premium-only routes redirect free users to pricing.
  if (!hasActiveSubscription) {
    window.location.href = "/pricing";
    return null;
  }

  return <Component />;
}

function Router() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Switch>
        <Route path="/" component={LandingPage} />
        {paceGuides.map(g=><Route path={g.path} key={g.path} component={PaceGuide}/>)}
        {[...comparisonPaths,...guidePaths].map(path=><Route path={path} key={path} component={BestStravaTools}/>)}
        <Route path="/training-recap" component={PeriodRecap}/>
        <Route path="/running-pace-calculator" component={PacePage}/>
        <Route path="/sample-run-analysis" component={SampleAnalysis}/>
        <Route path="/auth" component={AuthPage} />
        <Route path="/runs/phone/:id"><ProtectedRoute component={()=> <GarminRunPage phone/>}/></Route>
        <Route path="/runs/garmin/:id"><ProtectedRoute component={GarminRunPage}/></Route>
        <Route path="/garmin-send"><ProtectedRoute component={GarminSendPage}/></Route>
        <Route path="/forgot-password" component={ForgotPasswordPage} />
        <Route path="/reset-password" component={ResetPasswordPage} />
        <Route path="/auth/magic-link" component={MagicLinkPage} />
        <Route path="/checkout/complete" component={CheckoutCompletePage} />
        <Route path="/about" component={AboutPage} />
        <Route path="/terms" component={TermsPage} />
        <Route path="/features" component={FeaturesPage} />
        <Route path="/chrome-extension" component={ChromeExtensionLanding} />
        <Route path="/pricing" component={PricingPage} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route path="/ios-app/privacy" component={IosAppPrivacyPage} />
        <Route path="/ios-app" component={IosAppPage} />
        <Route path="/integrations" component={IntegrationsPage} />
        <Route path="/garmin" component={GarminLandingPage} />
        <Route path="/garmin/recovery" component={GarminRecoveryPage} />
        <Route path="/garmin/setup" component={GarminSetupPage} />
        <Route path="/strava" component={StravaLandingPage} />
        <Route path="/contact" component={ContactPage} />
        <Route path="/faq" component={FAQPage} />
        <Route path="/runner-score/:userId" component={RunnerScorePage} />
        <Route path="/tools" component={ToolsPage} />
        <Route path="/tools/aerobic-decoupling-calculator" component={AerobicDecouplingCalculator} />
        <Route path="/tools/training-split-analyzer" component={TrainingSplitAnalyzer} />
        <Route path="/tools/marathon-fueling" component={MarathonFuelingPlanner} />
        <Route path="/tools/race-predictor" component={RacePredictor} />
        <Route path="/tools/cadence-analyzer" component={CadenceAnalyzer} />
        <Route path="/tools/training-pace-calculator" component={TrainingPaceCalculator} />
        <Route path="/tools/race-split-calculator" component={RaceSplitCalculator} />
        <Route path="/tools/shoes" component={ShoeDatabase} />
        <Route path="/tools/shoes/compare" component={ShoeComparisonList} />
        <Route path="/tools/shoes/compare/:slug" component={ShoeComparisonDetail} />
        <Route path="/tools/shoe-compare" component={ShoeCompare} />
        <Route path="/tools/shoes/:slug" component={ShoeDetail} />
        <Route path="/tools/shoe-finder" component={ShoeFinder} />
        <Route path="/tools/rotation-planner" component={RotationPlanner} />
        
        {/* Blog Routes */}
        <Route path="/blog" component={BlogIndex} />
        <Route path="/blog/ai-running-coach-complete-guide-2026" component={AIRunningCoachGuide} />
        <Route path="/blog/best-strava-analytics-tools-2026" component={BestStravaTools} />
        <Route path="/blog/how-to-improve-running-pace" component={ImproveRunningPace} />
        <Route path="/blog/how-to-pick-a-training-plan" component={HowToPickTrainingPlan} />
        <Route path="/blog/ai-agent-coach-proactive-coaching" component={AIAgentCoachBlogPost} />
        <Route path="/blog/:slug" component={EditorialArticlePage} />
        <Route path="/ai-running-coach" component={AICoachLanding} />
        <Route path="/ai-running-coaching-guide" component={AICoachingGuidePage} />
        <Route path="/ai-agent-coach" component={AIAgentCoachLanding} />
        <Route path="/proactive-running-coach" component={ProactiveRunningCoachLanding} />
        {/* Preserve the originally published landing-page destination. */}
        <Route path="/coach-settings">
          {() => { window.location.replace("/coach/settings"); return null; }}
        </Route>
        
        {/* Developer Routes */}
        <Route path="/developers" component={DevelopersPage} />
        <Route path="/developers/api" component={ApiDocsPage} />
        <Route path="/developers/mcp" component={McpDocsPage} />
        <Route path="/mcp-server" component={McpServerLandingPage} />
        
        {/* Tool Routes */}
        <Route path="/tools/heatmap" component={RunningHeatmap} />
        
        {/* Protected Routes - Premium features require subscription */}
        <Route path="/chat-history">
          <PremiumProtectedRoute component={ChatHistory} />
        </Route>
        <Route path="/dashboard">
          <ProtectedRoute component={Dashboard} />
        </Route>
        <Route path={yearInReviewLandingPath} component={YearReviewLandingPage} />
        <Route path={yearInReviewPagePath} component={YearInReviewRoute} />
        <Route path="/recovery"><ProtectedRoute component={RecoveryPage}/></Route>
        <Route path="/migration-checks"><ProtectedRoute component={MigrationChecks} /></Route>
        <Route path="/coach-insights">
          <ProtectedRoute component={CoachInsightsPage} />
        </Route>
        {/* Redirects for old routes */}
        <Route path="/ml-insights">
          {() => { window.location.href = "/coach-insights"; return null; }}
        </Route>
        <Route path="/performance">
          {() => { window.location.href = "/coach-insights"; return null; }}
        </Route>
        <Route path="/settings">
          <ProtectedRoute component={SettingsPage} />
        </Route>
        <Route path="/billing">
          <ProtectedRoute component={BillingPage} />
        </Route>
        {/* History pages are free-accessible; the server caps free users to
            their last 20 runs and renders an upgrade CTA inline. */}
        <Route path="/activities">
          <ProtectedRoute component={ActivitiesPage} />
        </Route>
        <Route path="/activity/:id">
          <ProtectedRoute component={ActivityPage} />
        </Route>
        <Route path="/admin">
          <ProtectedRoute component={AdminPage} />
        </Route>
        <Route path="/admin/performance-logs">
          <ProtectedRoute component={AdminPerformanceLogsPage} />
        </Route>
        <Route path="/admin/shoes">
          <ProtectedRoute component={AdminShoesPage} />
        </Route>
        <Route path="/admin/queue">
          <ProtectedRoute component={QueueDashboard} />
        </Route>
        <Route path="/year-recap">
          <PremiumProtectedRoute component={YearRecapPage} />
        </Route>
        <Route path="/training-plans">
          <ProtectedRoute component={TrainingPlansPage} />
        </Route>
        <Route path="/training-plans/:planId">
          <PremiumProtectedRoute component={TrainingPlanDetailPage} />
        </Route>
        <Route path="/coach/onboarding">
          <PremiumProtectedRoute component={CoachOnboardingPage} />
        </Route>
        <Route path="/coach/settings">
          <ProtectedRoute component={CoachSettingsPage} />
        </Route>
        {/* Legacy /audit-report → dashboard. The audit funnel was retired
            with the free-tier pivot; new users land on /dashboard with the
            20-run cap and an inline Premium upgrade nudge. */}
        <Route path="/audit-report">
          {() => { window.location.href = "/dashboard"; return null; }}
        </Route>
        
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function RouteScrollManager() {
  const [location] = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location]);

  return null;
}

function App() {
  // Check for maintenance mode via environment variable
  const isMaintenanceMode = import.meta.env.VITE_MAINTENANCE_MODE === 'true';

  if (isMaintenanceMode) {
    return (
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={<RouteFallback />}>
          <MaintenancePage />
        </Suspense>
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ExternalLinkPolicy />
        <RouteScrollManager />
        <ToolJourneyTracker />
        <MigrationNotice />
        <Toaster />
        <PublicYearInReviewAnnouncement />
        <Router />
        <PWAInstallPrompt />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
