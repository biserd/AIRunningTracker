import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { dashboardConversion, release, startOfPeriod } from "./dashboardConversion";
import { filtersSchema } from "@shared/dashboardConversion";
import type {SqlDatabase} from "../d1/activities";

const day=86400000;
const iso=(offset:number)=>new Date(release+offset*day).toISOString();
function fixture() {
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,is_admin INTEGER,created_at TEXT); CREATE TABLE funnel_events(id INTEGER PRIMARY KEY,user_id INTEGER,event TEXT,source TEXT,properties TEXT,occurred_at TEXT);");
  const user=(id:number,offset:number,admin=0)=>db.prepare("INSERT INTO users VALUES (?,?,?)").run(id,admin,iso(offset));
  const event=(id:number,offset:number,name:string,props:object={},source="free_analysis_result")=>
    db.prepare("INSERT INTO funnel_events(user_id,event,source,properties,occurred_at) VALUES (?,?,?,?,?)").run(id,name,source,JSON.stringify(props),iso(offset));
  const action=(id:number,offset:number,name:string,props:object={})=>event(id,offset,"starter_journey",{action:name,session:"one",...props});
  const adapter={prepare:(sql:string)=>({bind:(...args:string[])=>({all:async()=>({results:db.prepare(sql).all(...args)})})})} as unknown as SqlDatabase;
  const report=(offset:number,filters={})=>dashboardConversion(adapter,filtersSchema.parse({days:"90",...filters}),release+day*offset);
  return {user,event,action,report,db};
}

test("ordered runner counts, eligible checkouts, subscription identity, segments and eligibility windows",async()=>{
  const {db,user,event,action,report}=fixture();
  try {
    user(1,0); user(2,-50); user(3,0,1);
    for(const id of [1,2,3]) action(id,0,"dashboard_started",{device:"mobile"});
    action(1,0,"dashboard_context",{provider:"both"});
    action(1,0.1,"analysis_visible");
    for (const step of ["week_example_visible","intro_verify_opened","intro_verified","checkout_failed","checkout_redirect"]) {
      action(1,0.2,step);
      action(1,0.21,step);
    }
    action(1,0.2,"analysis_visible");
    action(1,0.3,"coaching_requested"); action(1,0.4,"coaching_offer_visible",{offer:"trial"});
    action(1,0.5,"coaching_checkout_clicked",{offer:"trial"});
    action(2,0.6,"coaching_checkout_clicked",{offer:"monthly"});
    action(2,0.7,"coaching_offer_visible");
    event(1,1,"checkout_session_created",{trialEligible:true,checkoutRef:"a"});
    event(2,1,"checkout_session_created",{trialEligible:false});
    event(1,2,"trial_started",{subscriptionId:"one",checkoutRef:"a"});
    event(1,2.01,"trial_started",{subscriptionId:"one",checkoutRef:"a"});
    event(1,2.02,"signup_email_trial_started",{subscriptionId:"one"},"signup_day7");
    event(1,3,"subscription_payment_confirmed",{subscriptionId:"different"});
    event(1,3,"trial_converted",{subscriptionId:"one"});
    event(1,2,"billing_email_captured",{subscriptionId:"one"});
    event(2,7,"trial_started",{subscriptionId:"late"});
    event(1,9,"subscription_payment_confirmed",{subscriptionId:"one"});
    const current=(await report(4)).current.counts;
    assert.deepEqual([current.visitors,current.actions.analysis_visible,current.trialClicks,current.monthlyClicks,current.paid],[2,1,1,1,0]);
    for (const step of ["week_example_visible","intro_verify_opened","intro_verified","checkout_failed","checkout_redirect"]) {
      assert.equal(current.actions[step],1,step);
    }
    assert.equal(current.billingEmails,1);
    assert.equal(current.trialOffers,1);
    assert.deepEqual(current.intent,{count:1,total:2});
    assert.deepEqual(current.completion,{count:1,total:1});
    assert.deepEqual(current.newConversion,{count:0,total:0});
    assert.equal(current.channels.email.trials,1);
    const full=await report(35);
    assert.deepEqual(full.current.counts.conversion,{count:1,total:2});
    assert.deepEqual(full.current.counts.retention,{count:1,total:1});
    assert.equal(full.current.counts.channels.email.paid,1);
    assert.equal((await report(4,{audience:"new",device:"mobile",provider:"both"})).current.counts.visitors,1);
    assert.equal((await report(4,{provider:"unknown"})).current.counts.visitors,1);
    assert.equal(JSON.stringify(full).includes("subscriptionId"),false);
  } finally {db.close();}
});

test("returning visits count in the live funnel, not the original seven-day rate or the baseline washout",async()=>{
  const {db,user,event,action,report}=fixture();
  try {
    user(1,-23);action(1,-22,"dashboard_started");action(1,-3,"dashboard_started");
    action(1,1,"dashboard_started",{device:"desktop"});action(1,2,"analysis_visible");
    event(1,2,"checkout_session_created",{trialEligible:true,checkoutRef:"A"},"pricing");
    event(1,3,"trial_started",{subscriptionId:"second",checkoutRef:"B"},"pricing");
    user(2,-12);action(2,-11,"dashboard_started");
    event(2,-10,"checkout_session_created",{trialEligible:true},"premium_preview_dashboard");
    event(2,-9,"trial_started",{subscriptionId:"old"},"premium_preview_dashboard");
    const r=await report(22);
    assert.equal(r.before.counts.visitors,1);
    assert.equal(r.before.counts.legacyMatches,1);
    assert.deepEqual(r.after.counts.completion,{count:0,total:1});
    assert.equal(r.current.counts.trials,2);
    assert.equal(r.current.counts.conversion.count,1);
    assert.equal(r.current.counts.actions.analysis_visible,1);
    assert.equal(r.after.counts.newVisitors,0);
    assert.equal(r.comparable,true);
    assert.equal((await report(22,{provider:"unknown"})).comparable,false);
    assert.equal((await report(10)).comparable,false);
  } finally {db.close();}
});

test("New York calendar boundaries respect daylight saving changes",()=>{
  assert.equal(new Date(startOfPeriod(Date.parse("2026-03-08T18:00Z"),1)).toISOString(),"2026-03-08T05:00:00.000Z");
  assert.equal(new Date(startOfPeriod(Date.parse("2026-11-01T21:00Z"),1)).toISOString(),"2026-11-01T04:00:00.000Z");
});

test("Garmin counts unique visible reports and only trials following the same report and checkout",async()=>{
  const {db,user,event,action,report}=fixture();
  try {
    for(const id of [1,2,3,4,5]){
      user(id,0);
      action(id,0,"dashboard_started",{device:"mobile"});
      action(id,0.01,"dashboard_context",{provider:id===4?"both":"garmin"});
      action(id,0.1,"garmin_waiting");
      action(id,0.11,"garmin_sample");
      action(id,0.12,"garmin_predictor");
      if(id!==3) {
        action(id,1,"garmin_report");
        action(id,1.1,"garmin_report");
        action(id,1.2,"garmin_details");
      }
      action(id,1.3,"garmin_plans");
      event(id,1.8,"checkout_session_created",{trialEligible:true,checkoutRef:"abandoned"+id},"garmin_dashboard");
      event(id,2,"checkout_session_created",{trialEligible:true,checkoutRef:"ref"+id},"garmin_dashboard");
      event(id,id===5?7:3,"trial_started",{subscriptionId:"sub"+id,checkoutRef:id===2?"other":"ref"+id},"garmin_dashboard");
    }
    const current=(await report(10,{provider:"garmin"})).current.counts;
    assert.deepEqual(current.garmin,{visitors:4,waiting:4,samples:4,predictor:4,reports:3,opened:3,plans:3,checkout:3,trial:1,afterWaiting:3});
  } finally { db.close(); }
});
