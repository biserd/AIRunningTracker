import type {SqlDatabase} from "../d1/activities";
import {origin} from "./catalog";
import { gzipSync, gunzipSync } from "node:zlib";
import { languages, localizedURL, parsePath, publicPaths } from "../../shared/webLocale";

export const home = "http://127.0.0.1:5000";
export async function getPage(path:string,base=home){
  if(!/^\/[a-z0-9\/-]*([.]xml|[.]txt)?$/i.test(path)||/^\/(api|internal|admin|dashboard|auth|account|settings)\b/.test(path)) throw Error("private-path");
  const r=await fetch(base+path,{headers:{Accept:"text/html,application/xml;q=0.9","User-Agent":"RunAnalytics-SEO-Health/2.0"},redirect:"manual",signal:AbortSignal.timeout(12000)});
  if(r.status!==200){await r.body?.cancel();throw Error("http-"+r.status)}
  const text=await r.text();
  if(/noindex/i.test(r.headers.get("x-robots-tag")??""))throw Error("noindex-header");
  return text;
}
export const mapUrls=(xml:string)=>Array.from(xml.matchAll(/<loc>https:\/\/aitracker\.run(\/[^<]*)?<\/loc>/g),m=>m[1]||"/");
export function inspect(path:string,html:string,checkLanguage=false){
  const problems:string[]=[];
  const titles=Array.from(html.matchAll(/<title\b[^>]*>([^<]*)<\/title>/gi),m=>m[1].trim());
  const descriptions=Array.from(html.matchAll(/<meta[^>]+name="description"[^>]+content="([^"]*)"/gi),m=>m[1].trim());
  const canonicals=Array.from(html.matchAll(/<link\b[^>]*rel="canonical"[^>]*>/gi),m=>m[0].match(/href="([^"]*)"/i)?.[1]);
  if(canonicals.length!==1||canonicals[0]!==origin+path)problems.push("canonical");
  if(titles.length!==1||!titles[0])problems.push("title");
  if(descriptions.length!==1||!descriptions[0])problems.push("description");
  if((html.match(/<h1\b/gi)||[]).length!==1)problems.push("h1");
  if(/name="robots"[^>]*noindex/i.test(html))problems.push("noindex");
  const {plain,language="en"}=parsePath(path);
  if(checkLanguage&&publicPaths.has(plain)){
    if(html.match(/<html\b[^>]*\slang="([^"]+)"/i)?.[1]?.toLowerCase()!==language.toLowerCase()) problems.push("language");
    const alternate=new Map(Array.from(html.matchAll(/<link\b[^>]*hreflang="([^"]+)" href="([^"]+)"/gi),m=>[m[1],m[2]] as const));
    if(languages.some(lang=>alternate.get(lang)!==origin+localizedURL(plain,lang))||alternate.get("x-default")!==origin+plain) problems.push("hreflang");
  }
  const links=new Set<string>();
  for(const [,href] of Array.from(html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi))){
    try{const u=new URL(href,origin+path);if(u.origin===origin&&u.pathname!==path)links.add(u.pathname)}
    catch{problems.push("bad-link")}
  }
  return {path,title:titles[0]||"",description:descriptions[0]||"",links:Array.from(links),problems};
}
type Finding=ReturnType<typeof inspect>;
// Repeated navigation links in thousands of HTML documents exceed the D1 row
// limit uncompressed. Keep earlier JSON rows readable during rollout.
export function packFindings(rows:Finding[]){
  return "gz:"+gzipSync(JSON.stringify(rows),{level:3}).toString("base64");
}
export function unpackFindings(raw:string):Finding[]{
  return JSON.parse(raw.startsWith("gz:")?gunzipSync(Buffer.from(raw.slice(3),"base64")).toString():raw);
}
export function summarize(rows:Finding[],urls:string[]){
  const seen=new Map<string,string>(),linked=new Set<string>(),issues:string[][]=[];
  const externalToMap=new Set<string>();
  const listed=new Set(urls);
  if(listed.size!==urls.length)issues.push(["sitemap","duplicate"]);
  for(const r of rows){
    for(const p of r.problems)issues.push([r.path,p]);
    for(const key of ["title","description"] as const){
      if(!r[key])continue;
      const value=(parsePath(r.path).language??"en")+":"+key+":"+r[key];
      if(seen.has(value))issues.push([r.path,"duplicate "+key,seen.get(value)!]);
      else seen.set(value,r.path);
    }
    for(const path of r.links){
      linked.add(path);
      if(!listed.has(path)&&/^\/(?:blog|tools|compare)\//.test(path))externalToMap.add(path);
    }
  }
  return {total:urls.length,checked:rows.length,issues,orphanCandidates:urls.filter(p=>p!=="/"&&!linked.has(p)),unlistedLinks:Array.from(externalToMap)};
}

// One resumable batch per cron invocation. Use the origin, not a recursive
// fetch of the Worker or an incoming visitor's session. No D1 writes per page.
export async function auditBatch(db:SqlDatabase,day:string,read=getPage,size=100){
  let row=await db.prepare("SELECT * FROM seo_crawls WHERE day=?").bind(day).first<{urls:string;cursor:number;rules:string;findings:string;summary:string|null}>();
  if(row?.summary)return JSON.parse(row.summary);
  if(!row){
    const urls=mapUrls(await read("/sitemap.xml"));
    if(!urls.includes("/")||urls.length<20)throw Error("sitemap-incomplete");
    const blocks=(await read("/robots.txt")).split(/(?=^user-agent:)/gim).filter(g=>/^user-agent:\s*\*\s*$/im.test(g));
    const rules=blocks.flatMap(g=>Array.from(g.matchAll(/^disallow:[ \t]*(\/[^\s#]*)/gim),m=>m[1]));
    row={urls:JSON.stringify(urls),rules:JSON.stringify(rules),findings:"[]",cursor:0,summary:null};
    await db.prepare("INSERT OR IGNORE INTO seo_crawls (day,urls,rules,updated_at) VALUES (?,?,?,?)").bind(day,row.urls,row.rules,new Date().toISOString()).run();
  }
  const paths:string[]=JSON.parse(row.urls),rules:string[]=JSON.parse(row.rules),rows=unpackFindings(row.findings);
  const t=Date.now();
  for(const path of paths.slice(row.cursor,row.cursor+size)){
    const start=Date.now();
    try{
      const f=inspect(path,await read(path),true);
      if(rules.some(r=>path.startsWith(r)))f.problems.push("robots");
      if(Date.now()-start>4500)f.problems.push("slow");
      rows.push(f);
    }catch(e){
      const message=e instanceof Error?e.message:"";
      if(message==="http-429")break;
      rows.push({path,problems:[/^http-\d+$/.test(message)?message:"fetch"],links:[],title:"",description:""});
    }
    if(Date.now()-t>35000)break;
    await new Promise(resolve=>setTimeout(resolve,90));
  }
  const complete=rows.length===paths.length;
  const summary=complete?summarize(rows,paths):null;
  if(summary){
    const prior=await db.prepare("SELECT findings FROM seo_crawls WHERE day<? AND summary IS NOT NULL ORDER BY day DESC LIMIT 1").bind(day).first<{findings:string}>();
    const prev:Finding[]=prior?unpackFindings(prior.findings):[];
    const old=new Map(prev.map(f=>[f.path,f]));
    Object.assign(summary,{metadataChanges:rows.filter(f=>old.has(f.path)&&(old.get(f.path)?.title!==f.title||old.get(f.path)?.description!==f.description)).map(f=>f.path)});
  }
  await db.prepare("UPDATE seo_crawls SET findings=?,cursor=?,updated_at=?,summary=? WHERE day=? AND cursor=?")
    .bind(packFindings(rows),rows.length,new Date().toISOString(),summary?JSON.stringify(summary):null,day,row.cursor).run();
  return summary||{checked:rows.length,total:paths.length};
}
