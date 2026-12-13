import type { SqlDatabase } from "../d1/activities";
import type { RunnerGuide } from "../../shared/runnerGuides";
import { guidePaths } from "../../shared/runnerGuides";
import type { PublicEdition } from "../../client/src/lib/editorialContext";

export const origin = "https://aitracker.run";
export const sources = guidePaths.slice(0, 3);
export const slugPath = /^\/blog\/field-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const titleTargets: Record<string, [string,string,string]> = {
  "/tools/race-predictor": ["race|predict|finish time","Race Time Predictor: Estimate 5K to Marathon Times","Race Predictor: From a Recent Run to a Finish Time"],
  "/running-pace-calculator": ["pace|speed","Running Pace Calculator: Miles, Kilometers and Time","Running Pace Calculator: Find Pace, Speed or Time"],
  "/tools/marathon-fueling": ["fuel|carb|gel","Marathon Fueling Calculator: Plan Your Race Intake","Marathon Fueling Calculator and Race Day Schedule"],
  "/tools/shoe-finder": ["shoe|sneaker","Running Shoe Finder: Match Shoes to Your Runs","Running Shoe Finder: Compare Shoes by Training Goal"],
  "/tools/rotation-planner": ["shoe|rotation","Running Shoe Rotation Planner for Your Weekly Runs","Shoe Rotation Planner: Match Your Shoes to Each Run"],
  "/tools/aerobic-decoupling-calculator": ["cardiac|drift|decoupling","Aerobic Decoupling Calculator: Check Heart Rate Drift","Heart Rate Drift Calculator for Steady Runs"],
  "/tools/race-split-calculator": ["split|pace","Race Split Calculator: Plan Your Mile or KM Splits","Race Splits Calculator: Even and Negative Pacing"],
  "/marathon-pace-chart": ["marathon|pace","Marathon Pace Chart: Mile and Kilometer Splits","Marathon Pace Chart by Goal Finish Time"],
  "/garmin/setup": ["garmin","Garmin Connect Setup: Sync Runs to RunAnalytics","How to Connect Garmin and Sync Your Runs"],
  "/tools/training-pace-calculator": ["pace|training zone","Training Pace Calculator: Easy to Interval Paces","Running Training Paces From a Recent Race Time"],
  "/garmin/recovery": ["garmin|hrv|sleep","Garmin Recovery Dashboard: Sleep and HRV Trends","Garmin Sleep and HRV: Review Your Recovery Trends"],
  "/training-recap": ["recap|weekly|summary","Running Recap: Review Your Week or Month","Weekly and Monthly Running Recap Cards"],
};

export async function database() {
  return (await import("../d1/runtimeDatabase")).applicationSqlDatabase;
}
export function enabled() {
  return process.env.APP_ENV === "production" && !!process.env.D1_TRANSPORT_SECRET;
}
export type Catalog = { posts: RunnerGuide[]; titles: Record<string,string> };
let cache: {until:number; data:Catalog}|undefined;
export function invalidate(){ cache=undefined; }
export async function readCatalog(db:SqlDatabase):Promise<Catalog>{
  const rows=await db.prepare("SELECT content FROM seo_guides WHERE live=1 AND day<=? ORDER BY day DESC").bind(eastern(new Date()).date).all<{content:string}>();
  const titles=await db.prepare("SELECT path,title FROM seo_titles").all<{path:string;title:string}>();
  return {posts:rows.results.map(r=>JSON.parse(r.content)),titles:Object.fromEntries(titles.results.map(t=>[t.path,t.title]))};
}
export async function catalog():Promise<Catalog>{
  if(!enabled()) return {posts:[],titles:{}};
  if(cache && Date.now()<cache.until) return cache.data;
  try{
    const data=await readCatalog(await database());
    cache={until:Date.now()+60_000,data};
    return data;
  }catch(error){
    if(cache) return cache.data;
    throw error;
  }
}
export function needsEdition(path:string){
  return path==="/blog" || sources.includes(path) || slugPath.test(path) || Object.hasOwn(titleTargets,path);
}
export function editionFor(path:string, {posts,titles}:Catalog):PublicEdition {
  if(Object.hasOwn(titleTargets,path)) return titles[path]?{title:titles[path]}:{};
  const guide=posts.find(p=>path==="/blog/"+p.slug);
  const cards=posts.filter(p=>p!==guide).slice(0,path==="/blog"?posts.length:3)
    .map(({title,slug,description,published})=>({title,slug,description,published}));
  return {...(guide?{guide}:{}),...(cards.length?{links:cards}:{})};
}
const clock=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23",minute:"2-digit"});
export function eastern(now:Date){
  const [date,hm]=clock.format(now).split(" ");
  const [hour,minute]=hm.split(":").map(Number);
  return {date,hour,minute,weekday:new Date(date+"T12:00:00Z").getUTCDay()};
}
