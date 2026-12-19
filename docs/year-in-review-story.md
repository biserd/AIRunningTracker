# Year in Review: story and posters

Shipped scope: web, for any signed-in runner with saved runs, independent of Premium. No database or billing changes. An empty recap explains which data can appear; an unavailable recap can be retried.

- Dashboard to first highlight: one click before and after. The old first frame was a totals grid; the new first frame immediately says what stood out and shows a supporting fact.
- First frame to share: click Make a poster, optionally choose Stories, then share or download. There is no completion or checkout requirement. The existing six analytical views remain under Explore the numbers.
- Story sections and factual wording derive from saved aggregates; a thin history skips unsupported beats. The recap marks partial years and uses comparable cutoffs for year-over-year distance.
- The authenticated editorial endpoint uses GPT-6 Luna on the Responses API, with a small structured allowlist, 2.2-second timeout, and per-process caching and deduplication. The prompt is globally identical and carries no runner data. A local closing line is available immediately regardless of model access.
- Social images compose exact display values over one static ImageGen asset, locally in the browser. No user image, route, name, location, activity title or heart rate goes to the model or onto the poster. No automatic share/upload.
- Formats: Feed PNG 1080 × 1350 and Stories PNG 1080 × 1920. Web Share is used only for browsers supporting PNG attachment sharing; Download remains available.
- Usage impact and time to first meaningful result have not been measured. Verify first frame and exports with the free local fixture; verify public asset plus 401 privacy boundary on the deployed release. Native iOS/iPadOS release is separate.

Artwork: `client/public/year-review-dusk-v1.jpg`. Generated with the built-in OpenAI ImageGen tool, then encoded to JPEG. Prompt: photorealistic editorial running campaign; anonymous runner from behind on a winding mountain road at dusk; low/right runner and burnt-orange sunset; dark charcoal upper negative space and foreground for later text; subtle film grain; no text, letters, routes, numbers, landmarks, logos, or watermark; safe for both feed and Stories framing.

Production verification, December 5, 2026: source `48b2d6c`, Worker `8be6a242-fdf7-4ece-af16-1d43b48bc533`, container v100 (`sha256:38af5ab2208d670fa48ba16b1c4b60e675ecd0a02609c66cc738d8d81d8d1afb`). The public web check verified the final recap bundle, JPEG, homepage link, unchanged shoe finder, and 401 on both private routes. Chrome desktop and mobile-size tests use synthetic free-account data. A signed-in production model call and a physical iPhone share sheet were not tested.

## City artwork and effort milestones

The first result is still one click from the dashboard. The optional Artwork city picker changes the scene without a separate page, new account setting, geolocation permission, or third-party request. The choice is reused in the Feed and Stories previews and stays in the current recap visit. It describes the artwork, not the runner's city or any real run. No city is inferred from run data or printed on the poster.

The built-in OpenAI ImageGen tool produced four editorial running backgrounds in `client/public/year-review-{new-york,london,san-francisco,tokyo}-v1.jpg`. Each prompt requested one anonymous runner from behind on a city scene, dark top and bottom for text, central safe framing for 4:5 and 9:16, and no words, logos, map, or watermark. Scenes: bronze dawn on the New York waterfront; mist and copper lights on London's Thames; coastal fog with the Golden Gate Bridge; and a blue-hour Tokyo river path with a distant red tower. The existing mountain scene remains the default.

- Private effort chapter: cumulative recorded ascent, an approximate Everest height comparison above one quarter of Everest, recorded steps or cadence × duration, and device-reported workout calories. Coverage is explicit. No all-day health steps, missing-value extrapolation, calorie estimation, or model input.
- First-party optional measurements are accepted on existing phone run ingestion; older builds still send only the existing measurements. Private Garmin cadence/calories require an active connection with Activity Export, and matched copies aren't counted twice. New Strava step/calorie fields are not read. Existing private ascent remains available; no new provider-derived climb, steps or calories are added to exports.
- Both poster formats can show first-party recorded ascent, or a clearly marked self-reported total entered in the poster editor. That entry is local to the open editor and is not stored or sent to the server. Older poster fields are unchanged. No native binary or data migration is part of this release.
- The Everest comparison uses cumulative vertical gain divided by 8,848.86 m, Everest's official summit elevation above sea level. It does not represent summiting Everest. Source: [Nepal Survey Department](https://giwmscdntwo.gov.np/media/pdf_upload/sd%20journal%202078_yvrpebb.pdf#page=73).

Verified production release: source `e406554`, Worker `9d127683-7317-485e-a45f-713502fa3190`, container v101 (`sha256:d67b33216ee2558f5993e216c438f767f2967c9f5ff67490b8620158ff3a034a`), and public chunk `year-in-review-WYgUitII.js`. All four JPEGs and both auth gates passed on production. The 42-test regression suite and Chrome desktop/mobile fixtures passed, including city switches, Geo API non-use, exact PNG dimensions, eligible climb, imported climb omission, and the manually entered alternative.

## Integrated analytics chapters

- Before: From the opening, users had to open a separate analytics disclosure and change its chapter selector to reach the monthly chart. After: the monthly chart is one **Continue story** action away. It toggles distance and run count, and exact data remains in an optional accessible table. Weekday rhythm, distance mix, effort and comparable year-over-year data each appear in the main sequence. The main chapter selector jumps directly to any available chapter.
- On the poster, a compact monthly chart appears automatically when there are first-party RunAnalytics recordings with distance in two or more months. The chart is explicitly labeled as a subset of the overall totals. No expanded export of Strava/Garmin data, calorie or step counts, or identifying data. The same rules apply to the Feed and Stories sizes. The existing first-party or self-reported climb rule is unchanged.
- Verified on production December 5, 2026: source `f84cfe5`, Worker `04b75dc6-6553-486a-9704-1a303de79363`, container v102 (`sha256:6bdf0a41c23dc0ee94d26dbddb57564de024908b798ca390fdcd2668f19b433b`), and public chunk `year-in-review-DLFmhRF4.js`. Both recap APIs still reject signed-out requests.
- All 43 regression tests passed. Desktop and mobile-sized Chrome used the live public production assets and isolated synthetic API fixtures. The tests exercised the main sequence, chart toggles and jump navigation, both PNG dimensions, and actual chart-bar pixels in eligible exports only. Imported-only exports omitted the new chart. Authenticated requests and telemetry were intercepted locally; no production runner records were used or changed.

## Figma dashboard and public recap

- Release December 5, 2026: source `f01d97b`, production Worker `5d3a4dca-dcfc-4ad6-b63e-0f8831366e6d`, container v103 (`sha256:32aa01f51e9ebc2f49e81b852aa2f0e3e024a907999002cc3c832417f3c81c92`). The web build used the existing Cloudflare connection to `codex/ios-testflight`. TestFlight is tag-triggered; this shipped no iOS build or database migration.
- `/running-year-in-review` is public and linked from the homepage and sitemap; its image is a labeled example. `/year-in-review` stays free and private. Returning runners can open it directly from their dashboard and use one click to download.
- The production smoke check verified the live dashboard bundle, landing page, homepage link, sitemap, artwork, health and the guest API's 401. In the existing authorized runner session, active dates and moving time matched the prior saved-history recap. A real active-day selection worked and the downloaded 1080 × 1350 PNG showed no routes or start locations and contained no EXIF or text metadata.

## Branded share release

- Released December 5, 2026: source `4c3b5ea`, production Worker `66bebdeb-3d44-4f21-83e9-e659f8d9dd97`, container v104 (`sha256:aff077b3a05ff316edffee2d3871c95d4056e3387a2a57761d54064da93ade3d`). Web only; no migration.
- In the signed-in production recap, the first section was the 300px-tall desktop Share your year panel (previously 75px in the same browser). The complete track artwork loaded with uncropped scaling. Standout runs and running rhythm sit directly below the totals.
- Verified a fresh production download: 1080 × 1350 PNG with a cream background, orange track artwork, and no EXIF or text metadata. The renderer still uses the restricted share model and does not include routes or start locations.
- The production smoke test confirmed the branded landing & sample poster, homepage link, sitemap, healthy service, and 401 for the signed-out recap API. Both staging instances and all 29 targeted regression tests passed before rollout.

## Recorded 5K efforts

- Open Year in Review and read Standout runs as before (no added taps, account prompts, or Premium requirement). A whole-run distance above 5.05 km no longer excludes a recorded 5K effort from that activity.
- The private recap checks up to four eligible, already-synced Strava activities from the selected year, prioritizing named 5Ks, near-5K distances and fast longer runs. This is a bounded lookup, not an exhaustive Strava history scan. It uses Strava's best-effort elapsed time; whole runs near 5K are the fallback. It never scales a longer run's pace to invent a 5K.
- Lookup failures do not prevent loading the recap. Owner-scoped short-lived caching and request caps avoid a full reimport. Activity IDs, routes and recorded efforts do not enter exports or public copy. There are no schema or subscription changes. The 10K and calorie selection are unchanged; conversion and timing effects were not measured.
- Production release December 5, 2026: source `089c145`, Worker `fbf3cecc-4098-45bb-a841-bafed3ce6aee`, container v105 (`sha256:9b4912dc75292dc44788cb3df5913e93e5c384af0015ff65c2923ac849c8f600`). Both staging instances and all 22 targeted tests passed. The signed-in production 2026 recap displayed a recorded 5K elapsed time where the previous release displayed a dash.

## Native poster highlight API

- Release December 7, 2026 (ET): source `49d614a`, production Worker `05933346-1a68-4835-8f61-4fc34649f6a0`, container v106 (`sha256:9a3549b5a490cbad63aecea82b8d2f0df544fae25fb7a4b02f23dbf6cd25f64a`). No data migration, entitlement change, or web poster UI release.
- The authenticated recap returns optional `story.shareableHighlights` for Run Analytics recordings only. Detailed imported statistics stay private and are not exported. The new payload includes no run dates, routes, locations, IDs, or health metrics. Existing clients ignore the optional property.
- All 16 targeted backend tests passed. Both staging shards served the verified image. In production the new container was running, health, the public recap and race predictor returned 200, and the signed-out recap API returned 401. Real-runner values were not inspected as part of this release check.

### Timer-only poster fallback (December 15, 2026 ET)

- Server only: source `a3973cb`, production Worker `d42f2bbd-45cd-4b07-ae8f-d73eee6a07bb`, container v116 (`sha256:3e5efcf823337952269bb3305c096d38b802bf531adc2afb924e4a763eaec876`). No mobile release, migration or change to export permissions.
- Without a measured run, climb or high point, omit weekday and start-time highlights. Suppress sub-minute time on the poster, not in the private recap. With no detail rows or chart the installed app draws the wide track. Refresh the recap and save a new poster; saved images do not change.
- 36 targeted tests and 8 release checks passed. A synthetic mixed-source case (590.2 miles, 75 runs, 70 active days) returned neither a highlights block nor a monthly export. Staging and production ran the same image; production health and landing page returned 200 and the guest recap API returned 401. No physical-device export or real-runner account was tested.

### Stats-first web export (not a native release)

- From a loaded private recap, new and returning runners still download a Feed image in one click. Stories takes one format choice plus Download. Both preview the same PNG that is saved. No signup beyond the existing session, checkout, or required input. Browser or OS file prompts are separate.
- Use the existing share totals for distance, counts, time and per-run ratios. Show the first-party chart with at least two measured months, otherwise a distance equivalent, not a count of races completed. Never use the private calendar, imported splits, or private monthly totals as a substitute.
- Optional local entries replace the corresponding highlights and are labeled self-reported. Clearing an entry restores its default; switching years or leaving the page clears the entries. Invalid entries disable download. Retry rebuilds a failed image. Nothing is saved to the runner's profile.
- QA: build the web bundle, then run `node --import tsx scripts/verify-year-review-posters.ts dist/public`. Uses isolated synthetic responses, checks the PNG digest against its preview and tests the weekly/monthly paths. No claim about on-device iOS exports or user engagement. The iOS renderer and provider permissions are unchanged.

- Production, Dec 15, 2026: web source `bf2f3bf`, Worker `27569649-7695-4ed9-b410-83ccadfda0fd`, container v117 (`sha256:353eb211b8449fa6a7dcd424575552d751c74befa334549e24d4187cc92c4fb5`). Tested the deployed web bundle with isolated synced, first-party and timer-only responses. Each Feed (1080 × 1350) and Stories (1080 × 1920) download matched the preview byte for byte. Weekly/monthly smoke checks passed; guest recap access returned 401. The native redesign ships separately.

### Web season redesign · Dec 16, 2026

Production: source `8a18356`, Worker `7ffc8cbd-1d82-4992-9c2b-38a7a05725be`, container v118 (`sha256:8ea49f007daad61c5ee43432f18c8f2f76118d7edf1dc19f5ae60fbb366eba01`). Both staging instances and production served `year-in-review-CxVGwaUf.js` after rollout. The landing and health endpoints returned 200, the private API returned 401 to a guest, and the private route stayed out of the sitemap. Chrome with intercepted sample data verified that all six Feed and Stories downloads matched the previews byte for byte; weekly and monthly sample posters also passed. No private account or native app was exercised by these web checks.

The owner sees the first result before any share controls, then can opt into playback. Chapters use the existing private recap response. The track and mountains are illustrations, not a route or elevation profile. Day marks reflect actual UTC dates. Prior-year comparisons stop at the matching cutoff. Empty years keep the activities link; failed requests keep Retry. Playback pauses in hidden tabs and on manual navigation. Reduced motion suppresses transitions. A selected year change discards draft poster entries.

| From the loaded signed-in page | Dec 15 | New | Inputs |
| --- | --- | --- | --- |
| Read annual distance | 0 taps, scroll to totals on phone | 0 taps, first viewport | None |
| Play personal highlights | Not available | 1 tap; pause, back or next in place | None |
| Compare this month with the same period last year | Not available | 1 tap on month if both years exist | Optional metric |
| Save Feed / Stories PNG | 1 / 2 actions | 1 / 2 actions | Default Feed / choose Stories |
| View the saved image before download | Already visible | 1 tap on Preview and customize | Optional, keeps download direct |

All these paths remain free on one page; browser save prompts are excluded. For first visits, the public sample is visible with no sign-in. Getting the private recap requires the existing account flow. No claim about elapsed time, conversion, or actual social shares. To assess usage, compare unique download button activations per unique owner with a nonempty recap over matching seven-day windows if consented aggregate telemetry is available. Do not send activity values, dates, poster contents or manual entries. No new tracking is installed.

For visual QA, pass the same built web directory to `scripts/preview-year-in-review.ts` and `scripts/verify-year-review-posters.ts` using `node --import tsx`. Run `node --import tsx scripts/verify-review-season.ts 4192` against the local fixture on its default port. Screenshots are synthetic; never use a private recap as the public sample.

## High-resolution annual posters, December 17, 2026

Web source `2952092` from staging v274 is live on production Worker `2fc45301-6d26-4c00-b24f-d4c9c5ed898d`, container v119 (`sha256:278211e824e95089f82d2292992593582e02333cf61ca2a8fe4d704424e0d8a0`). The poster renderer, stats module and synthetic public sample matched the local build byte for byte. Guest requests for the private recap returned 401. The private page remains noindex and absent from the sitemap.

- Feed 2160 × 2700 and Stories 2160 × 3840. Same one / two actions from a loaded free recap, no additional forms, permissions or analytics. No time-to-value or conversion claim.
- Totals, elapsed-day coverage, average distance and frequency, dual units and track equivalents. Up to 12 highlights prioritize approved recordings and marked manual entries. Only shareable first-party mileage can generate monthly bars. No imported run dates, coordinates or routes.
- 34 focused tests passed. Chrome at 320, 390, 768 and 1366 px passed interaction checks. The production bundle with intercepted synthetic API responses produced six PNGs matching their previews, plus unchanged weekly and monthly cards. No personal account or physical-device share sheet was used. Repository-wide TypeScript still reported unrelated errors.
- To verify the live assets against synthetic responses, set YEAR_REVIEW_PUBLIC=https://aitracker.run and run the poster check above. To regenerate only the public example with the local build, unset that variable and run `node --import tsx scripts/verify-year-review-posters.ts dist/public dist/poster-qa --write-sample`.

## Auto-filled annual posters, December 19, 2026

Supersedes the first-party-only annual poster rules above. Source 1d240b2,
Worker 402a4f76-357d-4a27-a73e-10c694d32109. No migration or billing changes.

- The private, no-store annual API supplies an optional story.posterStats projection for the signed-in owner. Only single-source Strava and phone runs contribute to these extra highlights. Unknown provenance, merged records and direct Garmin runs are excluded. Original all-run totals and first-party-only fields are preserved.
- Both Feed and Stories auto-fill records, time, pace, climb, favorite weekday, streak length and mileage. Monthly bars need two positive months. An available measured 5K can come from a longer run; no estimated splits. Optional per-value edits are local, labeled and reversible. No imported timestamps, routes, coordinates, names, IDs, steps or calories in the projection. No change to the reel, storyboard or weekly/monthly export sources.
- Test the signed-in flow with an eligible Strava run, two months with distance and a faster excluded effort. Confirm clearing a manual edit restores the recorded value. The Chrome verifier intercepts authenticated requests with synthetic fixtures; it never fetches a real runner's history.

## Weekly and monthly web cards (separate from annual exports)

The /training-recap page supports a fictional example, local self-entered totals and signed-in first-party recordings. Manual mode creates a single period on this device. No server request submits the values. These cards do not read annual poster stats.

Direct Garmin totals are opt-in, separate from all other sources, and off by default. Before enabling GARMIN_RECAP_EXPORT_APPROVED=true on the Worker, confirm the app's Garmin agreement permits this use. GARMIN_SYNC_ENABLED=true, a connected account with ACTIVITY_EXPORT and a deliberate choice are also required. GET checks availability; the authenticated POST returns only counts, distance, unit flag and attribution, and is repeated before export. Revoking permission prevents a new download via the app but cannot recall prior files. The [Garmin brand guidelines](https://developer.garmin.com/downloads/brand/Garmin-Developer-API-Brand-Guidelines.pdf) require visible attribution; they do not themselves grant rights. [Strava API agreement](https://www.strava.com/legal/api_policy): Strava and merged records are not a source for these images.
