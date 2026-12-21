import { languages, localizedURL, parsePath, publicPaths, type Language } from "../../shared/webLocale";
import { getPage, inspect, mapUrls } from "./audit";
import { origin } from "./catalog";
import { languageMap, indexPath } from "./sitemaps";

const priority = ["/","/tools/race-predictor","/tools/shoes/compare","/tools/marathon-fueling","/tools/shoe-finder","/running-year-in-review"];
const ago=(day:string,n:number)=>new Date(Date.parse(day)-n*86400000).toISOString().slice(0,10);
export function monday(day:string){
  return ago(day,(new Date(day).getUTCDay()+6)%7);
}

export async function checkMaps(day:string, read=getPage){
  const index=mapUrls(await read(indexPath));
  const main=mapUrls(await read("/sitemap.xml"));
  const expected=new Set(main);
  const checked=new Set<string>();
  const problems:string[]=[];
  if(index.length!==languages.length || languages.some(l=>!index.includes(languageMap(l)))) problems.push("index");
  if(!expected.has("/")||expected.size!==main.length)problems.push("master");
  const rotating=priority[1+Math.floor(Date.parse(monday(day))/604800000)%(priority.length-1)];
  const reports=[];
  for(const lang of languages){
    const errors:string[]=[];
    let paths:string[]=[];
    try{paths=mapUrls(await read(languageMap(lang)))}catch{errors.push("sitemap-unavailable")}
    const listed=new Set(paths);
    if(listed.size!==paths.length)errors.push("duplicate");
    const missing=Array.from(publicPaths).filter(path=>!listed.has(localizedURL(path,lang)));
    if(missing.length)errors.push("missing-translations");
    for(const path of paths){
      if(!expected.has(path)||(parsePath(path).language??"en")!==lang||checked.has(path))errors.push("unexpected:"+path);
      checked.add(path);
    }
    for(const page of ["/",rotating]){
      const path=localizedURL(page,lang);
      try{
        const result=inspect(path,await read(path),true);
        for(const issue of result.problems)errors.push(path+":"+issue);
      }catch{errors.push(path+":unavailable")}
    }
    reports.push({lang,count:paths.length,missing:missing.length,examples:missing.slice(0,3),errors:errors.slice(0,8)});
  }
  if(checked.size!==expected.size||main.some(p=>!checked.has(p)))problems.push("incomplete-union");
  return {total:main.length,rotating,problems,reports};
}

type PerformanceRow={keys:string[];clicks:number;impressions:number;position:number};
export function groupSearch(rows:PerformanceRow[],queries=false){
  const totals=new Map<Language,{clicks:number;impressions:number;weighted:number;terms:Map<string,number>}>();
  for(const row of rows){
    const [url,term]=row.keys;
    if(!url.startsWith(origin+"/")||!(row.impressions>0))continue;
    const {language="en",plain}=parsePath(new URL(url).pathname);
    if(!publicPaths.has(plain))continue;
    const bucket=totals.get(language)??{clicks:0,impressions:0,weighted:0,terms:new Map<string,number>()};
    bucket.clicks+=row.clicks;
    bucket.impressions+=row.impressions;
    bucket.weighted+=row.position*row.impressions;
    if(queries&&term&&/^[\p{L}\p{M}\d .’'?-]{2,80}$/u.test(term)&&!/[\d]{6}/.test(term))
      bucket.terms.set(term,(bucket.terms.get(term)??0)+row.impressions);
    totals.set(language,bucket);
  }
  return Object.fromEntries(languages.map(lang=>{
    const stats=totals.get(lang);
    if(!stats)return [lang,null];
    const {clicks,impressions,weighted,terms}=stats;
    return [lang,queries?Array.from(terms).sort((a,b)=>b[1]-a[1]).slice(0,5):
      {clicks,impressions,ctr:clicks/impressions,position:weighted/impressions}];
  }));
}

// Search Console page totals include anonymized queries; don't sum the keyword
// rows to estimate traffic. Only aggregate public translatable paths.
export async function internationalSearch(day:string,token:string|null,request=fetch){
  if(!token)return {status:"not-configured"};
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"};
  const api="https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aaitracker.run/";
  async function query(offset:number,terms=false){
    const startDate=ago(day,offset+6),endDate=ago(day,offset);
    const res=await request(api+"searchAnalytics/query",{method:"POST",headers,redirect:"error",signal:AbortSignal.timeout(15000),
      body:JSON.stringify({startDate,endDate,dimensions:terms?["page","query"]:["page"],rowLimit:25000})});
    if(!res.ok)throw Error("search-http-"+res.status);
    const data=await res.json();
    const rows:PerformanceRow[]=data.rows??[];
    return {startDate,endDate,mayBeTruncated:rows.length>=25000,byLanguage:groupSearch(rows,terms)};
  }
  const [week,priorWeek,topQueriesByImpressions]=await Promise.all([query(3),query(10),query(3,true)]);
  // Google inspection is read-only. Report a sample, never extrapolate index
  // counts from performance or treat missing inspection results as exclusions.
  const sample=[];
  const path=priority[Math.floor(Date.parse(monday(day))/604800000)%priority.length];
  for(let i=0;i<languages.length;i+=3){
    sample.push(...await Promise.all(languages.slice(i,i+3).map(async lang=>{
      const url=origin+localizedURL(path,lang);
      try{
        const r=await request("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",{
          method:"POST",headers,redirect:"error",signal:AbortSignal.timeout(8000),
          body:JSON.stringify({siteUrl:"sc-domain:aitracker.run",inspectionUrl:url,languageCode:"en-US"})});
        if(!r.ok)throw Error();
        const {verdict,coverageState,lastCrawlTime,googleCanonical}=(await r.json()).inspectionResult.indexStatusResult;
        return {lang,url,verdict,coverageState,lastCrawlTime,googleCanonical};
      }catch{return {lang,url,verdict:"unavailable"}}
    })));
  }
  return {status:"ok",week,priorWeek,topQueriesByImpressions,sample};
}
