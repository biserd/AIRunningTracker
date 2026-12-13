# Search queue

Recheck against fresh results, Search Console, current canonicals and existing guides before selecting. These are hypotheses, not approved drafts.

- Tuesday candidate: 100K vs 100 miles. Show the 62.14 mi / 100 mi difference and a worked pacing example; preserve the distinct 100-mile plan. Check whether the intent needs a dedicated 100K plan instead.
- Thursday candidate: treadmill speed vs outdoor pace. Demonstrate a real km/h to min/km conversion, rounding and what the calculator can and cannot tell you. Check existing pace pages for overlap.
- Optimization candidates: compare running shoes side by side, Adios Pro 5 release date. Check actual user intent and manufacturer confirmation. Protect established high-ranking pages and recent changes.
- Keep monitoring activation from pace calculators, race prediction, Garmin setup, Strava analysis and the comparison hub. Prioritize by useful results as well as clicks.

### Initial anonymous HTML scan, 2026-12-12 (pre-header)

549 distinct sitemap URLs, all returned 200. Investigate response differences before editing: legacy routes serve a client shell to regular HTTP requests and separate HTML to crawlers. Never infer that Google indexed a duplicate just from the shared shell. Compare rendered browser, crawler-rendered template, Search Console inspection and canonical on each. 19 canonical/H1 flags, 18 repeated titles and 18 repeated descriptions: /about, /ai-running-coaching-guide, /developers, /developers/api, /mcp-server, /developers/mcp, /contact, /privacy, /terms, /blog/ai-agent-coach-proactive-coaching, /blog/how-to-pick-a-training-plan, /blog/ai-running-coach-complete-guide-2026, /blog/ultra-marathon-training-plan-100-miler-guide, /blog/how-to-compare-running-shoes, /blog/heart-rate-drift-aerobic-decoupling, /blog/running-cadence-by-pace, /blog/80-20-running-training-split, /blog/marathon-fueling-calculator-guide, /blog/ai-running-coach-vs-training-plan.

93 possible orphans according to raw sitemap-page anchors only, not confirmed orphans. Verify navigable HTML and filters before adding links. One response took >4.5s (/tools/shoes/nike-ultrafly); retest before assigning priority. On each daily scan separate new regressions from this baseline. The staging Worker lacks a shoe database binding: do not import production data; validate using the local fixture tests and recheck production shoe links.

### 2026-12-12 — Cloudflare production recheck

**Resolved: 19 legacy HTML responses.** All 19 now return their own canonical, title, description, H1 and shared navigation to both visitors and crawlers. Original URL inventory above retained for regression checks. None of the 19 was flagged as an orphan. This is a rendering fix, not a claim about Google indexing.

- First cloud audit: 550/550 sitemap pages; zero page or duplicate metadata errors. Validate 91 raw-anchor orphan candidates before adding links. The 12 linked paths outside the sitemap were 11 HTTP 301 aliases plus /tools/shoe-compare (200). Prefer final destinations in source links in a separate pass. Do not add the redirects to the sitemap.
- Connect read-only Search Console and, if desired, DataForSEO through Worker secrets. Then compare observed queries, CTR and positions against the pre-change period and independently inspect Google-selected canonicals.

### 2026-12-13 — Awaiting rollout

- 91/91 validated and linked in local HTML. After release, recheck the live sitemap against [the 91 URLs](internal-links-report.md) and confirm the next full Cloudflare crawl. Keep redirects out of the sitemap.
- [Connect search sources](CONNECT-SEARCH.md) and verify the next Monday snapshot, Wednesday decision, and Friday report. Compare measured periods only; the 31-day evaluation gate starts at each actual change.
- Leave GARMIN_RECAP_EXPORT_APPROVED unset unless the integration agreement authorizes attributed, user-initiated sharing. Validate permission withdrawal with an authorized test connection before enabling.
