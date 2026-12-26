import {access,validQuote,positiveTotal} from "@shared/acquisition";
import {useQueryClient} from "@tanstack/react-query";
import Footer from "@/components/Footer";
import PublicHeader from "@/components/PublicHeader";
import { useSearch } from "wouter";
import { WEB_INTRO_DEADLINE_LABEL } from "@shared/webIntroDeadline";
import { parseUpgradeIntent, capabilityLabel } from "@shared/upgradeIntent";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription, useCheckout } from "@/hooks/useSubscription";
import { EditorialContext } from "@/lib/editorialContext";
import { useContext, useEffect, useState } from "react";
import { trackFunnelEvent } from "@/lib/analytics";
import { useQuery } from "@tanstack/react-query";
import { SEO } from "@/components/SEO";
import { IntroVerification, TrialOfferDetails, formatTrialAmount, useTrialOffer } from "@/components/TrialOfferDetails";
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
export default function PricingPage() {
  const {prices}=useContext(EditorialContext);
  const launchWindow = useWebIntroOfferWindow();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const subscription=useSubscription();
  const {isPremium}=subscription;
  const client=useQueryClient();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const searchString = useSearch();
  const checkout = useCheckout();
  const quote = useTrialOffer(billingCycle);
  const {data:trialOffer}=quote;
  const publicQuote = useQuery<PublicWebIntroOffer>({
    queryKey: ["/api/stripe/web-intro-offer", billingCycle],
    queryFn: async () => {
      const response = await fetch(`/api/stripe/web-intro-offer?billingPeriod=${billingCycle}`);
      if (!response.ok) throw Error("Pricing unavailable");
      return response.json();
    },
    staleTime: 60_000,
  });
  const {data:publicIntroOffer}=publicQuote;
  useEffect(() => {
    if (launchWindow && publicIntroOffer?.active && window.location.hash === '#web-offer') {
      document.getElementById('web-offer')?.scrollIntoView({ block: 'center' });
    }
  }, [launchWindow, publicIntroOffer?.active]);
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const checking=!ready||authLoading||(isAuthenticated?(subscription.isLoading||quote.isLoading):publicQuote.isLoading);
  const available=!checking && (isAuthenticated ? !subscription.error && !quote.isError && validQuote(trialOffer) && trialOffer?.billingPeriod===billingCycle :
    !publicQuote.isError && positiveTotal(publicIntroOffer?.regularUnitAmount) && /^[a-z]{3}$/i.test(publicIntroOffer?.currency||""));
  const currency=(isAuthenticated?trialOffer:publicIntroOffer)?.currency||"usd";
  const regular=available?formatTrialAmount((isAuthenticated?trialOffer?.unitAmount:publicIntroOffer?.regularUnitAmount)!,currency):"";
  const zero=available?formatTrialAmount(0,currency):"";
  const period=billingCycle==="monthly"?"month":"year";
  const campaign=isAuthenticated?trialOffer?.introOfferEndsAt:publicIntroOffer?.offerEndsAt;
  const intro=(isAuthenticated?trialOffer?.trialEligible:publicIntroOffer?.active)?(isAuthenticated?trialOffer:publicIntroOffer)?.introductoryUnitAmount:null;
  const introductoryPrice=available && launchWindow && campaign && Date.parse(campaign)>Date.now() && positiveTotal(intro)?formatTrialAmount(intro,currency):null;
  const signedOutOffer=!isAuthenticated&&!!introductoryPrice;
  const chargeDate=ready?new Date(Date.now()+7*86400000).toLocaleDateString(undefined,{dateStyle:"long"}):"";
  const trialButtonLabel=signedOutOffer?"Sign in to check eligibility":!isAuthenticated?"Review in secure Checkout":
    trialOffer?.trialEligible?"Start "+trialOffer.trialDays+" days free":"Subscribe for "+regular+" / "+period;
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
    if (!available || isPremium || checkout.isPending) return;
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
      requireTrial: Boolean(isAuthenticated && trialOffer?.trialEligible),
      requireIntroOffer: isAuthenticated && trialOffer?.introductoryUnitAmount != null,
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
    <div className="min-h-screen bg-slate-50"><SEO structuredData={prices?{"@context":"https://schema.org","@type":"SoftwareApplication",name:"RunAnalytics Premium",operatingSystem:"Web",applicationCategory:"HealthApplication",offers:Object.entries(prices).map(([period,cents])=>({"@type":"Offer",name:"Premium per "+period,price:cents/100,priceCurrency:"USD",url:"https://aitracker.run/pricing"}))}:undefined} title="RunAnalytics Pricing | Free Tools and Premium Coaching" url="https://aitracker.run/pricing"
      description="Compare free calculators, iPhone recording, Garmin summaries and your first eligible Strava analysis with ongoing sync and Premium coaching."/>
    <PublicHeader/><main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Choose how you want to run</h1>
      {prices&&<p className="mt-3 text-base font-medium">Standard web pricing: {formatTrialAmount(prices.month,"usd")}/month or {formatTrialAmount(prices.year,"usd")}/year. Eligible first-time subscribers can try Premium for 7 days with a card. Cancel before renewal to avoid a charge.</p>}
      <p className="mb-6 mt-3">Try a <a className="font-medium text-teal-800 underline" href="/sample-run-analysis">sample run analysis</a> before deciding. No login or card needed.</p>
      <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_1fr]">
        <section className="rounded-2xl border bg-white p-5 sm:p-7">
          <h2 className="text-xl font-bold">Who should stay free?</h2>
          <p className="mt-2">Stay free if you want to record runs, plan race splits or look back at your training.</p>
          <dl className="mt-5 divide-y text-sm leading-6">
            <div className="py-3"><dt className="font-bold text-teal-800">No account</dt>
              <dd>Manual <a className="underline" href="/running-pace-calculator">pace</a>, <a className="underline" href="/tools/race-split-calculator">split</a> and <a href="/tools/race-predictor" className="underline">race calculations</a>, shoe comparisons and sample analysis.</dd></div>
            <div className="space-y-2 py-3"><dt className="font-bold text-teal-800">Free account</dt>
              <dd>{access.account}</dd><dd>{access.strava}</dd><dd>{access.garmin}</dd><dd>{access.score}</dd>
              <dd>The <a href="/chrome-extension" className="underline">extension brief</a> is free during beta for matching activities.</dd></div>
            <div className="py-3"><dt className="font-bold text-orange-800">Premium or eligible trial</dt>
              <dd>Keep syncing new Strava runs, review deeper activity comparisons, build a plan and get ongoing coaching.</dd></div>
          </dl>
          <a className="inline-block py-3 font-semibold text-teal-800 underline" href="/tools">Continue with free tools</a>
        </section>
        <section id="web-offer" className="scroll-mt-24 rounded-2xl border border-orange-200 bg-white p-5 sm:p-7">
          <h2 className="text-xl font-bold">When is Premium useful?</h2>
          <p className="mt-2">When you want to compare each new effort with your recent training and decide what to run next.</p>
          {upgradeIntent && <div className="my-3 rounded-lg bg-orange-50 p-4" data-testid="upgrade-intent-banner">
            <p className="font-bold" data-testid="upgrade-intent-capability">{raceLabel?"Build your "+raceLabel+" plan":capabilityLabel(String(upgradeIntent.capability))}</p>
            <p className="my-2 text-sm" data-testid="upgrade-intent-benefit">{trialBenefit}</p>
            {upgradeIntent.source.startsWith("garmin_")&&<p>{access.garmin}</p>}
            <a href={racePlanOffer?DAY_SEVEN_RACE_REVIEW:upgradeIntent.returnTo} className="inline-block py-2 underline">Back to the feature</a>
          </div>}
          {checkoutCanceled&&<p role="status" className="my-3 rounded-lg bg-blue-50 p-3" data-testid="checkout-canceled-message">Checkout canceled. Nothing was charged. <a href="/tools" className="underline">Use free tools</a></p>}
          {isPremium?<div className="my-5" data-testid="current-plan-premium"><strong>Your Premium access is active.</strong>
            <a className="block py-3 text-teal-800 underline" href="/billing">Manage subscription</a></div>:<>
          <div className="my-5 flex gap-2">{(["monthly","annual"] as const).map(cycle=><button type="button" key={cycle}
            onClick={()=>selectBillingCycle(cycle)} aria-pressed={cycle===billingCycle} data-testid={"billing-"+cycle}
            className={"min-h-11 flex-1 rounded-lg font-semibold "+(cycle===billingCycle?"bg-slate-900 text-white":"bg-slate-100")}>{cycle==="monthly"?"Monthly":"Annual"}</button>)}</div>
          {checking?<p role="status">Checking your web price…</p>:!available?<p role="alert">Pricing is unavailable. <button className="min-h-11 underline" onClick={()=>{if(isAuthenticated)void quote.refetch();else void publicQuote.refetch();if(isAuthenticated)void client.invalidateQueries({queryKey:["/api/stripe/subscription"]});}}>Retry</button></p>:<>
            <div aria-live="polite"><p className="text-3xl font-bold">{regular}<span className="text-base"> / {period}</span></p>
              <p className="text-sm">{billingCycle==="annual"?"Full annual charge, billed once a year.":"Billed monthly."} Web subscriptions renew automatically.</p>
              {introductoryPrice&&<p className="mt-3 rounded-xl bg-orange-50 p-3 text-sm" data-testid="pricing-web-intro-offer">Web only: {introductoryPrice} for the first paid {period}, then {regular}/{period}. Eligible first-time subscribers through {WEB_INTRO_DEADLINE_LABEL}.</p>}
              {isAuthenticated?<TrialOfferDetails billingPeriod={billingCycle} className="mt-3" benefit={trialBenefit||"ongoing Strava analysis, coaching and training plans."}/>:<p className="my-4 text-sm">Eligible first-time subscribers pay {zero} today for 7 days, then {introductoryPrice||regular} on {chargeDate} if you start today. Without a trial, the regular price applies today. Card required. Cancel anytime in subscription settings before renewal. Checkout confirms eligibility, exact date and tax.</p>}
            </div>
            {isAuthenticated && <IntroVerification offer={trialOffer}/>}
            <Button className="mt-4 h-auto min-h-12 w-full whitespace-normal bg-orange-700 hover:bg-orange-800" onClick={()=>handleSubscribe()} disabled={checkout.isPending} data-testid={upgradeIntent?"upgrade-intent-subscribe":"subscribe-premium"}>{checkout.isPending?"Opening Checkout…":trialButtonLabel}</Button>
            {signedOutOffer&&<button className="mt-2 min-h-11 text-sm underline" onClick={()=>handleSubscribe(true)} disabled={checkout.isPending}>Continue as guest at {regular}/{period} without the offer</button>}
            {checkout.isError&&<p role="alert" className="mt-3 text-red-800">{checkout.error instanceof Error?checkout.error.message:"Checkout could not open."}</p>}
          </>}
          </>}
          <a className="mt-3 block py-3 text-teal-800 underline" href="/proactive-running-coach" data-testid="pricing-proactive-coach-link">See how WhatsApp coaching works</a>
        </section>
      </div>
      <p className="mt-6 text-sm"><a className="underline" href={APP_STORE_URL} rel={APP_STORE_LINK_REL}>Record for free on iPhone</a> · App Store pricing and cancellation are managed by Apple. <a className="underline" href="/contact">Ask a pricing question</a></p>
    </main><Footer/>
    </div>
  );
}
