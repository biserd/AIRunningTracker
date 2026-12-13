// Usage: node --import tsx scripts/verify-acquisition.ts <evidence dir containing web/index.html>
import React from "react";
import express from "express";
import puppeteer from "puppeteer";
import assert from "node:assert/strict";
import { readFileSync,mkdtempSync,existsSync } from "node:fs";
import { join,resolve } from "node:path";
import { renderPublicDocument } from "../server/ssr/reactToolRenderer";
import { yearInReviewAnnouncement } from "../server/ssr/yearInReviewAnnouncement";
import { publicAcquisitionPaths } from "../shared/acquisition";

Object.assign(globalThis,{React});
const out=resolve(process.argv[2]), web=join(out,"web"), html=readFileSync(join(web,"index.html"),"utf8");
const app=express();
app.disable("etag");
app.use(express.static(web,{index:false}));
app.use(yearInReviewAnnouncement);
app.use(async(req,res)=>{
  try{res.type("html").send(await renderPublicDocument(req.path,html)??html);}
  catch(e){console.error(e);res.sendStatus(500)}
});
const server=app.listen(0,"127.0.0.1");
const issues:string[]=[];
try {
 const browser=await puppeteer.launch({headless:true,timeout:90000});
 try{
 const address=server.address();
 assert(address && typeof address!=="string");
 const origin="http://127.0.0.1:"+address.port;
 const page=await browser.newPage();
 page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(60000);
 await page.setBypassServiceWorker(true);
 await page.setRequestInterception(true);
 let privateRequests=0,garminCount=0;
 const tracked:string[]=[];
 let state="guest",proof="ok";
 const go=async(path:string)=>{
   console.log("visit",path);
   const response=await page.goto(origin+path,{waitUntil:"load"});
   assert.equal(response?.status(),200);
 };
 const see=async(s:string)=>{try{await page.waitForFunction(x=>document.body.innerText.includes(x),{},s)}catch{
    console.error("Missing",s,page.url(),await page.evaluate(()=>document.body.innerText.slice(0,950)));throw Error("Missing: "+s);
 }};
 const click=async(selector:string)=>{await page.focus(selector);await page.keyboard.press("Enter")};
 const nav=async(selector:string)=>{await Promise.all([page.waitForNavigation(),click(selector)])};
 page.on("pageerror",e=>{issues.push(String(e)); console.error(page.url(),String(e).slice(0,180))});
 page.on("request",r=>{
   const u=new URL(r.url());
   if(u.protocol==="data:"||u.protocol==="blob:")return void r.continue();
   if(u.origin!==origin)return void r.abort();
   const p=u.pathname;
   if (p==="/api/auth/user")console.log("Requesting current account");
   if(p.endsWith(".js")&&p.includes("training-recap"))console.log("Recap loaded");
   if(!p.startsWith("/api/")&&r.method()==="GET")return void r.continue();
   const billingPeriod=u.searchParams.get("billingPeriod")||"monthly", annual=billingPeriod==="annual";
   const amount=annual?7999:799, eligible=state!=="used";
   if(p==="/api/runs/training-recap"){
     privateRequests++;
     if(r.method()==="POST"){
       assert.deepEqual(JSON.parse(r.postData()!),{source:"garmin",shareConsent:true});
       const totals={runs:4,meters:9865,days:2,attribution:"Garmin Forerunner 265"};
       return void r.respond({status:++garminCount===1?200:403,contentType:"application/json",body:JSON.stringify({week:totals,month:totals,miles:false})});
     }
   }
   if(p==="/api/analytics/funnel")tracked.push(r.postData()||"");
   const expired=p==="/api/auth/magic-link/verify"&&r.postData()?.includes("expired");
   const body=p==="/api/auth/magic-link/verify"?(expired?{code:"EXPIRED_TOKEN"}:{token:"local-only",user:{id:99999}}):
     p==="/api/runs/training-recap"?{week:{runs:3,meters:12000,days:2},month:{runs:6,meters:24000,days:5},miles:false,garminAvailable:true}:
     p==="/api/auth/user"?{id:99999,firstName:"Fixture",subscriptionPlan:"free",isAdmin:false}:
     p==="/api/stripe/subscription"?{subscriptionPlan:state==="paid"?"premium":"free",subscriptionStatus:state==="paid"?"active":"free"}:
     p==="/api/platform-stats"?{totalActivities:proof==="ok"?123456:proof==="empty"?null:0,asOf:"2026-12-01"}:
     p.includes("offer")?{active:true,billingPeriod,currency:"usd",unitAmount:amount,regularUnitAmount:amount,trialEligible:eligible,trialDays:7,estimatedFirstChargeAt:eligible?"2027-01-05":null,offerEndsAt:"2025-01-01",introOfferEndsAt:"2025-01-01",introductoryUnitAmount:333}: {};
   void r.respond({status:expired?410:state==="error"&&p.includes("offer")||proof==="failed"&&p==="/api/platform-stats"?503:200,contentType:"application/json",body:JSON.stringify(body)});
 });
 const capture=async(path:string,w:number)=>{
   await go(path);
   await page.waitForSelector("h1");
   if(path==="/pricing")await see("$7.99");
   await page.evaluate(()=>document.fonts.ready);
   const dims=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.querySelectorAll("h1").length]);
   if(dims[0]>w+1||dims[2]!==1)issues.push(path+" @"+w+" "+dims.join(","));
   await page.screenshot({path:join(out,"after-"+(path.split("?")[0].slice(1).replaceAll("/","-")||"home")+"-"+w+".png") as `${string}.png`});
   console.log(path,w,dims);
 };

 if(!process.argv.includes("--journey")){
 if(!process.argv.includes("--recheck")){
 for(const w of [390,820,1440]){
  await page.setViewport({width:w,height:w===390?844:980});
  for(const p of ["/","/sample-run-analysis","/running-pace-calculator","/pricing","/marathon-pace-chart","/training-recap","/compare/strava-vs-runanalytics","/auth?redirect=%2Fdashboard"])await capture(p,w);
 }
 for(const p of publicAcquisitionPaths){await go(p);await page.waitForSelector("h1");}
 }
 await page.setViewport({width:320,height:620,deviceScaleFactor:2});
 await capture("/marathon-pace-chart",320);
 await click("main table button");await see("Selected finish: 2:30:00");
 await page.emulateMediaType("print");await page.pdf({path:join(out,"chart-print.pdf"),format:"A4"});await page.emulateMediaType("screen");
 await capture("/running-pace-calculator",320);
 }
 await page.setViewport({width:1280,height:900});
 await go("/");
 await see("123,456");
 await nav('main a[href="/sample-run-analysis"]');
 await click('a[href="#long"]');
 await see("6:24");
 await click("main summary");
 assert.ok(await page.$("main details[open]"));
 await nav('main a[href^="/auth"]');
 await see("See your own run analysis");
 await page.goBack();await see("6:24");
 await go("/running-pace-calculator");
 await page.waitForSelector("main form[aria-busy=false] button:not([disabled])");await click("main form button:not([type])");
 await see("Even pacing");
 await see("9:09");
 await nav('main a[href$="#plan"]');
 await see("Loaded your goal");
 await page.waitForSelector('[data-testid="race-split-result"]');
 assert.ok(await page.$('[data-testid="race-split-result"] a[href^="/auth?"]'));
 await page.goBack();await see("Even pacing");
 await page.reload();await see("Even pacing");
 await page.emulateMediaType("print");
 await page.pdf({path:join(out,"pace-print.pdf"),format:"A4"});
 await page.emulateMediaType("screen");
 await nav('main a[href="/auth?redirect=%2Fdashboard"]');
 assert.ok(!page.url().includes("14400"));
 // Drop only the tab-local calculation; keep telemetry deduplication in this browser session.
 await page.evaluate(()=>sessionStorage.removeItem("ra_pace_v1"));
 await go("/auth/magic-link#token=fixture&redirect=%2Frunning-pace-calculator");
 await see("My pace calculation");
 await see("9:09");
 await page.click('aside[aria-label="Your calculator result"] button');
 await page.evaluate(()=>localStorage.removeItem("auth_token"));
 await go("/running-pace-calculator");
 await page.waitForSelector("main form[aria-busy=false] button:not([disabled])");await click("main form button:not([type])");await see("Even pacing");
 await go("/auth?error=strava_denied&redirect=%2Frunning-pace-calculator");
 await see("Continue your pace calculation");await nav('aside a[href="/running-pace-calculator"]');await see("Even pacing");
 await go("/auth/magic-link#token=expired&redirect=%2Frunning-pace-calculator");
 await see("This link has expired");
 assert.ok(await page.$('a[href="/auth?redirect=%2Frunning-pace-calculator"]'));
 await go("/auth?redirect=%2Frunning-pace-calculator");
 await go("/auth/magic-link#token=fixture&redirect=%2Frunning-pace-calculator");
 await see("Even pacing");
 assert.equal(new URL(page.url()).pathname,"/running-pace-calculator");
 assert.ok(await page.evaluate(()=>Boolean(localStorage.getItem("auth_token"))));
 await go("/training-recap");
 await see("Preview my own runs");
 assert.equal(privateRequests,0);
 await click("main > button");
 await see("Private preview");
 await page.click("fieldset input");
 await page.waitForSelector('main img[src^="blob:"]').catch(async e=>{console.log(await page.evaluate(()=>document.body.innerText.slice(0,540)));throw e});
 const alt=await page.$eval('main img[src^="blob:"]',img=>img.getAttribute("alt"));
 assert.ok(!alt?.includes("Distance")&&alt?.includes("Runs: 3"),alt||"No alt text");
 await page.waitForFunction(()=>document.querySelector<HTMLImageElement>('main img[src^="blob:"]')?.naturalWidth===1080);
 await page.$eval('main img[src^="blob:"]',img=>{if((img as HTMLImageElement).naturalHeight!==1350)throw Error("height")});
 await page.screenshot({path:join(out,"private-fixture.png") as `${string}.png`});
 const downloads=mkdtempSync(join(out,"recap-"));
 const cdp=await page.createCDPSession();
 await cdp.send("Page.setDownloadBehavior",{behavior:"allow",downloadPath:downloads});
 console.log("PNG verified");await page.click("main a[download]");
 const file=join(downloads,"runanalytics-week.png");
 for(let i=0;!existsSync(file)&&i<270;i++)await new Promise(resolve=>setTimeout(resolve,150));
 assert.ok(existsSync(file),"Missing export: "+file);
 const png=readFileSync(file);assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1080,1350]);
 console.log("Downloaded",file);
 await page.click("main > div.border-l-4 button");
 await see("Garmin Forerunner 265");
 await page.waitForSelector('main section button.bg-orange-700');
 await page.click('main section button.bg-orange-700');
 await see("sharing permissions changed");
 assert.equal(garminCount,2);
 assert.equal(await page.$('main section button.bg-orange-700'),null);
 await page.click("main > button:nth-of-type(2)");
 await page.type('input[name="distance"]',"12.3");
 await page.type('input[name="runs"]',"2");
 await page.type('input[name="days"]',"1");
 await click("main form button");
 await see("Self-reported totals");
 await see("12.3 km");
 await page.waitForSelector('main a[download]');
 assert.equal(garminCount,2);
 console.log("Garmin recheck and manual recap verified");
 await page.evaluate(()=>localStorage.removeItem("auth_token"));
 for(proof of ["empty","zero","failed"]){
   await Promise.all([page.waitForResponse(r=>r.url()===origin+"/api/platform-stats"),go("/")]);
   await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   assert.ok(!(await page.evaluate(()=>document.body.innerText.includes("activities recorded on RunAnalytics"))));
 }
 state="error";await go("/pricing");await see("Pricing is unavailable");
 await page.evaluate(()=>localStorage.setItem("auth_token","local-test-only"));
 for(state of ["eligible","used","paid"]){
   await go("/pricing");
   await see(state==="paid"?"Manage subscription":state==="used"?"due today":"Start 7 days free");
   assert.ok(!await page.evaluate(()=>document.body.innerText.includes("$3.33")));
   if(state==="eligible"){await click('[data-testid="billing-annual"]');await see("$79.99");}
   console.log("Verified",state);
 }
 const signals=tracked.map(v=>JSON.parse(v)).filter(e=>e.props.experimentVariant==="runner_value_v1");
 for(const e of signals)assert.ok(!/[?#@]|14400|99999/.test(e.props.source));
 assert.equal(signals.filter(e=>e.props.source==="/running-pace-calculator"&&e.event==="tool_completed").length,1);
 console.log("Events",signals.map(e=>e.props.action));
 assert.deepEqual(issues,[]);
 console.log("Local journey passed");
 }finally{await browser.close()}
}finally{server.close()}
