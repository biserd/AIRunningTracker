import assert from "node:assert/strict";

const origin = process.argv[2] ?? "https://aitracker.run";
assert.ok(["https://aitracker.run", "https://aitracker-api-staging.biser-d.workers.dev"].includes(origin));
const shard = process.argv[3];
const isProduction = origin === "https://aitracker.run";
const get = path => fetch(new URL(path, origin), {
  cache: "no-store", signal: AbortSignal.timeout(40_000),
  headers: origin.includes("staging") && /^[01]$/.test(shard ?? "") ? {cookie: `cf_migration_shard=${shard}`} : {},
});
const contents = async (path, expected = 200) => {
  const response = await get(path);
  const body = await response.text();
  assert.equal(response.status, expected, `${path} status`);
  return {response, body};
};
const landing = await contents("/running-year-in-review");
assert.match(landing.body, /Your miles\./);
const samplePath = landing.body.match(/src="(\/year-review-sample-feed-(?:v[23]\.jpg|v[45]\.png))"/)?.[1];
assert.ok(samplePath, "The public landing should display a versioned sample poster");
const brandedPoster = !samplePath.endsWith("-v2.jpg");
if (process.argv.includes("--branded")) {
  assert.ok(brandedPoster, "The orange-and-cream sample is not live");
  assert.match(landing.body, /href="\/running-year-in-review-v2\.css"/);
}
assert.match(landing.body, /rel="canonical" href="https:\/\/aitracker\.run\/running-year-in-review"/);
assert.match(landing.body, /\/auth\?redirect=%2Fyear-in-review/);
const [page, home, sitemap, privateApi, artwork, sample, health, shoes] = await Promise.all([
  contents("/year-in-review"), contents("/"), isProduction ? contents("/sitemap.xml") : null,
  contents("/api/runs/year-in-review", 401),
  get(brandedPoster ? "/year-review-share-track-v1.jpg" : "/year-review-figma/poster-track.svg"), get(samplePath),
  contents("/health"), contents("/tools/shoe-finder"),
]);
assert.match(page.response.headers.get("x-robots-tag") ?? "", /noindex/);
assert.match(home.body, /href="\/running-year-in-review"/);
if (sitemap) {
  assert.match(sitemap.body, /<loc>https:\/\/aitracker\.run\/running-year-in-review<\/loc>/);
  assert.doesNotMatch(sitemap.body, /<loc>https:\/\/aitracker\.run\/year-in-review<\/loc>/);
}
assert.doesNotMatch(privateApi.body, /distanceMeters|activeDays|startDate/);
assert.equal(artwork.status, 200);
if (brandedPoster) {
  assert.match(artwork.headers.get("content-type") ?? "", /image\/jpeg/);
  assert.ok((await artwork.arrayBuffer()).byteLength > 50_000);
} else {
  assert.match(artwork.headers.get("content-type") ?? "", /image\/svg\+xml/);
  assert.match(await artwork.text(), /<svg\b/);
}
assert.equal(sample.status, 200);
assert.match(sample.headers.get("content-type") ?? "", samplePath.endsWith(".png") ? /image\/png/ : /image\/jpeg/);
const sampleBytes = Buffer.from(await sample.arrayBuffer());
assert.ok(sampleBytes.byteLength > 50_000);
if (process.argv.includes("--hires")) {
  assert.ok(samplePath.endsWith("v5.png"));
  assert.equal(sampleBytes.readUInt32BE(16), 2160);
  assert.equal(sampleBytes.readUInt32BE(20), 2700);
}
assert.match(shoes.body, /See an example shortlist/);
const entry = page.body.match(/<script[^>]+src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
assert.ok(entry);
const {body: bootstrap} = await contents(entry);
const spa = bootstrap.match(/\bspa-entry-[\w-]+\.js/)?.[0];
const tree = spa ? (await contents(`/assets/${spa}`)).body : bootstrap;
const recap = tree.match(/\byear-in-review-[\w-]+\.js/)?.[0];
assert.ok(recap);
const {body: dashboard} = await contents(`/assets/${recap}`);
if (process.argv.includes("--recorded-5k")) {
  assert.ok(dashboard.includes("Fastest recorded 5K"), "The recorded 5K recap is not live");
  assert.ok(dashboard.includes("No pace estimates."), "The current 5K recap bundle is not live");
}
assert.match(dashboard, /Your year, day by day/);
assert.match(dashboard, /Longest weekly streak/);
assert.match(dashboard, /Download (?:share image|poster)/);
if (samplePath.endsWith(".png")) {
  assert.match(dashboard, /Play my year/);
  assert.match(dashboard, /Running total/);
  const lanes = await get("/year-review-lanes.svg");
  assert.match(lanes.headers.get("content-type") ?? "", /image\/svg/);
}
assert.match(dashboard, /not a playable video/);
console.log(JSON.stringify({origin, recap, landing:200, health:health.response.status,
  guestApi:privateApi.response.status, banner:true, sitemap:Boolean(sitemap), artwork:true, shoeFinder:true}));
