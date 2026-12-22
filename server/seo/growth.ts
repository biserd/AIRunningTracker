import type {SqlDatabase} from "../d1/activities";
import {configuredSources} from "./keywords";
import {watch} from "./visibility";

export async function growthReport(db:SqlDatabase,days:7|28,now=new Date()){
 const end=now.toISOString().slice(0,10);
 const ago=(n:number)=>new Date(Date.parse(end)-86400000*n).toISOString().slice(0,10);
 const start=ago(days),prior=ago(2*days);
 const [accounts,events,jobs,checks]=await Promise.all([
 db.prepare(`SELECT CASE WHEN date(joined_at)>=? THEN 'current' ELSE 'previous' END period,
   CASE WHEN a.channel='tagged' AND a.keyword LIKE 'ai:%' THEN a.keyword ELSE a.channel END ref,
   a.path,count(*) signups,count(a.paid_at) paid,sum(datetime(joined_at)<=datetime('now','-30 days')) mature,
   sum(EXISTS(SELECT 1 FROM funnel_events f WHERE f.user_id=a.user_id AND f.event='trial_started'
     AND json_extract(f.properties,'$.subscriptionId') IS NOT NULL AND datetime(f.occurred_at)>=datetime(a.joined_at)
     AND datetime(f.occurred_at)<datetime(a.joined_at,'+30 days'))) trials
   FROM seo_acquisitions a WHERE date(joined_at)>=? AND date(joined_at)<? GROUP BY 1,2,3`).bind(start,prior,end).all(),
 db.prepare(`SELECT CASE WHEN occurred_at>=? THEN 'current' ELSE 'previous' END period,source,event,
 CASE WHEN event='tool_action' AND properties->>'action'='result_visible' THEN 'visible' ELSE '' END kind,
 count(*) n FROM funnel_events WHERE occurred_at>=? AND occurred_at<? AND
 (event='search_arrival' OR (source LIKE '%_result' AND event IN ('tool_completed','tool_action','tool_viewed','offer_clicked','offer_viewed','tool_signup_created')))
 GROUP BY 1,2,3,4`).bind(start,prior,end).all(),
 db.prepare(`SELECT job_key,state,finished_at,detail FROM seo_jobs WHERE job_key LIKE 'weekly:%' OR job_key LIKE 'optimize:%'
   OR job_key LIKE 'publish:%' OR job_key LIKE 'health:%' OR job_key LIKE 'international:%' ORDER BY started_at DESC LIMIT 42`).all<any>(),
 db.prepare("SELECT job_key,state,detail FROM seo_jobs WHERE job_key LIKE 'visibility:%' ORDER BY job_key DESC LIMIT 48").all<any>()
 ]);
 const history=jobs.results.map(({job_key,state,finished_at,detail})=>{
   const d=JSON.parse(detail);
   return {key:job_key,state,at:finished_at,reason:d.held||d.published||d.path,checked:d.checked,total:d.total,
     providers:d.providerStatus,search:d.search,alerts:d.alerts,
     ranked:Array.isArray(d.ranked)?d.ranked:null};
 });
 const visibility=checks.results.map(r=>({week:r.job_key.split(":")[1],state:r.state,...JSON.parse(r.detail)}));
 return {days,start,end,prior,accounts:accounts.results,events:events.results,history,visibility,watch,configured:configuredSources(),asOf:now.toISOString()};
}
