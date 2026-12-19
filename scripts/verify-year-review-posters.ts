// Run with node --import tsx scripts/verify-year-review-posters.ts after building.
// Synthetic free-account responses only. Optionally verify the deployed public assets.
import assert from "node:assert/strict";
import express from "express";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, copyFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { join, resolve } from "node:path";
import { once } from "node:events";
import puppeteer from "puppeteer";
import { summarizeYear } from "../shared/yearInReview";

const root = resolve(process.argv[2] ?? "dist/public");
const base = resolve(process.argv[3] ?? "dist/poster-qa");
await mkdir(base,{recursive:true});
const out = await mkdtemp(join(base,"run-"));
console.log(out);
const year = new Date().getUTCFullYear();
const now = new Date(Date.UTC(year,11,15,12));
const owner = { id: 1, firstName:"Sample", subscriptionPlan:"free", subscriptionStatus:"inactive", unitPreference:"miles" };
const synced = Array.from({length:80}, (_,i)=>({
  startDate:new Date(Date.UTC(year,0,1+i%72,i<72?8:13)).toISOString(),
  source:"strava" as const, sources:["strava" as const], movingTime:4020, distance:1609.344*6.75,
  reviewRecorded5k:i===0?1411:undefined, totalElevationGain:100,
}));
const recorded = Array.from({length:48},(_,i)=>({
  startDate:new Date(Date.UTC(year, i%12, 1+Math.floor(i/12)*7, 8)).toISOString(),
  source:"phone" as const,sources:["phone" as const], totalElevationGain:50+i,
  movingTime:i===0?1450:i===1?3120:2100+i*37, distance:i===0?5000:i===1?10000:6100+((i*773)%10200)
}));
const timer = [{...recorded[0],movingTime:27,distance:0,totalElevationGain:0}];
const app=express();
const template=readFileSync(join(root,"index.html"),"utf8");
app.get(["/year-in-review","/training-recap"], (_req,res)=>res.type("html").send(template));
app.use(express.static(root,{index:false}));
const server=app.listen(0,"127.0.0.1");
await once(server,"listening");
const address=server.address();
assert.ok(address && typeof address!=="string");
const remote=process.env.YEAR_REVIEW_PUBLIC;
if(remote) assert.ok(["https://aitracker.run","https://aitracker-api-staging.biser-d.workers.dev"].includes(remote));
const origin=remote || "http://127.0.0.1:"+address.port;
const browser=await puppeteer.launch({headless:true,executablePath:process.env.YEAR_REVIEW_CHROME});
try {
  for(const [mode,width,rows] of [["synced",390,synced],["recorded",1366,recorded],["timer",320,timer]] as const) {
    const dir=join(out,mode);
    await mkdir(dir,{recursive:true});
    const recap=summarizeYear([...rows],year,mode==="recorded"?"km":"miles",now);
    const page=await browser.newPage();
    await page.setViewport({width,height:920,hasTouch:width<600});
    await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
    const errors:string[]=[];
    page.on("pageerror",e=>errors.push(String(e)));
    await page.setBypassServiceWorker(true);
    await page.setRequestInterception(true);
    page.on("request",req=>{
      const u=new URL(req.url());
      if (u.protocol==="blob:"||u.protocol==="data:") return void req.continue();
      if (u.origin!==origin || req.method()!=="GET") return void req.abort();
      if (u.pathname.startsWith("/api/")) {
        const result=u.pathname==="/api/auth/user"?owner:u.pathname==="/api/runs/year-in-review"?recap:{};
        return void req.respond({contentType:"application/json",body:JSON.stringify(result)});
      }
      if(remote && (req.headers().authorization || u.search ||
        !/^\/(year-in-review|training-recap|assets\/[-.\w]+|year-review-figma\/[-.\w]+|year-review-[-\w]+\.(jpg|svg)|favicon.ico)$/.test(u.pathname))) return void req.abort();
      void req.continue();
    });
    await page.evaluateOnNewDocument('localStorage.setItem("auth_token","recap-fixture")');
    const cdp=await page.createCDPSession();
    await cdp.send("Page.setDownloadBehavior",{behavior:"allow",downloadPath:dir});
    await page.goto(origin+"/year-in-review",{waitUntil:"domcontentloaded"});
    await page.waitForSelector(".yr-edit");
    await page.click(".yr-edit");
    async function check(stories=false, edited=false) {
      await page.waitForSelector(".yrf-share-main:not(:disabled)",{timeout:14000}).catch(async err=>{
        console.error(page.url(), errors, await page.evaluate(()=>document.body.innerText.slice(0,550)));
        throw err;
      });
      await page.waitForFunction(()=> {
        const img = document.querySelector<HTMLImageElement>(".yrf-share-art img");
        return img && img.complete && img.naturalWidth>0;
      });
      const result=await page.evaluate(async()=>{
        const img=document.querySelector<HTMLImageElement>(".yrf-share-art img")!;
        const bytes=await (await fetch(img.src)).arrayBuffer();
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)));
        const box=img.getBoundingClientRect(), parent=img.parentElement!.getBoundingClientRect();
        return {w:img.naturalWidth,h:img.naturalHeight,alt:img.alt, digest,
          fits:box.bottom<=parent.bottom+1 && box.right<=parent.right+1 && document.documentElement.scrollWidth<=window.innerWidth};
      });
      assert.equal(result.w,2160);
      assert.equal(result.h,stories?3840:2700);
      if(mode==="synced"){
        assert.match(result.alt,/Top month including Strava/);
        assert.match(result.alt,/Favorite day/);
        assert.match(result.alt,edited?/Fastest 5K: 24:05/:/Fastest 5K: 23:31/);
        assert.match(result.alt,edited?/Elevation gain: 13,562 ft/:/Elevation gain: 26,247 ft/);
        assert.doesNotMatch(result.alt,/Earliest start/);
      }
      assert.ok(result.fits,"Image overflows "+mode);
      if(mode==="recorded")assert.match(result.alt,/Top month/);
      if(mode==="timer")assert.match(result.alt,/<1m moving/);
      if(edited)assert.match(result.alt,/self-reported/);
      else assert.doesNotMatch(result.alt,/self-reported/);
      const target=edited?join(dir,"edited"):dir;
      if(edited){
        await mkdir(target,{recursive:true});
        await cdp.send("Page.setDownloadBehavior",{behavior:"allow",downloadPath:target});
      }
      await page.click(".yrf-share-main");
      const file=join(target,"run-analytics-"+year+"-year-in-review"+(stories?"-stories":"")+".png");
      let png:Buffer|undefined;
      for(let i=0;i<100 && !png;i++){
        await delay(100);
        png=await readFile(file).catch(()=>undefined);
      }
      assert.ok(png,"Download missing: "+file);
      assert.deepEqual(Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",png))),result.digest);
      if(!remote && mode==="recorded" && !stories && process.argv.includes("--write-sample")){
        await copyFile(file,"client/public/year-review-sample-feed-v5.png");
      }
      console.log(mode,stories?"Stories":"Feed",result.w,result.h,"preview equals download");
      await (await page.$(".yrf-share"))!.screenshot({path:join(target,stories?"story-editor.png":"feed-editor.png")});
    }
    await check();
    await page.select(".yrf-size select","stories");
    await check(true);
    if(mode==="synced"){
      await page.click(".yrf-entries summary");
      await page.type("#yrf-entry-five","no");
      await page.waitForSelector(".yrf-share-main:disabled");
      await page.focus("#yrf-entry-five");
      await page.keyboard.press("Backspace");
      await page.keyboard.press("Backspace");
      for(const [key,value] of Object.entries({longest:"18.7",five:"24:05",ten:"53:00",climb:"13562"})){
        await page.type("#yrf-entry-"+key,value);
      }
      await check(true,true);
    }
    if (mode==="recorded") {
      await page.goto(origin+"/training-recap",{waitUntil:"domcontentloaded"});
      for(const period of ["week","month"]) {
        if(period==="month") {
          await page.evaluate(()=>{
            const month=Array.from(document.querySelectorAll("button")).find(b=>/^(this )?month$/i.test(b.innerText.trim()));
            if(!month)throw new Error("Missing monthly option");
            month.click();
          });
        }
        const link=await page.waitForSelector('a[download="runanalytics-'+period+'.png"]',{timeout:8000});
        const dims=await link!.evaluate(async a=>{
          const bitmap=await createImageBitmap(await (await fetch((a as HTMLAnchorElement).href)).blob());
          return [bitmap.width,bitmap.height];
        });
        assert.deepEqual(dims,[1080,1350]);
        console.log(period, "sample poster OK");
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
