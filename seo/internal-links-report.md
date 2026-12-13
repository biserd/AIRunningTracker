# Internal links · RunAnalytics · 2026-12-12

Baseline 822e548. Unique literal internal source files, excluding chrome, dynamic destinations and traffic. Re-run `node scripts/internal-link-graph.mjs`. See internal-link-graph.before.json and internal-link-graph.json. Manually inspect rendered links as well: several are registry-driven.

| Page | Before | After |
|---|---:|---:|
| /sample-run-analysis | 0 | 10 |
| /running-pace-calculator | 0 | 10 |
| /tools/race-split-calculator | 1 | 2 |
| /tools/training-pace-calculator | 1 | 2 |
| /integrations | 2 | 4 |
| /tools | 2 | 4 |
| /pricing | 4 | 8 |
| /tools/race-predictor | 5 | 7 |

Two static counts remain below three: split strategy receives additional dynamic goal links (#plan) from all five pace surfaces and training ranges are linked by the shared pace chart family. Neither is orphaned. Use article context rather than footer links. Compare search clicks and downstream activation after release; link counts do not establish performance.

## 2026-12-13 • Model pages

Pre-change crawl: 558 sitemap pages. All 91 candidate models had zero inbound anchors, including navigation. [Before snapshot](reports/2026-12-13/internal-link-graph.before.json). Recorded separately to preserve the acquisition audit.

Local SSR after: all 273 canonical models linked directly from the brand index and from at least two other models. No extra card/image hydration. Related models are grouped by use, support, plate and price, with additional alternatives ranked by specification gaps. Upcoming shoes are marked. [Incoming links by URL](reports/2026-12-13/internal-link-graph.json). Comparison links and global navigation do not count towards this minimum. This is not an indexing claim.

**Production verified 2026-12-13.** [Live counts and referring models for every affected URL](reports/2026-12-13/production-links.json). All 558 sitemap URLs responded 200. All 273 models are linked from the catalogue. The 91 formerly orphaned models have 345 inbound model-to-model links plus 91 catalogue links. Every one has at least two other referring models, even excluding global chrome, navigation, self-links, nofollow links and comparisons.

Twelve other routes had no non-navigation inbound link in this stricter check. Rechecked with navigation included: the five by-use categories are linked from /tools/shoes/compare, four pace routes from the pace tool menus, and About, Terms and the coaching guide from site navigation. None is a zero-link URL.

| Previously orphaned model | Live before | Local after (minimum) | Example referring model |
|---|---:|---:|---|
| [361-feisu-4-pro](https://aitracker.run/tools/shoes/361-feisu-4-pro) | 0 | 6 | /tools/shoes/adidas-adizero-adios-pro-2 |
| [361-flame-ql](https://aitracker.run/tools/shoes/361-flame-ql) | 0 | 4 | /tools/shoes/asics-novablast-6 |
| [adidas-adistar-cs-2](https://aitracker.run/tools/shoes/adidas-adistar-cs-2) | 0 | 5 | /tools/shoes/asics-gel-kayano-33 |
| [altra-escalante-4](https://aitracker.run/tools/shoes/altra-escalante-4) | 0 | 4 | /tools/shoes/hoka-mach-6 |
| [altra-experience-flow](https://aitracker.run/tools/shoes/altra-experience-flow) | 0 | 6 | /tools/shoes/adidas-ultraboost-5 |
| [altra-experience-wild-2](https://aitracker.run/tools/shoes/altra-experience-wild-2) | 0 | 4 | /tools/shoes/adidas-supernova-rise-2 |
| [altra-fwd-via](https://aitracker.run/tools/shoes/altra-fwd-via) | 0 | 7 | /tools/shoes/altra-experience-flow |
| [altra-olympus-6](https://aitracker.run/tools/shoes/altra-olympus-6) | 0 | 4 | /tools/shoes/asics-trabuco-max-6 |
| [altra-rivera-4](https://aitracker.run/tools/shoes/altra-rivera-4) | 0 | 4 | /tools/shoes/altra-torin-7 |
| [altra-torin-7](https://aitracker.run/tools/shoes/altra-torin-7) | 0 | 4 | /tools/shoes/asics-bloomstride |
| [asics-fujilite-4](https://aitracker.run/tools/shoes/asics-fujilite-4) | 0 | 4 | /tools/shoes/asics-trabuco-max-4 |
| [asics-magic-speed-4](https://aitracker.run/tools/shoes/asics-magic-speed-4) | 0 | 4 | /tools/shoes/new-balance-fuelcell-sc-trainer-v3 |
| [brooks-catamount-4](https://aitracker.run/tools/shoes/brooks-catamount-4) | 0 | 7 | /tools/shoes/asics-sonicblast |
| [brooks-catamount-agil](https://aitracker.run/tools/shoes/brooks-catamount-agil) | 0 | 3 | /tools/shoes/altra-experience-flow |
| [brooks-divide-5](https://aitracker.run/tools/shoes/brooks-divide-5) | 0 | 3 | /tools/shoes/brooks-launch-10 |
| [brooks-launch-10](https://aitracker.run/tools/shoes/brooks-launch-10) | 0 | 3 | /tools/shoes/brooks-divide-5 |
| [brooks-revel-8](https://aitracker.run/tools/shoes/brooks-revel-8) | 0 | 6 | /tools/shoes/asics-novablast-5 |
| [craft-nordlite-tempo](https://aitracker.run/tools/shoes/craft-nordlite-tempo) | 0 | 5 | /tools/shoes/adidas-adizero-boston-12 |
| [hoka-challenger-8](https://aitracker.run/tools/shoes/hoka-challenger-8) | 0 | 6 | /tools/shoes/brooks-adrenaline-gts-25 |
| [hoka-cielo-road](https://aitracker.run/tools/shoes/hoka-cielo-road) | 0 | 4 | /tools/shoes/hoka-skyflow |
| [hoka-mach-x3](https://aitracker.run/tools/shoes/hoka-mach-x3) | 0 | 5 | /tools/shoes/adidas-ultraboost-light |
| [hoka-rincon-4](https://aitracker.run/tools/shoes/hoka-rincon-4) | 0 | 3 | /tools/shoes/altra-rivera-4 |
| [hoka-skyflow](https://aitracker.run/tools/shoes/hoka-skyflow) | 0 | 3 | /tools/shoes/hoka-cielo-road |
| [inov8-trailtalon](https://aitracker.run/tools/shoes/inov8-trailtalon) | 0 | 4 | /tools/shoes/inov8-trailfly |
| [inov8-trailfly](https://aitracker.run/tools/shoes/inov8-trailfly) | 0 | 5 | /tools/shoes/altra-lone-peak-8 |
| [karhu-ikoni-3-0](https://aitracker.run/tools/shoes/karhu-ikoni-3-0) | 0 | 9 | /tools/shoes/hoka-arahi-8 |
| [kiprun-kd-900x-2](https://aitracker.run/tools/shoes/kiprun-kd-900x-2) | 0 | 4 | /tools/shoes/adidas-ultraboost-light |
| [kiprun-kd900x-ld](https://aitracker.run/tools/shoes/kiprun-kd900x-ld) | 0 | 3 | /tools/shoes/on-cloudboom-max |
| [la-sportiva-akasha-ii](https://aitracker.run/tools/shoes/la-sportiva-akasha-ii) | 0 | 4 | /tools/shoes/brooks-glycerin-max |
| [la-sportiva-bushido-iii](https://aitracker.run/tools/shoes/la-sportiva-bushido-iii) | 0 | 4 | /tools/shoes/nike-pegasus-trail-5 |
| [la-sportiva-jackal-ii](https://aitracker.run/tools/shoes/la-sportiva-jackal-ii) | 0 | 4 | /tools/shoes/brooks-caldera-7 |
| [la-sportiva-prodigio](https://aitracker.run/tools/shoes/la-sportiva-prodigio) | 0 | 3 | /tools/shoes/asics-trabuco-max-4 |
| [la-sportiva-prodigio-max](https://aitracker.run/tools/shoes/la-sportiva-prodigio-max) | 0 | 3 | /tools/shoes/adidas-adizero-adios-pro-4 |
| [la-sportiva-prodigio-pro](https://aitracker.run/tools/shoes/la-sportiva-prodigio-pro) | 0 | 5 | /tools/shoes/puma-deviate-elite-trail |
| [merrell-antora-4](https://aitracker.run/tools/shoes/merrell-antora-4) | 0 | 6 | /tools/shoes/asics-novablast-4 |
| [mizuno-neo-zen](https://aitracker.run/tools/shoes/mizuno-neo-zen) | 0 | 5 | /tools/shoes/brooks-catamount-agil |
| [mizuno-wave-inspire-20](https://aitracker.run/tools/shoes/mizuno-wave-inspire-20) | 0 | 4 | /tools/shoes/brooks-adrenaline-gts-24 |
| [mizuno-wave-rebellion-flash-2](https://aitracker.run/tools/shoes/mizuno-wave-rebellion-flash-2) | 0 | 8 | /tools/shoes/adidas-adizero-sl-2 |
| [mizuno-wave-rebellion-pro-2](https://aitracker.run/tools/shoes/mizuno-wave-rebellion-pro-2) | 0 | 5 | /tools/shoes/hoka-cielo-x1 |
| [mount-to-coast-h1](https://aitracker.run/tools/shoes/mount-to-coast-h1) | 0 | 5 | /tools/shoes/hoka-skyflow |
| [mount-to-coast-t1](https://aitracker.run/tools/shoes/mount-to-coast-t1) | 0 | 5 | /tools/shoes/altra-experience-flow |
| [new-balance-fresh-foam-x-hierro-v8](https://aitracker.run/tools/shoes/new-balance-fresh-foam-x-hierro-v8) | 0 | 5 | /tools/shoes/brooks-caldera-7 |
| [new-balance-fuelcell-propel-v5](https://aitracker.run/tools/shoes/new-balance-fuelcell-propel-v5) | 0 | 3 | /tools/shoes/brooks-launch-10 |
| [new-balance-fuelcell-sc-trainer-v3](https://aitracker.run/tools/shoes/new-balance-fuelcell-sc-trainer-v3) | 0 | 5 | /tools/shoes/asics-magic-speed-4 |
| [new-balance-sc-elite-v4](https://aitracker.run/tools/shoes/new-balance-sc-elite-v4) | 0 | 4 | /tools/shoes/361-feisu-4-pro |
| [nike-invincible-3](https://aitracker.run/tools/shoes/nike-invincible-3) | 0 | 5 | /tools/shoes/asics-gel-slowcush |
| [nike-pegasus-premium](https://aitracker.run/tools/shoes/nike-pegasus-premium) | 0 | 5 | /tools/shoes/brooks-glycerin-22 |
| [nike-terra-kiger-10](https://aitracker.run/tools/shoes/nike-terra-kiger-10) | 0 | 6 | /tools/shoes/brooks-catamount-4 |
| [nike-ultrafly](https://aitracker.run/tools/shoes/nike-ultrafly) | 0 | 5 | /tools/shoes/hoka-tecton-x-3 |
| [nike-vomero-plus](https://aitracker.run/tools/shoes/nike-vomero-plus) | 0 | 6 | /tools/shoes/adidas-supernova-rise |
| [nike-vomero-premium](https://aitracker.run/tools/shoes/nike-vomero-premium) | 0 | 4 | /tools/shoes/asics-megablast |
| [nike-wildhorse-8](https://aitracker.run/tools/shoes/nike-wildhorse-8) | 0 | 5 | /tools/shoes/asics-fujilite-4 |
| [nike-winflo-11](https://aitracker.run/tools/shoes/nike-winflo-11) | 0 | 3 | /tools/shoes/brooks-divide-5 |
| [nike-zegama-2](https://aitracker.run/tools/shoes/nike-zegama-2) | 0 | 6 | /tools/shoes/brooks-caldera-7 |
| [nnormal-kjerag](https://aitracker.run/tools/shoes/nnormal-kjerag) | 0 | 5 | /tools/shoes/asics-megablast |
| [on-cloudboom-strike](https://aitracker.run/tools/shoes/on-cloudboom-strike) | 0 | 4 | /tools/shoes/hoka-rocket-x-3 |
| [on-cloudeclipse](https://aitracker.run/tools/shoes/on-cloudeclipse) | 0 | 3 | /tools/shoes/nike-vomero-18 |
| [on-cloudrunner-2](https://aitracker.run/tools/shoes/on-cloudrunner-2) | 0 | 6 | /tools/shoes/brooks-adrenaline-gts-24 |
| [on-cloudsurfer-max](https://aitracker.run/tools/shoes/on-cloudsurfer-max) | 0 | 4 | /tools/shoes/kiprun-kd-900x-2 |
| [on-cloudsurfer-next](https://aitracker.run/tools/shoes/on-cloudsurfer-next) | 0 | 7 | /tools/shoes/asics-bloomstride |
| [on-cloudultra-3](https://aitracker.run/tools/shoes/on-cloudultra-3) | 0 | 7 | /tools/shoes/nike-vomero |
| [on-cloudvista-2](https://aitracker.run/tools/shoes/on-cloudvista-2) | 0 | 8 | /tools/shoes/brooks-caldera-8 |
| [puma-deviate-elite-trail](https://aitracker.run/tools/shoes/puma-deviate-elite-trail) | 0 | 5 | /tools/shoes/la-sportiva-prodigio-pro |
| [puma-foreverrun-nitro-2](https://aitracker.run/tools/shoes/puma-foreverrun-nitro-2) | 0 | 6 | /tools/shoes/brooks-glycerin-22 |
| [puma-liberate-nitro-3](https://aitracker.run/tools/shoes/puma-liberate-nitro-3) | 0 | 3 | /tools/shoes/adidas-adizero-sl-2 |
| [puma-magnify-nitro-2](https://aitracker.run/tools/shoes/puma-magnify-nitro-2) | 0 | 5 | /tools/shoes/brooks-ghost-max-2 |
| [r-a-d-ufo](https://aitracker.run/tools/shoes/r-a-d-ufo) | 0 | 7 | /tools/shoes/asics-megablast |
| [reebok-floatride-energy-5](https://aitracker.run/tools/shoes/reebok-floatride-energy-5) | 0 | 5 | /tools/shoes/brooks-revel-8 |
| [reebok-floatride-energy-x](https://aitracker.run/tools/shoes/reebok-floatride-energy-x) | 0 | 7 | /tools/shoes/adidas-adizero-adios-pro-4 |
| [reebok-floatzig-x1](https://aitracker.run/tools/shoes/reebok-floatzig-x1) | 0 | 4 | /tools/shoes/asics-novablast-5 |
| [salomon-s-lab-pulsar-4](https://aitracker.run/tools/shoes/salomon-s-lab-pulsar-4) | 0 | 3 | /tools/shoes/asics-megablast |
| [salomon-s-lab-ultra-3](https://aitracker.run/tools/shoes/salomon-s-lab-ultra-3) | 0 | 3 | /tools/shoes/hoka-tecton-x-2 |
| [salomon-s-lab-ultra-glide-1-5](https://aitracker.run/tools/shoes/salomon-s-lab-ultra-glide-1-5) | 0 | 3 | /tools/shoes/hoka-rocket-x-3 |
| [salomon-sense-ride-5](https://aitracker.run/tools/shoes/salomon-sense-ride-5) | 0 | 6 | /tools/shoes/asics-fujilite-4 |
| [salomon-speedcross-6](https://aitracker.run/tools/shoes/salomon-speedcross-6) | 0 | 5 | /tools/shoes/asics-trabuco-14 |
| [salomon-ultra-glide-2](https://aitracker.run/tools/shoes/salomon-ultra-glide-2) | 0 | 6 | /tools/shoes/asics-trabuco-max-5 |
| [satisfy-therocker](https://aitracker.run/tools/shoes/satisfy-therocker) | 0 | 6 | /tools/shoes/hoka-tecton-x-3 |
| [saucony-kinvara-15](https://aitracker.run/tools/shoes/saucony-kinvara-15) | 0 | 3 | /tools/shoes/adidas-adizero-sl-2 |
| [saucony-xodus-ultra-2](https://aitracker.run/tools/shoes/saucony-xodus-ultra-2) | 0 | 5 | /tools/shoes/altra-olympus-6 |
| [the-north-face-flight-vectiv-pro-3](https://aitracker.run/tools/shoes/the-north-face-flight-vectiv-pro-3) | 0 | 5 | /tools/shoes/la-sportiva-prodigio-pro |
| [the-north-face-flight-vectiv-sky-2](https://aitracker.run/tools/shoes/the-north-face-flight-vectiv-sky-2) | 0 | 4 | /tools/shoes/brooks-glycerin-22 |
| [the-north-face-vectiv-enduris-4](https://aitracker.run/tools/shoes/the-north-face-vectiv-enduris-4) | 0 | 6 | /tools/shoes/nnormal-tomir-2-0 |
| [topo-athletic-mtn-racer-4](https://aitracker.run/tools/shoes/topo-athletic-mtn-racer-4) | 0 | 6 | /tools/shoes/brooks-divide-5 |
| [topo-athletic-vista](https://aitracker.run/tools/shoes/topo-athletic-vista) | 0 | 3 | /tools/shoes/brooks-glycerin-23 |
| [topo-ultraventure-4](https://aitracker.run/tools/shoes/topo-ultraventure-4) | 0 | 4 | /tools/shoes/adidas-adizero-evo-sl |
| [under-armour-infinite-elite](https://aitracker.run/tools/shoes/under-armour-infinite-elite) | 0 | 6 | /tools/shoes/brooks-glycerin-gts-22 |
| [under-armour-sonic-7](https://aitracker.run/tools/shoes/under-armour-sonic-7) | 0 | 6 | /tools/shoes/brooks-revel-8 |
| [under-armour-velociti-elite](https://aitracker.run/tools/shoes/under-armour-velociti-elite) | 0 | 6 | /tools/shoes/altra-vanish-carbon-2 |
| [vj-ultra-3](https://aitracker.run/tools/shoes/vj-ultra-3) | 0 | 4 | /tools/shoes/la-sportiva-akasha-ii |
| [x-bionic-terraskin-x00-c](https://aitracker.run/tools/shoes/x-bionic-terraskin-x00-c) | 0 | 5 | /tools/shoes/brooks-adrenaline-gts-24 |
| [lululemon-wildfeel](https://aitracker.run/tools/shoes/lululemon-wildfeel) | 0 | 4 | /tools/shoes/brooks-glycerin-23 |

