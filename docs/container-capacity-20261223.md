# Container capacity assessment (December 23, 2026)

**Production unchanged.** `aitracker-main` is on container version 132, the existing `standard-1` allocation (0.5 vCPU, 4096 MiB, 8000 MB), and image digest `68f59ce74a1c496a13b9439f2c6daf84e225dddad3c59029392d774a4f249011`. No billing, provider, D1, cron, or Worker code was changed in production.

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

Choose whether to promote the supported custom allocation (smaller savings, more CPU headroom), or authorize a separate architecture migration to the beta scheduling policy to pursue the original allocation. Do not substitute `basic` without testing its halved CPU capacity under production-representative peak load. Keep `max_instances: 2`, the stable production identity, the image digest, and the cron unchanged. If a supported configuration is promoted, wait for the new active instance, repeat one-off read-only functional checks, and watch scheduler health/CPU/memory/errors. Restore `standard-1` and the existing image if health or latency regresses. Staging has the tested supported size for inspection; the dedicated release branch records it without changing the automated staging build branch or production config.
