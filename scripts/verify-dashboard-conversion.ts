// Synthetic runner fixtures on loopback. Optional production/stage0/stage1 sources fetch only public assets.
import { usePublishedDashboard } from "./dashboard-browser-assets";
import assert from "node:assert/strict";
import express from "express";
import { resolve } from "node:path";
import puppeteer from "puppeteer";

const dir = resolve(process.argv[2] || "dist/public");
const app = express();
usePublishedDashboard(app,process.argv[2]);
app.use(express.static(dir));
app.use((_req, res) => res.sendFile(resolve(dir, "index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(done => server.once("listening", done));
const origin = "http://127.0.0.1:" + (server.address() as { port: number }).port;
import { DatabaseSync } from "node:sqlite";
import { dashboardConversion,release } from "../server/services/dashboardConversion";
import { filtersSchema } from "../shared/dashboardConversion";
import type { SqlDatabase } from "../server/d1/activities";

// All input data, including timestamps, is a synthetic in-memory fixture.
const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,created_at TEXT,is_admin INTEGER); CREATE TABLE funnel_events(id INTEGER PRIMARY KEY,user_id INTEGER,event TEXT,source TEXT,properties TEXT,occurred_at TEXT);");
const add=db.prepare("INSERT INTO funnel_events(user_id,event,source,properties,occurred_at) VALUES(?,?,?,?,?)");
for(let id=1;id<=45;id++){
  const visit=release+(id<=25?1:-13)*86400000;
  db.prepare("INSERT INTO users VALUES (?,?,0)").run(id,new Date(visit-(id%5===0?10:0)*86400000).toISOString());
  let time=visit;
  const signal=(props:object,event="starter_journey")=>add.run(id,event,id%3?"free_analysis_result":"pricing",JSON.stringify(props),new Date(time+=1000).toISOString());
  signal({action:"dashboard_started",session:"local",device:id<=25?id%2?"mobile":"desktop":undefined});
  if(id>25)continue;
  signal({action:"dashboard_context",provider:id%4?"strava":"garmin",session:"local"});
  for(const [k,action] of ["insight_visible","analysis_requested","analysis_visible","analysis_completed","coaching_requested","coaching_offer_visible","coaching_checkout_clicked"].entries()){
    if(id<=24-k*3)signal({action,offer:action==="coaching_checkout_clicked"?"trial":undefined});
  }
  if(id%4===0){
    signal({action:"garmin_waiting",session:"local"});
    if(id<=12)signal({action:"garmin_report",session:"local"});
  }
  if(id<=5)signal({trialEligible:true,checkoutRef:"local"},"checkout_session_created");
  if(id<=4)signal({subscriptionId:"test",checkoutRef:"local"},"trial_started");
}
const adapter={prepare:(sql:string)=>({bind:(...args:string[])=>({all:async()=>({results:db.prepare(sql).all(...args)})})})} as unknown as SqlDatabase;
const errors:string[]=[], requests:string[]=[];
const browser=await puppeteer.launch({headless:true,timeout:90000}).catch(e=>{server.close();throw e;});
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(90000);
  await page.setBypassServiceWorker(true);
  page.on("pageerror",e=>errors.push(String(e)));
  await page.evaluateOnNewDocument(()=>localStorage.setItem("auth_token","local-fixture"));
  await page.setRequestInterception(true);
  page.on("request",async req=>{
    const url=new URL(req.url());
    if(url.origin!==origin || req.method()!=="GET")return void req.abort();
    if(!url.pathname.startsWith("/api/"))return void req.continue();
    const user={id:99,firstName:"Fixture",isAdmin:true,stravaConnected:true,subscriptionStatus:"active"};
    let obj:unknown={};
    if(["/api/auth/user","/api/user","/api/stripe/subscription"].includes(url.pathname))obj=user;
    if(url.pathname==="/api/admin/apple-conversion"){
      obj={actions:[{source:"strava",action:"result",runners:13}],
        confirmed:{trials:7,direct:2,converted:1,paid:3,mature:4,retained:1}};
    }
    if(url.pathname==="/api/admin/dashboard-conversion"){
      requests.push(url.search);
      obj=await dashboardConversion(adapter,filtersSchema.parse(Object.fromEntries(url.searchParams)),release+4*86400000);
    }
    await req.respond({status:200,contentType:"application/json",body:JSON.stringify(obj)});
  });
  await page.setViewport({width:1440,height:960});
  await page.goto(origin+"/admin?section=conversion");
  const wait=async(name:string)=>{
    try { await page.waitForFunction((s:string)=>document.body.innerText.includes(s),{},name); }
    catch(e) { console.error(page.url(),requests,errors,await page.evaluate(()=>document.body.innerText.slice(0,600)));throw e; }
  };
  await wait("Where trials came from");
  await wait("Verified trials");
  const apple = await page.$eval('[data-testid="apple-conversion"]',section =>
    Array.from(section.querySelectorAll('dd'),el=>el.textContent));
  assert.deepEqual(apple.slice(0,5),["7","2","1","3","13"]);
  const capture=async(name:string)=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"overflow: "+name);
    if(process.argv[3])await page.screenshot({fullPage:true,path:resolve(process.argv[3],name+".png") as `${string}.png`});
  };
  for(const [title,n] of [["Free visitors",45],["Viewed analysis",18],["Clicked trial",6],["Started a trial",4]] as const){
    assert.ok(await page.evaluate((title,n)=>[...document.querySelectorAll("div")].some(el=>el.textContent===title && el.nextElementSibling?.textContent===String(n)),title,n),title);
  }
  const watch = await page.$eval('[data-testid="garmin-conversion"]', section=>
    Object.fromEntries(Array.from(section.querySelectorAll('dt'),el=>[el.textContent,el.nextElementSibling?.textContent])));
  assert.equal(watch['Visitors'],'6');
  assert.equal(watch['Waiting for a run'],'6');
  assert.equal(watch['Viewed report after waiting'],'3');
  assert.equal(watch['Matched Stripe trial'],'0');
  await capture("desktop");
  await page.setViewport({width:390,height:844,isMobile:true});
  await wait("Where trials came from");
  await capture("mobile");
  for(const [key,v] of [["provider","garmin"],["days","14"],["audience","new"],["device","mobile"]]){
    const attempts=requests.length;
    await page.select("select[name="+key+"]",v);
    for(let i=0;i<100 && requests.length===attempts;i++) await new Promise(r=>setTimeout(r,100));
    await wait("Where trials came from");
    assert.ok(requests.at(-1)?.includes(key+"="+v));
  }
  await wait("No matching visits");
  assert.deepEqual(errors,[]);
  console.log("PASS: synthetic admin at 1440 and 390, counts, segments, empty state",requests);
} finally { await browser.close();server.close();db.close(); }
