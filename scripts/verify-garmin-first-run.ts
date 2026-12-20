// node --import tsx scripts/verify-garmin-first-run.ts <local Vite build | production | stage0 | stage1>
// The fixture proxy may read published assets only. Browser API calls are always intercepted.
import {usePublishedDashboard} from './dashboard-browser-assets';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import express from 'express';
import puppeteer from 'puppeteer';
import {garminRunPreview, GARMIN_APP_HANDOFF} from '../shared/garminOnboarding';
import type {GarminRun} from '../shared/garmin';

const root=resolve(process.argv[2]||'dist/public');
const app=express();
usePublishedDashboard(app,process.argv[2]);
app.use(express.static(root));
app.use((_req,res)=>res.sendFile('index.html',{root}));
const server=app.listen(0,'127.0.0.1');
await new Promise<void>(done=>server.once('listening',done));
const origin='http://127.0.0.1:'+(server.address() as {port:number}).port;
const browser=await puppeteer.launch({headless:true,timeout:90000}).catch(e=>{server.close();throw e;});
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(45000);
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  const actions=new Set<string>(),errors:string[]=[];
  const user={id:7,firstName:'Test',email:null,stravaConnected:false,subscriptionPlan:'free',subscriptionStatus:'free',unitPreference:'km',createdAt:new Date().toISOString()};
  const run={id:'222',type:'RUNNING',name:'Park loop',startDate:new Date(Date.now()-3600000).toISOString(),distance:5000,duration:1650} as GarminRun;
  const previous={...run,id:'111',startDate:new Date(Date.now()-86400000).toISOString(),duration:1680};
  let ready=false,mixed=false;
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('request',req=>{
    const url=new URL(req.url()),path=url.pathname;
    if(url.origin!==origin)return void req.abort();
    if(!path.startsWith('/api/'))return void req.continue();
    if(path.includes('checkout'))errors.push('Unexpected checkout');
    if(path==='/api/onboarding/event'){
      const event=JSON.parse(req.postData()||'{}');
      actions.add(event.action);
      if(/Park loop|1650|1680|averageHeartRate/.test(req.postData()||''))errors.push('Activity leaked into analytics');
    }
    const profile=mixed?{...user,stravaConnected:true,email:'runner@example.test'}:user;
    const data:Record<string,unknown>={
      '/api/user':profile,'/api/auth/user':profile,'/api/stripe/subscription':profile,
      '/api/dashboard/7':{user:profile,activities:[],stats:{},insights:{},insightsStatus:'ready'},
      '/api/garmin/status':{connected:true,available:true,status:'connected'},
      '/api/runs/overview':{recent:ready?[{...run,id:'garmin:222',source:'garmin',sources:['garmin'],detailUrl:'/runs/garmin/222',movingTime:1650}]:[],
        chartData:[],stravaConnected:mixed,unitPreference:'km',garminConnected:true,stats:{unitPreference:'km',weeklyTotalDistance:'0',monthlyTotalDistance:'0'}},
      '/api/garmin/onboarding':{connected:true,connectionStatus:'connected',activityCount:ready?2:0,hasEmail:false,hasPremium:false,
        state:ready?'ready':'waiting_for_run',preview:ready?garminRunPreview([run,previous],'km'):null},
      '/api/training/plans':[], '/api/stripe/trial-offer':{trialEligible:true,trialDays:7,unitAmount:799,currency:"usd",estimatedFirstChargeAt:"2026-12-28T00:00:00Z"},
    };
    const body=req.method()==='GET'?data[path]:{success:true};
    void req.respond({status:body?200:404,contentType:'application/json',body:JSON.stringify(body??{})});
  });

  await page.evaluateOnNewDocument(()=>localStorage.setItem('auth_token','local-fixture'));
  const panel='[data-testid="garmin-onboarding"]';
  for (const width of [375,1280]) {
    await page.setViewport({width,height:850});
    ready=false;
    await page.goto(origin+'/dashboard',{waitUntil:'domcontentloaded'});
    await page.waitForSelector(panel,{visible:true});
    const read=()=>page.$eval(panel,el=>el.textContent||'');
    assert.match(await read(),/Waiting for your first Garmin run/);
    assert.doesNotMatch(await read(),/Explore Premium training plans/);
    await page.$eval(panel+' h2',el=>el.scrollIntoView({block:'center'}));
    await new Promise(done=>setTimeout(done,1450));
    await page.click(panel+' details:has([aria-label="Sample distance"]) summary');
    await page.click(panel+' [aria-label="Sample distance"] button:last-child');
    assert.match(await read(),/58:00/);
    assert.equal(await page.$$eval('a[href*="/tools/race-predictor"]',els=>els.filter(e=>e.closest('[data-testid="garmin-onboarding"],[aria-label="Free running tools"]')).length),1);
    const checkWidth=async()=>assert.ok(await page.$eval(panel,el=>el.scrollWidth<=el.clientWidth+1));
    await checkWidth();
    ready=true;
    if (width===375) {
      // Change only the fixture data. Do not reload or trigger a manual refresh.
      await page.waitForFunction(()=>document.body.innerText.includes('Your Garmin report is ready.'),{timeout:75000});
      assert.match(await read(),/6 sec\/km faster/);
      assert.doesNotMatch(await read(),/Explore a sample run/);
      console.log('OK: first synced activity replaced the sample automatically');
    }
    await page.goto(origin+GARMIN_APP_HANDOFF,{waitUntil:'domcontentloaded'});
    await page.waitForSelector(panel+' details[open] input[type=email]',{visible:true});
    await page.waitForSelector('[data-testid="garmin-run-preview"]');
    await page.$eval(panel+' h2',el=>el.scrollIntoView({block:'center'}));
    await new Promise(done=>setTimeout(done,1450));
    assert.match(await read(),/6 sec\/km faster/);
    assert.ok(await page.$(panel+' a[href="/runs/garmin/222"]'));
    assert.ok(await page.$(panel+' a[href*="garmin_dashboard"]'));
    await page.waitForSelector(panel+' [data-testid="coaching-offer"]');
    assert.match(await read(),/Start my 7-day trial/);
    await checkWidth();
    console.log(width,'OK: waiting, example, predictor, account handoff, comparison and plans');
  }
  for(const event of ['garmin_sample','garmin_report','garmin_waiting'])assert.ok(actions.has(event),[event,...actions].join(','));
  mixed=true;
  await page.goto(origin+GARMIN_APP_HANDOFF,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('[aria-label="Use your account in the app"] [role=status]',{visible:true});
  assert.equal(await page.$(panel),null);
  console.log('OK: mixed account uses existing email without a second report');
  await page.goto(origin+'/auth?redirect='+encodeURIComponent(GARMIN_APP_HANDOFF),{waitUntil:'domcontentloaded'});
  await page.waitForSelector('[data-testid="button-garmin-login"]',{visible:true});
  await page.click('[data-testid="button-garmin-login"]');
  await page.waitForSelector('[role="dialog"]',{visible:true});
  assert.match(await page.$eval('[role="dialog"]',el=>el.textContent||''),/This will not create an account/);
  console.log('OK: application recovery does not offer account creation');
  assert.deepEqual(errors,[]);
} catch(error) {
  console.error((await browser.pages()).map(p=>p.url()));
  throw error;
} finally {await browser.close();server.close();}
