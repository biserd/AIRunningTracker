import { useState } from "react";
import { calculatorFor, quickAnswer } from "@shared/seoTools";
import type { RunnerGuide } from "@shared/runnerGuides";
import { signal } from "@/lib/acquisitionEvents";

export function GuideCalculator({guide}:{guide:RunnerGuide}){
  const config=calculatorFor(guide.title,guide.tool[0]);
  const [inputs,change]=useState<string[]|null>(null);
  if(!config)return null;
  const {mode,title,km}=config;
  const [first,second,a,b]=mode==="belt"?["Speed A (km/h)","Speed B (km/h)","10","10.5"]:
    mode==="laps"?["Finish (min)","Lap (m)",String(Math.round(km*5)),"400"]:
    mode==="pace"?["Minutes /km","Seconds /km","5","30"]:
    ["Finish (min)","Total stops (sec)",String(Math.ceil(km*6)),"240"];
  const fields=inputs??[String(km),a,b];
  const result=fields.every(v=>/^\d+(\.\d+)?$/.test(v))&&quickAnswer(mode,Number(fields[0]),Number(fields[1]),Number(fields[2]));
  return <section data-guide-calculator={mode} className="my-6 rounded-xl border p-5 space-y-4">
    <h2 className="text-xl font-semibold">{title}</h2>
    <div className="grid sm:grid-cols-3 gap-3">
      {["Distance (km)",first,second].map((label,i)=><label key={label}>{label}
        <input className="block mt-1 w-full rounded-md bg-background min-h-11 px-3 border border-slate-400" inputMode="decimal" maxLength={12} value={fields[i]}
          onChange={e=>change(fields.map((v,j)=>i===j?e.target.value:v))}
          onBlur={()=>{if(inputs&&result)signal("/blog/"+guide.slug,"result")}}/>
      </label>)}
    </div>
    <p role="status" className="font-semibold">{result?(inputs?"Result: ":"Example: ")+result:"Check the distance and both inputs."}</p>
    <p className="text-sm">Times are m:ss or h:mm:ss, rounded to the nearest second. Assumes constant speed while moving.</p>
  </section>;
}
