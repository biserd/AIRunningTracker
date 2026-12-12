import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import React from "react";
import {publicAcquisitionPaths} from "../shared/acquisition";
import {runnersGuides, type RunnerGuide} from "../shared/runnerGuides";
import {published} from "../shared/publishedGuides";
import {getAllBlogPosts} from "../server/ssr/blogContent";
import {renderPublicDocument} from "../server/ssr/reactToolRenderer";

Object.assign(globalThis,{React});
const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/New_York"}).format(new Date());
const day=(s:string)=>new Date(s+"T12:00:00Z").getUTCDay();
const slot=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&[2,4].includes(day(s))&&new Date(s+"T12:00:00Z").toISOString().startsWith(s);
const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const unique=(rows:string[])=>assert.equal(rows.length,new Set(rows).size,"Duplicate slug, date or title");
const template=process.env.ACQUISITION_TEMPLATE ? readFileSync(process.env.ACQUISITION_TEMPLATE,"utf8") :
 '<html><head></head><body><div id="root"></div></body></html>';
const blog=getAllBlogPosts();
unique([...blog,...runnersGuides].map(g=>g.slug));
unique([...blog,...runnersGuides].map(g=>normalize(g.title)));
unique(published.map(g=>g.published));
unique(publicAcquisitionPaths.slice());

function check(g: RunnerGuide){
  assert.ok(slot(g.published)&&g.published<=today,"Not a released Tuesday or Thursday");
  assert.ok(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(g.slug));
  assert.ok(g.title.length>=18&&g.title.length<=65);
  assert.ok(g.description.length>=70&&g.description.length<=165);
  assert.ok(g.sections.length>=3&&g.sections.every(([h,b])=>h.length>4&&b.length>=80));
  unique(g.sections.map(([header])=>normalize(header)));
  assert.ok(!/TODO|TBD|lorem ipsum|<[^>]+>|guaranteed|fake review/i.test(JSON.stringify(g)));
  assert.ok(/^\/(tools\/|[a-z0-9-]+$)/.test(g.tool[0])&&!/[?#.:]/.test(g.tool[0])&&g.tool[1].length>=8);
  assert.ok(g.sources?.length && g.sources.every(([url,title])=>/^https:\/\/[a-z0-9.-]+\//i.test(url)&&title.length>5));
  const terms=(a:RunnerGuide)=>new Set(normalize(a.sections.flat().join(" ")).split(" ").filter(t=>t.length>3));
  const a=terms(g);
  for(const peer of runnersGuides.filter(t=>t.slug!==g.slug)){
    const b=terms(peer);
    const ratio=[...a].filter(w=>b.has(w)).length/Math.max(1,Math.min(a.size,b.size));
    assert.ok(ratio<.8,"Too similar to "+peer.slug);
  }
}
published.forEach(check);
// Exercise acceptance, missing sources and a cloned article, without registering a test URL.
const example: RunnerGuide = {
  ...runnersGuides.find(g=>g.slug==="how-to-analyze-a-strava-run")!,
  published:"2026-12-08",sources:[["https://aitracker.run/tools","Free running tools"]]
};
check(example);
assert.throws(()=>check({...example,sources:[]}));
assert.throws(()=>check({...example,slug:"duplicate-example"}),/Too similar/);
assert.throws(()=>check({...runnersGuides[0],published:"2099-01-01"}));
assert.throws(()=>check({...runnersGuides[0],published:"2026-12-09"}));
const [mode,slug]=process.argv.slice(2);
assert.ok(["audit","publish","queue"].includes(mode),"Specify audit, queue or publish <slug>");
if(mode==="publish"){
  const g=published.find(x=>x.slug===slug);
  assert.ok(g&&g.published===today,"No matching release for today's Eastern slot");
  assert.ok(process.env.ACQUISITION_TEMPLATE,"Supply the tested Vite index.html");
  const record=JSON.parse(readFileSync("seo/reviews/"+slug+".json","utf8"));
  assert.ok(record.date===today && record.keyword?.length>4 && record.distinctValue?.length>60);
  assert.ok(new Set(record.serp).size>=5&&record.serp.every((s:string)=>s.startsWith("https://")));
  for(const item of ["factCheck","workedExample","accessible","mobile","originality","links","privacy"])assert.equal(record.checks[item],true,item);
  unique(record.linkedFrom);
  assert.ok(record.linkedFrom.length>=3);
  const path="/blog/"+slug;
  for(const p of record.linkedFrom){
    assert.ok(p.startsWith("/")&&p!==path);
    const html=await renderPublicDocument(p,template);
    const main=html?.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
    assert.ok(main?.includes('href="'+path+'"'),"No contextual link from "+p);
  }
  assert.ok(await renderPublicDocument(g.tool[0],template),"Verify the free tool route");
  console.log("Editorial evidence accepted for",today,path);
}
if(mode==="queue"){
  const candidates=new Map();
  for(const row of readFileSync("seo/keyword-map.csv","utf8").trim().split(/\r?\n/).slice(1)){
    const [query,,volume,,url,status,position,observed]=row.split(",");
    const age=(Date.parse(today)-Date.parse(observed))/86400000;
    if(status!=="observed"||!(age>=0&&age<=28)||!(Number(position)>=8&&Number(position)<=20))continue;
    const score=Number(volume)/(Number(position)-6);
    if(!candidates.has(url)||candidates.get(url).score<score)candidates.set(url,{url,query,score,position,observed});
  }
  console.table([...candidates.values()].sort((a,b)=>b.score-a.score));
  console.log("Triage only. Confirm current result, relevance, impressions and recent changes before editing.");
}
for(const g of runnersGuides){
  const path="/blog/"+g.slug;
  assert.ok(publicAcquisitionPaths.includes(path));
  const html=await renderPublicDocument(path,template);
  assert.ok(html&&html.includes('href="https://aitracker.run'+path+'"')&&html.includes(g.published));
  assert.equal(html.match(/<h1\b/g)?.length,1);
  assert.ok(html.includes('href="'+g.tool[0]+'"'));
}
console.log("Passed:",runnersGuides.length,"guides;",published.length,"scheduled publications in history");
