# RunAnalytics Year in Review: site styling

The signed-in recap and public landing are part of the RunAnalytics website. The poster and storyboard stills are a separate, intentionally expressive export treatment.

## Reference and observed styles

- [Public homepage](https://aitracker.run/) and [iOS landing page](https://aitracker.run/ios-app), reviewed December 5, 2026. The live homepage branding capture identified Inter, white backgrounds, orange `#c2410c` primary actions with white text, gray body text `#4b5563`, and a white pulse icon in an orange square. Source: the homepage capture and `client/src/components/PublicHeader.tsx`.
- [Signed-in dashboard](https://aitracker.run/dashboard): reuse `AppHeader` directly, including its active nav state, logo and account controls. Match the dashboard’s `bg-light-grey` (`#f7f7f7`), Inter body stack, charcoal headings, 80rem content width, white bordered cards and 16px/24px page gutters. Source: `client/src/pages/dashboard.tsx` and `client/src/index.css`.
- [Public Year in Review](https://aitracker.run/running-year-in-review): white header, charcoal text/footer, light blue-to-white hero wash from the homepage with a small warm accent, and a contained, explicitly labeled sample poster. Reuse the marketing header’s link list and pulse mark; use a native disclosure for the mobile menu so server-rendered navigation works without JavaScript.

## Adaptation

Use `#9a3412` for orange text and selected bars; treat `#fff7ed` as a tint rather than a page background. The recap can use denser chart labels; its mobile calendar scrolls within the card rather than moving the whole page. The browser dialog uses the site surfaces; its three storyboard frames retain the original indigo-and-lime art. Do not pass routes or start locations into the share renderer.

The signed-in path is still Dashboard → Year in Review → Download share image, with one action from the dashboard to the recap and one more to export. The signed-out landing still has a direct sample and one main CTA leading to the existing sign-in and recap. Time to first value and engagement impact have not been measured.

## Share panel artwork

The on-screen share panel and 1080 × 1350 downloaded PNG use `client/public/year-review-share-track-v1.jpg`, a 960 × 640 web-optimized image made with the built-in image generation tool. The enlarged panel contains the full track; on small screens it puts both share controls before the artwork. The orange-and-cream download shows only the same approved recap metrics. The public sample is a JPEG from an export of fixture data, and the storyboard is unchanged.

Generation prompt:

> Use case: stylized-concept. Asset type: decorative artwork for the right side of a compact Year in Review share panel on a real running analytics website. Create a clean, bright top-down illustration of a single oval athletics track tilted diagonally from lower left to upper right. Four to six parallel curved lanes and a simple transverse start line; no building, scenery, or people. Keep the unmistakable oval turn inside the center so both a wide panel crop and a near-square thumbnail work. Style: architectural sports illustration with matte terracotta, fine running-lane lines, crisp contours and subtle flat depth; energetic and restrained at small size. Use only RunAnalytics tones: warm cream #FFF7ED and off-white background, peach #FED7AA supporting tones, burnt orange #C2410C and darker rust #9A3412 accents, with soft charcoal #333333 only if needed for contrast. Bright overall, understated background, no dark block. No purple, blue, lime, neon, lawns, route maps, GPS traces, numbers, text, lettering, logos, buttons, borders, mockup framing or watermarks. Landscape, artwork only.
