import { useEffect, useState } from "react";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { SEO } from "@/components/SEO";
import { RunnerExample, AnalyzeLink, examples, type Example } from "@/components/RunnerExample";
import { signal } from "@/lib/acquisitionEvents";
export default function SampleRunAnalysis(){
  const [selected,set]=useState<Example>("easy");
  useEffect(()=>{
    const sync=()=>set(location.hash==="#long"?"long":"easy");
    sync(); window.addEventListener("hashchange",sync);
    signal("/sample-run-analysis","sample");
    return ()=>window.removeEventListener("hashchange",sync);
  },[]);
  return <><SEO title="Sample Run Analysis | RunAnalytics" description="Explore a free easy or long run analysis. Compare pace against three similar runs and see the reason behind tomorrow’s coaching suggestion." url="https://aitracker.run/sample-run-analysis"/>
    <PublicHeader/><main className="mx-auto max-w-2xl px-5 py-9"><h1 className="text-3xl font-bold tracking-tight">Sample run analysis</h1>
    <p className="my-3 text-slate-600">Fictional runs and history. No account or watch needed.</p>
    <nav aria-label="Sample effort" className="mb-5 flex gap-2">{(Object.keys(examples) as Example[]).map(k=>
      <a key={k} href={"#"+k} onClick={()=>set(k)} aria-current={selected===k?"true":undefined} className={"rounded-full px-5 py-3 font-medium "+(selected===k?"bg-slate-900 text-white":"bg-slate-100 text-slate-900")}>{examples[k].label}</a>)}</nav>
    <RunnerExample key={selected} scenario={selected} full/>
    <div className="mt-6"><AnalyzeLink source="/sample-run-analysis"/></div>
    <p className="mt-4"><a className="font-medium text-teal-800 underline" href="/running-pace-calculator">Calculate my pace without an account</a> · <a href="/pricing" className="underline">Compare access and pricing</a></p>
    </main><Footer/></>;
}
