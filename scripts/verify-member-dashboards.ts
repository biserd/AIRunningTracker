// Run with: node --import tsx scripts/verify-member-dashboards.ts <client-build> <optional-preview-folder>
// Substitute production, stage0 or stage1 for the build directory to test public assets only.
import { usePublishedDashboard } from "./dashboard-browser-assets";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import express from "express";
import puppeteer from "puppeteer";
import { setTimeout as delay } from "node:timers/promises";
const dir=resolve(process.argv[2] || "dist/public");
const output=process.argv[3];
const app=express();
usePublishedDashboard(app,process.argv[2]);
app.use(express.static(dir));
app.use((_q,r)=>r.sendFile(dir+"/index.html"));
const server=app.listen(0,"127.0.0.1");
await new Promise<void>(done=>server.once("listening",done));
const origin="http://127.0.0.1:"+(server.address() as {port:number}).port;
const browser=await puppeteer.launch({headless:true,timeout:30000}).catch(err=>{server.close();throw err;});
try {
  const page=await browser.newPage();
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  await page.evaluateOnNewDocument(()=>localStorage.setItem("auth_token","local-fixture"));
  const errors: string[]=[];
  let status: "trialing" | "active" = "trialing";
  let mode: "normal"|"empty"|"missing"|"laps"|"no-recap"|"garmin" = "normal";
  const today = new Date();
  const iso = (offset:number) => {
    const day = new Date(today);
    day.setDate(day.getDate()+offset);
    return [day.getFullYear(),String(day.getMonth()+1).padStart(2,"0"),String(day.getDate()).padStart(2,"0")].join("-");
  };
  const recent = [
    ["Morning Run",1,5,2910,149],
    ["Riverside tempo",3,4.8,2866,144],
    ["Evening Run",5,3.2,1810,150],
    ["Sunday long run",6,8.1,5010,151],
    ["Park Loop",8,5.1,3045,142],
  ].map(([name,ago,miles,time,hr],i)=>({
    id:"strava:"+(101+i), stravaRecordId:101+i, type:"Run", source:"strava",sources:["strava"],name,
    startDate:iso(-Number(ago))+"T12:30:00Z",movingTime:Number(time),distance:Number(miles)*1609.344,
    averageHeartrate:hr, detailUrl:"/activity/"+(101+i),
  }));
  const run=recent[0];
  const days = Array.from({length:7},(_,i)=>({
    id:i,date:iso(i-5),title:i===5?"Easy aerobic run":"Training run",workoutType:i%2?"easy":"rest",
    plannedDurationMins:35,status:i<5?"completed":"pending",
  }));
  const weekRuns=recent.filter(r=>r.startDate.slice(0,10)>=iso(-((today.getDay()+6)%7)));
  let hydrateCalls=0;
  page.on("pageerror",err=>errors.push(String(err)));
  page.on("request",req=>{
    const u=new URL(req.url());
    if(u.origin!==origin)return void req.abort();
    if(!u.pathname.startsWith("/api/"))return void req.continue();
    if(u.pathname.includes("checkout")) errors.push("Unexpected checkout");
    if(u.pathname.endsWith("/hydrate") && req.method()==="POST") hydrateCalls++;
    const user={id:7,firstName:"Test",email:"runner@example.test",stravaConnected:mode!=="garmin",stravaAthleteId:9001,
      subscriptionPlan:"premium",subscriptionStatus:status,unitPreference:"miles",createdAt:iso(-10),lastSyncAt:run.startDate,
      coachEnabled:true,coachOnboardingCompleted:false,trialEndsAt:status==="trialing"?iso(6)+"T12:00:00Z":null,stripeSubscriptionId:"fixture"};
    const data: Record<string,unknown>={
      "/api/auth/user":user,"/api/user":user,"/api/stripe/subscription":user,
      "/api/dashboard/7":{user,activities:mode==="empty"||mode==="garmin"?[]:recent,stats:{},insights:{},insightsStatus:"ready"},
      "/api/runs/overview":{recent:mode==="empty"?[]:mode==="garmin"?[{...run,source:"garmin",sources:["garmin"],stravaRecordId:null,detailUrl:"/runs/garmin/222"}]:recent,
        chartData:[],stravaConnected:user.stravaConnected,unitPreference:"miles",garminConnected:mode==="garmin",
        stats:{monthlyTotalDistance:"26.2",monthlyTotalMinutes:261,monthlyTotalActivities:5,monthlyAvgPace:"9:57",
          weeklyTotalDistance:(weekRuns.reduce((s,r)=>s+r.distance,0)/1609.344).toFixed(1),weeklyTotalActivities:weekRuns.length,
          weeklyTotalMinutes:Math.round(weekRuns.reduce((s,r)=>s+r.movingTime,0)/60),unitPreference:"miles"}},
      "/api/performance/recovery/7":{daysSinceLastRun:1,readyToRun:true},
      "/api/garmin/onboarding":{connected:false},"/api/garmin/status":{connected:false,available:true},
      "/api/training/plans":status==="active"&&mode==="normal"?[{id:11,status:"active",goalType:"10k"}]:[],
      "/api/training/plans/11/current-week":{weekNumber:4,days},
      "/api/activities/101":{locked:false,freeRunAnalysis:false,activity:{...run,id:101,stravaId:"120998",
        formattedDistance:"5.0",formattedPace:"9:42",formattedDuration:"48:30",distanceUnit:"mi",paceUnit:"/mi",streamsData:"{}",lapsData:"[]"}},
      "/api/activities/101/performance":{streams:null,laps:mode==="laps"?[{moving_time:580,distance:1609.344},{moving_time:584,distance:1609.344}]:[]},
      "/api/activities/101/coach-recap":{recap:mode==="no-recap"?null:{recapBullets:["Your average pace was 9:42 per mile."],
        coachingCue:"You ran faster at a higher heart rate. Keep your next run conversational instead of chasing that pace.",
        nextStep:"easy",nextStepRationale:"Keep your next run relaxed.",confidenceFlags:[]}},
    };
    const result=req.method()==="GET"?data[u.pathname]:{success:true,recapQueued:true};
    void req.respond({status:result?200:404,contentType:"application/json",body:JSON.stringify(result??{})});
  });
  page.setDefaultTimeout(45000);
  const sel=(id:string)=>'[data-testid="'+id+'"]';
  const shown=(id:string)=>page.waitForSelector(sel(id),{visible:true});
  const absent=async(id:string)=>assert.equal(await page.$(sel(id)),null,id);
  const open=async(path="/dashboard")=>{ await page.goto(origin+path,{waitUntil:"domcontentloaded"}); };

  try {
    for (const state of ["trialing","active"] as const) {
      status=state;
      const prefix=state==="trialing"?"trial":"paid";
      mode="normal";
      await page.setViewport({width:1366,height:900});
      await open();
      await shown(prefix+"-dashboard");
      await shown("combined-recent-runs");
      if (state==="active") {
        await shown("member-week");
        await page.waitForFunction(()=>document.body.innerText.includes("Easy aerobic run"));
      }
      await absent("trial-offer-details");
      await absent("button-upgrade-to-premium");
      for (const [label,width,height] of [["desktop",1366,900],["mobile",390,844]] as const) {
        await page.setViewport({width,height});
        await delay(450);
        const top=await page.$eval(sel("feed-run-strava:101"), el=>el.getBoundingClientRect().top);
        const scrollWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
        console.log(prefix,label,{top,scrollWidth});
        if(output) await page.screenshot({path:resolve(output,"member-"+prefix+"-"+label+".png") as `${string}.png`});
        assert.ok(top < height && top > 0);
        assert.ok(scrollWidth<=width);
      }
      if (state==="trialing") {
        await page.click(sel("trial-open-analysis"));
        await shown("coach-recap-full");
        await page.waitForFunction(()=>document.body.innerText.includes("No recorded splits available"));
        await absent("splits-table");
        await shown("hr-summary-only");
        assert.doesNotMatch(await page.$eval(sel("hr-summary-only"),el=>el.textContent || ""), /Max HR|Zone 1/);
      } else {
        await page.click(sel("member-ask-coach"));
        await shown("input-chat-message");
        await open("/activity/101?view=analysis");
        await shown("coach-recap-full");
        await page.waitForFunction(()=>document.body.innerText.includes("No recorded splits available"));
        await absent("splits-table");
        await shown("hr-summary-only");
        if(output) {
          await page.$eval(sel("hr-summary-only"),el=>el.scrollIntoView({block:"center"}));
          await delay(400);
          await page.screenshot({path:resolve(output,"member-no-splits.png") as `${string}.png`});
        }
      }
    }
    mode="laps";
    await open("/activity/101?view=analysis");
    await shown("splits-table");
    assert.equal(await page.$$eval(sel("splits-table")+" tbody tr",rows=>rows.length),2);
    mode="no-recap";
    hydrateCalls=0;
    await open("/activity/101?view=analysis");
    await page.waitForFunction(()=>document.body.innerText.includes("Coach Insights aren’t ready yet"));
    for (let i=0; i<40 && hydrateCalls===0; i++) await delay(100);
    assert.ok(hydrateCalls>0,"Missing recap requests enrichment even without onboarding");
    status="trialing";
    mode="garmin";
    await open();
    await shown("trial-open-analysis");
    assert.equal(await page.$eval(sel("trial-open-analysis"),el=>el.getAttribute("href")),"/runs/garmin/222");
    mode="empty";
    await open();
    await shown("trial-dashboard");
    await shown("member-ask-coach");
    await absent("trial-open-analysis");
    assert.deepEqual(errors,[]);
    console.log("Member flows passed");
  } catch(err) {
    console.error(page.url(),errors,await page.evaluate(()=>document.body.innerText.slice(0,1350)));
    throw err;
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
