import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import puppeteer from "puppeteer";

const origin = process.env.YEAR_REVIEW_PREVIEW_ORIGIN ?? "http://127.0.0.1:4192";
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error("Use the local, synthetic preview server.");
const output = process.env.YEAR_REVIEW_VISUAL_OUTPUT;
const imported = process.env.YEAR_REVIEW_VERIFY_IMPORTED === "true";
if (output) await mkdir(output, { recursive: true });
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.YEAR_REVIEW_CHROME });
try {
  for (const profile of [{ name: "desktop", width: 1366, height: 900 }, { name: "mobile", width: 390, height: 844 }]) {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument(`
      const reportGpsUse = () => { window.__recapGpsRequested = true; };
      Object.defineProperty(navigator, "geolocation", { value: {
        getCurrentPosition: reportGpsUse, watchPosition: reportGpsUse, clearWatch() {}
      } });
    `);
    await page.setViewport({ width: profile.width, height: profile.height, hasTouch: profile.name === "mobile" });
    await page.emulateMediaFeatures([{ name:"prefers-reduced-motion", value:"reduce" },
      { name: "prefers-color-scheme", value: profile.name === "mobile" ? "dark" : "light" }]);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(String(error)));
    const city = profile.name === "mobile" ? "london" : "nyc", cityFile = city === "nyc" ? "new-york" : city;
    const edit = page.waitForResponse(res => res.url().endsWith("/api/runs/year-review-editorial"));
    await page.goto(`${origin}/year-in-review`, { waitUntil: "domcontentloaded" });
    assert.equal((await edit).status(), 200);
    await page.waitForSelector('[data-testid="recap-story-open"] h2');
    assert.ok(await page.$("[data-testid='recap-story-open'] dd"));
    assert.equal(await page.$("[aria-label='Year in Review chapters']"), null);
    assert.equal(await page.$(".recap-numbers"), null);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    assert.equal(await page.$('[data-testid="pwa-install-prompt"]'), null);
    assert.equal(await page.$eval(".recap-chapter", node => getComputedStyle(node).animationName), "none");
    if (profile.name === "mobile") await page.evaluate(`
      Object.defineProperty(navigator, "canShare", { configurable: true, value: data => data.files?.[0]?.type === "image/png" });
      Object.defineProperty(navigator, "share", { configurable: true, value: data => {
        document.body.dataset.previewShare = data.files?.[0]?.name ?? "";
        return Promise.resolve();
      } });
    `);
    await page.select(".recap-story-meta select", city);
    const imagePath = `/year-review-${cityFile}-v1.jpg`;
    await page.waitForFunction((imagePath) => getComputedStyle(document.querySelector(".recap-frame")!, "::before").backgroundImage.includes(imagePath), {}, imagePath);
    if (output) await page.screenshot({ path: join(output, `${profile.name}-story.png`), fullPage: true });
    await page.click(".recap-story-meta > button");
    const preview = ".recap-poster-preview img";
    const readImgAlt = () => page.$eval(preview, el => (el as HTMLImageElement).alt);
    await page.waitForSelector(preview);
    const originalPosterSrc = await page.$eval(preview, el => (el as HTMLImageElement).src);
    await page.select(".recap-poster-controls select", "tokyo");
    await page.waitForFunction((selector, original) => {
      const current = document.querySelector(selector) as HTMLImageElement | null;
      return Boolean(current?.naturalHeight && current.src !== original &&
        getComputedStyle(document.querySelector(".recap-frame")!, "::before").backgroundImage.includes("year-review-tokyo-v1.jpg"));
    }, {}, preview, originalPosterSrc);
    await page.select(".recap-poster-controls select", city);
    await page.waitForFunction((selector, path) => Boolean((document.querySelector(selector) as HTMLImageElement)?.naturalHeight &&
      getComputedStyle(document.querySelector(".recap-frame")!, "::before").backgroundImage.includes(path)), {}, preview, imagePath);
    if (imported) {
      assert.doesNotMatch(await readImgAlt(), /Everest|self-reported/i);
      await page.click(".recap-climb-input summary");
      await page.type(".recap-climb-input input", "87095");
      await page.waitForFunction((s) => document.querySelector(s)?.getAttribute("alt")?.includes("3× Everest self-reported"), {}, preview);
    }
    for (const [format, width, height] of [["Feed", 1080, 1350], ["Stories", 1080, 1920]] as const) {
      if (format === "Stories") await page.click(".recap-formats button:nth-child(2)");
      await page.waitForFunction((selector, h) => (document.querySelector(selector) as HTMLImageElement)?.naturalHeight === h, {}, preview, height);
      const link = await page.$eval(".recap-poster-controls a[download]", node => ({
        url: (node as HTMLAnchorElement).href, name: (node as HTMLAnchorElement).download,
      }));
      assert.match(link.name, new RegExp(format.toLowerCase() + "\\.png$"));
      const png = await page.evaluate(async url => {
        const body = await (await fetch(url)).arrayBuffer();
        const view = new DataView(body);
        return [view.getUint32(0), view.getUint32(16), view.getUint32(20)];
      }, link.url);
      assert.deepEqual(png, [0x89504e47, width, height]);
      assert.match(await readImgAlt(), /Everest/);
      assert.doesNotMatch(await readImgAlt(), /calories|kcal|steps|New York|London/i);
      if (imported) assert.doesNotMatch(await readImgAlt(), /Monthly distance/);
      else assert.match(await readImgAlt(), /Monthly distance for \d+ RunAnalytics recordings/);
      if (output) {
        const bytes = await page.evaluate(async url => Array.from(new Uint8Array(await (await fetch(url)).arrayBuffer())), link.url);
        await writeFile(join(output, `${profile.name}-${format.toLowerCase()}.png`), Uint8Array.from(bytes));
      }
    }
    if (profile.name === "mobile") {
      await page.$eval(".recap-poster-controls button.recap-action-primary", node => (node as HTMLButtonElement).click());
      await page.waitForSelector("body[data-preview-share$='-stories.png']", { timeout: 5_000 });
    }
    await page.click('[aria-label="Close poster"]');
    await page.waitForFunction(() => document.activeElement?.closest(".recap-story-meta"));
    await page.click(".recap-story-nav button:last-child");
    await page.waitForSelector('[data-testid="recap-story-momentum"]');
    await page.waitForSelector('[aria-label="Monthly progress"]');
    await page.click(".recap-chart-switch button:nth-child(2)");
    assert.match(await page.$eval('[aria-label="Monthly progress"] h3', el => el.textContent ?? ""), /Runs by month/);
    await page.click(".recap-chart-switch button:first-child");
    if (output) {
      const chapter = await page.waitForSelector(".recap-frame-momentum");
      await chapter!.screenshot({ path: join(output, `${profile.name}-monthly-chapter.png`) });
    }
    await page.click(".recap-story-nav button:last-child");
    await page.waitForSelector('[data-testid="recap-story-rhythm"] [aria-label="Running rhythm"]');
    await page.keyboard.press("ArrowRight");
    await page.waitForSelector('[data-testid="recap-story-moment"] [aria-label="Running distances"]');
    await page.keyboard.press("ArrowRight");
    const effort = await page.waitForSelector('[data-testid="recap-story-effort"]');
    const text = await effort!.evaluate(node => node.textContent ?? "");
    assert.match(text, /Everest/);
    if (imported) assert.doesNotMatch(text, /running steps|active calories/i);
    else assert.match(text, /Running steps.*Recorded active calories/);
    await page.keyboard.press("ArrowRight");
    await page.waitForSelector('[data-testid="recap-story-comparison"] [aria-label="Year over year comparison"]');
    await page.click('[aria-label="Year over year comparison"] summary');
    await page.waitForSelector('[aria-label="Year over year comparison"] details[open] dl');
    const chapterOptions = ".recap-chapter-selector";
    const finishOption = await page.$eval(chapterOptions, node => (node as HTMLSelectElement).options.length - 1);
    await page.select(chapterOptions, String(finishOption));
    const finish = await page.waitForSelector('[data-testid="recap-story-finish"]');
    assert.match(await finish!.evaluate(node => node.textContent ?? ""), /want to head out again/);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate("Boolean(window.__recapGpsRequested)"), false);
    console.log(`${profile.name}: first result, quick poster access, both PNGs, focus return, keyboard, reduced motion, charts passed`);
    await page.close();
  }
} finally { await browser.close(); }
