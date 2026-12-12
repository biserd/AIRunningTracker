import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DirectCheckoutButton } from "@/components/DirectCheckoutButton";
import { TrialOfferDetails, useTrialOffer } from "@/components/TrialOfferDetails";
import { useSubscription } from "@/hooks/useSubscription";
import { useStarterVisibility } from "@/hooks/useStarterVisibility";
import { trackStarterAction } from "@/lib/starterJourney";
import { buildUpgradeUrl } from "@shared/upgradeIntent";

interface Props {
  userId: number;
  activityId: number;
  nextRun?: boolean;
}

// Deliberately mount checkout only after the runner requests ongoing coaching.
// Reuse the existing monthly Stripe offer, verified eligibility, and return path.
export function CoachingOffer({ userId, activityId, nextRun, source }: Omit<Props,"userId"> & {
  userId?: number;
  source?: "locked_activity" | "activity_deep_dive";
}) {
  const { data: offer, isLoading, isError, refetch } = useTrialOffer();
  const visible = useStarterVisibility(userId, "coaching_offer_visible");
  const upgradeUrl = buildUpgradeUrl({
    source: source ?? (nextRun ? "dashboard_next_run" : "free_analysis_result"),
    capability: source === "locked_activity" ? "unlimited_history" : "activity_deep_dive",
    benefitKey: source ? "activity_history" : "activity_comparison", activityId,
    returnTo: "/activity/" + activityId + "?view=analysis",
  });
  if (isLoading) return <p role="status">Checking your price and trial eligibility…</p>;
  if (isError || !offer || !(offer.unitAmount > 0) || !offer.currency ||
      (offer.trialEligible && (!offer.estimatedFirstChargeAt || !(offer.trialDays > 0)))) {
    return <div role="status">Pricing is unavailable. <button className="min-h-11 underline" onClick={() => refetch()}>Try again</button></div>;
  }
  return <div className="space-y-3" data-testid="coaching-offer">
    {!source && <p className="text-sm">Your original analysis stays free. You don’t need to subscribe to revisit it.</p>}
    <div ref={visible}>
      <TrialOfferDetails benefit={nextRun
        ? "the full analysis of this run, with pacing details and a coaching recommendation for your next session."
        : "coaching for each new Strava run, so you can compare efforts and decide what to do next."} />
    </div>
    <DirectCheckoutButton upgradeUrl={upgradeUrl} onBeforeCheckout={() => trackStarterAction(userId, "coaching_checkout_clicked", {
      offer: offer.trialEligible ? "trial" : "monthly",
    })}>
      <Button className="h-auto min-h-11 w-full whitespace-normal bg-orange-700 hover:bg-orange-800 sm:w-auto"
        data-testid={source === "locked_activity" ? "button-upgrade-locked-activity" : "activity-premium-upsell-cta"}>
        {offer.trialEligible ? "Start my " + offer.trialDays + "-day trial" : "Continue to monthly checkout"}
      </Button>
    </DirectCheckoutButton>
  </div>;
}

export function ContinueCoaching(props: Props) {
  const [expanded, setExpanded] = useState(false);
  const { isFree, isLoading, error } = useSubscription();
  if (isLoading || error || !isFree) return null;
  return <div className="space-y-3" data-testid="continue-coaching">
    <Button variant="outline" className="h-auto min-h-11 w-full whitespace-normal border-orange-300 text-orange-900 sm:w-auto"
      aria-expanded={expanded} onClick={() => {
        if (!expanded) trackStarterAction(props.userId, "coaching_requested");
        setExpanded(!expanded);
      }}>
      {expanded ? "Keep using the free version" : props.nextRun ? "Analyze this run with Premium" : "Get ongoing coaching with Premium"}
    </Button>
    {expanded && <CoachingOffer {...props} />}
  </div>;
}
