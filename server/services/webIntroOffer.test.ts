import assert from 'node:assert/strict';
import test from 'node:test';
import { checkoutDiscountOptions, matchesWebIntroCoupon, webIntroOfferForPrice } from './webIntroOffer';

const beforeExpiry = Date.parse('2026-12-31T12:00:00.000Z');
const afterExpiry = Date.parse('2027-01-01T05:00:00.000Z');

test('first-time monthly subscribers receive the exact first-payment discount', () => {
  assert.deepEqual(webIntroOfferForPrice({ billingPeriod: 'monthly', regularUnitAmount: 799,
    currency: 'usd', firstTimeSubscriber: true, couponId: 'monthly-coupon', now: beforeExpiry }), {
    couponId: 'monthly-coupon', introductoryUnitAmount: 399, regularUnitAmount: 799,
    introductoryPayments: 1, offerEndsAt: '2027-01-01T05:00:00.000Z',
  });
});

test('the annual offer is not extended', () => {
  assert.equal(webIntroOfferForPrice({ billingPeriod: 'annual', regularUnitAmount: 7999,
    currency: 'usd', firstTimeSubscriber: true, couponId: 'annual-coupon', now: beforeExpiry }), null);
});

test('Stripe must verify the exact amount, one-month duration and closing date', () => {
  const coupon = { valid: true, amount_off: 400, currency: 'usd', duration: 'repeating',
    duration_in_months: 1, redeem_by: afterExpiry / 1000 - 1 };
  assert.equal(matchesWebIntroCoupon('monthly', coupon, beforeExpiry), true);
  for (const change of [{ valid:false }, { amount_off: 500 }, { duration_in_months: 2 }, { redeem_by: 0 }])
    assert.equal(matchesWebIntroCoupon('monthly', { ...coupon, ...change }, beforeExpiry), false);
  assert.equal(matchesWebIntroCoupon('monthly', coupon, afterExpiry), false);
});

test('existing subscribers, missing configuration, changed prices, and expired offers receive no coupon', () => {
  const base = { billingPeriod: 'monthly' as const, regularUnitAmount: 799,
    currency: 'usd', firstTimeSubscriber: true, couponId: 'monthly-coupon', now: beforeExpiry };
  assert.equal(webIntroOfferForPrice({ ...base, firstTimeSubscriber: false }), null);
  assert.equal(webIntroOfferForPrice({ ...base, couponId: undefined }), null);
  assert.equal(webIntroOfferForPrice({ ...base, regularUnitAmount: 699 }), null);
  assert.equal(webIntroOfferForPrice({ ...base, currency: 'eur' }), null);
  assert.equal(webIntroOfferForPrice({ ...base, now: afterExpiry }), null);
});

test('Checkout sends either a pre-applied coupon or a promotion-code field, never both', () => {
  assert.deepEqual(checkoutDiscountOptions('monthly-coupon'), { discounts: [{ coupon: 'monthly-coupon' }] });
  assert.deepEqual(checkoutDiscountOptions(), { allow_promotion_codes: true });
});
