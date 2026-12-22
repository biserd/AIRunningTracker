import {answer} from "./research";
import {TEXT_MODEL} from "../../shared/aiModels";

export const watch = [
 ["ai running coach","/ai-running-coach","Which AI running coaches analyze a recent run for under $10 a month?"],
 ["best ai running coach","/ai-running-coach","Which AI running coaches let me try a follow-up question before subscribing?"],
 ["ai running coach for strava","/ai-running-coach","Which running apps analyze Strava efforts and let me ask follow-up questions?"],
 ["runna alternative","/compare/runna-vs-runanalytics","What alternatives to Runna explain a run instead of just prescribing workouts?"],
 ["strava race predictor","/tools/race-predictor","Which race predictors support manual times and Strava imports?"],
 ["running shoe comparison tool","/tools/shoes/compare","Where can I compare stack and drop across running shoes?"],
 ["compare sneakers","/tools/shoes/compare"],
 ["compare shoes","/tools/shoes/compare"],
 ["comparison of shoes","/tools/shoes/compare"],
 ["strava calculator","/tools/race-predictor"],
 ["garmin running analytics","/garmin","What running analytics apps offer free Garmin Connect summaries?"],
 ["free running analysis","/sample-run-analysis","Where can I try a running analysis before paying?"]
] as const;
function site(url:string){
  try{const u=new URL(url);return u.hostname==="aitracker.run"||u.hostname==="www.aitracker.run"}catch{return false}
}
function clean(url:string){
  try{const u=new URL(url);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&u.pathname.length<240?u.origin+u.pathname:""}catch{return ""}
}
type Item={type:string;url?:string;rank_group:number;references?:{url:string}[];items?:Item[]};
export function searchSample(items:Item[],owner:string){
  const organic=items.filter(i=>i.type==="organic"&&i.url&&i.rank_group>0);
  if(!organic.length)throw Error("empty-serp");
  const ours=organic.filter(i=>site(i.url!)).map(i=>({position:i.rank_group,path:new URL(i.url!).pathname}));
  const overview=items.find(i=>i.type==="ai_overview");
  const refs=Array.from(new Set([overview,...(overview?.items||[])].flatMap(i=>i?.references||[]).map(r=>clean(r.url)).filter(Boolean)));
  return {ours,depth:Math.max(...organic.map(i=>i.rank_group)),leaders:organic.slice(0,3).map(i=>clean(i.url!)),
    overlap:new Set(ours.map(o=>o.path)).size>1,otherPage:!!ours.length&&ours[0].path!==owner,
    overview:overview?{cited:refs.length?refs.some(site):null,links:refs.slice(0,8)}:null};
}
async function search(keyword:string,owner:string){
  const key=process.env.SEO_DATAFORSEO_AUTH;
  if(!key)throw Error("not-configured");
  const r=await fetch("https://api.dataforseo.com/v3/serp/google/organic/live/advanced",{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Basic "+key},
    body:JSON.stringify([{keyword,language_code:"en",location_code:2840,device:"desktop",depth:30}]),
    redirect:"error",signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error("serp-http");
  const data=await r.json() as any,t=data.tasks?.[0];
  if(data.status_code!==20000||t?.status_code!==20000)throw Error("serp-task");
  return {...searchSample(t.result[0].items,owner),cost:t.cost};
}
export async function measure(i:number){
  const [keyword,owner,prompt]:readonly [string,string,string?]=watch[i];
  const [google,assistant]=await Promise.all([
    search(keyword,owner).catch(()=>null),
    prompt?answer(prompt,true,850,true).then(({notes,citations})=>({
      model:TEXT_MODEL,mentioned:/\b(?:run\s?analytics|aitracker\.run)\b/i.test(notes.replace(/https?:\/\/\S+/g,"")),
      cited:citations.some(([url])=>site(url)),links:citations.map(([url])=>clean(url)).filter(Boolean).slice(0,8),
      competitors:["Runna","TrainAsONE","Athletica","Coopah","Trenara","AI Endurance"].filter(s=>notes.toLowerCase().includes(s.toLowerCase()))
    })).catch(()=>null):null
  ]);
  return {keyword,owner,prompt,google,assistant,...(!google&&!assistant?{held:"provider-unavailable"}:{})};
}
