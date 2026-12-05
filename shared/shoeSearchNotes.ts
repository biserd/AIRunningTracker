type Note = {
  title: string;
  description: string;
  heading: string;
  summary: string;
  guidance: string;
  source: string;
  sourceLabel: string;
  related: { label: string; href: string };
};
const product = (slug: string) => `/tools/shoes/${slug}`;
const compare = (slug: string) => `/tools/shoes/compare/${slug}`;
export const pegasusComparisonSlug = "nike-pegasus-41-vs-nike-pegasus-39";
export const pegasusComparisonPath = compare(pegasusComparisonSlug);
export const pegasusSource = "https://www.nike.com/a/pegasus-41-release-info/";
export const shoeSearchNotes: Partial<Record<string, Note>> = {
  "puma-fast-rb-nitro-elite-2": {
    title: "PUMA FAST-RB NITRO Elite 2: Specs & Race Eligibility",
    description: "The FAST-RB NITRO Elite 2 is PUMA's rule-breaking model, not the FAST-R 2. See the construction, launch date and race eligibility.",
    heading: "PUMA FAST-RB NITRO Elite 2",
    summary: "This is the FAST-RB, with a B: PUMA's limited-release, rule-breaking road shoe. PUMA launched it on October 28, 2026 and explicitly says it is not race legal.",
    guidance: "PUMA describes two fused carbon plates in the FAST-RB 2. If you are shopping for a regulated road race, start with a different model and confirm the exact shoe against your event's rules.",
    source: "https://mediahub.puma.com/articles/puma-unveils-fast-rb-nitrotm-elite-2-marking-a-new-frontier-in-speed",
    sourceLabel: "PUMA's FAST-RB 2 launch and technical details",
    related: { label: "Looking for the PUMA FAST-R 2 instead?", href: product("puma-fast-r-2-nitro-elite") },
  },
  "puma-fast-r-2-nitro-elite": {
    title: "PUMA FAST-R 2 NITRO Elite: Specs & Racing Guide",
    description: "Check the PUMA FAST-R 2 NITRO Elite race shoe and how to tell it apart from the separately named FAST-RB NITRO Elite 2.",
    heading: "PUMA FAST-R 2 NITRO Elite",
    summary: "This is the FAST-R 2: PUMA's earlier race-day model, not the separately named FAST-RB NITRO Elite 2. Check the full model name before using a specification or buying a pair.",
    guidance: "A listing that says FAST-RB, with a B, refers to a different model. Do not transfer weight, stack, fit advice, or race eligibility between the two.",
    source: "https://about.puma.com/sites/default/files/reports/puma_earnings-call_q1-2024_website-1.pdf#page=16",
    sourceLabel: "PUMA's FAST-R 2 race-day context",
    related: { label: "Looking for the rule-breaking FAST-RB 2 instead?", href: product("puma-fast-rb-nitro-elite-2") },
  },
  "nike-alphafly-4": {
    title: "Nike Alphafly 4: Release, Specs & Alphafly 3 Upgrade",
    description: "Nike Alphafly 4 release dates, race-day use, updated ZoomX LT and Air Zoom construction, plus when to keep or replace the Alphafly 3.",
    heading: "Nike Alphafly 4",
    summary: "Nike's carbon-plated marathon racer reached wider release October 29, 2026, after a limited September 17 launch. Nike changed the foam, Air Zoom units, upper and plate; current stock varies by seller, size and color.",
    guidance: "Keep a well-fitting Alphafly 3 if it still works for your long race-pace efforts. Try the 4 when replacing a worn pair or if you want to assess the revised upper and platform. Test heel hold and forefoot comfort at your planned pace. The changes do not guarantee a faster finish.",
    source: "https://about.nike.com/en/newsroom/releases/nike-alphafly-4-helps-more-runners-go-the-distance-with-speed-and-confidence",
    sourceLabel: "Nike's launch dates and construction details",
    related: { label: "Compare the Alphafly 3 and Alphafly 4", href: compare("nike-alphafly-3-vs-nike-alphafly-4") },
  },
  "adidas-adizero-evo-sl-2": {
    title: "adidas Adizero EVO SL 2: Release, Specs & EVO SL Upgrade",
    description: "See the adidas EVO SL 2's launch and manufacturer specs, what's changed from the original EVO SL, and when an upgrade makes sense.",
    heading: "adidas Adizero EVO SL 2",
    summary: "The EVO SL 2 is a lightweight road trainer for everyday miles and faster sessions. adidas announced it November 30, 2026, and lists a US price of $150 and a men's UK 8.5 weight of 220 g. Check the seller for current size and color availability.",
    guidance: "Keep the original EVO SL if it fits and covers your easy-to-tempo runs. Try the 2 if you want to compare its revised Lightstrike Pro midsole, woven upper, or gusseted tongue. Fit and transitions at your usual paces are more useful than a small reported weight difference across listings.",
    source: "https://news.adidas.com/sportsbrandcombinedcategory/the-next-evolution-of-fast--adidas-introduces-adizero-evo-sl-2/s/2d388d22-06eb-437d-b651-2c28f8ad55ed",
    sourceLabel: "adidas's EVO SL 2 launch and specifications",
    related: { label: "Compare the original EVO SL and EVO SL 2", href: compare("adidas-adizero-evo-sl-2-vs-adidas-adizero-evo-sl") },
  },
};
