import { readFile } from "node:fs/promises";
import type { SqlDatabase } from "../d1/activities";
import type { ShoeStore } from "../shoeCatalogPresentation";
import type { RunningShoe, ShoeComparison } from "../../shared/schema";
import { collections } from "../../shared/shoeCollections";
import { normalizedShoeModelKey as modelKey } from "../../shared/shoeCanonicalization";
import { renderShoeDocument } from "../ssr/shoePages";
import { inspect } from "./audit";
import { priority,searchGroups } from "./conversions";

const key=(a:RunningShoe,b:RunningShoe)=>[modelKey(a),modelKey(b)].sort().join("|");
export function shortlist(shoes:RunningShoe[],existing:ShoeComparison[],scores:Map<string,number>,now=Date.now()){
  const ids=new Map(shoes.map(s=>[s.id,s]));
  const seen=new Set<string>(),slugs=new Set(existing.map(c=>c.slug));
  const used=new Map<number,number>();
  for(const c of existing){
    const a=ids.get(c.shoe1Id),b=ids.get(c.shoe2Id);
    if(!a||!b)continue;
    seen.add(key(a,b));
    for(const m of [a,b])used.set(m.id,(used.get(m.id)||0)+1);
  }
  const pairs=[];
  for(const group of collections(shoes)){
    const list=group.models.filter(m=>ids.get(m.id)?.availability==="available" && now-Date.parse(m.checked)<180*86400000);
    for(const [i,x] of Array.from(list.entries()))for(const y of list.slice(i+1)){
      const a=ids.get(x.id)!,b=ids.get(y.id)!;
      if(x.brand.toLowerCase()===y.brand.toLowerCase()||a.stability!==b.stability||seen.has(key(a,b)))continue;
      if(!a.releaseYear||!b.releaseYear||Math.abs(a.releaseYear-b.releaseYear)>1||Math.abs(x.drop-y.drop)>5)continue;
      if(Math.abs(x.heel-y.heel)<2&&Math.abs(x.weight-y.weight)<0.5&&Math.abs(x.drop-y.drop)<2)continue;
      const slug=x.slug+"-vs-"+y.slug;
      if(slug.length>130||slugs.has(slug)||slugs.has(y.slug+"-vs-"+x.slug))continue;
      const demand=[group.path,"/tools/shoes/"+x.slug,"/tools/shoes/"+y.slug].reduce((sum,path)=>sum+(scores.get(path)??0),0);
      const age=(now-Math.min(Date.parse(x.checked),Date.parse(y.checked)))/86400000;
      const score=100*demand-age/15-(used.get(x.id)||0)-(used.get(y.id)||0);
      pairs.push({a,b,score,slug,group:group.path,title:x.name+" vs "+y.name,
        description:"Compare "+x.name+" and "+y.name+" by weight, heel and forefoot height, drop and intended use. See dated sources and trade-offs."});
    }
  }
  return pairs.sort((a,b)=>b.score-a.score||a.slug.localeCompare(b.slug));
}

export async function expand(db:SqlDatabase,store:ShoeStore,template=awaitTemplate){
  const [shoes,pairs,groups,html]=await Promise.all([store.getShoes({}),store.getShoeComparisons({}),searchGroups(db),template()]);
  const candidates=shortlist(shoes,pairs,priority(groups));
  if(!candidates.length)return {held:"no-qualified-pair"};
  const {a,b,slug,title,description,group}=candidates[0];
  const row={id:-1,slug,shoe1Id:a.id,shoe2Id:b.id,title,comparisonType:"category_rival",
    metaDescription:description,viewCount:0,createdAt:new Date(),verdict:null,verdictReason:null,
    verdictWinner:null,bestFor:null,keyDifferences:null} as ShoeComparison;
  const withPair=[row,...pairs];
  const fixture:ShoeStore={
    getShoes:async()=>shoes, getShoeComparisons:async()=>withPair,
    getShoeById:async id=>shoes.find(s=>s.id===id),
    getShoeBySlug:async s=>shoes.find(x=>x.slug===s),
    getShoeComparisonsByShoeId:async id=>withPair.filter(p=>p.shoe1Id===id||p.shoe2Id===id),
    getShoeComparisonBySlug:async s=>withPair.find(x=>x.slug===s),
  };

  const path="/tools/shoes/compare/"+slug;
  const parents=["/tools/shoes/"+a.slug,"/tools/shoes/"+b.slug,"/tools/shoes/compare",group];
  for(const p of [path,...parents]){
    const page=await renderShoeDocument(p,fixture,html);
    if(page.status!==200||!page.html)return {held:"render-failed",p};
    const audit=inspect(p,page.html);
    if(audit.problems.length)return {held:"page-quality",p,issues:audit.problems};
    if(p!==path&&!audit.links.includes(path))return {held:"missing-link",p};
  }
  const insert=await db.prepare(`INSERT OR IGNORE INTO shoe_comparisons(slug,shoe1_id,shoe2_id,comparison_type,title,meta_description)
    SELECT ?,?,?,'category_rival',?,? WHERE NOT EXISTS(SELECT 1 FROM shoe_comparisons
      WHERE (shoe1_id=? AND shoe2_id=?) OR (shoe1_id=? AND shoe2_id=?))`)
    .bind(slug,a.id,b.id,title,description,a.id,b.id,b.id,a.id).run();
  return insert.meta.changes===1?{path,parents,eligible:candidates.length}:{held:"duplicate-pair"};
}
function awaitTemplate(){return readFile("dist/public/index.html","utf8")}
