import { Button } from "@/components/ui/button";
import { DirectCheckoutButton } from "@/components/DirectCheckoutButton";
import { TrialOfferDetails, useTrialOffer } from "@/components/TrialOfferDetails";
import { useSubscription } from "@/hooks/useSubscription";
import { useStarterVisibility } from "@/hooks/useStarterVisibility";
import { trackStarterAction } from "@/lib/starterJourney";
import { buildUpgradeUrl } from "@shared/upgradeIntent";

interface Props {
  userId: number;
  activityId?: number;
  nextRun?: boolean;
  dashboard?: boolean;
  garmin?: {url:string; benefit:string};
}

// Display directly below a real report, or when a locked run is requested.
// Reuse the existing monthly Stripe offer, verified eligibility, and return path.
export function CoachingOffer({ userId, activityId, nextRun, source, dashboard, garmin }: Omit<Props,"userId"> & {
  userId?: number;
  source?: "locked_activity" | "activity_deep_dive";
}) {
  const { data: offer, isLoading, isError, refetch } = useTrialOffer();
  const visible = useStarterVisibility(userId, "coaching_offer_visible", offer?.trialEligible ? "trial" : "monthly");
  const upgradeUrl = garmin?.url ?? buildUpgradeUrl({
    source: source ?? (nextRun ? "dashboard_next_run" : dashboard ? "dashboard_free_analysis" : "free_analysis_result"),
    capability: source === "locked_activity" ? "unlimited_history" : "activity_deep_dive",
    benefitKey: source ? "activity_history" : "activity_comparison", activityId,
    returnTo: dashboard ? "/dashboard" : "/activity/" + activityId + "?view=analysis",
  });
  if (isLoading) return <p role="status">Checking your price and trial eligibility…</p>;
  if (isError || !offer || typeof offer.trialEligible !== "boolean" || !(offer.unitAmount > 0) || !/^[a-z]{3}$/i.test(offer.currency || "") ||
      (offer.trialEligible && (!offer.estimatedFirstChargeAt || !Number.isFinite(Date.parse(offer.estimatedFirstChargeAt)) || !(offer.trialDays > 0)))) {
    return <div role="status">Pricing is unavailable. <button className="min-h-11 underline" onClick={() => refetch()}>Try again</button></div>;
  }
  return <div className="space-y-3" data-testid="coaching-offer">
    {!source && !garmin && <p className="text-sm">Your original analysis stays free. You don’t need to subscribe to revisit it.</p>}
    <div>
      <TrialOfferDetails benefit={garmin ? garmin.benefit : nextRun
        ? "the full analysis of this run, with pacing details and a coaching recommendation for your next session."
        : "coaching for each new Strava run, so you can compare efforts and decide what to do next."} />
    </div>
    <div ref={visible}>
      <DirectCheckoutButton requireTrial={offer.trialEligible} requireIntroOffer={offer.introductoryUnitAmount != null && Date.parse(offer.introOfferEndsAt || "") > Date.now()} upgradeUrl={upgradeUrl} onBeforeCheckout={() => {
        if (garmin) trackStarterAction(userId,"garmin_plans");
        trackStarterAction(userId, "coaching_checkout_clicked", { offer: offer.trialEligible ? "trial" : "monthly" });
      }}>
      <Button className="h-auto min-h-11 w-full whitespace-normal bg-orange-700 hover:bg-orange-800 sm:w-auto"
        data-testid={source === "locked_activity" ? "button-upgrade-locked-activity" : "activity-premium-upsell-cta"}>
        {offer.trialEligible ? "Start my " + offer.trialDays + "-day trial" : "Continue to monthly checkout"}
      </Button>
      </DirectCheckoutButton>
    </div>
  </div>;
}

export function ContinueCoaching(props: Props) {
  const { isFree, isLoading, error } = useSubscription();
  if (isLoading || error || !isFree) return null;
  return <section className="space-y-2 border-t border-orange-200 pt-4" data-testid="continue-coaching">
    <h3 className="text-lg font-bold text-gray-950">{props.nextRun ? "See what changed on this run" : "Get this breakdown after every run"}</h3>
    <CoachingOffer {...props} />
  </section>;
}
