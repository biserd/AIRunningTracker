# Shoe search release — December 5, 2026

Search Console URL Inspection: both Puma product URLs, Alphafly 4 and EVO SL 2 are indexed with enhancement issues; the finder is indexed. Pegasus 39 vs 40 was crawled but not indexed (September 13 crawl). The property report, last updated November 29, showed 312 indexed and 249 not indexed. These are observations, not a guarantee of a future rank or a verdict on the new matchup.

- Add one exact Pegasus 39/41 comparison by guarded, idempotent D1 insert. Keep 39/40 at its existing URL. Add links on both model pages and the existing comparison when the new entry exists. No catalogue columns, user records, or existing model IDs change.
- Distinguish FAST-R 2 and FAST-RB NITRO Elite 2, with reciprocal links and an explicit race-eligibility note for the RB. Their canonical URLs stay separate.
- Use launch timing and purchase decisions to differentiate the Alphafly 4 and EVO SL 2 instead of presenting them as hands-on reviews. Keep reviewed construction notes separate from live inventory and numerical comparisons.
- Finder: before, meaningful output required the three choices and submission on one screen. Now a labeled example opens in one tap with zero inputs. The existing alternate path for a personal shortlist still asks three inputs, adds no login, and retains the existing completion and save events. Do not count opening an example as completion. No timing or conversion lift has been measured.

Compare query/landing-page pairs in Search Console after Google recrawls. For the finder, compare 28-day unique completed-result sessions per eligible finder session, then comparison and save actions. No new event includes runner weight.

## Verified production rollout

- Application source `13b43c4`, Worker `adcb0574-fa83-43d3-af56-8e8798d5d5fd`, container version 98. The only catalogue write was one new comparison row. The site and sitemap preserve the earlier Pegasus 39 vs 40 URL.
- Ten live routes returned HTTP 200 with one H1 and a self-canonical. The new matchup is linked from both generation pages, the 39 vs 40 comparison, and the hub. The sitemap increased from 533 to 534 URLs and 210 to 211 head-to-head pages. The live unauthenticated recommendation endpoint returned ten results for a valid fixture request.
- The production build and 28 targeted tests passed. The finder example opened by keyboard at 390 px with no horizontal overflow. The local browser exercise used synthetic recommendations and confirmed both the example and the existing personal form. Live HTTP tests separately checked production recommendation data without an account.
- New title pattern: exact model or matchup first, then its actual buying decision. The launch titles now name release/upgrade intent instead of only the generic “Specs & Buying Guide”; the Puma titles differentiate race-day use from race eligibility.
- Inclusion in the live sitemap is not a guarantee that Google has already indexed the new comparison or changed search rankings.
