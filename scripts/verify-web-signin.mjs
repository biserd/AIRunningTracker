// Anonymous browser smoke checks. Provider navigation and email requests are
// intercepted locally; no OAuth state is created or email sent in production.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const targets = {
  prod: 'https://aitracker.run',
  stage: 'https://aitracker-api-staging.biser-d.workers.dev',
};
const target = process.argv[2];
const origin = targets[target];
assert.ok(origin, 'Choose prod or stage');
const baseline = process.argv.includes('--baseline');
const browser = await puppeteer.launch({headless: true, timeout: 90000});
try {
  const page = await browser.newPage();
  const errors = [];
  const intercepted = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.setDefaultTimeout(45000);
  await page.setBypassServiceWorker(true);
  await page.setCacheEnabled(false);
  await page.setExtraHTTPHeaders({'Accept-Language': 'en-US,en;q=0.9'});
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin !== origin) return void request.abort();
    if (url.pathname === '/api/auth/strava-login') {
      intercepted.push({provider: 'strava', redirect: url.searchParams.get('redirect')});
      return void request.respond({status: 200, contentType: 'text/html', body: '<h1>Local OAuth fixture</h1>'});
    }
    if (url.pathname === '/api/auth/magic-link/request' && request.method() === 'POST') {
      intercepted.push({provider: 'email', redirect: JSON.parse(request.postData()).redirect});
      return void request.respond({status: 200, contentType: 'application/json', body: '{"ok":true}'});
    }
    if (request.method() !== 'GET' || url.pathname.startsWith('/api/analytics/')) return void request.abort();
    return void request.continue();
  });
  const open = async path => {
    const response = await page.goto(origin + path, {waitUntil: 'domcontentloaded', timeout: 60000});
    assert.equal(response?.status(), 200, path);
    await page.waitForSelector('[data-testid="button-strava-login"]', {visible: true});
    await page.waitForSelector('[data-testid="input-magic-email"]', {visible: true});
    await page.waitForSelector('[data-testid="button-garmin-login"]', {visible: true});
    await page.waitForSelector('[data-testid="button-send-magic-link"]', {visible: true});
  };
  for (const width of [390, 1365]) {
    await page.setViewport({width, height: 900});
    for (const path of baseline ? ['/auth?redirect=%2Fdashboard'] : ['/auth', '/auth?redirect=%2Fdashboard', '/auth?redirect=%2Ftools%2Frace-predictor']) {
      await open(path);
      const result = await page.evaluate(() => ({
        panel: [...document.querySelectorAll('aside')].some(node => node.textContent.includes('Continue without signing in')),
        text: document.body.innerText,
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
      }));
      assert.equal(result.panel, baseline, `${path} at ${width}px`);
      assert.equal(result.text.includes('See your own run analysis'), baseline, path);
      assert.equal(result.overflow, false, `${path} must not overflow horizontally`);
      console.log(`${target} ${width}px ${path}: panel ${result.panel ? 'present (baseline)' : 'absent'}, all three sign-in methods visible`);
    }
  }
  if (!baseline) {
    await open('/auth?redirect=%2Fdashboard');
    await page.click('[data-testid="button-garmin-login"]');
    await page.waitForSelector('[data-testid="garmin-continue"]', {visible: true});
    assert.equal(await page.$eval('[data-testid="garmin-continue"]', button => button.disabled), true);
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-testid="garmin-continue"]', {hidden: true});
    if (target === 'prod') {
      await Promise.all([page.waitForNavigation({waitUntil: 'domcontentloaded'}), page.click('[data-testid="button-strava-login"]')]);
      assert.deepEqual(intercepted.at(-1), {provider: 'strava', redirect: '/dashboard'});
    } else {
      // The isolated staging worker intentionally disables provider mutations.
      assert.equal(await page.$eval('[data-testid="button-strava-login"]', button => button.disabled), true);
    }
    await open('/auth?redirect=%2Ftools%2Frace-predictor');
    await page.type('[data-testid="input-magic-email"]', 'fixture@example.invalid');
    await page.click('[data-testid="button-send-magic-link"]');
    await page.waitForSelector('[data-testid="magic-link-sent"]', {visible: true});
    assert.deepEqual(intercepted.at(-1), {provider: 'email', redirect: '/tools/race-predictor'});
    if (target === 'prod') {
      await page.goto(origin + '/auth?mode=signup&redirect=%2Fdashboard', {waitUntil: 'domcontentloaded'});
      await page.waitForSelector('input#firstName', {visible: true});
      assert.ok(await page.$('input#email'));
      assert.ok(await page.$('input#password'));
      assert.equal(await page.evaluate(() => document.body.innerText.includes('Continue without signing in')), false);
    }
    assert.deepEqual(errors, []);
    console.log(`Garmin consent gate, ${target === 'prod' ? 'intercepted Strava redirect' : 'staging Strava write guard'}, and intercepted email redirect verified; no requests sent to providers or real inboxes.`);
  }
} finally {
  await browser.close();
}
