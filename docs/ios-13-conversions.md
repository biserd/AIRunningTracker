# Run Analytics 1.3 · native conversion

App branch codex/ios-13-conversion at dd3aa20, based on the 1.2 poster build. [Simulator evidence](https://github.com/biserd/AIRunningTracker/actions/runs/50648400050) · [TestFlight 66](https://github.com/biserd/AIRunningTracker/actions/runs/50649511854).
Admin/API cef51cd, D1 0050, production Worker 63b73ee9-b380-46fc-8462-dd897ed4085c.

## From Run, already authenticated

| Task | 1.2 | 1.3 |
| --- | --- | --- |
| Read an eligible Strava insight and next step | 1 tap, 2 screens | 0 taps, 1 screen |
| Read the full Strava breakdown | 1 tap | 1 tap |
| Open Apple purchase confirmation after a report | No direct action on the free Strava report. Garmin: plans, select, continue | 1 tap monthly, 2 annual, then Apple confirmation |
| Continue from confirmed Garmin setup | Explicit continue | Automatic after connection status confirms |

No additional email fields. Existing account verification, provider consent and Apple's final approval remain necessary. No offer in the Garmin waiting/sample state. Use the signed-in runner's goal, not Garmin activity, for the plan offer. No pricing or access changes.

## Measurement

In /admin?section=conversion, Apple uses the date filter only (ET). Per-screen unique non-admin users by action. Offscreen prefetch is not an impression. Intent logs are best effort and deduplicated per runner, screen, action and plan per UTC hour. They do not prove billing or attribution. Test builds can contribute UI activity. No route, activity, message, email or payment details in action payloads.

The ledger observes Apple-verified production transactions only for conversion, independent of client activity. First positive payment on the original transaction or after a recorded trial in the same chain counts. Sandbox, family sharing, revoked purchases and zero-price non-trial offers are not payments. No inference from prior entitlement status. Restores can add signed historical facts at the original transaction date. No bulk backfill.

Compare equivalent acquisition windows once enough data is available. For the 30-day conversion rate select a 90-day window: denominator is unique runners whose observed trial started 30+ days ago in that period; numerator requires a payment within 30 days. Monitor refunds, retry errors, report reach and dismissals separately. Avoid comparing incomplete cohorts or attributing lift to the design from fixture counts.

Targeted tests: iPhone 17 Pro and iPad Pro 13-inch (M5), including dark accessibility-size report, free breakdown, monthly offer, dismissal, Garmin waiting/summary and existing plan screens. Verify real StoreKit confirmation, renewal, VoiceOver, Reduce Motion and narrow iPad multitasking on devices. Time to result, real purchase completion and conversion lift are unmeasured.
