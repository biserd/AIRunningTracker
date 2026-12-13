# SEO release log

- 2026-11-14 — [Shoe comparison hub](https://aitracker.run/tools/shoes/compare): searchable picker, smaller server-rendered directory and focused title/H1. Live uncompressed HTML fell from 1,522,717 to 100,846 bytes; all 176 previous comparison anchors were retained. Mobile filtering and opening a result passed in a browser.
- 2026-11-14 — [Race predictor](https://aitracker.run/tools/race-predictor): title/H1 reflect manual entry and choosing a previously synced Strava run; both input paths retained.
- 2026-11-14 — [Vaporfly 4](https://aitracker.run/tools/shoes/nike-vaporfly-4): fit and specs title/H1 with attributed fit observations.
- 2026-11-14 — [Structure 26](https://aitracker.run/tools/shoes/nike-structure-26): width and fit title/H1, and corrected support classification in the public display only.
- 2026-11-14 — [Endorphin Pro 4 vs Pro 5](https://aitracker.run/tools/shoes/compare/saucony-endorphin-pro-4-vs-saucony-endorphin-pro-5): upgrade-oriented title/H1 and keep-or-upgrade guidance.
- 2026-11-14 — [100-mile guide](https://aitracker.run/blog/ultra-marathon-training-plan-100-miler-guide): refreshed readiness guidance, sample week (illustrative, not individualized or coach-reviewed), printable checklist and updated sitemap date; URL and original publication date retained.

Source `6ca5a71`; production Worker `cef7c0e3-971e-4344-84d5-db8cb6c33595`, container version 63. All six live titles, H1s and canonicals verified. Twenty-two SEO regression checks and the production Worker type check passed. No database migration.

- 2026-11-14 — [Shoe comparison hub](https://aitracker.run/tools/shoes/compare): darker active navigation, hub-only stylesheet (~5.5 KB gzip) and deferred Google tag with carryover on same-tab navigation. Server-rendered anchors and first-party funnel ingestion are unchanged.
- 2026-11-14 — [Homepage](https://aitracker.run/): deferred tag and removed automatic startup scroll snap from the tools carousel while preserving swipe and arrow controls. The original homepage Google lab run reported `NO_LCP` for both devices; the subsequent release recorded LCP on both.

Production Worker `ce9adec5-f59a-4110-8fdb-e40298b09738`, container 65, source `80d725f`. Final browser check: 176 exact server-rendered anchors; one hub stylesheet; comparison events and signup-source payload verified with outbound collections and signup intercepted. Google lab reports: [hub](https://pagespeed.web.dev/analysis/https-aitracker-run-tools-shoes-compare/85wenv8a9c) 96/96 and [homepage](https://pagespeed.web.dev/analysis/https-aitracker-run/e4t3qn1r3h) 98/98 mobile/desktop, no missing LCP or blocking-time measurements. All 30 regression checks passed. No database migration.

## 2026-12-12 · Setup

Seeded US keyword map (75 DataForSEO observations and 15 editorial targets). Three positions in range passed freshness triage. Recheck search intent, especially 100K vs 100 miles. Editorial controls passed local positive and negative checks. No new article during setup. See RUNBOOK.md.

Production: 68e24a9, Cloudflare Worker dea057f9-afe0-4c02-b530-d95f54e843f6 (100%), container 110. Rollback digest sha256:2405fd49a8109ead35b7e03f60d39875149b11422323afa6c2fc58525526762e. No schema, billing or account changes. Menu checks passed on nine production documents at 1440, 390 and 320px before JS; 14 public HTTP checks passed. Hub and example matchup each load one stylesheet; 215 hub comparison anchors before and after. A race predictor 500 during switchover cleared on repeated checks. The original 549-path scan missed the root due to parsing: fixed in the local scheduled checker; all 26 priority pages including home passed a fresh check against the 550-URL sitemap.

Local schedules active, device must be available. Daily at 06:00 ET; publish Tue/Thu 09:00 ET, only when qualified. In-memory Tuesday fixture validated post rendering and incoming links; duplicate, missing evidence, wrong weekday and failed privacy checks rejected. No synthetic URLs released. First scheduled slots Dec 15 and 17.

## 2026-12-12 — Cloudflare production cutover

- Cloudflare production Worker 2e07e2d2-fe98-47fa-b929-7a277946089f at 100%, container v112, image sha256:53d8b5abd2eb4279c7469ec5de695dd22a0146ec35f610703046621edf2dd474, source f8ce9b4 + 1d9f8bd. Prior web source 5c93c0b, image sha256:2cc67603f3b50a22089d206c637522ac2faf748d8f3af837c527b86e8890e044. D1 0047 added only seo_jobs, seo_crawls, seo_guides and seo_titles.
- Replaced local desktop heartbeats with two schedules on the existing production minute trigger. Both local statuses confirmed PAUSED. The cloud preflight used six cited sources and four incoming links for an unpublished guide. No guide inserted. First intended slots Dec 15 and 17 at 09:00 ET, subject to quality gates.
- Origin scan resumed through 550/550 sitemap URLs, no page or duplicate errors, 91 possible orphan candidates, 12 unlisted internal destinations (11 redirects and one HTTP 200). All 19 legacy routes passed the cloud checks; none flagged as orphaned. Read-only weekly aggregate query shape validated. Public requests to admin report and scheduler returned 401 and 404 respectively.
- Worker secrets for Search Console and DataForSEO were absent at cutover. No rank, traffic, indexing or AI visibility claim. Title changes hold without qualifying Search Console data. The seed map and independently researched publication workflow do not require desktop sign-in.
- Live checks on the final container: both production instances switched to index-CV5mXWrc.js. 57/57 pre-JS checks across browser, scanner and Googlebot user agents matched for the 19 paths. Production sitemap: 550 distinct URLs; comparison hub: 215 matchup anchors. Initial browser checks found two nested anchors and an API docs mobile overflow. Fixed and retested on staging. Worker type check, rendering checks and local scheduler tests (including DST, D1 claims, held drafts and scan resumption) passed. Existing unrelated repository type diagnostics remain.

- 2026-12-12 • Search expansion, web 80dfda1, production Worker fc7aceef-5150-4424-93b2-078f79e272ac. D1 0048 applied; previous image digest sha256:53d8b5abd2eb4279c7469ec5de695dd22a0146ec35f610703046621edf2dd474; deployed sha256:865ecb3a7d13bfbfd4241a4b4df054dd91532e6a65d98f366423b339b9207432. Two updated production instances, staging/production bundle index-BlC6JbMG.js.
- Verified daily acquisition reconciliation (no eligible account yet), first scheduled comparison (36 eligible, 1 inserted), 5 use-case landing pages and 2 race calculators. 550 → 558 sitemap URLs, 211 → 212 canonical matchups. Public responses 200, canonical and index checks passed. Structured data parsing passed for both calculators and all five collections after correcting HTML-escaped JSON. Admin endpoint anonymous 401; missing collection 404. See [link checks](growth-links.md).
- 99 SSR, 8 public tools, 3 admin safety/canonicalization tests passed. Worker type check passed. Full project still has 36 existing diagnostics. Additional synthetic checks: invoice amount, subscription/customer match, live mode, dedupe, opt-out, UTC, attribution windows, new admin report and four article widgets. No live purchase initiated. No indexing or revenue lift claimed.

## 2026-12-13 — Local growth changes, not released

- [Link review](internal-links-report.md): 558 live pages checked, 91 confirmed orphan models. Local SSR with 273 public models: all have at least three distinct internal entry points. Recheck the cloud audit after deployment.
- [Search setup](CONNECT-SEARCH.md): Cloudflare version refresh, provider status, same-query CTR comparisons, controlled title revisions and rollback. No live Search Console or paid keyword access tested. No ranking claim.
- Redirect and calculator return fixes, local manual recap and conditional Garmin-only recap. Strava stays excluded. No entitlement, sitemap date, or production changes.

## 2026-12-13 — Growth release verified on aitracker.run

- Application 5af6546, Worker aea9b3c8-f83c-4553-bb37-b893bb43246a, production container v114. Confirmed the same image and public bundle as staging. No D1 migration or billing change.
- [Production link check](reports/2026-12-13/production-links.json): all 558 sitemap paths served HTTP 200 with self-canonicals, one H1, nonempty unique titles/descriptions and no detected noindex directive. 91/91 linked from the catalogue and at least two other models. No indexing or conversion claim.
- Headless production browser: mobile 3:47:12 pace and desktop negative split plan reached the signup page and restored results on the dashboard using intercepted auth responses. No real email, signup or OAuth. Guest weekly 1080×1350 PNG downloaded, unchecked distance absent, no private data request. Weekly and monthly iPhone data previews and Web Share payload tested with local fixtures, not a physical device or third-party app. Private endpoint rejected anonymous access. Strava imports excluded; Garmin export flag explicitly false.
- 150 local tests passed, web build and Worker checks passed. DataForSEO free authentication verified and encrypted binding confirmed. No paid data fetched manually. [Read-only Google setup](CONNECT-SEARCH.md) remains pending; do not infer search performance from missing data.
