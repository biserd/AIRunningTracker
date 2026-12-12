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
