import { useState, useRef } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, Brain, BarChart, Target, Shield, Zap, TrendingUp, Trophy, Users, TrendingDown, Calculator, ArrowRight, MessageCircle, Activity, Map, Footprints, RotateCcw, Gift, Sparkles, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Bot, Star, Send, CloudSun, ExternalLink, Video } from "lucide-react";
import { SiStrava } from "react-icons/si";
import { VERSION } from "@shared/version";
import { strideReplay, strideReplayLink } from "@shared/strideReplay";
import { APP_STORE_CTA, APP_STORE_URL } from "@shared/iosAppContent";
import Footer from "@/components/Footer";
import PublicHeader from "@/components/PublicHeader";
import RunningSources from "@/components/RunningSources";
import { SEO } from "@/components/SEO";
import { useQuery } from "@tanstack/react-query";
import { trackFunnelEvent } from "@/lib/analytics";
import { useWebIntroOfferWindow } from "@/hooks/useWebIntroOfferWindow";
import { WEB_INTRO_DEADLINE_LABEL } from "@shared/webIntroDeadline";

// Public evidence should be readable immediately, without hundreds of
// count-up renders on a throttled mobile CPU.
function PublicStatistic({ end, suffix = '', className = '' }: { end: number; suffix?: string; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{end.toLocaleString('en-US')}{suffix}</span>;
}

export default function LandingPage() {
  const launchWindow = useWebIntroOfferWindow();
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const toolsCarouselRef = useRef<HTMLDivElement>(null);
  
  const { data: stats, isLoading: statsLoading } = useQuery<{
    totalInsights: number;
    totalActivities: number;
    totalDistance: number;
    totalUsers: number;
  }>({
    queryKey: ['/api/platform-stats'],
    staleTime: 60000,
  });
  const { data: webIntroOffer } = useQuery<{ active: boolean }>({
    queryKey: ['/api/stripe/web-intro-offer', 'monthly'],
    enabled: launchWindow,
    queryFn: async () => {
      const response = await fetch('/api/stripe/web-intro-offer?billingPeriod=monthly');
      return response.ok ? response.json() : { active: false };
    },
    staleTime: 60_000,
  });
  const hasMonthlyOffer = launchWindow && webIntroOffer?.active;

  const scrollTools = (direction: 'left' | 'right') => {
    if (toolsCarouselRef.current) {
      const scrollAmount = 350;
      toolsCarouselRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const StatSkeleton = () => (
    <div className="h-8 min-w-[60px] bg-gray-200 rounded animate-pulse" />
  );
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "name": "RunAnalytics",
        "applicationCategory": "HealthApplication",
        "operatingSystem": "Web",
        "offers": {
          "@type": "Offer",
          "price": "7.99",
          "priceCurrency": "USD",
          "description": "7-day free trial for eligible subscribers, then $7.99/month or $79.99/year. Cancel anytime."
        },
        "description": "Connect Garmin for private run summaries and optional recovery trends, or Strava for running analytics and eligible AI voice, chat and WhatsApp coaching."
      },
      {
        "@type": "Organization",
        "name": "RunAnalytics",
        "url": "https://aitracker.run",
        "logo": "https://aitracker.run/logo.png",
        "description": "AI-powered running analytics and coaching platform",
        "sameAs": [
          "https://twitter.com/runanalytics",
          "https://facebook.com/runanalytics"
        ]
      }
    ]
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-orange-50">
      <SEO
        title="RunAnalytics - AI Running Coach & Performance Analytics"
        description="Track GPS runs on iPhone, sync Garmin or Strava, and get optional coaching. RunAnalytics is available on the web, iPhone and iPad."
        keywords="AI running coach, Garmin Connect sync, Strava analytics, WhatsApp running coach, running analytics, runner score, voice coach"
        structuredData={structuredData}
      />
      
      <PublicHeader />
      <main>

      {/* Hero Section */}
      <section className="py-12 sm:py-16 md:py-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="flex justify-center mb-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-orange-100 text-orange-700 border border-orange-200">
              <Star className="h-3 w-3 fill-orange-500 text-orange-500" />
              Now on iPhone &amp; iPad
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-charcoal mb-4 sm:mb-6 leading-tight">
            Your AI running coach,
            <span className="text-orange-700"> wherever you run.</span>
          </h1>
          
          <p className="text-base sm:text-lg md:text-xl text-gray-600 max-w-2xl mx-auto px-4 mb-3">
            No watch? Record your next run for free on iPhone.
          </p>
          <p className="text-base sm:text-lg md:text-xl text-gray-600 mb-6 sm:mb-8 max-w-2xl mx-auto px-4">
            Run Analytics is live on iPhone and iPad. Review your running week on a bigger screen. Garmin and Strava connections are optional.
          </p>
          <div className="mb-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-3 px-4">
            <a href={APP_STORE_URL} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800" data-testid="home-app-store-download">
              {APP_STORE_CTA} <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <Link href="/ios-app" className="text-sm font-semibold text-orange-800 underline-offset-4 hover:underline">Explore the app</Link>
          </div>
            <Link href={hasMonthlyOffer ? "/pricing#web-offer" : "/pricing"} className="mx-4 mb-7 block min-h-[164px] sm:min-h-[128px] rounded-2xl border border-orange-200 bg-orange-50 px-5 py-4 text-left shadow-sm transition hover:border-orange-400 hover:shadow-md" data-testid="home-web-intro-offer">
              <span className="block text-sm font-bold text-orange-800">{hasMonthlyOffer ? `December web exclusive · Ends ${WEB_INTRO_DEADLINE_LABEL}` : 'Try your personal running coach'}</span>
              <span className="mt-1 block text-base font-semibold text-gray-900">{hasMonthlyOffer ? '$3.99 for your first paid month, then $7.99/month.' : '7 days free for eligible subscribers, then $7.99 per month or $79.99 per year.'}</span>
              <span className="mt-1 block text-xs text-gray-600">{hasMonthlyOffer ? 'For first-time monthly web subscribers. Sign in to check eligibility. ' : ''}Card required; cancel anytime. See full terms →</span>
            </Link>

          {/* Social Proof with Real Stats */}
          <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-100 p-4 sm:p-6 mb-6 sm:mb-8 mx-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              <div className="text-center min-h-[72px]">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Users className="h-5 w-5 text-orange-700" />
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-charcoal flex items-center justify-center h-8 min-w-[60px]">
                  {statsLoading ? <StatSkeleton /> : (
                    <><PublicStatistic end={stats?.totalUsers || 0} className="text-orange-700" /></>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-gray-600 font-medium">Registered accounts</div>
              </div>
              <div className="text-center min-h-[72px]">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Brain className="h-5 w-5 text-blue-600" />
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-charcoal flex items-center justify-center h-8 min-w-[60px]">
                  {statsLoading ? <StatSkeleton /> : (
                    <><PublicStatistic end={stats?.totalInsights || 0} className="text-blue-600" /></>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-gray-600 font-medium">Key Insights</div>
              </div>
              <div className="text-center min-h-[72px]">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Activity className="h-5 w-5 text-green-700" />
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-charcoal flex items-center justify-center h-8 min-w-[60px]">
                  {statsLoading ? <StatSkeleton /> : (
                    <><PublicStatistic end={stats?.totalActivities || 0} className="text-green-700" />+</>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-gray-600 font-medium">Activities Tracked</div>
              </div>
              <div className="text-center min-h-[72px]">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <TrendingUp className="h-5 w-5 text-cyan-700" />
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-charcoal flex items-center justify-center h-8 min-w-[60px]">
                  {statsLoading ? <StatSkeleton /> : (
                    <><PublicStatistic end={Math.round((stats?.totalDistance || 0) / 1609.34)} className="text-cyan-700" />+</>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-gray-600 font-medium">Miles Analyzed</div>
              </div>
            </div>
          </div>

          {/* Returning users and source-specific setup use the same account. */}
          <div className="flex flex-col items-center gap-3 mb-6 sm:mb-8 px-4">
            <p className="text-sm text-gray-600">
              Already have an account?{" "}
              <Link href="/auth">
                <span
                  className="text-orange-700 font-medium hover:underline cursor-pointer"
                  data-testid="hero-link-signin"
                >
                  Sign in
                </span>
              </Link>
            </p>
          </div>

          {/* Trust Indicators */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6 text-xs sm:text-sm text-gray-600 px-4">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-700" />
              <span>7-day free trial</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-700" />
              <a href="#running-sources" className="hover:text-orange-700 hover:underline">Garmin + Strava · see supported features</a>
            </div>
          </div>
        </div>
      </section>

      {/* AI Running Coach Showcase */}
      <RunningSources />
      <section className="py-12 sm:py-16 md:py-20 px-4 sm:px-6 bg-gradient-to-br from-blue-50 via-white to-orange-50">
        <div className="max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-8 sm:gap-12 items-center">
            <div className="px-4 order-2 lg:order-1">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gradient-to-r from-strava-orange to-red-500 rounded-xl flex items-center justify-center">
                  <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                </div>
                <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-charcoal">Your 24/7 Running Strategist</h2>
              </div>
              <p className="text-lg sm:text-xl md:text-2xl font-semibold text-charcoal mb-3">
                Apps give you charts. We give you answers.
              </p>
              <p className="text-base sm:text-lg text-gray-600 mb-6">
                Stop staring at graphs wondering if you're improving. Just ask. From "Am I overtraining?" to "What's my marathon pace?", get instant advice based on your actual history.
              </p>
              <div className="space-y-4 mb-6">
                <div className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-green-700 flex-shrink-0 mt-0.5" />
                  <span className="text-sm sm:text-base text-gray-700"><strong>Turn complex data into plain English.</strong></span>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-green-700 flex-shrink-0 mt-0.5" />
                  <div className="text-sm sm:text-base text-gray-700">
                    <strong>Personal training context.</strong> Your available synced Strava runs and saved goals give the conversation a starting point.
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-green-700 flex-shrink-0 mt-0.5" />
                  <div className="text-sm sm:text-base text-gray-700">
                    <strong>Instant Race-Readiness Checks.</strong> Ask "Am I ready?" and get an honest prediction based on your recent long runs.
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-green-700 flex-shrink-0 mt-0.5" />
                  <div className="text-sm sm:text-base text-gray-700">
                    <strong>Spot Injury Risks Early.</strong> Identify volume spikes and fatigue trends before they sideline you.
                  </div>
                </div>
              </div>
              <Link href="/auth">
                <Button
                  className="w-full sm:w-auto bg-gradient-to-r from-strava-orange via-orange-500 to-red-500 text-white hover:from-orange-600 hover:via-orange-500 hover:to-red-600 h-12 px-8 text-base font-semibold shadow-lg hover:shadow-xl hover:scale-[1.02] transition-all duration-200"
                  data-testid="aicoach-cta-getstarted"
                >
                  <MessageCircle className="h-5 w-5 mr-2" />
                  Ask My Coach a Question
                </Button>
              </Link>
            </div>
            
            <div className="px-4 order-1 lg:order-2">
              <div className="bg-white rounded-2xl shadow-2xl p-6 border border-gray-200">
                {/* Chat Interface Mockup */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-3 border-b border-gray-200">
                    <div className="w-8 h-8 bg-gradient-to-r from-strava-orange to-red-500 rounded-full flex items-center justify-center">
                      <MessageCircle className="h-4 w-4 text-white" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-charcoal">AI Running Coach</div>
                      <div className="text-xs text-green-700 flex items-center gap-1">
                        <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                        Online
                      </div>
                    </div>
                  </div>
                  
                  {/* Sample Messages */}
                  <div className="space-y-3 max-h-[300px] overflow-hidden">
                    {/* User Message */}
                    <div className="flex justify-end">
                      <div className="bg-orange-700 text-white px-4 py-2 rounded-2xl rounded-tr-sm max-w-[80%] text-sm">
                        How has my training been this month?
                      </div>
                    </div>
                    
                    {/* AI Response */}
                    <div className="flex justify-start">
                      <div className="bg-gray-100 text-gray-800 px-4 py-3 rounded-2xl rounded-tl-sm max-w-[85%] text-sm leading-relaxed">
                        <p className="mb-2">Great question! Looking at your October data:</p>
                        <ul className="space-y-1 text-xs">
                          <li>• <span className="font-semibold text-green-700">92 miles</span> total - up 15% from last month</li>
                          <li>• Average pace improved by <span className="font-semibold text-blue-600">18 sec/mile</span></li>
                          <li>• Consistency is strong with 4-5 runs/week</li>
                        </ul>
                        <p className="mt-2 text-orange-700 font-medium">Your training is trending very well!</p>
                      </div>
                    </div>
                    
                    {/* User Message */}
                    <div className="flex justify-end">
                      <div className="bg-orange-700 text-white px-4 py-2 rounded-2xl rounded-tr-sm max-w-[80%] text-sm">
                        Am I ready for a half marathon?
                      </div>
                    </div>
                    
                    {/* AI Response */}
                    <div className="flex justify-start">
                      <div className="bg-gray-100 text-gray-800 px-4 py-3 rounded-2xl rounded-tl-sm max-w-[85%] text-sm">
                        Based on your training volume and recent long runs, you're in good shape! I'd predict a <span className="font-semibold text-blue-600">1:42-1:45</span> finish time...
                      </div>
                    </div>
                  </div>
                  
                  {/* Input Area */}
                  <div className="flex items-center gap-2 pt-2 border-t border-gray-200">
                    <div className="flex-1 bg-gray-50 rounded-full px-4 py-2 text-sm text-gray-600">
                      Ask me anything...
                    </div>
                    <div className="w-8 h-8 bg-orange-700 rounded-full flex items-center justify-center">
                      <ArrowRight className="h-4 w-4 text-white" />
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Trust Badge */}
              <div className="mt-4 text-center">
                <div className="inline-flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-sm text-xs text-gray-600">
                  <Shield className="h-4 w-4 text-green-700" />
                  <span>Smart coaching • Personalized • Cancel anytime</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Proactive messaging coach */}
      <section className="bg-slate-950 px-4 py-12 text-white sm:px-6 sm:py-16 md:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div className="px-1 sm:px-4">
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-emerald-200">
                <Send className="h-3.5 w-3.5" /> WhatsApp available now
              </span>
              <span className="rounded-full border border-orange-400/30 bg-orange-400/10 px-3 py-1.5 text-xs font-semibold text-orange-200">
                iPhone &amp; iPad app available
              </span>
              <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-xs font-semibold text-sky-200">
                Telegram also supported
              </span>
            </div>

            <h2 className="max-w-2xl text-3xl font-black leading-tight sm:text-4xl md:text-5xl">
              Your next useful coaching message can find you.
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg">
              Run as usual and let Strava sync. The proactive coach turns the pattern that mattered into a concise message, explains the evidence, and gives you one practical next action in a private chat.
            </p>

            <div className="mt-7 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <MessageCircle className="mb-3 h-5 w-5 text-sky-300" />
                <p className="font-bold">Post-run verdicts</p>
                <p className="mt-1 text-sm leading-6 text-slate-400">The decision first, then the runner-specific evidence.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <CloudSun className="mb-3 h-5 w-5 text-amber-300" />
                <p className="font-bold">Timely check-ins</p>
                <p className="mt-1 text-sm leading-6 text-slate-400">Weather and day-before nudges are part of the planned rollout.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <Shield className="mb-3 h-5 w-5 text-emerald-300" />
                <p className="font-bold">You stay in control</p>
                <p className="mt-1 text-sm leading-6 text-slate-400">Only your data is used, and plan changes require your approval.</p>
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/proactive-running-coach" className="w-full sm:w-auto">
                <Button
                  className="h-12 w-full bg-orange-700 px-7 font-bold text-white hover:bg-orange-800 sm:w-auto"
                  data-testid="homepage-proactive-coach-link"
                  onClick={() => trackFunnelEvent("offer_clicked", {
                    source: "homepage_proactive_coach",
                    capability: "ai_coach",
                    experimentVariant: "messaging_coach_v1",
                  })}
                >
                  See the AI coach <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <p className="text-xs leading-5 text-slate-400 sm:max-w-xs">
                Available to Premium and trial runners. WhatsApp is opt-in and can be disconnected anytime.
              </p>
            </div>
          </div>

          <div className="rounded-[2rem] border border-emerald-300/20 bg-gradient-to-b from-[#25D366] to-[#128C7E] p-3 shadow-2xl shadow-emerald-950/40 sm:p-5">
            <div className="rounded-[1.35rem] bg-[#e5f2ec] p-4 text-slate-900 sm:p-6" aria-label="Example proactive WhatsApp coaching message">
              <div className="mb-5 flex items-center gap-3 border-b border-slate-900/10 pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#25D366] text-white">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-bold">RunAnalytics Coach</p>
                  <p className="text-xs text-slate-600">runner-scoped · approval required for changes</p>
                </div>
              </div>
              <div className="rounded-2xl rounded-tl-sm bg-white p-5 shadow-sm">
                <p className="font-bold">Good long run. Keep tomorrow easy.</p>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Pace stayed controlled through 14 km while heart-rate drift increased late. That looks like accumulated fatigue, not a reason to add more work.
                </p>
                <div className="mt-4 border-l-2 border-[#25D366] pl-3 text-sm leading-6">
                  <strong>Do this:</strong> Rest, or run 25–35 minutes conversationally if your legs feel normal.
                </div>
              </div>
              <div className="ml-auto mt-4 max-w-[85%] rounded-2xl rounded-tr-sm bg-[#d7f7c8] p-4 text-sm shadow-sm">
                Why not the intervals on my plan?
              </div>
              <p className="mt-4 text-center text-xs text-slate-600">Example message · training guidance, not medical advice</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-12 sm:py-16 md:py-20 px-4 sm:px-6 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12 sm:mb-16">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-charcoal mb-3 sm:mb-4 px-4">
              Quantify Your Fitness in One Number
            </h2>
            <p className="text-lg sm:text-xl font-semibold text-charcoal mb-2 px-4">
              Your apps show you miles. This score shows you the truth.
            </p>
            <p className="text-base sm:text-lg text-gray-600 max-w-3xl mx-auto px-4">
              Stop guessing if you're actually getting fitter. We distill your volume, consistency, and speed into a single Runner Score™.
            </p>
          </div>

          {/* Runner Score Showcase */}
          <div className="grid lg:grid-cols-2 gap-8 sm:gap-12 mb-12 sm:mb-20 items-center">
            <div className="px-4">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center">
                  <Trophy className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-charcoal">Get Your Personal "Runner Grade"</h3>
              </div>
              <p className="text-lg sm:text-xl font-semibold text-charcoal mb-2">
                Are you an A+ Athlete or a C-Student?
              </p>
              <p className="text-base sm:text-lg text-gray-600 mb-6">
                Your score summarizes consistency, performance, volume and improvement from your own recent training. Use it to track direction, not to compare your body with strangers.
              </p>
              <div className="space-y-4 mb-6">
                <div className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-green-700 flex-shrink-0 mt-0.5" />
                  <span className="text-sm sm:text-base text-gray-700"><strong>Track 4 Key Metrics at Once</strong></span>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-green-700 flex-shrink-0 mt-0.5" />
                  <div className="text-sm sm:text-base text-gray-700">
                    <strong>Instant Strengths & Weaknesses.</strong> See instantly if you need more speed or more volume.
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-green-700 flex-shrink-0 mt-0.5" />
                  <div className="text-sm sm:text-base text-gray-700">
                    <strong>The Ultimate "Humble Brag".</strong> Export beautiful, pro-level visuals to share your score on Instagram or Strava.
                  </div>
                </div>
              </div>
              {/* Secondary CTA */}
              <Link href="/auth">
                <Button
                  className="w-full sm:w-auto bg-gradient-to-r from-blue-500 to-cyan-600 text-white hover:from-blue-600 hover:to-cyan-700 h-12 px-8 text-base font-semibold shadow-lg hover:shadow-xl hover:scale-[1.02] transition-all duration-200 mt-4"
                  data-testid="runnerscore-cta-getstarted"
                >
                  Calculate My Score Now
                </Button>
              </Link>
            </div>
            <div className="bg-gradient-to-br from-blue-50 to-cyan-50 p-6 sm:p-8 rounded-2xl mx-4 lg:mx-0">
              {/* Sample Runner Score Visual */}
              <div className="text-center space-y-4">
                <div className="text-5xl sm:text-6xl font-bold text-blue-600">87</div>
                <div className="flex items-center justify-center gap-2">
                  <Badge className="bg-blue-100 text-blue-800 px-3 py-1">Grade A-</Badge>
                  <span className="text-gray-600">Illustrative score</span>
                </div>
                {/* Simple radar chart representation */}
                <svg width="200" height="200" viewBox="0 0 200 200" className="mx-auto">
                  <defs>
                    <polygon id="radar" points="100,20 150,75 120,150 80,150 50,75" fill="rgba(59, 130, 246, 0.2)" stroke="#3B82F6" strokeWidth="2"/>
                  </defs>
                  {/* Grid */}
                  <circle cx="100" cy="100" r="80" fill="none" stroke="#E5E7EB" strokeWidth="1"/>
                  <circle cx="100" cy="100" r="60" fill="none" stroke="#E5E7EB" strokeWidth="1"/>
                  <circle cx="100" cy="100" r="40" fill="none" stroke="#E5E7EB" strokeWidth="1"/>
                  <circle cx="100" cy="100" r="20" fill="none" stroke="#E5E7EB" strokeWidth="1"/>
                  {/* Axes */}
                  <line x1="100" y1="20" x2="100" y2="180" stroke="#E5E7EB" strokeWidth="1"/>
                  <line x1="20" y1="100" x2="180" y2="100" stroke="#E5E7EB" strokeWidth="1"/>
                  <line x1="44" y1="44" x2="156" y2="156" stroke="#E5E7EB" strokeWidth="1"/>
                  <line x1="156" y1="44" x2="44" y2="156" stroke="#E5E7EB" strokeWidth="1"/>
                  {/* Data */}
                  <use href="#radar"/>
                  <circle cx="100" cy="20" r="3" fill="#3B82F6"/>
                  <circle cx="150" cy="75" r="3" fill="#10B981"/>
                  <circle cx="120" cy="150" r="3" fill="#0891B2"/>
                  <circle cx="50" cy="75" r="3" fill="#EAB308"/>
                </svg>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                    <span>Consistency 92%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                    <span>Performance 88%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-cyan-600 rounded-full"></div>
                    <span>Volume 85%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                    <span>Improvement 78%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Core Features Grid - 3 "Wow" Features */}
          <div className="grid md:grid-cols-3 gap-6 sm:gap-8 px-4">
            {/* Smart Performance Insights */}
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 p-6 rounded-xl transition-all duration-300 hover:shadow-2xl hover:-translate-y-2 hover:shadow-orange-200/50">
              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-orange-700 rounded-xl flex items-center justify-center mb-4">
                <Brain className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
              </div>
              <h3 className="text-lg sm:text-xl font-semibold text-charcoal mb-3">Smart Performance Insights</h3>
              <p className="text-gray-600 mb-4">
                Get personalized insights about your performance patterns, recovery needs, and training recommendations.
              </p>
              <div className="bg-white p-3 rounded-lg text-sm">
                <div className="font-medium text-orange-700">Sample Insight:</div>
                <div className="text-gray-600">"Your pace has improved 12% over the last month. Consider adding interval training to break through your current plateau."</div>
              </div>
            </div>

            {/* Race Time Predictions */}
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-6 rounded-xl transition-all duration-300 hover:shadow-2xl hover:-translate-y-2 hover:shadow-blue-200/50">
              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-blue-500 rounded-xl flex items-center justify-center mb-4">
                <Target className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
              </div>
              <h3 className="text-lg sm:text-xl font-semibold text-charcoal mb-3">Race Time Predictions</h3>
              <p className="text-gray-600 mb-4">
                AI-powered predictions for 5K, 10K, half marathon, and marathon distances based on your training data.
              </p>
              <div className="bg-white p-3 rounded-lg text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="font-medium">5K:</span>
                  <span className="text-blue-600">22:45</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium">10K:</span>
                  <span className="text-blue-600">47:20</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium">Half Marathon:</span>
                  <span className="text-blue-600">1:45:30</span>
                </div>
              </div>
            </div>

            {/* Injury Prevention */}
            <div className="bg-gradient-to-br from-red-50 to-red-100 p-6 rounded-xl transition-all duration-300 hover:shadow-2xl hover:-translate-y-2 hover:shadow-red-200/50">
              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-red-500 rounded-xl flex items-center justify-center mb-4">
                <Shield className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
              </div>
              <h3 className="text-lg sm:text-xl font-semibold text-charcoal mb-3">Training-load signals</h3>
              <p className="text-gray-600 mb-4">
                Review abrupt volume and fatigue patterns that may deserve recovery or a conversation with a qualified professional.
              </p>
              <div className="bg-white p-3 rounded-lg text-sm">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <span className="font-medium text-green-700">Risk Level: Low</span>
                </div>
                <div className="text-gray-600 text-xs">Your training load is well-balanced with adequate recovery time.</div>
              </div>
            </div>
          </div>

          {/* See All Features Toggle */}
          <div className="text-center mt-8 px-4">
            <Button
              variant="outline"
              onClick={() => setShowAllFeatures(!showAllFeatures)}
              className="border-gray-300 text-gray-700 hover:bg-gray-50"
              data-testid="button-toggle-features"
            >
              {showAllFeatures ? 'Show Less' : 'See All Features'}
              {showAllFeatures ? <ChevronUp className="ml-2 h-4 w-4" /> : <ChevronDown className="ml-2 h-4 w-4" />}
            </Button>
          </div>

          {/* Expanded Features - Hidden by default */}
          {showAllFeatures && (
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 px-4 mt-8 animate-in fade-in slide-in-from-top-4 duration-300">
              {/* Advanced Analytics */}
              <div className="bg-gradient-to-br from-green-50 to-green-100 p-5 rounded-xl transition-all duration-300 hover:shadow-lg hover:-translate-y-1">
                <div className="w-10 h-10 bg-green-500 rounded-xl flex items-center justify-center mb-3">
                  <BarChart className="h-5 w-5 text-white" />
                </div>
                <h3 className="text-base font-semibold text-charcoal mb-2">Advanced Analytics</h3>
                <p className="text-gray-600 text-sm">
                  VO2 Max estimation, heart rate zones, and comprehensive performance metrics.
                </p>
              </div>

              {/* Training Plans */}
              <div className="bg-gradient-to-br from-orange-50 to-orange-100 p-5 rounded-xl transition-all duration-300 hover:shadow-lg hover:-translate-y-1">
                <div className="w-10 h-10 bg-orange-500 rounded-xl flex items-center justify-center mb-3">
                  <TrendingUp className="h-5 w-5 text-white" />
                </div>
                <h3 className="text-base font-semibold text-charcoal mb-2">Training Plans</h3>
                <p className="text-gray-600 text-sm">
                  AI-generated personalized training schedules that adapt to your progress.
                </p>
              </div>

              {/* Running Coach Chat */}
              <div className="bg-gradient-to-br from-teal-50 to-teal-100 p-5 rounded-xl transition-all duration-300 hover:shadow-lg hover:-translate-y-1">
                <div className="w-10 h-10 bg-teal-500 rounded-xl flex items-center justify-center mb-3">
                  <MessageCircle className="h-5 w-5 text-white" />
                </div>
                <h3 className="text-base font-semibold text-charcoal mb-2">Running Coach Chat</h3>
                <p className="text-gray-600 text-sm">
                  Chat with your AI coach for instant insights about your training.
                </p>
              </div>

              {/* Performance Tracking */}
              <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 p-5 rounded-xl transition-all duration-300 hover:shadow-lg hover:-translate-y-1">
                <div className="w-10 h-10 bg-yellow-500 rounded-xl flex items-center justify-center mb-3">
                  <Zap className="h-5 w-5 text-white" />
                </div>
                <h3 className="text-base font-semibold text-charcoal mb-2">Performance Tracking</h3>
                <p className="text-gray-600 text-sm">
                  GPS route visualization, pace analysis, and activity breakdowns.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Free Running Tools Section - Horizontal Carousel */}
      <section className="py-12 sm:py-16 px-4 sm:px-6 bg-gradient-to-br from-gray-50 via-white to-orange-50" aria-labelledby="free-running-tools">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-8">
            <div className="inline-flex items-center space-x-2 bg-orange-700/10 text-orange-700 px-4 py-2 rounded-full mb-4">
              <Calculator size={20} />
              <span className="font-semibold text-sm">Free Tools for All Runners</span>
            </div>
            <h2 id="free-running-tools" className="text-2xl sm:text-3xl font-bold text-charcoal mb-2 px-4">
              Professional Analysis Tools
            </h2>
            <p className="text-base sm:text-lg text-gray-600 max-w-2xl mx-auto px-4">
              Explore free running calculators and clearly marked external tools.
            </p>
          </div>

          {/* Carousel Container */}
          <div className="relative">
            {/* Navigation Arrows */}
            <button
              onClick={() => scrollTools('left')}
              className="absolute left-0 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-white shadow-lg rounded-full flex items-center justify-center hover:bg-gray-50 transition-colors hidden md:flex"
              data-testid="carousel-scroll-left"
              aria-label="Scroll tools left"
            >
              <ChevronLeft className="h-5 w-5 text-gray-700" />
            </button>
            <button
              onClick={() => scrollTools('right')}
              className="absolute right-0 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-white shadow-lg rounded-full flex items-center justify-center hover:bg-gray-50 transition-colors hidden md:flex"
              data-testid="carousel-scroll-right"
              aria-label="Scroll tools right"
            >
              <ChevronRight className="h-5 w-5 text-gray-700" />
            </button>

            {/* Scrollable Tools Container */}
            <div 
              ref={toolsCarouselRef}
              // Mandatory snap moved this off-screen scroller during the first
              // layout, ending Chrome's LCP collection before the hero painted.
              className="flex gap-4 overflow-x-auto pb-4 px-2 md:px-8 scrollbar-hide"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {/* Tool Card - Training Paces */}
              <Link href="/tools/training-pace-calculator" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-indigo-600 rounded-lg flex items-center justify-center">
                      <Calculator className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Training Pace Calculator</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Turn a recent race into broad, practical training pace ranges.</p>
                  <span className="text-indigo-600 text-sm font-medium flex items-center">
                    Calculate Paces <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Race Splits */}
              <Link href="/tools/race-split-calculator" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-green-700 rounded-lg flex items-center justify-center">
                      <Target className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Race Split Calculator</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Create exact mile or kilometer splits for your goal finish time.</p>
                  <span className="text-emerald-700 text-sm font-medium flex items-center">
                    Build Split Chart <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              <a
                {...strideReplayLink}
                className="flex-shrink-0 w-72 rounded-xl snap-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700"
                data-testid="link-home-stridereplay"
                aria-label="Visit StrideReplay (external, opens in a new tab)"
              >
                <div className="bg-teal-50 p-5 rounded-xl shadow-md border border-teal-200 h-full hover:border-teal-500 hover:shadow-xl transition-all duration-300">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 shrink-0 bg-teal-700 rounded-lg flex items-center justify-center">
                      <Video className="h-5 w-5 text-white" aria-hidden="true" />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-charcoal">{strideReplay.title}</h3>
                      <Badge variant="outline" className="border-teal-300 bg-white text-teal-900">External</Badge>
                    </div>
                  </div>
                  <p className="text-gray-700 text-sm mb-3">{strideReplay.description}</p>
                  <span className="text-teal-800 text-sm font-medium flex items-center">
                    Visit StrideReplay <ExternalLink className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </a>

              {/* Tool Card - Aerobic Decoupling */}
              <Link href="/tools/aerobic-decoupling-calculator" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-700 rounded-lg flex items-center justify-center">
                      <TrendingDown className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Aerobic Decoupling</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Measure cardiovascular drift to assess endurance efficiency.</p>
                  <span className="text-blue-600 text-sm font-medium flex items-center">
                    Try Calculator <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Training Split */}
              <Link href="/tools/training-split-analyzer" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-rose-500 to-pink-600 rounded-lg flex items-center justify-center">
                      <Activity className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Training Split Analyzer</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Discover if you're training polarized, pyramidal, or threshold-heavy.</p>
                  <span className="text-rose-600 text-sm font-medium flex items-center">
                    Analyze Training <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Marathon Fueling */}
              <Link href="/tools/marathon-fueling" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-red-600 rounded-lg flex items-center justify-center">
                      <Zap className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Marathon Fueling</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Turn a practiced carbohydrate target into a simple race schedule.</p>
                  <span className="text-orange-700 text-sm font-medium flex items-center">
                    Plan Nutrition <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Race Predictor */}
              <Link href="/tools/race-predictor" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-green-500 to-emerald-600 rounded-lg flex items-center justify-center">
                      <TrendingUp className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Race Time Predictor</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Get a modeled finish-time estimate with a practical variability range.</p>
                  <span className="text-green-700 text-sm font-medium flex items-center">
                    Predict Times <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Form Stability */}
              <Link href="/tools/cadence-analyzer" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-lg flex items-center justify-center">
                      <Activity className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Form Stability Analyzer</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Review cadence stability and late-run change in context.</p>
                  <span className="text-cyan-700 text-sm font-medium flex items-center">
                    Analyze Form <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Shoe Hub */}
              <Link href="/tools/shoes" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-amber-500 to-orange-600 rounded-lg flex items-center justify-center">
                      <Footprints className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Running Shoe Hub</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Browse 100+ shoe models with detailed specifications.</p>
                  <span className="text-amber-700 text-sm font-medium flex items-center">
                    Browse Shoes <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Shoe Finder */}
              <Link href="/tools/shoe-finder" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg flex items-center justify-center">
                      <Target className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Personalized Shoe Finder</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Find your perfect shoes based on your profile.</p>
                  <span className="text-emerald-700 text-sm font-medium flex items-center">
                    Find My Shoes <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Rotation Planner */}
              <Link href="/tools/rotation-planner" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-sky-500 to-blue-600 rounded-lg flex items-center justify-center">
                      <RotateCcw className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Shoe Rotation Planner</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Build a complete training rotation for all workouts.</p>
                  <span className="text-sky-700 text-sm font-medium flex items-center">
                    Plan Rotation <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>

              {/* Tool Card - Heatmap */}
              <Link href="/tools/heatmap" className="flex-shrink-0 w-72 snap-start">
                <div className="bg-white p-5 rounded-xl shadow-md border border-gray-200 h-full hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-red-500 to-rose-600 rounded-lg flex items-center justify-center">
                      <Map className="h-5 w-5 text-white" />
                    </div>
                    <h3 className="font-semibold text-charcoal">Running Heatmap</h3>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">Visualize your routes on an interactive map.</p>
                  <span className="text-red-600 text-sm font-medium flex items-center">
                    View Heatmap <ArrowRight className="ml-1 h-3 w-3" />
                  </span>
                </div>
              </Link>
            </div>

            {/* Scroll Indicator */}
            <div className="flex justify-center gap-1 mt-4 md:hidden">
              <span className="text-xs text-gray-500">Swipe to see more tools</span>
              <ChevronRight className="h-4 w-4 text-gray-600" />
            </div>
          </div>

          {/* View All Tools Link */}
          <div className="text-center mt-6">
            <Link href="/tools">
              <Button 
                className="bg-gradient-to-r from-strava-orange via-orange-500 to-red-500 text-white hover:from-orange-600 hover:via-orange-500 hover:to-red-600 shadow-lg hover:shadow-xl hover:scale-[1.02] transition-all duration-200"
                data-testid="button-view-all-tools"
              >
                View All Tools
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-12 sm:py-16 md:py-20 px-4 sm:px-6 bg-gradient-to-r from-blue-50 to-orange-50">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-3 sm:mb-4 text-charcoal px-4">
            Get your running report in 60 seconds
          </h2>
          <p className="text-base sm:text-lg md:text-xl mb-6 sm:mb-8 text-gray-700 px-4">
            Personal Runner Score + 3 next actions based on your last 30 days.
          </p>
          
          {/* Social Proof */}
          <div className="flex items-center justify-center gap-2 mb-6 sm:mb-8 text-gray-700 px-4">
            <Users className="h-5 w-5 text-orange-700" />
            <span className="text-sm sm:text-base font-medium">
              Used by {statsLoading ? (
                <span className="inline-block h-5 w-12 bg-gray-200 rounded animate-pulse align-middle" />
              ) : (
                <span className="font-bold text-orange-700">{(stats?.totalUsers || 0).toLocaleString()}</span>
              )} registered runners
            </span>
          </div>

          <div className="flex justify-center px-4">
            <Link href="/auth" className="w-full sm:w-auto">
              <Button
                className="w-full sm:w-auto bg-gradient-to-r from-strava-orange via-orange-500 to-red-500 text-white hover:from-orange-600 hover:via-orange-500 hover:to-red-600 h-14 sm:h-12 px-8 sm:px-10 text-base sm:text-lg font-bold shadow-xl hover:shadow-2xl hover:scale-[1.02] transition-all duration-200 ring-2 ring-orange-300/50"
                data-testid="bottom-cta-getstarted"
              >
                Get Started & See My Score
              </Button>
            </Link>
          </div>

          {/* Trust Indicators */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6 text-xs sm:text-sm text-gray-600 mt-6 px-4">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-700" />
              <span>7-day free trial</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-700" />
              <span>Setup in 2 minutes</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-700" />
              <span>Cancel anytime</span>
            </div>
          </div>
        </div>
      </section>

      </main>
      <Footer />
    </div>
  );
}
