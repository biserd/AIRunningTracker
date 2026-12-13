# Garmin-only first run · December 13, 2026

Status: development changes, **not deployed**. This does not change a submitted binary, prices, trial terms, or entitlements.

## What changes

| Situation | Before | Now |
| --- | --- | --- |
| New watch connection, no runs | Waiting for a future sync without a comparable result | Open a clearly labeled example in one tap, switch between 5K and 10K, or open the free race predictor in one tap. These are not personal results. |
| A qualifying watch run arrives | Basic preview | The web panel refreshes while waiting and announces the first result. On iOS, use the normal feed refresh. Open the corresponding run or recovery in one tap. When recording, the phone controls retain priority. |
| Returning Garmin web runner on a new Apple device | Risk of signing up again | Use the existing-account link on the app sign-in screen, authorize the original Garmin identity in a browser, verify an email if missing, then sign in to the app by that email. This is account recovery, not a new native OAuth provider. |
| Free runner exploring plans | Unclear what a subscription changes | A plan link after a real result only; no new direct checkout on page load. The existing plan flow uses runner-entered goals. The report remains free. |
| Runner wants an alert | No first-report subscription | Separate optional web request with a 30-day expiry, only after platform and product approval. Off by default. |

The watch report uses a positive recorded duration, at least 1 km, and a start within the past 30 days. It compares pace against the most recent earlier run within ±20% of the selected distance. Times are rounded per unit, not treated as a fitness diagnosis. A first run is a benchmark, not an invented improvement. Totals reflect only records available in the current feed (web: latest 100), not a claim about unimported history. There is no route, location or health transfer to AI, email or analytics.

## Measurement

Open **Admin → Dashboard Conversion → Garmin only · first 7 days**. First-party actions: `garmin_waiting`, `garmin_sample`, `garmin_predictor`, `garmin_report`, `garmin_details`, `garmin_plans`. Use the existing connection, date, device and audience filters. They measure free **web** dashboard visitors, not App Store purchases. Only a visible result (50% in view for one second) counts, not a mount or example. "Opened race predictor" means the outbound action, not a completed estimate.

Measure waiting → report and report → plans → checkout → Stripe trial separately. Match the recorded checkout reference; fall back to the same source only when both references are missing. Deduplicate by account across sessions. Always allow the seven-day window to mature. Existing free-analysis events have different semantics; use the Garmin panel for watch results, not the general AI-analysis count. Older events cannot reconstruct historical views. No uplift is established by these tests.

## Release order and safety

1. Deploy the web client and backend together **before** distributing the native build. Check that `/auth?redirect=%2Fdashboard%3Fsetup%3Dgarmin-email` shows only existing-account Garmin access, unknown identities cannot sign up here, and the consented connection returns to the original account. Existing email and Strava access still work. Exercise on a test runner's physical watch and phone before general release.
2. For optional web notifications, review the first-report purpose with Garmin. Apply `apps/d1-migration/migrations/0049_garmin_first_report_alerts.sql` to the existing application D1 via the normal migration procedure before enabling. Default for `GARMIN_FIRST_REPORT_ALERTS_APPROVED` is off. Leave off until approved, including in staging. This is independent of recovery marketing campaigns. An email is neither required to see the report nor automatically subscribed.
3. Only when approved and tested, explicitly set the flag to true on the backend with Garmin sync and Cloudflare mail available. Verify the maintenance worker. It handles at most five due requests per pass. Require explicit opt-in at email verification plus a separate request, a valid connection, and clear suppression checks. Do not bulk-enroll anyone. Exercise unsubscribe, cancellation, and email change. The queue stores user ID, request/expiry and state only. Ambiguous delivery is not retried. Disable the flag to pause sending; clear outstanding requests under change control before re-enabling if they must not resume.
4. Keep historical pulls, AI processing of Garmin data and shareable Garmin recaps disabled. No changes to provider quotas, billing, or subscription configuration. Roll back with the preceding client/server and leave the inert migration in place.

See [registration notes](garmin-rich-details-20261108.txt) and [Garmin onboarding boundaries](garmin-onboarding-20261109.md).

## Verification

- Focused Node suite: 100 passing tests across Garmin, web SSR, verified email, starter journeys and dashboard conversion. Use Node 24 with tsx and the repository test fixtures. Vite production build succeeded locally. The repository-wide TypeScript check still reports 36 diagnostics outside these files.
- To repeat browser checks, pass a local Vite build folder to `node --import tsx scripts/verify-garmin-first-run.ts`, `scripts/verify-dashboard-conversion.ts` and `scripts/verify-member-dashboards.ts`. Synthetic sessions on loopback only. Checked 375/1280 runner flow including the automatic first-report transition, 390/1440 admin and 390/1366 member screens.
- [Unsigned native simulator run](https://github.com/biserd/AIRunningTracker/actions/runs/49178027360): use the individual job results and attached captures. Fixture flows cover connection, recovery, first-run comparison and opening the original run at accessibility size. No App Store or TestFlight release is part of this verification.
- Still manual: real watch sync and browser-to-device email verification, VoiceOver, Reduce Motion, iPad resizing, and real provider delivery. A simulator and synthetic web data do not prove conversion or real-world delivery.

## Garmin partner request (draft only, not sent)

Subject: RunAnalytics — confirm historical access and permitted first-run features

Hello Garmin Connect Developer Program team,

Big Apple Digital operates RunAnalytics at https://aitracker.run. We would like to improve the first experience for runners using only Garmin Connect. Could you confirm the following separately for our existing registration?

1. Can we request an initial backfill of the past 30 days of running summaries for a newly consenting runner? If not, which registration or review would we need? Please confirm supported time windows, consent, limits, and deletion requirements.
2. May we send a runner-requested one-time “Your report is ready” email, without any run, health, location or device data, through our existing Cloudflare mail service? The message would link to the sign-in-protected dashboard.
3. Is user-initiated AI analysis of Garmin-derived data permitted with explicit, separate permission? Please specify whether third-party processing without training or retention is allowed and any required review.
4. May a runner choose to export and share a personal recap containing aggregate mileage and run counts with no route or start location? Please specify branding and attribution requirements.

We have not enabled these uses for Garmin in this release. Please confirm any additional documentation or approvals needed for each option.

Thank you,
Big Apple Digital · hello@aitracker.run
