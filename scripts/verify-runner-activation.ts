// Synthetic runner fixtures on loopback. Optional production/stage0/stage1 sources fetch only public assets.
import { usePublishedDashboard } from "./dashboard-browser-assets";
import assert from "node:assert/strict";
import express from "express";
import { resolve } from "node:path";
import puppeteer from "puppeteer";
import { setTimeout as delay } from "node:timers/promises";

const dir = resolve(process.argv[2] || "dist/public");
const app = express();
usePublishedDashboard(app,process.argv[2]);
app.use(express.static(dir));
app.use((_req, res) => res.sendFile(resolve(dir, "index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(done => server.once("listening", done));
const origin = "http://127.0.0.1:" + (server.address() as { port: number }).port;
let offerCheck = false, emailSent = false;
let verified = true, followUp = false, eligible = true, paid = false, unavailable = false;
let previewState = "ready";
let recapReady = true;
const actions: string[] = [], errors: string[] = [], checkouts: any[] = [];
const signals: any[] = [];
const run = { id: 101, type: "Run", source: "strava", sources: ["strava"], name: "Morning Run",
  startDate: "2026-12-07T12:30:00Z", movingTime: 2910, distance: 8047, averageHeartrate: 149, detailUrl: "/activity/101" };
const preview = { kind: "premium_preview", unitPreference: "miles",
  sourceData: { activityId: run.id, name: run.name, startDate: run.startDate,
    distanceMeters: run.distance, movingTimeSec: run.movingTime, averageHeartrate: run.averageHeartrate },
  comparison: { sampleSize: 3, paceDeltaSecondsPerUnit: -15, baselinePaceSecondsPerUnit: 597, heartRateDelta: 6 },
  findings: ["Your pace was 15 seconds per mile faster than usual.", "Your average heart rate was 6 bpm higher."],
  nextAction: "Keep your next run conversational." };
function fixture(path: string): any {
  const user = { id: 7, firstName: "Test", stravaConnected: true, stravaAthleteId: 9001,
    subscriptionPlan: paid ? "premium" : "free", subscriptionStatus: paid ? "active" : "free",
    email: verified ? "runner@example.test" : null, unitPreference: "miles", createdAt: run.startDate,
    lastSyncAt: run.startDate, onboardingCompletedAt: run.startDate };
  switch (path) {
    case "/api/auth/user": case "/api/user": case "/api/stripe/subscription": return user;
    case "/api/dashboard/7": return { user, activities: [run], stats: {}, insights: {} };
    case "/api/runs/overview": return { recent: [{ ...run, id: "strava:101" }], chartData: [], stravaConnected: true,
      unitPreference: "miles", garminConnected: false, stats: { monthlyTotalDistance: "5.0", monthlyTotalMinutes: 48,
        monthlyTotalActivities: 1, monthlyAvgPace: "9:42", weeklyTotalDistance: 5, unitPreference: "miles" } };
    case "/api/premium-preview": return { status: previewState, preview: previewState === "ready" ? preview : null, nextRun: followUp ? {
      id: 102, startDate: "2026-12-10T13:45:00Z", distance: "5.2 mi", duration: "48:32",
      pace: "9:20/mi", change: "22 sec/mi faster" } : null };
    case "/api/onboarding/starter-week": return { week: null };
    case "/api/activities/101": case "/api/activities/102": {
      const locked = path.endsWith("102") && !paid;
      return { locked, freeRunAnalysis: !locked && !paid, activity: { ...run, id: Number(path.split("/").pop()),
        formattedDistance: "5.0", formattedPace: "9:42", formattedDuration: "48:30", distanceUnit: "mi", paceUnit: "/mi",
        streamsData: {}, lapsData: [] } };
    }
    case "/api/activities/101/coach-recap": return !recapReady ? { recap: null } : { recap: { recapBullets: preview.findings, coachingCue: preview.nextAction,
      nextStep: "easy", nextStepRationale: "Give yourself an easy day.", confidenceFlags: [] } };
    case "/api/stripe/trial-offer": return unavailable ? undefined : {
      ...(offerCheck && eligible ? { ...(verified ? { introductoryUnitAmount:399, introOfferEndsAt:"2027-01-01T04:59:00Z" } : {verifyEmailOffer:{amount:399,endsAt:"2027-01-01T04:59:00Z"}}) } : {}), unitAmount: 799, currency: "usd",
      trialEligible: eligible, trialDays: eligible ? 7 : 0, billingPeriod: "monthly", estimatedFirstChargeAt: new Date(Date.now()+7*86400000).toISOString() };
  }
}

const browser = await puppeteer.launch({ headless: true, timeout: 30000 }).catch(err => { server.close(); throw err; });
try {
  const page = await browser.newPage();
  page.on("pageerror", err => errors.push(String(err)));
  page.setDefaultTimeout(45000);
  await page.setBypassServiceWorker(true);
  await page.evaluateOnNewDocument(() => localStorage.setItem("auth_token", "local-fixture"));
  await page.setRequestInterception(true);
  page.on("request", req => {
    const url = new URL(req.url());
    if (url.origin !== origin) return void req.abort();
    const path = url.pathname;
    if (!path.startsWith("/api/")) return void req.continue();
    if (path === "/api/onboarding/event") {
      const body=JSON.parse(req.postData()!);
      actions.push(body.action);
      signals.push(body);
    }
    if (path === "/api/auth/add-email") {
      assert.equal(JSON.parse(req.postData()!).marketingConsent,false);
      emailSent=true;
      return void req.respond({status:202,contentType:"application/json",body:'{"verificationRequired":true}'});
    }
    if (path.includes("checkout") && req.method() === "POST") {
      checkouts.push(JSON.parse(req.postData()!));
      if (offerCheck && verified) return void req.respond({status:200,contentType:"application/json",body:JSON.stringify({url:origin+"/dashboard#fixture"})});
      return void req.respond({status: 400, contentType: "application/json", body: '{"message":"Local test only"}'});
    }
    const response = req.method() === "GET" ? fixture(path) : { success: true };
    void req.respond({ status: response ? 200 : 404, contentType: "application/json", body: JSON.stringify(response ?? {}) });
  });
  const sel = (id: string) => '[data-testid="' + id + '"]';
  const show = (id: string) => page.waitForSelector(sel(id), { visible: true });
  const absent = async (id: string) => assert.equal(await page.$(sel(id)), null, id);
  const scroll = (id: string) => page.$eval(sel(id), node => node.scrollIntoView({block: "center"}));
  const capture = async (name: string) => {
    if (process.argv[3]) await page.screenshot({ path: resolve(process.argv[3], name + ".png") as `${string}.png` });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name + " overflow");
  };
  const event = async (action: string) => {
    for (let i = 0; i < 30 && !actions.includes(action); i++) await delay(100);
    assert.ok(actions.includes(action), action + " not recorded: " + actions.join(", "));
  };
  const open = async (url = "/dashboard") => { await page.goto(origin + url); };
  try {
    await page.setViewport({width: 1366, height: 900});
    await open();
    await show("free-analysis-link");
    await show("trial-offer-details");
    await show("dashboard-analysis");
    await event("analysis_visible");
    assert.match(await page.$eval(sel("dashboard-analysis"), e=>e.textContent!), /Give yourself an easy day/);
    await event("insight_visible");
    await event("dashboard_context");
    assert.equal(signals.find(e=>e.action==="dashboard_started").device,"desktop");
    assert.equal(signals.find(e=>e.action==="dashboard_context").provider,"strava");
    await absent("pwa-install-prompt");
    await capture("runner-dashboard-desktop");
    assert.match(await page.$eval(sel("free-analysis-link"), a => (a as HTMLAnchorElement).href), /activity\/101\?from=dashboard_starter&view=analysis/);
    await page.click(sel("free-analysis-link"));
    await show("free-analysis-result");
    await show("coach-recap-full");
    await page.waitForFunction(()=>document.body.innerText.includes("No recorded splits available"));
    await absent("splits-table");
    await show("coaching-offer");
    await absent("pwa-install-prompt");
    await scroll("free-analysis-result");
    await event("analysis_requested");
    await event("analysis_visible");
    await scroll("continue-coaching");
    await event("analysis_completed");
    await show("coaching-offer");
    assert.match(await page.$eval(sel("coaching-offer"), el => el.textContent!), /Start my 7-day trial/);
    await scroll("coaching-offer");
    assert.ok(!actions.includes("coaching_requested"));
    await event("coaching_offer_visible");
    if (!["stage0","stage1"].includes(process.argv[2])) {
      await page.click(sel("activity-premium-upsell-cta"));
      await event("coaching_checkout_clicked");
      for (let i=0;i<30 && !checkouts.length;i++) await delay(100);
      assert.equal(checkouts[0]?.source,"free_analysis_result");
      assert.equal(signals.find(e=>e.action==="coaching_checkout_clicked")?.offer,"trial");
      checkouts.length=0;
      actions.splice(actions.indexOf("coaching_checkout_clicked"),1);
    }
    assert.equal(checkouts.length, 0);

    await page.setViewport({ width: 390, height: 844, isMobile: true });
    verified = false;
    previewState = "preparing";
    await open();
    const staging = ["stage0","stage1"].includes(process.argv[2]);
    if (staging) {
      // Staging deliberately pauses generation. A fresh visit can read an existing preview.
      await show("premium-preview-staging");
      await absent("coaching-offer");
      previewState = "ready";
      await open();
    } else {
      await show("premium-preview-preparing");
      await absent("verify-after-insight");
      await absent("coaching-offer");
      previewState = "ready";
    }
    await show("dashboard-analysis");
    await show("coaching-offer");
    await show("free-analysis-link");
    await absent("verify-after-insight");
    assert.equal(await page.$('input[type="email"],[role="dialog"]'),null);
    assert.equal(actions.includes("email_prompt_visible"),false);
    await page.evaluate(() => window.scrollTo(0,0));
    await capture("runner-dashboard-mobile");
    if (!staging) {
      await scroll("week-example");
      await event("week_example_visible");
      assert.match(await page.$eval(sel("week-example"),el=>el.textContent!), /49-minute run/);
      assert.equal(await page.$$eval(sel("week-example")+" li",nodes=>nodes.length),3);
      await capture("runner-week-example");
      await scroll("coaching-offer");
      await delay(1350);
      assert.ok(signals.some(e=>e.action==="coaching_offer_visible" && e.offer==="trial"));
      await page.click(sel("activity-premium-upsell-cta"));
      await event("coaching_checkout_clicked");
      for(let i=0;i<30 && !checkouts.length;i++) await delay(100);
      await event("checkout_failed");
      assert.equal(checkouts[0]?.source,"dashboard_free_analysis");
      assert.equal(checkouts[0]?.requireTrial,true);
      assert.equal(checkouts[0]?.returnTo,"/dashboard");
      assert.equal(checkouts[0]?.billingPeriod,"monthly");
      assert.equal(await page.$('input[type="email"]'),null);
      checkouts.length=0;
      actions.splice(actions.indexOf("coaching_checkout_clicked"),1);
    }
    if(!staging && Date.now()<Date.parse("2027-01-01T04:59:00Z") && Date.now()>=Date.parse("2026-12-02T05:00:00Z")){
      offerCheck=true;
      await open();
      await show("verify-intro");
      await scroll("week-example");
      await page.$eval(sel("week-example"),el=>window.scrollBy(0,el.getBoundingClientRect().top-137));
      assert.match(await page.$eval(sel("verify-intro"),el=>el.textContent!),/3.99/);
      assert.ok(await page.$(sel("activity-premium-upsell-cta")));
      await page.setViewport({width:390,height:1100,isMobile:true});
      await delay(450);
      await capture("runner-web-offer");
      await page.setViewport({width:390,height:844,isMobile:true});
      assert.equal(await page.$('input[type=email]'),null);
      await page.click(sel("verify-intro")+" button");
      await event("intro_verify_opened");
      await page.type('input[type=email]',"runner@example.test");
      await page.click(sel("verify-intro")+" button[type=submit]");
      await page.waitForFunction(()=>document.body.innerText.includes("inbox"));
      assert.ok(emailSent);
      verified=true;
      await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
      await event("intro_verified");
      await page.waitForFunction(()=>document.querySelector('[data-testid="trial-offer-details"]')?.textContent?.includes("3.99"));
      await absent("verify-intro");
      assert.equal(checkouts.length,0);
      await page.click(sel("activity-premium-upsell-cta"));
      for(let i=0;i<30 && !checkouts.length;i++) await delay(100);
      await event("checkout_redirect");
      assert.equal(checkouts[0]?.requireIntroOffer,true);
      assert.equal(checkouts[0]?.source,"dashboard_free_analysis");
      assert.equal(checkouts[0]?.requireTrial,true);
      checkouts.length=0;
      actions.splice(actions.indexOf("coaching_checkout_clicked"),1);
      offerCheck=false;
      verified=false;
      await open();
      await show("free-analysis-link");
    }
    assert.equal(page.url(), origin + "/dashboard");
    await page.evaluate(() => window.scrollTo(0,0));
    await page.click(sel("free-analysis-link"));
    await show("free-analysis-result");
    await show("coach-recap-full");
    await capture("runner-dashboard-report");
    await show("coaching-offer");
    recapReady = false;
    await open();
    await show("dashboard-analysis");
    assert.match(await page.$eval(sel("dashboard-analysis"), e=>e.textContent!), /Keep your next run conversational/);
    await open("/activity/101?from=dashboard_starter&view=analysis");
    await show("free-analysis-result");
    await absent("coach-recap-full");
    assert.match(await page.$eval(sel("free-analysis-result"), el => el.textContent!), /Keep your next run conversational/);
    await show("coaching-offer");
    recapReady = true;
    previewState = "waiting_for_run";
    await open();
    await show(staging ? "premium-preview-staging" : "premium-preview-waiting-for-run");
    await absent("free-analysis-link");
    if (!staging) assert.equal(await page.$$eval('main a[href*="/tools/race-predictor"]', links => links.length), 1);
    previewState = "ready";
    followUp = true;
    eligible = false;
    await open();
    await show("new-run-comparison");
    await show("coaching-offer");
    await event("next_run_visible");
    await capture("runner-dashboard-follow-up");
    await show("coaching-offer");
    assert.match(await page.$eval(sel("coaching-offer"), el => el.textContent!), /Continue to monthly checkout/);
    if (!staging) {
      await page.click(sel("coaching-offer") + " button");
      await event("coaching_checkout_clicked");
      assert.equal(checkouts.length, 1);
      assert.ok(signals.some(e=>e.action==="coaching_checkout_clicked" && e.offer==="monthly"));
      assert.equal(checkouts[0].activityId, 102);
      assert.equal(checkouts[0].returnTo, "/activity/102?view=analysis");
      assert.equal(checkouts[0].billingPeriod, "monthly");
    }
    unavailable = true;
    await open();
    await show("new-run-comparison");
    await page.waitForFunction(() => document.body.innerText.includes("Pricing is unavailable"));
    await absent("coaching-offer");
    await open("/activity/102?from=dashboard_starter&view=analysis");
    await page.waitForFunction(() => document.body.innerText.includes("Deep Dive"));
    await absent("free-analysis-result");
    await absent("free-run-analysis-badge");
    await absent("coaching-offer");
    unavailable = false;
    await page.click(sel("toggle-deep-dive"));
    await show("button-upgrade-locked-activity");
    assert.match(await page.$eval(sel("coaching-offer"), el => el.textContent!), /Continue to monthly checkout/);
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /mi mi|\/mi \/mi|Start.*trial/);
    await page.click(sel("activity-premium-upsell") + " button.underline");
    await absent("coaching-offer");
    assert.equal(checkouts.length, staging ? 0 : 1);
    paid = true;
    await open();
    await page.waitForSelector("main h1");
    await absent("new-run-comparison");
    await absent("free-analysis-link");
    await absent("coaching-offer");
    assert.equal(await page.$('[role="dialog"]'),null);
    assert.deepEqual(errors, []);
    console.log("PASS: desktop, mobile, deep dive, coaching, second run, eligibility, unavailable pricing, locked and paid",
      staging ? "read-only staging (no generation, verification submission or checkout)" : "including no-email account, waiting and checkout fixtures", actions);
  } catch (error) {
    console.error(page.url(), errors, actions, await page.evaluate(() => ({
      text: document.body.innerText.slice(0, 900), elements: [...document.querySelectorAll("[data-testid]")].slice(0,25).map(x => x.getAttribute("data-testid")),
      cta: document.querySelector("a[href*='view=analysis']")?.outerHTML.slice(0, 600),
    })));
    throw error;
  }
} finally { await browser.close(); server.closeAllConnections(); server.close(); }
