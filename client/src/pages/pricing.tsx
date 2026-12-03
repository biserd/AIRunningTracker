import Footer from "@/components/Footer";
import PublicHeader from "@/components/PublicHeader";
import AppHeader from "@/components/AppHeader";
import { Check, Crown, Trophy, MapPin, Sparkles, ArrowLeft, MessageCircle, ArrowRight } from "lucide-react";
import { Link, useSearch } from "wouter";
import { WEB_INTRO_DEADLINE_LABEL } from "@shared/webIntroDeadline";
import { parseUpgradeIntent, capabilityLabel } from "@shared/upgradeIntent";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription, useCheckout } from "@/hooks/useSubscription";
import { useEffect, useState } from "react";
import { trackFunnelEvent } from "@/lib/analytics";
import { useQuery } from "@tanstack/react-query";
import { SEO } from "@/components/SEO";
import { AddEmailModal } from "@/components/AddEmailModal";
import { TrialOfferDetails, formatTrialAmount, useTrialOffer } from "@/components/TrialOfferDetails";
import { DAY_SEVEN_RACE_SOURCE } from "@shared/dayOneCoach";
import { DAY_SEVEN_RACE_REVIEW, daySevenPlanGoal, RACE_GOALS } from "@shared/daySevenRace";
import { APP_STORE_LINK_REL, APP_STORE_URL } from "@shared/iosAppContent";
import { useWebIntroOfferWindow } from '@/hooks/useWebIntroOfferWindow';


interface PublicWebIntroOffer {
  active: boolean;
  introductoryUnitAmount?: number;
  regularUnitAmount?: number;
  currency?: string;
  offerEndsAt?: string;
}

interface FeatureSection {
  section: string;
  isNew?: boolean;
  items: string[];
}

const premiumFeatures: FeatureSection[] = [
  {
    section: "Core",
    items: [
      "Strava integration & unlimited activity history",
      "Runner Score calculation",
      "Free calculator tools",
      "Route map with key moments",
    ],
  },
  {
    section: "Activity Analysis",
    isNew: true,
    items: [
      "Full AI Coach verdict (grade + in-depth summary)",
      "Performance metrics (drift, pacing, baseline)",
      "Interactive run timeline",
      "Detailed splits analysis",
      "Heart rate, cadence & power charts",
      "Activity comparison tool",
      "Ask AI Coach about this run",
    ],
  },
  {
    section: "Training & Coaching",
    items: [
      "AI-generated training plans",
      "Race predictions",
      "Training-load warning signals",
      "Fitness / fatigue / form charts",
      "AI Coach Chat (across your training)",
      "AI Agent Coach: proactive post-run recaps",
      "Voice coaching and private WhatsApp chat",
      "Premium coaching on iPhone and iPad with the same account",
    ],
  },
  {
    section: "Benchmarking & Comparisons",
    items: [
      "Personal benchmarks (similar-run matching)",
      "Same route trends (performance over time)",
      "Compare runs (overlay 2 runs, split-by-split diffs)",
      "Form stability analysis (cadence/power stability over time)",
    ],
  },
];

export default function PricingPage() {
  const launchWindow = useWebIntroOfferWindow();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { isPremium } = useSubscription();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [showEmailModal, setShowEmailModal] = useState(false);
  const searchString = useSearch();
  const checkout = useCheckout(() => setShowEmailModal(true));
  const { data: trialOffer } = useTrialOffer(billingCycle);
  const { data: publicIntroOffer } = useQuery<PublicWebIntroOffer>({
    queryKey: ["/api/stripe/web-intro-offer", billingCycle],
    queryFn: async () => {
      const response = await fetch(`/api/stripe/web-intro-offer?billingPeriod=${billingCycle}`);
      if (!response.ok) return { active: false };
      return response.json();
    },
    staleTime: 60_000,
  });
  useEffect(() => {
    if (launchWindow && publicIntroOffer?.active && window.location.hash === '#web-offer') {
      document.getElementById('web-offer')?.scrollIntoView({ block: 'center' });
    }
  }, [launchWindow, publicIntroOffer?.active]);
  const signedOutOffer = launchWindow && publicIntroOffer?.active && !isAuthenticated;
  const introductoryUnitAmount = !launchWindow ? undefined : isAuthenticated
    ? trialOffer?.introductoryUnitAmount
    : publicIntroOffer?.active ? publicIntroOffer.introductoryUnitAmount : undefined;
  const introductoryPrice = introductoryUnitAmount != null
    ? formatTrialAmount(introductoryUnitAmount, 'usd') : null;
  const trialButtonLabel = signedOutOffer ? 'Sign in to check eligibility' : !isAuthenticated
    ? 'Start 7 days free: $0 today'
    : !trialOffer
    ? "Review Premium in secure Checkout"
    : trialOffer?.trialEligible === false
      ? "Continue to secure Checkout"
      : "Start 7 days free: $0 today";

  // Contextual upgrade intent (source, capability, activity, benefit,
  // return destination) carried by Premium gates. Preserved through
  // checkout so trial activation returns to the requested feature.
  const upgradeIntent = parseUpgradeIntent(searchString);
  const racePlanOffer = upgradeIntent?.source === DAY_SEVEN_RACE_SOURCE && upgradeIntent.capability === "training_plans";
  const raceGoal = racePlanOffer ? daySevenPlanGoal(upgradeIntent.returnTo) : null;
  const raceLabel = raceGoal ? RACE_GOALS[raceGoal].label : null;
  const trialBenefit = raceLabel ? `Build a training plan for your ${raceLabel}, based on your mileage and the days you can run.` : upgradeIntent?.benefit;
  const searchParams = new URLSearchParams(searchString.startsWith("?") ? searchString.slice(1) : searchString);
  const checkoutCanceled = searchParams.get("canceled") === "true";

  // Funnel: pricing page viewed (once per session per source), an arriving
  // upgrade intent counts as an offer click on the originating surface, and
  // a Stripe cancel_url return counts as checkout abandoned.
  useEffect(() => {
    const source = upgradeIntent?.source || "direct";
    trackFunnelEvent(
      "pricing_viewed",
      {
        source,
        capability: upgradeIntent?.capability ? String(upgradeIntent.capability) : undefined,
        activityId: upgradeIntent?.activityId,
      },
      { oncePerSession: true, dedupeParts: [source, upgradeIntent?.capability] },
    );
    if (upgradeIntent) {
      trackFunnelEvent(
        "offer_clicked",
        {
          source: upgradeIntent.source,
          capability: String(upgradeIntent.capability),
          activityId: upgradeIntent.activityId,
        },
        {
          oncePerSession: true,
          dedupeParts: [upgradeIntent.source, upgradeIntent.capability, upgradeIntent.activityId],
        },
      );
    }
    const params = new URLSearchParams(searchString.startsWith("?") ? searchString.slice(1) : searchString);
    if (params.get("canceled") === "true") {
      trackFunnelEvent(
        "checkout_abandoned",
        { source, capability: upgradeIntent?.capability ? String(upgradeIntent.capability) : undefined },
        { oncePerSession: true, dedupeParts: [source] },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectBillingCycle = (cycle: 'monthly' | 'annual') => {
    setBillingCycle(cycle);
    trackFunnelEvent("billing_period_selected", {
      source: upgradeIntent?.source || "direct",
      billingPeriod: cycle,
      capability: upgradeIntent?.capability ? String(upgradeIntent.capability) : undefined,
    }, { dedupeParts: [cycle, Date.now()] });
  };

  const handleSubscribe = (regularGuest = false) => {
    if (authLoading) return;
    if (signedOutOffer && !regularGuest) {
      window.location.href = '/auth?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
      return;
    }
    trackFunnelEvent("checkout_started", {
      source: upgradeIntent?.source || "pricing",
      billingPeriod: billingCycle,
      capability: upgradeIntent?.capability ? String(upgradeIntent.capability) : undefined,
      activityId: upgradeIntent?.activityId,
    }, { dedupeParts: [billingCycle, Date.now()] });
    checkout.mutate({
      guest: !isAuthenticated,
      requireIntroOffer: isAuthenticated && introductoryPrice !== null,
      billingPeriod: billingCycle,
      returnTo: upgradeIntent?.returnTo,
      source: upgradeIntent?.source || "pricing",
      capability: upgradeIntent?.capability ? String(upgradeIntent.capability) : undefined,
      activityId: upgradeIntent?.activityId,
      benefitKey: upgradeIntent?.benefitKey,
      pendingResourceId: upgradeIntent?.pendingResourceId,
      experimentVariant: upgradeIntent?.experimentVariant,
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-orange-50">
      <SEO
        title="Pricing | RunAnalytics"
        description={launchWindow && publicIntroOffer?.active
          ? "December web exclusive: $3.99 for your first paid month, then $7.99/month. For eligible first-time monthly subscribers. Cancel anytime."
          : "Start your 7-day free trial of RunAnalytics Premium. AI coaching, race predictions, training plans, and deep performance analytics. Cancel anytime."}
      />
      <PublicHeader />

      <section className="px-4 py-8 sm:px-6 sm:py-16">
        <div className="max-w-4xl mx-auto">
          {upgradeIntent?.source.startsWith('garmin_')&&<p className="mx-auto mb-5 max-w-2xl rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm leading-6 text-teal-950">Garmin-connected account: Premium offers goal-based planning and coaching tools. Direct Garmin runs and health readings remain outside AI coaching and Runner Score, even with a subscription. Your existing Garmin feed and optional Recovery remain available without paying.</p>}
          {upgradeIntent && (
            <div
              className="max-w-2xl mx-auto mb-10 rounded-xl border-2 border-yellow-200 bg-gradient-to-r from-yellow-50 to-amber-50 p-5"
              data-testid="upgrade-intent-banner"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center flex-shrink-0">
                  <Sparkles className="h-5 w-5 text-yellow-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-900" data-testid="upgrade-intent-capability">
                    {raceLabel ? `Build your ${raceLabel} training plan` : `Unlock ${capabilityLabel(String(upgradeIntent.capability))}`}
                  </p>
                  {trialBenefit && (
                    <p className="text-sm text-gray-700 mt-1" data-testid="upgrade-intent-benefit">
                      {trialBenefit}
                    </p>
                  )}
                  <p className="text-xs text-gray-500 mt-2">
                    {racePlanOffer
                      ? raceLabel ? "After checkout, confirm your email if needed and review your plan goal. Strava is optional." : "After checkout, confirm your email if needed. You can build a race plan without connecting Strava."
                      : "Start the trial and we’ll bring you back to this feature after email confirmation and Strava connection."}
                  </p>
                  {!isPremium && (
                    <div className="mt-4">
                      <Button
                        className="w-full sm:w-auto bg-strava-orange text-white hover:bg-strava-orange/90"
                        onClick={() => handleSubscribe()}
                        disabled={checkout.isPending || authLoading}
                        data-testid="upgrade-intent-subscribe"
                      >
                        <Sparkles className="h-4 w-4 mr-2" />
                        {checkout.isPending ? 'Processing...' : trialButtonLabel}
                      </Button>
                      <TrialOfferDetails className="mt-3" billingPeriod={billingCycle} benefit={trialBenefit || capabilityLabel(String(upgradeIntent.capability)).toLowerCase() + "."} />
                      {checkout.isError && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{checkout.error instanceof Error ? checkout.error.message : 'Checkout could not start. Please try again.'}</p>}
                    </div>
                  )}
                </div>
                <Button asChild variant="ghost" size="sm" className="self-start text-gray-600 sm:flex-shrink-0" data-testid="upgrade-intent-back">
                  <Link href={racePlanOffer ? DAY_SEVEN_RACE_REVIEW : upgradeIntent.returnTo}>
                    <ArrowLeft className="h-4 w-4 mr-1" /> Back
                  </Link>
                </Button>
              </div>
            </div>
          )}
          {checkoutCanceled && (
            <div className="max-w-2xl mx-auto mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4" data-testid="checkout-canceled-message">
              <p className="font-semibold text-gray-900">Checkout canceled: nothing was charged.</p>
              <p className="text-sm text-gray-700 mt-1">
                Your selection is still here. You can continue when you're ready or go back to the feature you were exploring.
              </p>
            </div>
          )}
          <h1 className="text-5xl font-bold text-charcoal mb-4 text-center">
            RunAnalytics Premium pricing
          </h1>

          <p className="text-xl text-gray-600 mb-8 text-center max-w-2xl mx-auto">
            One plan for run comparisons, adaptive training, and proactive coaching.
          </p>
          {!upgradeIntent?.source.startsWith('garmin_')&&<p className="mx-auto mb-8 max-w-2xl rounded-xl border border-gray-200 bg-white p-4 text-sm leading-6 text-gray-600">Using Garmin? Your run feed and optional Recovery remain available without paying. Premium adds goal-based planning and coaching tools, but direct Garmin runs and health readings are not used by AI coaching or Runner Score. History-based AI analysis currently uses a separate Strava connection.</p>}

          {launchWindow && publicIntroOffer?.active && (
            <p id="web-offer" className="mx-auto mb-8 max-w-2xl scroll-mt-24 rounded-xl border border-orange-200 bg-orange-50 px-5 py-3 text-center text-sm text-gray-800" data-testid="web-intro-offer-banner">
              <strong className="text-orange-800">December web exclusive.</strong> First-time monthly subscribers pay $3.99 for their first paid month, then $7.99/month. Ends {WEB_INTRO_DEADLINE_LABEL}. Eligible accounts can try 7 days free. Card required; cancel anytime. Not available through the App Store.
            </p>
          )}

          <div className="flex flex-col items-center mb-12">
            <div className="bg-white rounded-full p-1 shadow-md inline-flex">
              <button
                onClick={() => selectBillingCycle('monthly')}
                className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${
                  billingCycle === 'monthly'
                    ? 'bg-strava-orange text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
                data-testid="billing-monthly"
              >
                Monthly
              </button>
              <button
                onClick={() => selectBillingCycle('annual')}
                className={`px-6 py-2 rounded-full text-sm font-medium transition-all flex items-center gap-2 ${
                  billingCycle === 'annual'
                    ? 'bg-strava-orange text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
                data-testid="billing-annual"
              >
                Annual
                <span className={`text-xs px-2 py-0.5 rounded-full ${
                  billingCycle === 'annual'
                    ? 'bg-white/20 text-white'
                    : 'bg-green-100 text-green-700'
                }`}>
                  Save 17%
                </span>
              </button>
            </div>
            <p className="text-sm text-gray-500 mt-3">
              First-time subscribers can start with 7 days free. Your exact offer appears before Checkout.
            </p>
          </div>

          {/* Single Premium card */}
          <div className="max-w-md mx-auto mb-16">
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-8 shadow-xl text-white relative">
              <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                <span className="bg-strava-orange text-white px-4 py-1 rounded-full text-sm font-bold">
                  {introductoryPrice ? "Limited-Time Web Offer" : trialOffer?.trialEligible ? "7-Day Free Trial" : "Premium"}
                </span>
              </div>

              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 bg-strava-orange rounded-full mb-4">
                  <Crown className="h-6 w-6 text-white" />
                </div>
                <h2 className="text-2xl font-bold mb-2">Premium</h2>
                {billingCycle === 'monthly' ? (
                  <>
                    <div className="flex items-baseline justify-center gap-1">
                      <span className="text-4xl font-bold text-strava-orange">{introductoryPrice || "$7.99"}</span>
                      <span className="text-gray-400">/mo</span>
                    </div>
                    <p className="text-gray-400 mt-2">{introductoryPrice ? "First paid month after your trial; then $7.99/month" : "after your free trial"}</p>
                  </>
                ) : (
                  <>
                    <div className="flex items-baseline justify-center gap-1">
                      <span className="text-4xl font-bold text-strava-orange">{introductoryPrice || "$79.99"}</span>
                      <span className="text-gray-400">/yr</span>
                    </div>
                    <p className="text-green-400 text-sm mt-1 font-medium">
                      {introductoryPrice ? "First paid year after your trial; then $79.99/year" : "≈ $6.67/mo: Save 17%"}
                    </p>
                    {!introductoryPrice && <p className="text-gray-400 mt-1">after your free trial</p>}
                  </>
                )}
              </div>

              <ul className="space-y-3 mb-6 text-sm text-gray-300">
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-strava-orange mt-0.5 flex-shrink-0" />
                  <span>Full performance metrics & analytics</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-strava-orange mt-0.5 flex-shrink-0" />
                  <span>AI training plans & race predictions</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-strava-orange mt-0.5 flex-shrink-0" />
                  <span>Voice, chat & WhatsApp AI coaching</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-strava-orange mt-0.5 flex-shrink-0" />
                  <span>Compare runs & form stability analysis</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-strava-orange mt-0.5 flex-shrink-0" />
                  <span>Unlimited insights & activity history</span>
                </li>
              </ul>

              {isPremium ? (
                <Button className="w-full bg-strava-orange text-white hover:bg-strava-orange/90" disabled data-testid="current-plan-premium">
                  Current Plan
                </Button>
              ) : (
                <Button
                  className="w-full bg-strava-orange text-white hover:bg-strava-orange/90"
                  onClick={() => handleSubscribe()}
                  disabled={checkout.isPending || authLoading}
                  data-testid="subscribe-premium"
                >
                  {checkout.isPending ? 'Processing...' : trialButtonLabel}
                </Button>
              )}
              {!isPremium && (
                <TrialOfferDetails className="mt-3 text-left" billingPeriod={billingCycle} benefit="full run analysis, adaptive plans, race outlook, and personal coaching." />
              )}
              {!isPremium && !isAuthenticated && (signedOutOffer
                ? <button type="button" className="mt-3 min-h-11 w-full text-center text-sm text-white underline" onClick={() => handleSubscribe(true)} disabled={checkout.isPending || authLoading}>Continue at regular pricing without signing in</button>
                : <p className="mt-3 text-center text-xs text-gray-300">Continue without an account. Stripe collects your email, then we send a one-time sign-in link.</p>)}
              {checkout.isError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{checkout.error instanceof Error ? checkout.error.message : 'Checkout could not start. Please try again.'}</p>}
            </div>
          </div>

          <Link href="/proactive-running-coach" data-testid="pricing-proactive-coach-link">
            <div className="mx-auto -mt-8 mb-14 flex max-w-2xl cursor-pointer flex-col gap-4 rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-emerald-50 p-5 transition hover:border-orange-300 hover:shadow-md sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FC4C02] text-white">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-bold text-slate-900">Want the coach to come to you?</p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">Chat privately with your coach on WhatsApp, or <a href={APP_STORE_URL} rel={APP_STORE_LINK_REL} className="font-semibold text-orange-800 underline">download Run Analytics for iPhone and iPad</a>. Telegram remains supported.</p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-2 font-bold text-[#C63B00]">
                See how it works <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </Link>

          <div className="flex flex-wrap justify-center gap-6 mb-12" data-testid="credibility-badges">
            <div className="flex items-center gap-2 bg-white/80 backdrop-blur px-4 py-2 rounded-full shadow-sm">
              <Trophy className="h-4 w-4 text-strava-orange" />
              <span className="text-sm text-gray-700 font-medium">Built by a marathoner</span>
            </div>
            <div className="flex items-center gap-2 bg-white/80 backdrop-blur px-4 py-2 rounded-full shadow-sm">
              <MapPin className="h-4 w-4 text-strava-orange" />
              <span className="text-sm text-gray-700 font-medium">Used for NYC Marathon training</span>
            </div>
            <div className="flex items-center gap-2 bg-white/80 backdrop-blur px-4 py-2 rounded-full shadow-sm">
              <Sparkles className="h-4 w-4 text-strava-orange" />
              <span className="text-sm text-gray-700 font-medium">7 days free · Cancel anytime</span>
            </div>
          </div>

          {/* What's included */}
          <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
            <div className="p-6 bg-gray-50 border-b">
              <h3 className="text-2xl font-bold text-center text-charcoal">Everything included in Premium</h3>
            </div>
            <div className="p-8">
              <div className="grid md:grid-cols-2 gap-x-12 gap-y-8">
                {premiumFeatures.map((group) => (
                  <div key={group.section}>
                    <div className="flex items-center gap-2 mb-3">
                      <h4 className="font-bold text-charcoal text-base">{group.section}</h4>
                      {group.isNew && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-green-100 text-green-700">
                          NEW
                        </span>
                      )}
                    </div>
                    <ul className="space-y-2">
                      {group.items.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-sm text-gray-700">
                          <Check className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-12 text-center">
            <p className="text-gray-600 mb-2">
              Questions? <Link href="/contact" className="text-strava-orange hover:underline">Contact us</Link>
            </p>
          </div>
        </div>
      </section>

      <Footer />
      <AddEmailModal
        open={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        onSuccess={() => {
          setShowEmailModal(false);
          checkout.mutate({
              billingPeriod: billingCycle,
              returnTo: upgradeIntent?.returnTo,
              source: upgradeIntent?.source || "pricing",
              capability: upgradeIntent?.capability ? String(upgradeIntent.capability) : undefined,
              activityId: upgradeIntent?.activityId,
              benefitKey: upgradeIntent?.benefitKey,
              pendingResourceId: upgradeIntent?.pendingResourceId,
              experimentVariant: upgradeIntent?.experimentVariant,
            });
        }}
      />
    </div>
  );
}
