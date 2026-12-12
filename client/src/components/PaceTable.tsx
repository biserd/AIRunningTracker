import { formatDuration,formatPace } from "@shared/runningCalculators";
import { mile,type Performance } from "@shared/pace";
import { savePace } from "@/lib/paceSession";
export function PlanLink({goal}:{goal:Performance}){
  return <a className="inline-flex min-h-11 items-center font-semibold text-orange-800 underline" href="/tools/race-split-calculator#plan" onClick={()=>savePace(goal)}>Open split plan</a>;
}
export function PaceTable({km,times,caption,highlight,select,short=false}:{
  km:number;times:number[];caption:string;highlight?:number;select?:(n:number)=>void;short?:boolean;
}){
  const checkpoints:[string,number][] = km===5?[["400 m",0.4],...[1,2,3,4].map(n=>[n+" km",n] as [string,number])]:
    km===10?[["1 km",1],["1 mile",mile],["5 km",5]]:
    short?[["Halfway",km/2]]:[["5 km",5],["10 km",10],["Halfway",km/2],...(km>30?[["30 km",30] as [string,number]]:[])];
  return <div role="region" aria-label={caption} tabIndex={0} className="my-4 overflow-x-auto rounded-xl border bg-white focus-visible:ring-2 focus-visible:ring-teal-700">
    <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
      <caption className="p-3 text-left font-semibold text-slate-800">{caption}</caption>
      <thead className="bg-slate-100"><tr>{["Finish","Min/km","Min/mi",...checkpoints.map(([name])=>name)].map(l=><th scope="col" className="p-3" key={l}>{l}</th>)}</tr></thead>
      <tbody>{times.map(n=><tr key={n} aria-current={highlight===n?"true":undefined} className={"border-t "+(highlight===n?"bg-orange-100 font-semibold text-orange-950":"")}>
        <th scope="row" className="px-3 py-2">{select?<button type="button" aria-pressed={highlight===n} onClick={()=>select(n)} className="min-h-11 text-orange-800 underline">{highlight===n?"✓ ":""}{formatDuration(n)}</button>:formatDuration(n)}</th>
        <td className="p-3">{formatPace(n/km,"km").split("/")[0]}</td><td className="p-3">{formatPace(n/km,"miles").split("/")[0]}</td>
        {checkpoints.map(([name,d])=><td className="p-3" key={name}>{formatDuration(n*d/km)}</td>)}</tr>)}</tbody>
    </table></div>;
}
