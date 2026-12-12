import { ArrowRight, Footprints } from "lucide-react";
import { formatDuration } from "@shared/runningCalculators";
import { access, authFor } from "@shared/acquisition";
import { useAuth } from "@/hooks/useAuth";
import { signal } from "@/lib/acquisitionEvents";

export const examples = {
  easy:{ label:"Easy run",km:5,pace:348,history:[366,357,357],verdict:"Keep tomorrow easy.",
    next:"Run 25 minutes at a pace where you can talk in full sentences.",
    why:"You ran faster than usual at the same reported effort. One quick day is encouraging, but it’s not a reason to turn a recovery day into another workout." },
  long:{ label:"Long run",km:16,pace:384,history:[362,374,380],verdict:"Take a recovery day.",
    next:"Rest tomorrow. When your legs feel fresh, start back with a short, relaxed run.",
    why:"This was slower than your last three long runs. Terrain, heat and fatigue can all change pace. Compare another similar route before assuming you lost fitness." },
};
export type Example = keyof typeof examples;
export function RunnerExample({scenario="easy",full=false}:{scenario?:Example;full?:boolean}){
  const run=examples[scenario], mean=run.history.reduce((sum,x)=>sum+x,0)/run.history.length;
  const diff=mean-run.pace;
  return <article aria-live="polite" className="rounded-3xl border border-orange-200 bg-white p-5 shadow-sm sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
      <span className="flex items-center gap-2 text-orange-800"><Footprints aria-hidden="true" size={20}/>{run.label} · {run.km} km</span>
      <span className="rounded-full bg-orange-50 px-3 py-1 text-orange-900">Sample data</span></div>
    <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{run.verdict}</h2>
    <p className="mt-2 leading-relaxed text-slate-700">{run.next}</p>
    <dl className="my-5 grid grid-cols-2 gap-4 border-y py-4">
      {[["Time",formatDuration(run.pace*run.km)],["Average pace",formatDuration(run.pace)+" /km"]].map(([k,v])=><div key={k}>
        <dt className="text-sm text-slate-600">{k}</dt><dd className="text-xl font-bold tabular-nums">{v}</dd></div>)}
    </dl>
    <p className="text-sm leading-relaxed text-slate-700"><strong className="text-teal-800">{Math.abs(diff)} sec/km {diff>0?"faster":"slower"}</strong> than the last three similar runs ({formatDuration(mean)}/km).</p>
    {full && <details className="mt-4 border-t"><summary className="cursor-pointer py-4 font-semibold text-orange-800">Why this suggestion?</summary>
      <p>{run.why}</p><p className="mt-3 text-sm text-slate-600">Sample history: {run.history.map(n=>formatDuration(n)+"/km").join(", ")}. The comparison uses the mean pace of these three equal-distance runs.</p></details>}
  </article>;
}
export function AnalyzeLink({source}:{source:string}){
  const {isAuthenticated}=useAuth();
  return <div><a href={isAuthenticated?"/dashboard":authFor("/dashboard")} onClick={()=>signal(source,"next")} className="inline-flex min-h-11 items-center gap-2 font-semibold text-orange-800 underline underline-offset-4">
    Analyze my own runs <ArrowRight size={17} aria-hidden="true"/></a><p className="max-w-xl text-sm leading-6 text-slate-600">{access.strava}</p></div>;
}
