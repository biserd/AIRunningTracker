import {growthReport} from "./growth";
import {watch,measure} from "./visibility";
import { expand } from "./expansion";
import { reconcile,searchGroups } from "./conversions";
import { timingSafeEqual } from "node:crypto";
import type { Express,RequestHandler } from "express";
import type { SqlDatabase } from "../d1/activities";
import {database,eastern,enabled} from "./catalog";
import {auditBatch} from "./audit";
import {configuredSources,plan,jobDetail,optimize,report,searchToken} from "./keywords";
import {checkMaps,internationalSearch,monday} from "./international";
import {initial,publish,readiness} from "./publish";

type Result=Record<string,unknown>;
function safe(error:unknown){
  const reason=error instanceof Error?error.message:"";
  return /^[a-z][a-z0-9-]{2,55}$/.test(reason)?reason:"check-failed";
}
export async function once(db:SqlDatabase,key:string,task:()=>Promise<Result>){
  const result=await db.prepare("INSERT OR IGNORE INTO seo_jobs(job_key,state,started_at) VALUES(?,'running',?)")
    .bind(key,new Date().toISOString()).run();
  if(result.meta.changes!==1)return false;
  let detail:Result;
  try{detail=await task()}catch(e){detail={held:safe(e)}}
  const status=detail.held?"held":"done";
  await db.prepare("UPDATE seo_jobs SET state=?,detail=?,finished_at=? WHERE job_key=?")
    .bind(status,JSON.stringify(detail),new Date().toISOString(),key).run();
  console.log(JSON.stringify({event:"seo_job",key,status}));
  return true;
}
export function slots(now:Date){
  const {date,hour,minute,weekday}=eastern(now);
  const job=hour===6?({1:"weekly",3:"optimize",5:"report"} as const)[weekday as 1|3|5]:
    hour===9&&(weekday===2||weekday===4)?"publish":undefined;
  return {date,hour,minute,weekday,job:minute<15?job:undefined};
}
let visibilityWeek="";
let finishedDay="",internationalWeek="",busy=false;
export async function tick(db:SqlDatabase,now:Date){
  const {date,hour,weekday,job}=slots(now);
  if(hour<6)return;
  if(job){
    const key=job+":"+date;
    await once(db,key,async()=>{
      if(job==="weekly")return plan(db,date);
      if(job==="report")return report(db,date);
      if(job==="optimize")return optimize(db,date);
      const monday=new Date(Date.parse(date)-(weekday-1)*86400000).toISOString().slice(0,10);
      const weekly=await jobDetail(db,"weekly:"+monday);
      const idx=weekday===2?0:1;
      const brief=weekly?.briefs?.[idx]??initial[idx];
      return publish(db,date,brief);
    });
  }
  const period=monday(date);
  if(!job && internationalWeek!==period){
    await once(db,"international:"+period,async()=>{
      const maps=await checkMaps(date);
      const search=await searchToken().then(token=>internationalSearch(date,token))
        .catch(e=>({status:"unavailable",reason:safe(e)}));
      return {date,maps,search,alerts:maps.problems.length+maps.reports.filter(r=>r.errors.length).length};
    });
    internationalWeek=period;
  }
  if(!job && visibilityWeek!==period){
    // Claim one check per tick. One immutable slot per keyword/week, even on cold starts.
    const prior=await db.prepare("SELECT job_key FROM seo_jobs WHERE job_key LIKE ?").bind("visibility:"+period+":%").all<{job_key:string}>();
    const seen=new Set(prior.results.map(r=>r.job_key));
    const next=watch.findIndex((_,i)=>!seen.has("visibility:"+period+":"+i));
    if(next<0)visibilityWeek=period;
    else await once(db,"visibility:"+period+":"+next,()=>measure(next));
  }
  if(finishedDay===date)return;
  await once(db,"acquisitions:"+date,()=>reconcile(db));
  const week=new Date(Date.parse(date)-((weekday+6)%7)*86400000).toISOString().slice(0,10);
  await once(db,"matchup:"+week,async()=>expand(db,(await import("../storage")).storage));
  if(!job)await once(db,"preflight:cloud-v1",()=>readiness(db,date));
  const status=await auditBatch(db,date);
  if(status.checked===status.total){
    await once(db,"health:"+date,async()=>status);
    finishedDay=date;
  }
}
export function registerSearchJobs(app:Express,admin:RequestHandler){
  app.post("/internal/seo/tick",async(req,res)=>{
    const auth=Buffer.from(req.get("X-SEO-Internal")??"");
    const secret=Buffer.from(process.env.D1_TRANSPORT_SECRET??"");
    if(!enabled()||secret.length<32||auth.length!==secret.length||!timingSafeEqual(auth,secret))return res.sendStatus(404);
    if(busy)return res.status(204).end();
    busy=true;
    try{
      await tick(await database(),new Date());
      res.status(204).end();
    }catch(e){
      console.error(JSON.stringify({event:"seo_tick_failed",reason:safe(e)}));
      res.sendStatus(503);
    }finally{busy=false}
  });
  app.get("/api/admin/seo/growth",admin,async(req,res)=>{
    res.set("Cache-Control","private, no-store");
    if(!enabled())return res.sendStatus(404);
    try{res.json(await growthReport(await database(),req.query.days==="7"?7:28))}catch{res.sendStatus(503)}
  });
  app.get("/api/admin/seo/conversions",admin,async(_req,res)=>{
    res.set("Cache-Control","private, no-store");
    if(!enabled())return res.sendStatus(404);
    try{res.json(await searchGroups(await database()))}catch{res.sendStatus(503)}
  });
  app.get("/api/admin/seo/status",admin,async(_req,res)=>{
    res.set("Cache-Control","private, no-store");
    if(!enabled())return res.sendStatus(404);
    try{
      const db=await database();
      const jobs=await db.prepare("SELECT job_key,state,started_at,finished_at,detail FROM seo_jobs ORDER BY started_at DESC LIMIT 16").all<{detail:string}>();
      const scans=await db.prepare("SELECT day,cursor,json_array_length(urls) AS total,updated_at FROM seo_crawls ORDER BY day DESC LIMIT 7").all();
      const providers=await db.prepare("SELECT job_key,finished_at,json_extract(detail,'$.providerStatus') AS sources FROM seo_jobs WHERE json_extract(detail,'$.providerStatus') IS NOT NULL ORDER BY started_at DESC LIMIT 6").all<{sources:string}>();
      const international=await db.prepare("SELECT job_key,state,finished_at,detail FROM seo_jobs WHERE job_key LIKE 'international:%' ORDER BY started_at DESC LIMIT 2").all<{detail:string}>();
      res.json({timezone:"America/New_York",configured:configuredSources(),international:international.results.map(j=>({...j,detail:JSON.parse(j.detail)})),recentChecks:providers.results.map(p=>({...p,sources:JSON.parse(p.sources)})),scans:scans.results,jobs:jobs.results.map(j=>({...j,detail:JSON.parse(j.detail)}))});
    }catch{res.sendStatus(503)}
  });
}
