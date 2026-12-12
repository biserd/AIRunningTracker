import { priority, searchGroups } from "./conversions";
import { readFile } from "node:fs/promises";
import type { SqlDatabase } from "../d1/activities";
import { origin,titleTargets,editionFor,invalidate } from "./catalog";
import { renderPublicDocument } from "../ssr/reactToolRenderer";
import { getPage, inspect } from "./audit";
import { research,jsonAnswer } from "./research";
import { initial, tools,validBrief,type Brief } from "./publish";
import { getAllBlogPosts } from "../ssr/blogContent";
import { runnersGuides } from "../../shared/runnerGuides";

const ago=(day:string,n:number)=>new Date(Date.parse(day)-n*86400000).toISOString().slice(0,10);
async function remote(url:string,headers:Record<string,string>,body:string){
  const r=await fetch(url,{method:"POST",headers,body,redirect:"error",signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error("source-http-"+r.status);
  return r.json();
}
type Row={path:string;query:string;position:number;impressions:number;clicks:number};
async function consoleData(day:string){
  const {SEO_GOOGLE_CLIENT_ID:client_id,SEO_GOOGLE_CLIENT_SECRET:client_secret,SEO_GOOGLE_REFRESH_TOKEN:refresh_token}=process.env;
  if(!client_id||!client_secret||!refresh_token)return null;
  const token=await remote("https://oauth2.googleapis.com/token",{"Content-Type":"application/x-www-form-urlencoded"},
    new URLSearchParams({client_id,client_secret,refresh_token,grant_type:"refresh_token"}).toString());
  if(!token.access_token)throw Error("no-access-token");
  async function period(offset:number,span=28){
    const r=await remote("https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aaitracker.run/searchAnalytics/query",
      {Authorization:"Bearer "+token.access_token,"Content-Type":"application/json"},
      JSON.stringify({startDate:ago(day,offset+span-1),endDate:ago(day,offset),dimensions:["page","query"],rowLimit:2000,
        dimensionFilterGroups:[{filters:[{dimension:"country",operator:"equals",expression:"usa"}]}]}));
    const rows:Row[]=[];
    for(const item of r.rows??[]){
      const [url,query]=item.keys;
      if(!url.startsWith(origin+"/")||!/^[-a-z0-9 .?]{3,80}$/i.test(query)||/\d{6}/.test(query))continue;
      const path=new URL(url).pathname;
      if(!/^\/(tools\/|blog\/|compare\/|garmin|running-|marathon-|training-recap|ai-running)/.test(path))continue;
      rows.push({path,query,position:item.position,impressions:item.impressions,clicks:item.clicks});
    }
    return rows;
  }
  const totals=(rs:Row[])=>rs.reduce((a,v)=>({clicks:a.clicks+v.clicks,impressions:a.impressions+v.impressions}),{clicks:0,impressions:0});
  const recent=await period(3);
  return {recent:totals(recent),prior:totals(await period(31)),week:totals(await period(3,7)),priorWeek:totals(await period(10,7)),rows:recent};
}
async function ranked(){
  const key=process.env.SEO_DATAFORSEO_AUTH;
  if(!key)return null;
  const r=await remote("https://api.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live",
    {Authorization:"Basic "+key,"Content-Type":"application/json"},JSON.stringify([{target:"aitracker.run",location_code:2840,language_code:"en",limit:75,
    filters:[["ranked_serp_element.serp_item.rank_group","<=",50],"and",["ranked_serp_element.serp_item.type","=","organic"]],order_by:["ranked_serp_element.serp_item.rank_group,asc"]}]));
  const items=r.tasks?.[0]?.result?.[0]?.items;
  if(!Array.isArray(items))throw Error("missing-ranked-data");
  return items.map(i=>({query:i.keyword_data.keyword,url:i.ranked_serp_element.serp_item.url,position:i.ranked_serp_element.serp_item.rank_group,
    observed:i.ranked_serp_element.last_updated_time,volume:i.keyword_data.keyword_info?.search_volume}));
}
export function triage(rows:Row[]){
  return rows.filter(r=>Object.hasOwn(titleTargets,r.path)&&r.position>=8&&r.position<=20&&r.impressions>=20&&
    new RegExp(titleTargets[r.path][0],"i").test(r.query))
    .sort((a,b)=>b.impressions/(b.position-6)-a.impressions/(a.position-6));
}
const unknown={status:"unavailable"};
export async function metrics(day:string,withRanked:boolean){
  const gsc=await consoleData(day).catch(()=>null);
  const observations=withRanked?await ranked().catch(()=>null):null;
  return {search:gsc?{recent:gsc.recent,prior:gsc.prior,week:gsc.week,priorWeek:gsc.priorWeek}:unknown,queue:triage(gsc?.rows??[]).slice(0,15),
    primary:withRanked?Array.from(new Map((gsc?.rows??[]).sort((a,b)=>a.impressions-b.impressions).map(r=>[r.path,r])).values()):[],
    ranked:observations??unknown};
}

export async function plan(db:SqlDatabase,day:string){
  const evidence=await metrics(day,true);
  const previous=await db.prepare("SELECT keyword FROM seo_guides ORDER BY day DESC").all<{keyword:string}>();
  const used=previous.results.map(({keyword})=>keyword);
  let briefs=initial.filter(b=>!used.includes(b.keyword));
  if(briefs.length!==2){
    const subjects=[...used,...getAllBlogPosts().map(x=>x.title),...runnersGuides.map(x=>x.title)];
    const seeds=await readFile("dist/seo/keyword-map.csv","utf8");
    const proposed=await jsonAnswer('Choose two distinct unmet English running calculator questions: Tuesday a practical runner guide; Thursday a tool walkthrough. Each needs a useful quantitative example, no medical, nutrition, shoe or product claims. Do not repeat any existing topic. Return JSON {briefs:[{keyword,angle,tool}]} with keywords 6-70 chars, angles 30-240 chars, tool exactly one provided path. '+JSON.stringify({subjects,tools,seeds,queue:evidence.queue.map(x=>x.path)}));
    briefs=proposed.briefs;
  }
  if(!Array.isArray(briefs)||briefs.length!==2||!briefs.every(b=>validBrief(b)&&!used.includes(b.keyword))||briefs[0].keyword===briefs[1].keyword)throw Error("no-qualified-briefs");
  const competitors:Record<string,unknown>={};
  for(const host of ["www.runna.com","www.strava.com","www.trainingpeaks.com"]){
    try{
      const res=await fetch("https://"+host+"/sitemap.xml",{signal:AbortSignal.timeout(8000),redirect:"error"});
      if(!res.ok||Number(res.headers.get("content-length"))>2000000)throw Error();
      const xml=await res.text();
      const urls=Array.from(xml.matchAll(/<loc>(https:\/\/[^<]{1,240})<\/loc>/g),m=>m[1]).filter(s=>/run|pace|training|calculator/i.test(s)).slice(0,250);
      const last=await jobDetail(db,"weekly:"+ago(day,7));
      const old=last?.competitors?.[host]?.urls;
      competitors[host]=urls.length?{urls,added:old?urls.filter(s=>!old.includes(s)):null}:unknown;
    }catch{competitors[host]=unknown}
  }
  const map=day.endsWith("-01")||Number(day.slice(-2))<=7 ? await readFile("dist/seo/keyword-map.csv","utf8"):null;
  // Do not infer a position or impression count from a seed or a search answer.
  const monthly=map?map.trim().split(/\r?\n/).slice(1).map(line=>{
    const [query,,,,path]=line.split(",");
    const observation=evidence.primary.find(r=>r.path===path);
    return {path,seed:query,primary:observation?.query??null,observed:observation?.position??null};
  }):null;
  return {briefs,competitors,...evidence,monthly,answerVisibility:"not measured",indexing:"not verified"};
}
export async function jobDetail(db:SqlDatabase,key:string){
  const job=await db.prepare("SELECT detail FROM seo_jobs WHERE job_key=? AND state='done'").bind(key).first<{detail:string}>();
  return job?JSON.parse(job.detail):null;
}
export async function optimize(db:SqlDatabase,day:string){
  const evidence=await metrics(day,false);
  const scores=priority(await searchGroups(db).catch(()=>[]));
  evidence.queue.sort((a,b)=>(scores.get(b.path)??0)-(scores.get(a.path)??0));
  for(const target of evidence.queue){
    const {path,query}=target;
    const prior=await db.prepare("SELECT * FROM seo_titles WHERE path=?").bind(path).first<{title:string;changed:string}>();
    if(prior&&prior.changed>ago(day,28))continue;
    const actual=inspect(path,await getPage(path));
    const title=titleTargets[path][1];
    if(actual.problems.length||actual.title===title)continue;
    const comparison=await research(query);
    const review=await jsonAnswer('Choose whether the proposed title clearly fits the page, answers the query better than the current title, is fully supported by its description, matches the observed search intent and avoids unsupported promises. Return JSON {approved:boolean,reason:string}; reject uncertainty. '+JSON.stringify({query,title,current:actual.title,description:actual.description,comparison}));
    if(review.approved!==true||typeof review.reason!=="string")return {held:"title-not-better",target};
    const version=await renderPublicDocument(path,await readFile("dist/public/index.html","utf8"),editionFor(path,{posts:[],titles:{[path]:title}}));
    if(!version||inspect(path,version).title!==title||inspect(path,version).problems.length)throw Error("title-preview-failed");
    const result=await db.prepare("INSERT OR IGNORE INTO seo_titles(path,title,changed,evidence,prior) VALUES(?,?,?,?,?)")
      .bind(path,title,day,JSON.stringify({target,review,comparison}),actual.title).run();
    if(result.meta.changes!==1)continue;
    invalidate();
    try{if(inspect(path,await getPage(path)).title!==title)throw Error("title-not-live")}
    catch(e){await db.prepare("UPDATE seo_titles SET title=prior WHERE path=? AND changed=?").bind(path,day).run();invalidate();throw e}
    return {path,previous:actual.title,title,target};
  }
  return {held:evidence.queue.length?"no-qualified-change":"no-qualified-observations",search:evidence.search};
}
export async function report(db:SqlDatabase,day:string){
  async function counts(n:number){
    const since=ago(day,n)+"T00:00:00.000Z";
    const until=day+"T00:00:00.000Z";
    return db.prepare(`SELECT
      (SELECT COUNT(*) FROM users WHERE COALESCE(is_admin,0)=0 AND created_at>=? AND created_at<?) signups,
      COUNT(DISTINCT CASE WHEN event='trial_started' THEN json_extract(properties,'$.subscriptionId') END) stripe_trials,
      SUM(CASE WHEN event='tool_completed' THEN 1 ELSE 0 END) tool_results
      FROM funnel_events WHERE occurred_at>=? AND occurred_at<? AND event IN ('trial_started','tool_completed')`)
      .bind(since,until,since,until).first();
  }
  return {period:"Complete UTC days, sitewide, not attributed to organic",seven:await counts(7),twentyEight:await counts(28),
    search:(await metrics(day,false)).search,release:await jobDetail(db,"optimize:"+ago(day,2)),
    publications:[await jobDetail(db,"publish:"+ago(day,3)),await jobDetail(db,"publish:"+ago(day,1))]};
}
