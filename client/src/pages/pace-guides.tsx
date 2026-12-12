import { useState } from "react";
import { useLocation } from "wouter";
import { SEO } from "@/components/SEO";
import { recipes } from "@shared/seoTools";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { PaceTable,PlanLink } from "@/components/PaceTable";
import { signal } from "@/lib/acquisitionEvents";
import { paceGuides } from "@shared/acquisition";
import { duration,paceInput,rateText,solvePace,paceSummary,type Rate } from "@shared/pace";
import { RIEGEL_EXPONENT,formatDuration } from "@shared/runningCalculators";

const input="block bg-white border border-slate-400 text-slate-950 px-3 rounded-lg mt-1 text-base min-h-11 w-full";
const link="text-teal-800 underline font-medium py-3 inline-block";
const rates:Rate[]=["min/km","min/mi","km/h","mph"];
function Converter(){
  const [unit,setUnit]=useState<Rate>("mph");
  const [value,setValue]=useState("6");
  const [exact,setExact]=useState<number|null>(null);
  let summary:string[];
  try{const pace=exact??paceInput(value,unit);summary=paceSummary(solvePace("pace",1,pace,0))}
  catch{summary=[]}
  return <>
    <div className="flex gap-3 print:hidden">
      <label className="flex-1">Your {unit.startsWith("min")?"pace (m:ss)":"speed (decimal)"}
        <input value={value} className={input} onChange={e=>{setExact(null);setValue(e.target.value);}}/></label>
      <label>Input unit<select className={input} value={unit} onChange={e=>{
        const next=e.target.value as Rate;
        const pace=summary.length?exact??paceInput(value,unit):null;
        setExact(pace);setValue(pace===null?"":rateText(pace,next));
        setUnit(next);
      }}>{rates.map(r=><option key={r}>{r}</option>)}</select></label>
    </div>
    <p role="status" className="my-4 bg-teal-50 p-5 rounded-xl text-lg font-bold">{summary.length?summary.join(" · "):"Use a positive speed or m:ss pace under 60 min/km."}</p>
    <p>At 6 mph, each mile takes 10 minutes. Divide 60 by miles per hour to get minutes per mile. A display of 6.5 minutes means 6:30, not 6:05. Belt calibration and incline can change how hard that feels.</p>
    <div tabIndex={0} role="region" aria-label="Treadmill settings" className="overflow-auto">
    <table className="w-full text-left tabular-nums my-4"><caption className="text-left font-bold py-3">Treadmill quick reference</caption>
      <thead><tr>{rates.map(r=><th className="p-2" scope="col" key={r}>{r}</th>)}</tr></thead>
      <tbody>{[4,5,6,6.5,7,7.5,8,9,10].map(speed=><tr key={speed} className="border-t">
        {rates.map(r=><td key={r} className="p-2">{rateText(paceInput(String(speed),"mph"),r)}</td>)}</tr>)}</tbody>
    </table></div>
  </>;
}

export default function PaceGuides(){
 const [path]=useLocation();
 const item=paceGuides.find(g=>g.path===path.replace(/\/$/,""))!;
 const {km,title,description,times,example}=item;
 const half=km===21.0975;
 const [goal,setGoal]=useState(item.defaultTime);
 const [raw,setRaw]=useState(formatDuration(item.defaultTime));
 const [base,setBase]=useState(0);
 const [error,setError]=useState("");
 function update(n:number){setGoal(n);setRaw(formatDuration(n));setError("");setBase(0);signal(item.path,"result");}
 return <><SEO title={title+" | RunAnalytics"} description={description} url={"https://aitracker.run"+item.path}/>
   <PublicHeader/><main className="pace-sheet mx-auto max-w-4xl px-4 py-8">
     <a href="/running-pace-calculator" className={link}>Running pace calculator</a>
     <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
     <p className="mt-2 mb-6">{description} Free, no account required.</p>
     {!km?<Converter/>:<>
     <form className="flex flex-wrap gap-3 items-end mb-4 print:hidden" onSubmit={e=>{
       e.preventDefault();signal(item.path,"start");
       try{
         const n=duration(raw);
         const target=base?n*Math.pow(km/base,RIEGEL_EXPONENT):n;
         solvePace("pace",km,target,0);
         setGoal(Math.round(target));setError("");signal(item.path,"result");
       }catch(e){setError((e as Error).message);}
     }}>
       {half&&<label>Start from<select className={input} value={base} onChange={e=>{
          const next=Number(e.target.value);setBase(next);setRaw(next===5?"25:00":next?"55:00":formatDuration(goal));setError("");
       }}><option value={0}>Half marathon goal</option><option value={5}>Recent 5K</option><option value={10}>Recent 10K</option></select></label>}
       <label className="grow">{base?"Recent result":"Finish goal"} (m:ss or h:mm:ss)<input className={input} value={raw} onChange={e=>setRaw(e.target.value)}/></label>
       <button className="rounded-lg bg-orange-700 text-white px-5 min-h-11">{base?"Estimate finish":"Highlight goal"}</button>
     </form>
     {error&&<p role="alert" className="text-red-800">{error}</p>}
     <div className="bg-teal-50 rounded-xl p-4"><p role="status" className="text-xl font-semibold">Selected finish: {formatDuration(goal)} · {paceSummary({km,seconds:goal}).slice(0,2).join(" · ")}</p>
       <div className="print:hidden flex gap-x-6 flex-wrap"><PlanLink goal={{km,seconds:goal}}/><button className={link} onClick={()=>{signal(item.path,"print");window.print()}}>Print chart</button></div></div>
     <p className="mt-4">Choose a finish time below. Read across for elapsed times at even effort on a flat course. Scroll sideways on a small screen.</p>
     <PaceTable km={km} highlight={goal} select={update} caption={"Even splits · "+km+" km"} times={Array.from(new Set([...times.map(m=>m*60),goal])).sort((a,b)=>a-b)}/>
     <h2 className="text-xl font-bold mt-5">How to use these checkpoints</h2><p className="mt-2">{example}</p>
     {half&&<p className="mt-3">Recent results use time × (21.0975 ÷ distance in km) raised to 1.06. Treat this as a rough projection from a hard effort, not proof that your endurance, terrain or race conditions will match.</p>}
     </>}
     <nav aria-label="Race planning" className="flex gap-x-6 flex-wrap border-t mt-6 print:hidden">
       {recipes.map(r=><a className="inline-flex min-h-11 items-center font-medium text-teal-800 dark:text-teal-300 underline" key={r.path} href={r.path}>{r.title}</a>)}
       {paceGuides.filter(g=>g!==item).map(g=><a className={link} href={g.path} key={g.path}>{g.title}</a>)}
       <a className={link} href="/tools/race-predictor">Estimate race performance</a>
       <a className={link} href="/tools/training-pace-calculator">Calculate training paces</a>
     </nav>
   </main><Footer/></>;
}
