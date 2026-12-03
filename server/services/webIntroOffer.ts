export type WebBillingPeriod = 'monthly' | 'annual';

import { WEB_INTRO_OFFER_ENDS_AT, WEB_ANNUAL_INTRO_OFFER_ENDS_AT } from '../../shared/webIntroDeadline';
export { WEB_INTRO_OFFER_ENDS_AT };

const WEB_INTRO_PRICES = {
  monthly: { regular: 799, introductory: 399, payments: 1 },
  annual: { regular: 7999, introductory: 3999, payments: 1 },
} as const;

/** The coupon is redeemed when Checkout creates a subscription, not when its trial ends. */
export function webIntroOfferForPrice({
  billingPeriod,
  regularUnitAmount,
  currency,
  firstTimeSubscriber,
  couponId,
  now = Date.now(),
}: {
  billingPeriod: WebBillingPeriod;
  regularUnitAmount: number;
  currency: string;
  firstTimeSubscriber: boolean;
  couponId?: string;
  now?: number;
}) {
  const expected = WEB_INTRO_PRICES[billingPeriod];
  const offerEndsAt = introOfferDeadline(billingPeriod);
  if (!firstTimeSubscriber || !couponId || now >= Date.parse(offerEndsAt) ||
      currency.toLowerCase() !== 'usd' || regularUnitAmount !== expected.regular) return null;
  return {
    couponId,
    introductoryUnitAmount: expected.introductory,
    regularUnitAmount: expected.regular,
    introductoryPayments: expected.payments,
    offerEndsAt,
  };
}

export function introOfferDeadline(billingPeriod: WebBillingPeriod) {
  return billingPeriod === 'monthly' ? WEB_INTRO_OFFER_ENDS_AT : WEB_ANNUAL_INTRO_OFFER_ENDS_AT;
}

export function matchesWebIntroCoupon(billingPeriod: WebBillingPeriod, coupon: {
  valid: boolean; amount_off: number | null; currency: string | null;
  duration: string; duration_in_months: number | null; redeem_by: number | null;
}, now = Date.now()) {
  const {regular, introductory} = WEB_INTRO_PRICES[billingPeriod];
  const cutoff = Date.parse(introOfferDeadline(billingPeriod));
  return now < cutoff && coupon.valid && coupon.currency === 'usd' &&
    coupon.amount_off === regular - introductory && coupon.duration === 'repeating' &&
    coupon.duration_in_months === (billingPeriod === 'monthly' ? 1 : 12) &&
    (coupon.redeem_by === cutoff / 1000 || coupon.redeem_by === cutoff / 1000 - 1);
}
export function configuredWebIntroCoupon(billingPeriod: WebBillingPeriod): string | undefined {
  return process.env[billingPeriod === 'monthly'
    ? 'STRIPE_WEB_INTRO_MONTHLY_COUPON'
    : 'STRIPE_WEB_INTRO_ANNUAL_COUPON'];
}

/** Stripe rejects a Session that specifies discounts and allow_promotion_codes together. */
export function checkoutDiscountOptions(couponId?: string) {
  return couponId
    ? { discounts: [{ coupon: couponId }] }
    : { allow_promotion_codes: true };
}
