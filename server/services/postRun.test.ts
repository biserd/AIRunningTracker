import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {recapEmail,runCard} from "./postRunCard";
import {reportSql,postRunEvent} from "./postRunReport";
import {prepareRecap,deliverRecap,testRecapTick} from "./postRunDelivery";
import {emailService} from "./email";
const run={start_date:"2026-12-22T20:30:24Z",distance:5009.4,moving_time:1942,total_elevation_gain:37,average_heartrate:150.1};
test("one operator preview only, separate from live sends and honoring preferences",async t=>{
  const db=new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,email,first_name,unit_preference,onboarding_goal,notify_post_run,strava_connected);
    INSERT INTO users VALUES(1,'runner@example.test','Runner','miles',null,1,1);
    CREATE TABLE activities(id INTEGER PRIMARY KEY,user_id,type,distance,moving_time,total_elevation_gain,average_heartrate,start_date,streams_data);
    INSERT INTO activities VALUES(123,1,'Run',5009.4,1942,37,150,'2026-12-22T20:30:24Z',null);`);
  db.exec(readFileSync("apps/d1-migration/migrations/0051_post_run_recaps.sql","utf8"));
  db.prepare("INSERT INTO post_run_recaps(id,user_id,activity_id,is_test,state,created_at) VALUES('sample',1,123,1,'requested',?)").run(Date.now());
  const driver={prepare:(sql:string)=>({bind:(...args:any[])=>({
    run:async()=>db.prepare(sql).run(...args),first:async()=>db.prepare(sql).get(...args),
    all:async()=>({results:db.prepare(sql).all(...args)})
  })})} as any;
  const mail=t.mock.method(emailService,"sendEmailDetailed",async(options:any)=>{
    assert.equal(options.to,"runner@example.test");
    assert.match(options.subject,/^\[Test\]/);
    return {success:true,providerMessageId:"fake"};
  });
  await Promise.all([testRecapTick(driver,()=>"u"),testRecapTick(driver,()=>"u")]);
  assert.equal(mail.mock.callCount(),1);
  assert.equal(db.prepare("SELECT state FROM post_run_recaps WHERE id='sample'").get()?.state,"accepted");
  const live=await prepareRecap(driver,1,123,true);
  assert.ok(live);
  assert.equal(await prepareRecap(driver,1,123,true),null);
  db.exec("UPDATE users SET notify_post_run=0");
  assert.equal(await deliverRecap(driver,live,"u"),false);
  assert.equal(mail.mock.callCount(),1);
});
test("unit consistency, split evidence, safe owned link and plain text",()=>{
  const distance=Array.from({length:41},(_,i)=>run.distance*i/40);
  const time=distance.map((_,i)=>i<=20?i*45:900+(i-20)*50);
  const card=runCard(run,[],{distance:{data:distance},time:{data:time}},false);
  const mail=recapEmail(card,"<user>",123,"abc","unsub");
  for(const s of ["3.11 mi","32:22","10:24/mi","121 ft","150 bpm","slower","/activity/123?recap=abc"]) assert.ok(mail.text.includes(s),s);
  assert.doesNotMatch(mail.html,/<user>|magic-link|Efficiency|durability/);
  assert.match(mail.html,/&lt;user&gt;/);
  assert.match(mail.text,/Stop post-run emails/);
});
test("recap presentation is self-contained if the email client drops the document wrapper",()=>{
  const mail=recapEmail(runCard(run,[],null,false),"Runner <sample>",123,"abc","unsubscribe");
  const fragment=mail.html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1];
  assert.ok(fragment);
  assert.match(fragment,/<table[^>]+role="presentation"[^>]+bgcolor="#fbf5ed"/);
  for(const element of fragment.matchAll(/<(?:p|h1|h2|strong|span|a)\b[^>]*>/g)){
    assert.match(element[0],/font-family:Arial,Helvetica,sans-serif;/,element[0]);
    assert.match(element[0],/font-size:/,element[0]);
    assert.match(element[0],/color:/,element[0]);
  }
  for(const background of ["#fbf5ed","#ffffff","#edf8f5","#fff4e9","#bd3b00"]){
    assert.ok(fragment.includes(`bgcolor="${background}"`),background);
    assert.ok(fragment.includes(`background-color:${background}`),background);
  }
  assert.doesNotMatch(fragment,/\bfont:|\bbackground:|display:(?:grid|flex)/);
  assert.match(fragment,/href="https:\/\/aitracker\.run\/activity\/123\?recap=abc"/);
  assert.match(fragment,/href="https:\/\/aitracker\.run\/api\/notifications\/unsubscribe\?token=unsubscribe&amp;recap=abc"/);
  assert.match(fragment,/Runner &lt;sample&gt;/);
});
test("no invented comparisons or missing heart rate",()=>{
  const card=runCard({...run,average_heartrate:null},[],null,true);
  assert.match(card.observation,/benchmark/);
  assert.doesNotMatch(card.tip,/second half|faster/);
  assert.match(JSON.stringify(card.metrics),/37 m/);
  assert.doesNotMatch(JSON.stringify(card.metrics),/bpm/);
  assert.match(runCard(run,[{...run,moving_time:2042,start_date:"2026-11-10"}],null,true).highlight,/fastest logged 5K/);
});
test("recap attribution requires matching owner, id and run; no duplicate conversions or previews",async()=>{
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,is_admin INTEGER);CREATE TABLE activities(id INTEGER PRIMARY KEY);INSERT INTO users VALUES(1,0),(2,0);INSERT INTO activities VALUES(123);CREATE TABLE funnel_events(user_id,event,properties,occurred_at);");
  for(const file of ["0050_apple_conversion","0051_post_run_recaps"])db.exec(readFileSync("apps/d1-migration/migrations/"+file+".sql","utf8"));
  const now=Date.now();
  const insert=db.prepare("INSERT INTO post_run_recaps(id,user_id,activity_id,free,is_test,state,created_at,accepted_at) VALUES(?,1,123,1,?,'accepted',?,?)");
  insert.run("one",0,now,now);insert.run("sample",1,now,now);
  const driver={prepare:(sql:string)=>({bind:(...args:any[])=>({run:()=>db.prepare(sql).run(...args)})})} as any;
  const entry={activity:123,event:"viewed",recap:"one",platform:"ios"};
  const report=()=>db.prepare(reportSql).get(now-10,new Date(now-10).toISOString(),now-10)!;
  await postRunEvent(driver,2,entry);
  await postRunEvent(driver,1,{...entry,activity:999});
  assert.equal(report().views,0);
  await postRunEvent(driver,1,entry);await postRunEvent(driver,1,entry);
  const future=Date.now()+10000;
  db.prepare("INSERT INTO apple_conversion_transactions VALUES('1','a',1,'trial',?,?,0)").run(future,future);
  db.prepare("INSERT INTO funnel_events VALUES(1,'trial_started',json_object('subscriptionId','sub'),?)").run(new Date(future).toISOString());
  db.prepare("INSERT INTO funnel_events VALUES(1,'subscription_payment_confirmed',json_object('subscriptionId','sub'),?)").run(new Date(future+31*86400000).toISOString());
  assert.deepEqual({...report()},{accepted:1,delivered:0,failed:0,clicks:1,ios:1,views:1,advanced:0,unsubscribes:0,trials:1,paid:0});
});
