import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { WEB_INTRO_DEADLINE_LABEL } from "@shared/webIntroDeadline";
import { useWebIntroOfferWindow } from "@/hooks/useWebIntroOfferWindow";

export interface TrialOffer {
  billingPeriod: "monthly" | "annual";
  trialEligible: boolean;
  trialDays: number;
  estimatedFirstChargeAt: string | null;
  unitAmount: number;
  currency: string;
  introductoryUnitAmount?: number;
  regularUnitAmount?: number;
  introductoryPayments?: number;
  introOfferEndsAt?: string;
  verifyEmailOffer?: { amount: number; endsAt: string };
}

export function useTrialOffer(billingPeriod: "monthly" | "annual" = "monthly") {
  const { user, isAuthenticated } = useAuth();
  return useQuery<TrialOffer>({
    queryKey: ["/api/stripe/trial-offer", user?.id, billingPeriod, Boolean(user?.email)],
    enabled: isAuthenticated && Boolean(user?.id),
    staleTime: 60_000,
    retry: (count, error) => count < 1 && error.message !== "Sign in again to check your price.",
    queryFn: async () => {
      const response = await fetch(`/api/stripe/trial-offer?billingPeriod=${billingPeriod}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("auth_token")}` },
        credentials: "include",
      });
      if (response.status === 401) throw new Error("Sign in again to check your price.");
      if (!response.ok) throw new Error("Trial offer unavailable");
      return response.json();
    },
  });
}

export function formatTrialAmount(amount: number, currency: string): string {
  const formatter = new Intl.NumberFormat(undefined, { style: "currency", currency: currency.toUpperCase() });
  const divisor = 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2);
  return formatter.format(amount / divisor);
}

import { useState } from "react";
import { VerifiedEmailForm } from "./VerifiedEmailForm";
import { trackStarterAction } from "@/lib/starterJourney";

// Never treat the conditional price as an applied coupon. Both return tabs
// fetch the authenticated quote again before the user chooses Checkout.
export function IntroVerification({offer}: {offer?: TrialOffer}) {
  const {user}=useAuth();
  const [open,setOpen]=useState(false);
  const active=useWebIntroOfferWindow();
  const pending=offer?.verifyEmailOffer;
  if (!user || !offer?.trialEligible || !pending || !active ||
      !(pending.amount>0 && pending.amount<offer.unitAmount) || !(Date.parse(pending.endsAt)>Date.now())) return null;
  const price=formatTrialAmount(pending.amount,offer.currency);
  return <div className="mt-3 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-sm text-teal-950" data-testid="verify-intro">
    <p>First subscription? Verify your email to check for <strong>{price} for month one</strong>, then {formatTrialAmount(offer.unitAmount,offer.currency)}/month. Ends {WEB_INTRO_DEADLINE_LABEL}.</p>
    <button type="button" aria-expanded={open} className="min-h-11 text-left font-semibold underline" onClick={()=>{
      if (!open) trackStarterAction(user.id,"intro_verify_opened");
      setOpen(!open);
    }}>{open?"Skip verification and keep the regular price":"Check my "+price+" offer"}</button>
    {open && <VerifiedEmailForm onVerified={()=>trackStarterAction(user.id,"intro_verified")} />}
  </div>;
}

export function TrialOfferDetails({
  benefit,
  billingPeriod = "monthly",
  compact = false,
  className = "",
}: {
  benefit: string;
  billingPeriod?: "monthly" | "annual";
  compact?: boolean;
  className?: string;
}) {
  const { isAuthenticated } = useAuth();
  const launchWindow = useWebIntroOfferWindow();
  const { data: offer, isLoading } = useTrialOffer(billingPeriod);
  const { data: publicOffer } = useQuery<{ active: boolean; introductoryUnitAmount?: number; regularUnitAmount?: number; currency?: string }>({
    queryKey: ['/api/stripe/web-intro-offer', billingPeriod],
    enabled: !isAuthenticated,
    staleTime: 60_000,
    queryFn: async () => {
      const response = await fetch(`/api/stripe/web-intro-offer?billingPeriod=${billingPeriod}`);
      if (!response.ok) return { active: false };
      return response.json();
    },
  });
  const interval = billingPeriod === "annual" ? "year" : "month";
  const amount = offer ? formatTrialAmount(offer.unitAmount, offer.currency) : null;
  const introductoryAmount = launchWindow && offer?.trialEligible && offer.introOfferEndsAt && Date.parse(offer.introOfferEndsAt)>Date.now() && offer.introductoryUnitAmount != null
    ? formatTrialAmount(offer.introductoryUnitAmount, offer.currency) : null;
  const freeAmount = offer ? formatTrialAmount(0, offer.currency) : "$0";
  const chargeDate = offer?.estimatedFirstChargeAt
    ? new Date(offer.estimatedFirstChargeAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })
    : null;

  return (
    <div className={`rounded-xl border border-orange-200 bg-white/85 p-4 text-sm text-gray-800 ${className}`} data-testid="trial-offer-details">
      <p className="font-semibold text-gray-950">Premium unlocks {benefit}</p>
      {compact && offer?.trialEligible ? (
        <p className="mt-3"><strong className="text-orange-700">{freeAmount} today.</strong> Your {offer.trialDays}-day trial starts when you complete Checkout.</p>
      ) : offer?.trialEligible && amount && chargeDate ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <p><span className="font-bold text-orange-700">{freeAmount} today</span> · Your {offer.trialDays}-day trial starts when you complete Checkout.</p>
          <p><span className="font-bold">Estimated first charge: {chargeDate}</span> · {introductoryAmount
            ? `${introductoryAmount} for the first paid ${interval}, then ${amount}/${interval}. Ends ${WEB_INTRO_DEADLINE_LABEL}.`
            : `${amount}/${interval} after that.`}</p>
        </div>
      ) : offer && amount ? (
        <p className="mt-3">This account has used its free trial. {amount} is due today, then {amount}/{interval}.</p>
      ) : launchWindow && !compact && !isAuthenticated && publicOffer?.active && publicOffer.introductoryUnitAmount != null && publicOffer.regularUnitAmount != null ? (
        <p className="mt-3">Sign in to check eligibility for {formatTrialAmount(publicOffer.introductoryUnitAmount, publicOffer.currency || 'usd')} for the first paid {interval}, then {formatTrialAmount(publicOffer.regularUnitAmount, publicOffer.currency || 'usd')}/{interval}.</p>
      ) : (
        <p className="mt-3 text-gray-600">{isLoading ? "Checking your trial and price…" : "Secure Checkout will confirm your price and first charge date before you pay."}</p>
      )}
      <p className="mt-2 text-xs text-gray-600">{compact
        ? "Cancel anytime. A payment method is required. Review the price and renewal terms in Checkout."
        : "Cancel anytime in subscription settings. A payment method is requested at Checkout; Stripe confirms the exact charge date and any tax before you finish."}</p>
    </div>
  );
}
