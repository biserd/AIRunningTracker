import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import puppeteer from "puppeteer";
import { recapEmail, runCard } from "../server/services/postRunCard";

// Render only synthetic data; never contact a mail provider or a real runner.
const distance=Array.from({length:41},(_,i)=>i*5000/40);
const time=distance.map((_,i)=>i<=20?i*44:880+(i-20)*53);
const sample={start_date:"2026-12-22T20:30:24Z",distance:5000,moving_time:1940,total_elevation_gain:37,average_heartrate:150};
const history=[{...sample,start_date:"2026-12-20T09:00:00Z",moving_time:1910},{...sample,start_date:"2026-12-18T09:00:00Z",moving_time:2010}];
const email=recapEmail(runCard(sample,history,{distance:{data:distance},time:{data:time}},false),"Alex",123,"synthetic-preview","not-a-real-token");
const fragment=email.html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1];
assert.ok(fragment);
const hostedFragment=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;font-family:Times New Roman;background-color:#ffffff;">${fragment}</body></html>`;
const out=resolve(process.argv[2]||".qa-post-run-email");
mkdirSync(out,{recursive:true});
writeFileSync(resolve(out,"recap-preview.html"),email.html);
const installedChrome="C:/Program Files/Google/Chrome/Application/chrome.exe";
const executablePath=process.env.EMAIL_PREVIEW_CHROME || (existsSync(installedChrome)?installedChrome:undefined);
const browser=await puppeteer.launch({headless:true,...(executablePath?{executablePath}:{})});
try {
  const page=await browser.newPage();
  // The template has no external assets. Block all network requests in this test.
  await page.setRequestInterception(true);
  page.on("request",request=>void request.abort());
  for(const width of [1120,390,320]){
    await page.setViewport({width,height:1000,deviceScaleFactor:1});
    for(const [mode,markup] of [["full",email.html],["body-stripped",hostedFragment],["color-fallback",hostedFragment.replace(/background-color:\s*#[0-9a-f]{6};/gi,"")]]){
      await page.setContent(markup,{waitUntil:"domcontentloaded"});
      const state=await page.evaluate(()=>{
        const nodes=Array.from(document.querySelectorAll("h1,h2,p,strong,span,a"));
        const headings=Array.from(document.querySelectorAll("h2"));
        const cta=document.querySelector<HTMLAnchorElement>('a[href*="/activity/123?"]')!;
        return {
          width:document.documentElement.scrollWidth,
          fonts:nodes.every(element=>window.getComputedStyle(element).fontFamily.toLowerCase().includes("arial")),
          backgrounds:headings.map(heading=>window.getComputedStyle(heading.parentElement!).backgroundColor),
          cta:window.getComputedStyle(cta.parentElement!).backgroundColor,
          links:Array.from(document.querySelectorAll<HTMLAnchorElement>("a")).map(link=>link.href)
        };
      });
      assert.ok(state.width<=width,`${mode} overflows a ${width}px viewport`);
      assert.ok(state.fonts,`${mode} lost the explicit Arial font`);
      assert.deepEqual(state.backgrounds,["rgb(255, 255, 255)","rgb(237, 248, 245)","rgb(255, 244, 233)"]);
      assert.equal(state.cta,"rgb(189, 59, 0)");
      assert.deepEqual(state.links,["https://aitracker.run/activity/123?recap=synthetic-preview","https://aitracker.run/api/notifications/unsubscribe?token=not-a-real-token&recap=synthetic-preview"]);
      if(mode==="body-stripped")await page.screenshot({path:resolve(out,`recap-${width}px-preview.png`),fullPage:true});
      console.log(`PASS ${mode} ${width}px: font, panel and CTA colors, wrapping, links`);
    }
  }
} finally { await browser.close(); }
