import {useResultReturn} from "@/components/ToolResultActions";
import { paceGuides } from "@shared/acquisition";
import { useEffect,useState,useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SEO } from "@/components/SEO";
import { recipes } from "@shared/seoTools";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { PaceTable,PlanLink } from "@/components/PaceTable";
import { AnalyzeLink } from "@/components/RunnerExample";
import { signal } from "@/lib/acquisitionEvents";
import { readPace,savePace } from "@/lib/paceSession";
import { decimal,duration,mile,paceInput,paceSummary,races,rateText,solvePace,splits,type Solve,type Rate,type Performance } from "@shared/pace";
import { formatDuration,type DistanceUnit } from "@shared/runningCalculators";

const path="/running-pace-calculator";
const input="mt-1 block w-full min-h-11 rounded-lg border border-slate-400 bg-white px-3 text-base font-normal text-slate-950";
const link="inline-flex items-center min-h-11 text-teal-800 font-semibold underline";
const modes={pace:"Pace",time:"Finish time",distance:"Distance"};
export default function PaceCalculator(){
  const [ready,setReady]=useState(false);
  const [mode,setMode]=useState<Solve>("pace");
  const [unit,setUnit]=useState<DistanceUnit>("km");
  const [rate,setRate]=useState<Rate>("min/km");
  const [preset,setPreset]=useState("Marathon");
  const [distance,setDistance]=useState("42.195");
  const [time,setTime]=useState("4:00:00");
  const [speed,setSpeed]=useState("5:30");
  const [goal,setGoal]=useState<Performance|null>(null);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const exactKm=useRef<number|null>(42.195);
  const exactRate=useRef<number|null>(null);
  const result=useRef<HTMLDivElement>(null);
  const start=()=>signal(path,"start");
  function clear(){setError("");setNotice("");setGoal(null);savePace(null);}
  function showDistance(km:number,u:DistanceUnit){
    exactKm.current=km;
    setDistance(String(Number((u==="km"?km:km/mile).toFixed(8))));
  }
  useEffect(()=>{
    setReady(true);
    const saved=readPace();
    if(!saved)return;
    setGoal(saved);showDistance(saved.km,"km");setTime(formatDuration(saved.seconds));
    setPreset(Object.keys(races).find(key=>races[key as keyof typeof races]===saved.km)||"Custom");
    setNotice("Restored from this tab. Reset to clear.");
  },[]);
  function calculate(){
    start(); setError("");setNotice("");
    try{
      const km=mode==="distance"?0:exactKm.current??decimal(distance)*(unit==="km"?1:mile);
      const seconds=mode==="time"?0:duration(time);
      const pace=mode==="pace"?0:exactRate.current??paceInput(speed,rate);
      const answer=solvePace(mode,km,seconds,pace);
      setGoal(answer);savePace(answer);signal(path,"result");
      requestAnimationFrame(()=>result.current?.focus());
    }catch(e){setGoal(null);setError(e instanceof Error?e.message:"Check your numbers.");}
  }
  const values=goal?paceSummary(goal):[];
  const distanceLabel=goal?Number((unit==="km"?goal.km:goal.km/mile).toFixed(4))+(unit==="km"?" km":" mi"):"";
  const summary=goal?[distanceLabel,formatDuration(goal.seconds),...values].join(" · "):"";
  useResultReturn("pace_result","My pace calculation",summary);
  const rows=goal?splits(goal,unit).rows:[];
  const stride=Math.max(1,Math.ceil(rows.length/6));
  return <><SEO title="Running Pace Calculator | Mile, Kilometer & Finish Time" description="Find your pace per mile and kilometer, treadmill speed, finish time or distance. Includes even splits and printable marathon pace examples. No login." url={"https://aitracker.run"+path}/>
  <PublicHeader/>
  <main className="pace-sheet mx-auto max-w-5xl px-4 py-7 sm:px-7">
    <a className={link} href="/tools">Free running tools</a>
    <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Running Pace Calculator</h1>
    <p className="mt-2 text-slate-600">Free, no account needed. Choose what to calculate.</p>
    <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
      <form aria-busy={!ready} onChange={start} onSubmit={e=>{e.preventDefault();calculate();}} className="space-y-4 rounded-2xl border bg-white p-4 sm:p-6 print:hidden">
        <fieldset><legend className="mb-2 font-semibold">Find my</legend><div className="flex flex-wrap gap-1">{(Object.keys(modes) as Solve[]).map(m=>
          <button type="button" key={m} aria-pressed={mode===m} onClick={()=>{start();clear();setMode(m);}} className={"min-h-11 flex-1 rounded-lg px-2 text-sm font-semibold "+(mode===m?"bg-slate-900 text-white":"bg-slate-100")}>{modes[m]}</button>)}</div></fieldset>
        {mode!=="distance"&&<label className="block font-medium">Race
          <select className={input} value={preset} onChange={e=>{clear();setPreset(e.target.value);
            const d=races[e.target.value as keyof typeof races];if(d)showDistance(d,unit);
            else {exactKm.current=null;setDistance("");}
          }}>{[...Object.keys(races),"Custom"].map(k=><option key={k}>{k}</option>)}</select></label>}
        <div className="flex items-end gap-3">
          {mode!=="distance"&&<label className="min-w-0 flex-1 font-medium">Distance<Input className={input} inputMode="decimal" value={distance} readOnly={preset!=="Custom"} onChange={e=>{clear();exactKm.current=null;setDistance(e.target.value)}}/></label>}
          <label className="font-medium">Units<select className={input} value={unit} onChange={e=>{
            const u=e.target.value as DistanceUnit;
            try{if(distance)showDistance(exactKm.current??decimal(distance)*(unit==="km"?1:mile),u);setUnit(u);setError("");}
            catch{setError("Enter a valid distance before changing units.");}
          }}><option value="km">km</option><option value="miles">miles</option></select></label></div>
        {mode!=="time"&&<label className="block font-medium">Elapsed time <span className="text-sm font-normal">(m:ss or h:mm:ss)</span>
          <Input className={input} value={time} onChange={e=>{clear();setTime(e.target.value)}}/></label>}
        {mode!=="pace"&&<div className="flex items-end gap-3">
          <label className="min-w-0 flex-1 font-medium">{rate.startsWith("min")?"Pace (m:ss)":"Speed (decimal)"}
            <Input className={input} value={speed} onChange={e=>{clear();exactRate.current=null;setSpeed(e.target.value)}}/></label>
          <label className="font-medium">Rate<select className={input} value={rate} onChange={e=>{
            const r=e.target.value as Rate;
            try{if(speed){exactRate.current=exactRate.current??paceInput(speed,rate);setSpeed(rateText(exactRate.current,r));} setError("");setRate(r);}
            catch{setError("Correct the pace or speed first.");}
          }}>{["min/km","min/mi","km/h","mph"].map(k=><option key={k}>{k}</option>)}</select></label></div>}
        {error&&<p role="alert" className="text-red-800">{error}</p>}
        <div className="flex gap-3"><Button disabled={!ready} className="min-h-12 flex-1 bg-orange-700 hover:bg-orange-800">Calculate {modes[mode].toLowerCase()}</Button>
          <Button type="button" variant="outline" className="min-h-12" onClick={()=>{clear();setPreset("Marathon");setUnit("km");showDistance(42.195,"km");setRate("min/km");setTime("4:00:00");setSpeed("5:30");exactRate.current=null;setMode("pace");}}>Reset</Button></div>
      </form>
      <div ref={result} tabIndex={-1} aria-live="polite" className="scroll-mt-24 rounded-2xl bg-teal-50 p-5 text-slate-900">
      {goal?<><h2 className="font-semibold text-teal-900">Your {modes[mode].toLowerCase()}</h2>
        <p className="my-2 text-3xl font-bold">{mode==="pace"?values[unit==="km"?0:1]:mode==="time"?formatDuration(goal.seconds):distanceLabel}</p>
        <p>{summary}</p>
        <table className="mt-4 w-full text-left text-sm tabular-nums"><caption className="mb-2 text-left font-bold">Even pacing · elapsed time</caption><tbody>
          {rows.filter(row=>row.split%stride===0||row.split===rows.length).map(row=><tr className="border-t border-teal-200" key={row.split}><th className="py-2" scope="row">{Number(row.distance.toFixed(4))} {unit==="km"?"km":"mi"}</th><td>{formatDuration(row.cumulativeSeconds)}</td></tr>)}
        </tbody></table>
        <div className="flex flex-wrap items-center gap-4 print:hidden"><PlanLink goal={goal}/>
          <button type="button" className={link} onClick={async()=>{try{await navigator.clipboard.writeText(summary);setNotice("Result copied.");signal(path,"copy");}catch{setNotice("Select the result above to copy it manually.");}}}>Copy result</button>
          <button type="button" className={link} onClick={()=>{signal(path,"print");window.print()}}>Print</button></div>
        <p role="status">{notice}</p></>:<>
        <h2 className="font-bold text-teal-900">Example · 5K in 25:00</h2><p className="my-2 text-3xl font-bold">5:00/km · 8:03/mi</p>
        <p>25 minutes divided by 5 km gives 5 minutes per kilometer. That’s 12 km/h or 7.46 mph.</p></>}
      </div>
    </div>
    {goal&&<section className="my-6 border-l-4 border-teal-700 pl-4 print:hidden"><h2 className="text-xl font-bold">Can you hold this pace on race day?</h2>
      <p>A target isn’t a forecast. Compare with a recent race or time trial.</p>
      <a className={link} href="/tools/race-predictor">Estimate my finish time</a>
      <div><a className={link} href="/sample-run-analysis">See a sample run analysis</a></div><AnalyzeLink source={path}/></section>}
    <section className="mt-8 print:hidden"><h2 className="text-2xl font-bold">Marathon pace at a glance</h2>
      <PaceTable km={42.195} caption="Marathon · 42.195 km" times={[10800,12600,14400,16200,18000]} short/>
      <PaceTable km={21.0975} caption="Half marathon · 21.0975 km" times={[5400,6300,7200,8100,9000]} short/>
      <nav className="my-5 flex flex-wrap gap-x-5" aria-label="Pace references">{recipes.map(r=><a className="inline-flex min-h-11 items-center font-medium text-teal-800 dark:text-teal-300 underline" key={r.path} href={r.path}>{r.title}</a>)}{paceGuides.map(g=><a className="inline-block py-3 font-medium text-teal-800 underline" key={g.path} href={g.path}>{g.title}</a>)}</nav>
      <h2 className="mt-7 text-xl font-bold">How do I calculate running pace?</h2>
      <p>Divide elapsed time by distance. Multiply pace by distance for finish time, or divide time by pace for distance. One mile equals 1.609344 km.</p>
      <h2 className="mt-5 text-xl font-bold">Should I use moving time?</h2>
      <p>Use elapsed time for a race. The clock keeps running at aid stations. Moving time is useful for comparing uninterrupted efforts.</p>
      <p className="mt-5 flex flex-wrap gap-x-6"><a className={link} href="/tools/training-pace-calculator">Find training pace ranges</a><a className={link} href="/tools/race-split-calculator">Plan negative race splits</a><a className={link} href="/tools/race-predictor">Predict a race time</a></p>
    </section>
  </main><Footer/></>;
}
