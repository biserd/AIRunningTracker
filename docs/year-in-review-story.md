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
