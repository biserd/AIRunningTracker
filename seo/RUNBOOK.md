# RunAnalytics SEO Autopilot

## Production owner

Both schedules run on Cloudflare under `aitracker-main`, independent of Codex, a workstation, and GitHub Actions. The two desktop heartbeats are paused. Do not enable a second writer. D1 migration 0047 contains only editorial and audit data. Cloud runs do not commit files, deploy code, or send chat messages.

The existing minute trigger in `apps/api-cloudflare/container/production.ts` invokes a private container handler. Public callers are blocked. `server/seo/scheduler.ts` checks the internal credential, uses America/New_York (including daylight saving), and claims each dated slot once with D1. A restarter may start a scheduled job during its first 15 minutes, not backdate an article. A held or interrupted job is not automatically retried. The daily crawl checkpoints independently. The one-time cloud preflight renders an unpublished draft only.

## Eastern schedule

- Daily starting 06:00: read robots and sitemap, crawl up to 100 public paths per tick at the container origin, compare titles and descriptions, detect missing/duplicate metadata, canonical, H1, noindex, response, robots and latency problems. Raw links identify *possible* orphans and unlisted links, not indexing status. Confirm edge behavior separately with `node scripts/seo-health.mjs`.
- Monday 06:00: choose two distinct briefs, inspect the Runna, Strava and TrainingPeaks sitemaps where available, and update the search snapshot. On the first Monday of the month compare the seed CSV with observations. Missing data remains unknown.
- Wednesday 06:00: at most one title edit or reversal. Compare Search Console USA page/query rows for the last 28 days ending three days ago with the prior 28 days (up to 10,000 rows per window; a sample, not overall site totals). At most one opportunity per page; allowlisted positions 4–20 only, at least 50 impressions. Low CTR thresholds: 2.5% before position 8, 1.5% at 8–10 and 0.8% below that. These are policy thresholds, not traffic forecasts. Under 100 impressions requires zero clicks. Material CTR losses can qualify separately. Prioritize mature paid cohorts, then estimated click gaps. Inspect at most three researched candidates; skip no-gap, weak evidence, or rejected variants. Only reviewed preset titles with clean HTML checks may publish.
- Wait 31 days after a change. From day 31 through 58, roll back a material decline only when both the matched query and the observed page sample fall: at least 100 impressions in each period, previous clicks ≥10, clicks lost ≥5, CTR down at least 40%, impressions within 25%, average position within two. Never infer a loss from missing rows. Suppress failed variants. Conditional writes protect intervening updates; a failed post-write HTML check restores the prior override or removes the just-created override. Inspect SEO jobs and titles to review decisions.
- Friday 06:00: 7- and 28-day sitewide signups, tool completions and distinct recorded Stripe trial starts (complete UTC days), search data if connected, and completed editorial changes. Not an organic attribution report.
- Tuesday and Thursday 09:00: up to one article per slot. Initial topics: comparing 100K and 100 miles at a given pace, and converting treadmill speed to pace. Later briefs use the existing topic inventory, tool allowlist, seed map and available candidate paths. A skipped slot is preferable to filler.

## Publication gates

The existing OpenAI key powers web research, writing and a separate review pass. Use public subjects only, never activity history or customer records. Require a content gap, at least five cited results from three hosts, at least two selected references, an original worked example and a check of the arithmetic, sourcing, safety, clarity and overlap. The preview must have valid HTML metadata, a published date and structured data, one relevant tool, and contextual incoming links from the blog and three guides. Live guides use `/blog/field-*`. After inserting a qualified guide the worker checks the origin, sitemap and links; a failed post-check withdraws it. There is no unconditional two-article quota. Verify indexation separately in Search Console.

## Integrations and access

Use the [guided credential setup](CONNECT-SEARCH.md). Set optional secrets **in the production Worker**, never in Git, logs, public client configuration or this file:

- Search Console: `SEO_GOOGLE_CLIENT_ID`, `SEO_GOOGLE_CLIENT_SECRET`, `SEO_GOOGLE_REFRESH_TOKEN` with read-only Search Console access to sc-domain:aitracker.run.
- DataForSEO: `SEO_DATAFORSEO_AUTH` (base64 of API login:password) for one bounded US organic snapshot on Monday. The desktop plugin cannot authenticate the Worker.

The production version binding triggers a one-time refresh after secret changes; verify configured flags and actual provider outcomes separately. Validate the next weekly observations; an unavailable source is not zero traffic. No automated index submission or multi-assistant answer tracking is claimed. Desktop sign-ins do not transfer.

## Operations

Use the authenticated admin GET `/api/admin/seo/status` for recent jobs and progress. The jobs table stores evidence and decisions instead of modifying repository files. Read-only checks:

```sql
SELECT job_key, state, started_at, finished_at, substr(detail,1,300) FROM seo_jobs ORDER BY started_at DESC LIMIT 16;
SELECT day,cursor,json_array_length(urls),json_array_length(summary,'$.issues'),updated_at FROM seo_crawls ORDER BY day DESC LIMIT 7;
SELECT day,slug,live FROM seo_guides ORDER BY day DESC LIMIT 10;
SELECT path,changed,title,prior FROM seo_titles ORDER BY changed DESC;
```

An incomplete cursor is not a clean scan. Review stale running jobs and held reasons, check both the page and its incoming links, and never reset a slot automatically. If a release must be contained, roll back the coupled Worker and container pin to a known good revision, preserving D1. Do not disable the shared minute trigger (it runs unrelated jobs). A rollback of code alone does not delete editorial records. Check published pages on the public site after any recovery. Do not reactivate desktop schedules until the cloud writer is stopped.

## Manual web code releases

The following applies to changing the website itself. The legacy local editorial script validates repository guides only; it is not the cloud publishing path.


Build the production Vite web bundle in an isolated output, run relevant regression tests, compare type checks against baseline, and set ACQUISITION_TEMPLATE to the actual built index.html. Run `node --import tsx scripts/seo-editorial.ts audit`, `node --import tsx scripts/verify-public-navigation.ts <web-output>` and for new guides `node --import tsx scripts/seo-editorial.ts publish <slug>` (validation only). Verify actual new page and incoming links, blog index, sitemap and rendered mobile/desktop layouts. Stop on a regression.

Inspect the remote branches, working tree, current Cloudflare image and release history first. Release only the scoped diff. No force pushes, tags, merges of unrelated work or blind deployments. Use the existing Cloudflare staging web build (codex/ios-testflight branch at setup, despite its name), confirm the exact build and reference staging checks including navigation. Pin only the validated immutable image in apps/api-cloudflare/container/wrangler.production.jsonc, dry run, deploy and wait for rollout. Verify changed pages on production, canonical, rendered links, sitemap and header. If stale, check the deployed image and existing release-key mechanism before any action. Preserve rollback digest, commit release metadata to the web branch and log results. If a check fails, withhold or report the failure, never count it as shipped.

## Discovery and activation (release 80dfda1 • D1 0048)

- After 06:00 Eastern the first daily tick checks first payments. One weekly claim keyed by Monday evaluates one shoe pair; after an install midweek the current week runs once. Existing Tuesday/Thursday guides remain separate. Inspect seo_jobs (acquisitions:DATE, matchup:MONDAY) for held status before retrying anything. If held, do not force writes. The next week recomputes eligibility.
- A category becomes public when the canonical catalog has three dated Running Warehouse records across two or more brands with weight, plausible stack and consistent drop. Missing groups return 404 and stay off the sitemap. Pair rules additionally require recent checks (<180 days), listed availability, same purpose and support, different brands and meaningful spec differences. Preview the comparison and four parent links in memory. Existing and reverse pairs are excluded. No arbitrary catalog edits or generated product claims.
- Standalone formulas live in shared/seoTools.ts. The registry drives routing, navigation and sitemap. For new field guides, the headline or selected tool chooses an inline belt-speed, stop, lap or pace calculator. Publishing checks that matching widgets render. No generated code is executed. New mathematical capabilities need an implementation, examples and boundary tests.
- Admin → Conversion → Search to paying subscribers. Tagged campaign terms must exactly match shared/searchTerms.ts and the target path, with utm_medium=cpc, paid_search, ppc or organic. Organic labels derive from a public path, not a Google user's query. Only same-tab first touches claimed by new web accounts within 24h. No GPC/DNT, cross-device join or historical guessing. Keep label map aligned with approved campaigns.
- The first positive live Stripe subscription invoice observed in the first 30 days counts once (not refund-adjusted). This does not cover App Store or unmatched payments. Daily read-only reconciliation: up to 12 oldest pending checks per run, 37-day lookback and 90-day retention. Check held errors and queue capacity as volume grows. No customer or financial data goes to the article writer. Rates require full 30-day follow-up. Only groups with at least 10 mature signups and 3 payers can prioritize title candidates and related shoe pairs. No automatic price changes.

## SEO & AI Growth • a49ed0b

- Open /admin?section=seo. Compare 7 or 28 complete UTC days to the preceding period. Signups use the existing 24-hour first touch. Trial counts require a Stripe subscription event within 30 days. Paid counts use the existing invoice reconciliation. These are not mature conversion rates. Check landing pages and acquisition sources separately from aggregate tool interactions. New arrival events have no backfill; wait two full windows for a comparable trend.
- Every week after 06:00 Eastern, the existing Cloudflare tick claims one visibility:MONDAY:INDEX per available minute. Twelve US English desktop searches request the top 30 results. Eight include a separate OpenAI web-search prompt. Record returned organic depth and references; missing providers, missing references and a missing Overview are not negative evidence. Prompt mentions are samples, not direct measurements of consumer assistant traffic. No personal data is sent. Append to the watch list rather than reordering a partially completed week.
- Review mismatched ranking pages, competitor references and overlapping intent against content-map.md before changing copy. Keep the existing two weekly publication slots. Do not post outreach automatically. The CTR optimizer needs actual Search Console data, skips pages with clicked top-ten queries and respects the 31-day cooldown. Inspect ranking and signup changes before expanding any experiment. Keep prices and entitlements out of optimization.
- For releases compare both URL sets (sitemap locs and unique comparison links), titles, H1s, canonical URLs and indexability. Verify the running JS bundle as well as the Cloudflare image. If pinned image and running instance diverge, first inspect rollout status and the Worker release ID before refreshing. Revert to the prior known good image on a confirmed regression.
