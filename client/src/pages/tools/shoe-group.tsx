import { safeJson } from "@shared/shoeEditorial";
import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Collection } from "@shared/shoeCollections";
import { SEO } from "@/components/SEO";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";

type Data=Collection & {matches:{slug:string;label:string}[]};
const sorts={weight:"Lightest first",drop:"Lowest drop first",heel:"Lowest heel first",forefoot:"Lowest forefoot first"};

export default function ShoeGroup(){
  const [location]=useLocation();
  const path=location.replace(/\/$/,"");
  const {data}=useQuery<Data>({queryKey:["shoe-collections",path],enabled:false,staleTime:Infinity});
  const [sort,setSort]=useState<keyof typeof sorts>("weight");
  if(!data)return <a href="/tools/shoes/compare">Browse running shoe comparisons</a>;
  const models=data.models.slice().sort((a,b)=>a[sort]-b[sort]);
  const range=(key:keyof typeof sorts)=>{
    const n=models.map(s=>s[key]);
    return Math.min(...n)+" to "+Math.max(...n);
  };
  const title=data.label+": Compare Stack, Drop and Weight";
  const url="https://aitracker.run"+path;
  return <><SEO title={title} url={url} description={"Compare "+models.length+" "+data.label.toLowerCase()+" side by side. Sort by weight, heel, forefoot or drop and check each model’s source and verification date."}/>
    <PublicHeader/><main className="mx-auto max-w-5xl px-4 py-8 space-y-5">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson({"@context":"https://schema.org","@type":"ItemList",name:title,url,itemListElement:data.models.map((m,i)=>({"@type":"ListItem",position:i+1,url:"https://aitracker.run/tools/shoes/"+m.slug}))}) }}/>
      <a href="/tools/shoes/compare" className="underline py-3">All running shoe comparisons</a>
      <h1 className="text-3xl font-bold">{data.label}: compare {models.length} models</h1>
      <p className="max-w-3xl text-lg">{data.advice}</p>
      <p>Weights span {range("weight")} oz and drops span {range("drop")} mm. Sample sizes can vary. Small weight differences may reflect sizing.</p>
      <label className="block">Sort shoes by <select className="min-h-11 px-3 border rounded-md bg-background" value={sort} onChange={e=>setSort(e.target.value as keyof typeof sorts)}>
        {Object.entries(sorts).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select></label>
      <ol className="divide-y">
        {models.map(m=><li key={m.slug} className="grid gap-2 sm:grid-cols-2 items-center py-4">
          <div><a className="font-semibold text-lg underline block py-2" href={"/tools/shoes/"+m.slug}>{m.name}</a>
            <a className="text-sm underline inline-block py-3" href={m.source} target="_blank" rel="noopener noreferrer nofollow">Running Warehouse · checked {m.checked}</a></div>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            {(["weight","drop","heel","forefoot"] as const).map(key=><div key={key} className={key===sort?"font-bold text-teal-800 dark:text-teal-300":""}>
              <dt className="capitalize text-sm">{key}</dt><dd>{m[key]} {key==="weight"?"oz":"mm"}</dd>
            </div>)}
          </dl></li>)}
      </ol>
      <p>Only models with dated source links, weight and both stack heights are included. Values are published specifications, not our wear tests or an inventory check.</p>
      {data.matches.length>0&&<><h2 className="text-xl font-semibold">Head to head</h2>
        {data.matches.map(x=><a className="block underline py-3" key={x.slug} href={"/tools/shoes/compare/"+x.slug}>{x.label}</a>)}</>}
      <a className="inline-block underline py-3" href="/tools/shoe-finder">Narrow your shortlist with the shoe finder</a>
    </main><Footer/></>;
}
