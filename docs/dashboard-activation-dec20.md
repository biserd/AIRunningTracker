# Web activation • 2026-12-20

Source 88585ab; Worker cb757dc0-62d5-4a22-8350-26e8c0c63f1c.
No migration. No change to price IDs, coupons, eligibility policy, trial length or entitlements.

## Flow and verification

- Previously: from first Strava dashboard, enter email, request a link, open it in the inbox, return, select analysis, expand coaching, select checkout. Now: no input and zero clicks for the first report after a qualifying import, one click for hosted Checkout. Optional Deep Dive opens the same free run. Import latency depends on the provider and was not measured.
- Garmin: no analysis offer until a qualifying synced run. Use rules-based comparisons only. The trial is for training plans, not AI on Garmin activity. The app handoff still supports deliberate mailbox verification.
- Billing email stays with the Stripe Customer linked to the runner. A successful subscription Checkout with a contact records presence only. Never treat a Checkout address as a sign-in, a verified account address, or marketing consent. Email-dependent introductory discounts still require the existing eligibility checks.
- Admin: dashboard views, visible analysis and end of summary, trial vs monthly offer visibility, click, eligible Checkout session and confirmed subscription trial. Exposure requires half the tracked element visible for one second. A click or an invoice is not itself a trial. Use unique non-admin runners with full 7-day follow-up for conversion. Report visibility is now inline, not evidence of a click.
- For paid conversion, require a positive paid recurring invoice for that subscription within 30 days. One event per subscription across invoice event types and renewals. No historical invoice backfill; historical status changes are not payments. Do not interpret partial cohorts as lift.
- Verification: run the runner-activation, garmin-first-run, member-dashboards and dashboard-conversion verifiers in scripts with the production argument. Chrome loads public assets only and intercepts API calls using synthetic accounts. Real OAuth, cards, email delivery and a live paid renewal are outside these checks.

