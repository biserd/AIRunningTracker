# Container capacity assessment (December 23, 2026)

**Update: the supported custom configuration was approved, promoted to production, and verified.** See the production verification below. At the time of the initial assessment, `aitracker-main` was on container version 132 with the original `standard-1` allocation (0.5 vCPU, 4096 MiB, 8000 MB), and image digest `68f59ce74a1c496a13b9439f2c6daf84e225dddad3c59029392d774a4f249011`.

The requested custom 0.5 vCPU / 1536 MiB / 4000 MB allocation was rejected by the existing Cloudflare application policy: `Custom instance types must have 1 vCPU or more. For under 1 vCPU, use the pre-set instance types.` The old policy cannot be changed in place; migration to the beta Durable Object scheduling policy requires a new application, namespace, and new Container API implementation. See the [migration guide](https://developers.cloudflare.com/containers/guides/migrate-to-durable-object-scheduling-policy/). This requires a separate migration decision and testing, not a sizing-only deployment.

## Staging benchmark

The original image was retained for both runs. A single staging shard (`web-0`) received anonymous, GET-only requests at three starts per second, capped at eight in flight, followed by four eight-request burst waves. All 152 requests completed successfully in each run. The candidate benchmark was repeated after the serving instance itself reported revision 291. Below are the results from that verified repeat.

| Metric | standard-1 baseline | Supported custom 1 vCPU / 3072 MiB / 4000 MB |
|---|---:|---:|
| Successful requests | 152/152 | 152/152 |
| Sustained p95 latency | 160 ms | 106 ms |
| Burst p95 latency | 348 ms | 227 ms |
| Overall p95 latency | 254 ms | 150 ms |
| Overall p99 latency | 353 ms | 265 ms |
| Sustained throughput | 3.02 req/s | 3.02 req/s |

All scripted acceptance thresholds passed. The staging application is active at revision 291 with the supported custom allocation; dashboard recent-errors indicator reported none. The final five-minute dashboard window reported memory P99 451.8 MiB, CPU P99 43.97%, and disk P99 865.86 MB. These short-window metrics are indicative, not a forecast of the full production workload.

The staging site currently has an unrelated invalid legacy read-only PostgreSQL credential. Database-driven public shoe routes failed on the original baseline (500/503), but single anonymous production probes of the same routes returned 200, backed by D1. We excluded the pre-existing failing staging endpoints from the HTTP load profile rather than modifying database credentials or loading production. The staging dashboard route check validates the shell only, not a live authenticated runner's data.

## Resource-constrained production workload fixtures

Both Linux fixture containers used 0.5 vCPU, no network, in-memory test databases, and exactly 4096 or 1536 MiB of RAM. A 320 MiB resident memory reserve simulates a concurrent warm process. Tested actual D1 activity/job/scheduler logic, Garmin FIT and health processing, Strava events, mail reminder/recap logic, Apple push and dashboard/SSR calculation fixtures with two concurrent test workers. No real runners, emails, providers, or databases were contacted.

| Metric | 4096 MiB | 1536 MiB |
|---|---:|---:|
| Tests passed | 102/102 | 102/102 |
| Cgroup memory peak | 667.4 MiB | 642.7 MiB |
| Peak as % of configured | 16.3% | 41.8% |
| OOM events or kills | 0 | 0 |
| Fixture duration | 22.69 s | 30.40 s |

See the completed [fixture workflow](https://github.com/biserd/AIRunningTracker/actions/runs/51455939083). These tests establish resource feasibility in a constrained synthetic environment, not compatibility with Cloudflare's existing policy. A full production-like stage database is still missing.

## Monthly fixed-capacity cost comparison

At a continuously running single instance for 30 days, estimated memory/disk charges before included allowances, CPU and egress: standard-1 $27.37; supported custom $20.17; proposed unavailable custom $10.45. The supported custom savings are $7.21/month, about 26% of the provisioned memory/disk cost. CPU is metered by actual usage, not reserved CPU capacity. [Cloudflare pricing](https://developers.cloudflare.com/containers/platform/pricing/). The actual bill depends on active instance time and account-wide included usage.

## Next decision

The owner chose the supported custom allocation. Do not substitute `basic` without testing its halved CPU capacity under production-representative peak load, or migrate to the beta scheduling policy without a separate architecture/release plan. Keep `max_instances: 2`, the stable production identity, the image digest, and the cron unchanged. Restore `standard-1` and the existing image if health or latency regresses.

## Approved production promotion (23:00 UTC)

- Worker version `e6b05a01-0ff8-4474-9ac0-dc18c76ff8a5`; verified active container revision **133** in `iad22`, 1 vCPU, 3072 MiB RAM, 4000 MB disk. The immutable image digest and `production-live` identity are unchanged. The only production configuration change was `instance_type`; no schema migration, credentials, provider, billing, or application-code changes.
- Before and after resize, all 18 read-only production smoke checks passed (`scripts/verify-production-capacity.mjs`). These include public pages/tools, D1-backed shoe detail and comparison APIs, sitemap, app association, and expected anonymous authentication guards for private account/mobile/training/subscription endpoints. No actual purchase, webhook, sync, or email was initiated as a test.
- Existing production browser smoke test passed at 390 and 1365 px; sign-in and signup forms, Garmin consent, and locally intercepted Strava/email redirects worked without sending provider requests or emails.
- D1 scheduler transferred leadership after the old lease expired. Generation 404 subsequently renewed, with 54 seconds remaining at 23:06:42 UTC. Aggregate checks showed zero due sync and email jobs, zero expired sync leases, zero recent sync failures, zero recent logged HTTP 5xx, and zero due Garmin health receipts. The pre-existing 14 due Garmin activity receipts were present before and after resize. Separate aggregate retry checks showed 17 incomplete receipts, with attempts advancing from 19176 to 19179 between 23:05:44 and 23:06:41 UTC, confirming the cron is running. Old receipts (oldest Dec 16) should be investigated separately; no retry state was changed.
- Cloudflare dashboard showed one active instance, the approved allocation, no recent container errors, and P99 memory 574.45 MiB, CPU 37.94%, disk 865.84 MB in the short five-minute window including rollout activity. These early samples are not a full-day production load test.
- Calculated continuous 30-day provisioned memory/disk savings **$7.21/month** (~26% of those charges) before fees, shared allowances, actual CPU usage and egress. The application now has twice the CPU capacity, with no change to the CPU usage tariff.

The production configuration and verified staging custom configuration are recorded together on the dedicated release branch. Future deploys must retain the same capacity unless deliberately changed.
