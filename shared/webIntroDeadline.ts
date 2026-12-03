// Stripe's coupon editor stores the beginning of the selected minute.
// December 31 at 11:59 p.m. in America/New_York.
export const WEB_INTRO_OFFER_ENDS_AT = '2027-01-01T04:59:00.000Z';
export const WEB_INTRO_OFFER_STARTS_AT = '2026-12-02T05:00:00.000Z';
export const WEB_ANNUAL_INTRO_OFFER_ENDS_AT = '2026-12-01T05:00:00.000Z';
export const WEB_INTRO_DEADLINE_LABEL = 'December 31 at 11:59 p.m. ET';
export const webIntroCutoff = Date.parse(WEB_INTRO_OFFER_ENDS_AT);
export const webIntroStart = Date.parse(WEB_INTRO_OFFER_STARTS_AT);
export const webIntroOpen = (now = Date.now()) => now >= webIntroStart && now < webIntroCutoff;
