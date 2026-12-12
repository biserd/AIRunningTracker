import { safeJson } from "@shared/shoeEditorial";
import { useState } from "react";
import { useLocation } from "wouter";
import { recipes, calculate } from "@shared/seoTools";
import { SEO } from "@/components/SEO";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { signal } from "@/lib/acquisitionEvents";

export default function RaceLab(){
  const [path]=useLocation();
  const r=recipes.find(x=>x.path===path.replace(/\/$/,""))!;
  const [fields,setFields]=useState<string[]>(()=>[...r.defaults]);
  const [result,setResult]=useState<ReturnType<typeof calculate>|null>(()=>calculate(r,r.defaults));
  const [edited,setEdited]=useState(false);
  const [error,setError]=useState("");
  const url="https://aitracker.run"+r.path;
  return <><SEO title={r.title+" | RunAnalytics"} url={url} description={r.description}/>
    <PublicHeader/><main className="mx-auto max-w-4xl px-4 py-8 space-y-6">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson({"@context":"https://schema.org","@type":"WebApplication",name:r.title,url,applicationCategory:"SportsApplication",operatingSystem:"Web",isAccessibleForFree:true,description:r.description}) }}/>
    <a href="/tools" className="underline">All running tools</a>
    <h1 className="text-3xl font-bold tracking-tight">{r.title}</h1>
    <p className="text-lg">{r.intro} Edit this example to plan your race.</p>
    <div className="grid gap-5 md:grid-cols-2 items-start">
      <form className="grid gap-4" onSubmit={e=>{
        e.preventDefault();
        try{setResult(calculate(r,fields));setError("");setEdited(true);signal(r.path,"result");}
        catch(err){setResult(null);setError((err as Error).message);}
      }}>
        {r.fields.map((name,i)=><label key={name} className="font-medium">{name}
          <input className="block w-full min-h-11 mt-1 rounded-lg border border-slate-400 bg-background px-3" required maxLength={14}
            inputMode={i===1?"text":i===0&&r.kind==="stops"?"decimal":"numeric"} value={fields[i]}
            onChange={e=>{setFields(fields.map((v,j)=>j===i?e.target.value:v));setResult(null);setError("");signal(r.path,"start");}}/>
        </label>)}
        <Button className="min-h-12 bg-orange-700 hover:bg-orange-800 text-white" type="submit">{r.kind==="laps"?"Calculate my lap splits":"Calculate my moving pace"}</Button>
        {error&&<p role="alert" className="font-medium text-red-700 dark:text-red-300">{error}</p>}
      </form>
      <section className="rounded-xl border bg-card p-5 space-y-4">
        <div role="status">{result?<><h2 className="font-medium">{edited?"Your result":"Example"} · {result.caption}</h2>
          <p className="text-2xl font-bold text-teal-800 dark:text-teal-300">{result.headline}</p></>:"Calculate to update your plan."}</div>
        {result&&<><div tabIndex={0} role="region" aria-label="Pace details" className="max-h-72 overflow-auto">
          <table className="w-full text-sm tabular-nums"><thead className="sticky top-0 bg-card"><tr>{result.labels.map(x=><th key={x} scope="col" className="text-left py-2">{x}</th>)}</tr></thead>
          <tbody>{result.rows.map(row=><tr key={row[0]} className="border-t">{row.map((v,i)=><td key={i} className="py-2 pr-2">{v}</td>)}</tr>)}</tbody></table>
        </div>{edited&&<a className="inline-block py-3 font-semibold underline" href="/sample-run-analysis" onClick={()=>signal(r.path,"next")}>See a sample run analysis</a>}</>}
      </section>
    </div>
    <h2 className="text-xl font-bold">Worked example</h2><p>{r.example}</p>
    <h2 className="text-xl font-bold">How the math works</h2><p>{r.method}</p>
    <nav aria-label="Related tools" className="flex flex-wrap gap-x-6 underline">
      <a className="py-3" href="/tools/race-split-calculator">Plan mile or kilometer splits</a>
      <a className="py-3" href="/running-pace-calculator">Convert running pace</a>
      {recipes.filter(x=>x!==r).map(x=><a className="py-3" href={x.path} key={x.path}>{x.title}</a>)}
    </nav>
    </main><Footer/></>;
}
