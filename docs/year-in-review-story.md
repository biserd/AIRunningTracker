# Year in Review story

Runners can see what they did this year, how they got there, and how it compares with their previous year. The recap remains private and free after sign-in; it has no upgrade prompt, payment step, or share/export path.

## Journey

- **First useful result:** From Dashboard on web or Progress on iPhone/iPad, opening the recap is still one action and one screen. The year and overview are preselected; no new input is required. The existing web banner sends signed-out runners to sign-in with the recap return path. The time to first result has not been measured with live accounts.
- **Explore:** Advance one chapter at a time or jump using the chapter picker. The web also accepts touch swipe and keyboard arrow navigation; native uses system paging with explicit buttons as an alternative. No autoplay. Reduce Motion uses direct chapter changes on native and suppresses the transition on web.
- **Recover:** Select the other year if no runs are available, or retry a failed network load. The web aborts the abandoned fetch when switching years. Native validates account/year before showing a response and allows pull to refresh.

## Chapters

1. Overview: total distance, moving time, runs, and active days.
2. Momentum: monthly distance or runs, with exact values available separately.
3. Rhythm: runs by weekday, active weeks, and consecutive active weeks.
4. Long runs: longest and average distance, biggest week, and counts by distance band.
5. Pace & climb: moving pace weighted by measured distance, total recorded ascent, and the measurement coverage of each.
6. Year over year: same-period mileage, run counts, and cumulative monthly charts when prior runs are available.

## Rules and checks

The existing owner-scoped endpoint preserves its original fields and adds the optional story object. It reads a bounded two-year window for comparison, retains source deduplication, and sends only aggregates. Dates and Monday-based weeks use UTC. A current year compares to the same UTC month, day and time last year; Feb 29 maps to Feb 28 when the preceding year has no leap day. A missing measurement is not zero. Incomplete or disconnected history is not treated as a fitness change.

Run the shared aggregation, feed, banner and billing regression tests with Node 22, and use the local-only `scripts/preview-year-in-review.ts` after a production build to exercise the web story with synthetic data. Native simulator tests cover free access, forward/backward chapter navigation, the terminal button state, regular appearance, and a dark accessibility-size layout. True VoiceOver and multitasking should also be checked on device before claiming full accessibility validation. No new analytics or production conversion claims are included.

## Web production release (December 5, 2026)

Application source `5e0485f`, production Worker `4cf36c8d-6287-41b7-849c-56fe1a4bd1eb`, container 99. The existing release refresh mechanism switches the running container to the new immutable image. Verified the six-chapter recap bundle and homepage link on production, that the signed-out endpoint returns HTTP 401, and that the released shoe finder still serves its example. The combined application build and 34 targeted tests passed. No database migrations, pricing changes, or native release.
