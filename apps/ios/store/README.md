# Run Analytics | Storefront handoff • December 20, 2026

[Marketing review receipt](https://appstoreconnect.apple.com/apps/6813680941/distribution/reviewsubmissions/details/1b4346e1-8f19-4f93-993b-16438f655ebe) • [1.3 draft](https://appstoreconnect.apple.com/apps/6813680941/distribution/ios/version/inflight) • [Marketing pages](https://appstoreconnect.apple.com/apps/6813680941/distribution/productpages)

## Acquisition

Apple returned 1.2 (65) live, en-US only, no custom pages, active tests, events or app tags before work. Header artwork already present. 14 custom pages submitted alone. Each uses the approved screenshots (7 per gallery for two iPhone displays and iPad) and its own promotional message. They are English; translations are for the default 1.3 page. No paid acquisition, app submission or price change.

| Page | Current US keyword assignment | Lead screen | Future /open/ path |
|---|---|---|---|
| AI Running Coach | training | coach | coach |
| Marathon Training | marathon, endurance | progress | plan |
| Half Marathon | half | analysis | plan |
| 5K and 10K Training | 5k, 10k | race outlook | progress |
| Running Analytics | splits, heart, rate | progress | progress |
| GPS Run Tracker | jogging | GPS | run |
| Strava Integration | direct | eligible report | run |
| Garmin Integration | direct | progress | progress |
| Race Predictor | direct | race outlook | progress |
| Recovery Insights | recovery, sleep, hrv | progress | progress |
| Running Mileage | mileage, log | progress | progress |
| Voice Coach | direct | coach | coach |
| Year in Review | direct | recap | recap |
| iPad Running Dashboard | direct | progress | progress |

Activate the website branch codex/store-links-dec20 only for approved, enabled URLs where the storefront shows the expected creative. A redirect to the standard listing is not verification. Remove a failing intent from the verified set to fall back to default. No user identifiers or search strings in campaign URLs.

## 1.3 release checks

The English title and subtitle remain unchanged. The draft adds aitracker, race, predictor and voice in place of sleep, endurance, jogging and log in US English. When 1.3 is approved, check keyword assignments again, especially GPS (loses its only term), Recovery, Marathon and Mileage. Reassign race/predictor and voice to the corresponding pages when Apple offers them. Don't claim query ranking from assignment. Use App Analytics for product page views, first-time downloads and conversion by source and storefront, comparing equivalent periods. No /admin ASO.

en-US, en-GB, en-AU, es-ES, pt-BR, de-DE, it and ja metadata saved. The application remains English. Before app submission review localization with native readers, verify inherited media and update build-specific review notes for whichever build is ultimately chosen. Build 66 does not contain the code on this branch.

[Experiment](https://appstoreconnect.apple.com/apps/6813680941/distribution/optimization/961c1166-2f51-4320-bc49-5cd68bc65f1c) is not running. Original: free analysis; A: GPS; B: Coach, same underlying images. If started separately, 34/33/33 original/A/B. Measure first-time download conversion, not trial attribution. Avoid overlapping a release. Require Apple’s confidence signal and enough observations before adopting any variant.

[Event draft](https://appstoreconnect.apple.com/apps/6813680941/distribution/events/6849905254) and [featuring nomination draft](https://appstoreconnect.apple.com/apps/6813680941/distribution/nominations/edit/b940ad76-3285-4de9-bb48-969666866a9e) are linked. High-priority free Special Event, preview Jan 10 at 09:00 EST, Jan 11 09:00 to Jan 30 18:00 EST, 2027. The new seasonal split card requires 1.3. Do not submit the event against 1.2. No public app submission authorized. Verify territory availability and the working public https://new.aitracker.run/open/recap before publishing. If timing slips, revise drafts, don't promote an expired event. No new association paths until the supporting binary is released. Test cold/warm launches, authentication, active recording, voice, older binaries and browser fallback. No navigation should grant access or trigger purchases.

## Build 67 • TestFlight only

[Source](https://github.com/biserd/AIRunningTracker/commit/c74df6a) | [Independent UI tests](https://github.com/biserd/AIRunningTracker/actions/runs/50660822964) | [Release checks](https://github.com/biserd/AIRunningTracker/actions/runs/50660882944)

Test notes: On Run, tap Year in Review. With consistent 2026 distance in multiple months, check the quarter, halfway and final/latest months against the monthly chart. Change years and back; the normal summary must still work. Preview a poster and reel. Check a free report, close it, and return to Run. No prompt is guaranteed. No purchase required for the recap. No entitlement or price change.

The seasonal card applies Dec 20, 2026 through Jan 31, 2027 UTC. Month crossings use the runner’s aggregate distance in chronological order, never GPS or individual routes. January defaults to the previous year. The event changes neither share eligibility nor exports. A signed-in, idle runner can open the recap directly (one less in-app tap from the Run screen); a new runner must still authenticate, finish setup and have activity. Compare opens to completed recap views if measurable, never infer subscriptions from opens. Time to result and conversion lift unmeasured. Test actual Universal Links, assistive navigation, reduced motion and physical device behavior separately.

## Creative refresh (not submitted)

custom-page-localizations.csv: 14 rows in the table order above, seven additional locales. Native-reader QA before publication. compose-gallery.ps1 uses exported simulator screenshots, not generated UI. From the iOS checkout: ./apps/ios/store/compose-gallery.ps1 -CaptureRoot .build57 -Output .qa-cpp67. The numbered 1.2 capture set is for draft review; compare screens again with 1.3 before publishing, particularly the new recap. The first 14 pages stay in review. Once approved, verify links on each live storefront, enable only passing intents, then stage subsequent revisions. Do not roll gallery changes into the screenshot experiment or attribute any effect to those changes without a separate comparison.

[Unsigned simulator checks](https://github.com/biserd/AIRunningTracker/actions/runs/50654080925): iPhone 17 Pro and iPad Pro 13-inch (M5), selected XCTest and UI suites. Not live universal-link verification or a guaranteed StoreKit review prompt. VoiceOver, Reduce Motion and split-window behavior still need manual verification.

## Campaign artwork

Built-in image generation, exported as year-card.jpg (1920×1080) and year-detail.jpg (1080×1920). Shared prompt, followed respectively by “Landscape 2048x1152 exact 16:9” and “Portrait 1152x2048 exact 9:16”:

Use case: ads-marketing. Original Apple in-app event editorial artwork for Run Analytics Year in Review, no words anywhere. A fiery orange 6-lane running track forming an elegant oversized, gently banked looping oval on a cream paper field. A sparkling cascade of tiny orange and golden monthly-distance bars arcs out of the track like confetti above the bend; the bars feel like the track is turning into a chart. Bold, joyful, light-filled graphic cut-paper sculpture, subtle warm shadows, fine ivory lane markings, tactile grain, strong silhouette, ultramodern sports art direction, central focus, great at thumbnail scale. No people, numbers, text, city, logo, watermark or device frames.
