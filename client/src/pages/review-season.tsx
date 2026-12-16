import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Footprints, Mountain, Pause, Play, Timer } from "lucide-react";
import { everestHeightMeters } from "@shared/yearReviewNarrative";
import type { YearInReview } from "@shared/yearInReview";
import { reviewClock, reviewDistance, reviewDuration, reviewElevation, reviewMonth, reviewNumber, reviewShortDay, reviewUnits } from "@shared/yearReviewFigma";
import { compareMonths, count, weekdays, yearChapters, type Measure } from "@/lib/reviewInsights";

type Props = { recap:YearInReview };

function ChapterGraphic({recap:r,art}:Props & {art: ReturnType<typeof yearChapters>[number]["art"]}) {
  if(art==="month"){
    const months=compareMonths(r,"distance");
    const max=Math.max(1,...months.map(m=>m.value));
    return <svg aria-hidden="true" className="yr-dots" viewBox="0 0 540 306">
      {months.map(({month,value})=>{
        const height=value/max*203;
        return <g key={month} transform={"translate("+(55+month*34)+",238)"}>
          <rect width="25" height={height} y={-height} rx="5" fill={height===203?"#16463d":"#fa6b20"}/>
          <text x="12" y="25" fill="#783a21" fontWeight="700" textAnchor="middle">{reviewMonth(month,true)[0]}</text>
        </g>;
      })}
    </svg>;
  }
  if(art==="peak")return <svg aria-hidden="true" className="yr-oval" viewBox="0 0 620 300" preserveAspectRatio="xMidYMid slice">
    <circle cx="432" cy="102" r="80" fill="#ffab5d"/>
    <path fill="#f7c184" d="M0 244 155 137 221 155 263 98 291 129 420 144 554 35 635 110V300H0Z"/>
    <path fill="#f86422" d="M0 300 120 230 222 148 245 150 337 38 420 144 480 124 620 237V300Z"/>
    <path fill="#fff3df" d="M265 126 337 38 399 118 358 91 355 107 331 85 313 108 307 94Z"/>
    <path fill="#bd3c11" d="M151 300 294 208 337 88 382 139 416 153 467 166 548 123 620 151V300Z"/>
    <path fill="#194f47" d="M49 300 191 237 292 267 439 195 506 219 620 143V300Z"/>
    <path fill="#133832" d="M280 300 405 262 505 273 620 207V300Z"/>
  </svg>;
  if(art==="days"&&r.story?.activity){
    const days=r.story.activity.days;
    const start=Date.UTC(r.year,0,1);
    const offset=(new Date(start).getUTCDay()+6)%7;
    const elapsed=Math.floor((Date.parse(r.asOfDate)-start)/86400000);
    const counts=new Map(days.map(d=>[Math.round((Date.parse(d.date)-start)/86400000),d.runCount]));
    return <svg aria-hidden="true" className="yr-dots" viewBox="0 0 540 306">
      <g transform="translate(76 32) rotate(-7 190 118)">
        {Array.from({length:elapsed+1},(_,i)=>{
          const day=i+offset, week=Math.floor(day/7);
          const x=week%27*15, y=(day%7)*15+Math.floor(week/27)*123;
          return <rect key={i} x={x} y={y} width="12" height="12" rx="3" fill={counts.has(i)?counts.get(i)!>1?"#173e38":"#ed500e":"#f4d8af"}/>;
        })}
      </g>
    </svg>;
  }
  return <img className="yr-oval" src="/year-review-lanes.svg" alt=""/>;
}

export function YearCover({recap:r}:Props) {
  const slides = yearChapters(r);
  const [index, setIndex] = useState(0);
  const [playing, play] = useState(false);
  const [hidden, setHidden] = useState(false);
  const slide = slides[index] ?? slides[0];
  const multiple = slides.length>1;
  const s = r.story;
  const stats = [
    {label:"Runs", value:reviewNumber(r.runCount), icon:Footprints},
    {label:"Active days", value:reviewNumber(r.activeDays), icon:CalendarDays},
    ...(r.movingSeconds>0?[{label:"Time on feet",value:r.movingSeconds<60?"<1 min":reviewDuration(r.movingSeconds),icon:Clock3}]:[]),
    ...(s?.elevationGainMeters?[{label:"Elevation gain",value:reviewElevation(s.elevationGainMeters,r),icon:Mountain}]:[]),
    ...(s?.paceSecondsPerKm?[{label:"Average pace",value:reviewClock(s.paceSecondsPerKm*(reviewUnits(r)==="mi"?1.609344:1))+" /"+reviewUnits(r),icon:Timer}]:[]),
  ];
  useEffect(()=>{
    const onHide=()=>setHidden(document.hidden);
    document.addEventListener("visibilitychange",onHide);
    return ()=>document.removeEventListener("visibilitychange",onHide);
  },[]);
  useEffect(()=>{
    if(!playing||hidden)return;
    const t=setTimeout(()=>{
      if(index>=slides.length-1)play(false);
      else setIndex(i=>i+1);
    },5300);
    return ()=>clearTimeout(t);
  },[index,playing,hidden,slides.length]);
  function step(offset:number) {
    play(false);
    setIndex((index+offset+slides.length)%slides.length);
  }
  return <section aria-label="Your year at a glance" className="yr-cover">
    <div className="yr-scene" data-art={slide.art}>
      <ChapterGraphic key={index} recap={r} art={slide.art} />
      <div className="yr-scene-inner">
        <p className="yr-kicker"><i aria-hidden="true"/>{r.year} · {r.inProgress?"Through "+reviewShortDay(r.asOfDate):"Year in review"}</p>
        <div aria-live={playing?"off":"polite"} aria-atomic="true">
          <div className="yr-chapter" key={index}>
            <h2 id="yrf-totals">{slide.label}</h2>
            <p className="yr-score" data-wide={slide.value.length>10}>{slide.value.split(" ")[0]} <span>{slide.value.split(" ").slice(1).join(" ")}</span></p>
            <p>{slide.detail}</p>
          </div>
        </div>
        {multiple&&<div className="yr-playback">
          <button type="button" className="yr-play" onClick={()=>{
            if(!playing&&index===slides.length-1)setIndex(0);
            play(!playing);
          }}>{playing?<Pause size={15} fill="currentColor"/>:<Play size={15} fill="currentColor"/>}{playing?"Pause":"Play my year"}</button>
          <button aria-label="Previous highlight" type="button" onClick={()=>step(-1)}><ChevronLeft/></button>
          <span>{index+1} / {slides.length}</span>
          <button aria-label="Next highlight" type="button" onClick={()=>step(1)}><ChevronRight/></button>
        </div>}
      </div>
    </div>
    <dl className="yr-stats">{stats.map(({label,value,icon:Icon})=><div key={label}>
      <dt><Icon aria-hidden="true" size={17}/>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}

const metrics:Record<Measure,string>={distance:"Distance",runs:"Runs",cumulative:"Running total"};
export function YearTimeline({recap:r}:Props) {
  const [metric,change]=useState<Measure>(r.distanceMeters?"distance":"runs");
  const [selected,select]=useState<number|null>(null);
  const prior=r.story?.previous, rows=compareMonths(r,metric);
  const peak=rows.reduce((a,b)=>a.value>b.value || (a.value===b.value&&metric!=="cumulative")?a:b);
  const target=rows.find(m=>m.month===selected)??peak;
  const max=Math.max(1,...rows.flatMap(m=>[m.value,m.before??0]));
  const total=metric==="runs"?r.runCount:r.distanceMeters;
  const yearAgo=prior && (metric==="runs"?prior.runCount:prior.distanceMeters);
  const format=(v:number)=>metric==="runs"?count(v,"run"):reviewDistance(v,r);
  const compact=(v:number)=>metric==="runs"?reviewNumber(v):reviewDistance(v,r).split(" ")[0];
  const difference=(v:number,prev:number)=>Math.abs(v-prev)<1?"No change":format(Math.abs(v-prev))+(v>prev?" more":metric==="runs"?" fewer":" less");
  const compare=prior && yearAgo!=null && (metric==="runs"||yearAgo>0);
  const through=r.inProgress?" through "+reviewShortDay(r.asOfDate):"";
  return <section aria-labelledby="yrf-months" className="yr-trend yrf-card">
    <div className="yr-trend-head">
      <div><h2 id="yrf-months">Month by month</h2>
        <p>{compare?format(total)+" vs "+format(yearAgo!)+" in "+prior!.year+through+".":count(rows.filter(m=>m.runCount).length,"month")+" with a run"+through+"."}</p>
      </div>
      {r.distanceMeters>0&&<div className="yr-tabs" role="group" aria-label="Chart metric">
        {(Object.keys(metrics) as Measure[]).map(m=><button type="button" key={m} aria-pressed={m===metric} onClick={()=>{change(m);select(null)}}>{metrics[m]}</button>)}
      </div>}
    </div>
    <div className="yr-trend-body">
      <div className="yr-plot">
        <div className="yr-legend"><span>{r.year}</span>{compare&&<span>{prior!.year}</span>}
          <small>{metric==="runs"?"Runs":(metric==="cumulative"?"Total ":"")+(reviewUnits(r)==="mi"?"Miles":"Kilometers")}</small></div>
        <div className="yr-bars">
          {rows.map(m=>{
            const label=reviewMonth(m.month)+": "+format(m.value)+(compare&&m.before!==null?", "+prior!.year+": "+format(m.before):"");
            return <button type="button" key={m.month} aria-pressed={target.month===m.month}
              title={label} aria-label={label} onClick={()=>select(m.month)} onFocus={()=>select(m.month)}>
              <span className="yr-column">
                {compare&&m.before!==null&&<i style={{height:m.before/max*100+"%"}}/>}
                <b style={{height:m.value/max*100+"%"}}>{m.value>0&&<em>{compact(m.value)}</em>}</b>
              </span>
              <span>{reviewMonth(m.month,true)}</span>
            </button>;
          })}
        </div>
      </div>
      <div className="yr-selection" aria-live="polite">
        <small>{metric==="cumulative"?"Through "+reviewMonth(target.month):target===peak?"Peak month":"Selected month"}</small>
        {metric!=="cumulative"&&<h3>{reviewMonth(target.month)}</h3>}
        <strong>{format(target.value)}</strong>
        <p>{metric==="runs"?reviewDistance(target.distanceMeters,r):metric==="cumulative"?reviewDistance(target.distanceMeters,r)+" in "+reviewMonth(target.month):count(target.runCount,"run")}
          {target.days!==undefined&&metric!=="cumulative"?" · "+count(target.days,"active day"):""}</p>
        {compare&&target.before!==null&&<p className="yr-delta">{prior!.year}: {format(target.before)} <span>{difference(target.value,target.before)}</span></p>}
      </div>
    </div>
  </section>;
}

export function RunPatterns({recap:r}:Props) {
  const s=r.story;
  if(!s||r.runCount<2)return null;
  const best=Math.max(...s.weekdays.map(d=>d.runCount));
  const favorites=s.weekdays.filter(d=>d.runCount===best);
  const weekend=s.weekdays.filter(d=>d.weekday>5).reduce((t,d)=>t+d.runCount,0);
  const measured=s.distanceBands.reduce((sum,b)=>sum+b.runCount,0);
  const labels={under5k:"Under 5K",fiveTo10k:"5K to under 10K",tenToHalf:"10K to under half",halfPlus:"Half marathon+"};
  const long=s.distanceBands.filter(d=>d.band==="tenToHalf"||d.band==="halfPlus").reduce((a,b)=>a+b.runCount,0);
  return <section className="yr-patterns" aria-label="Your habits">
    <div className="yrf-card">
      <h2>When you ran</h2>
      <p>{favorites.length===1?weekdays[favorites[0].weekday-1]+" was your busiest day. ":""}{count(weekend,"run")} on weekends.</p>
      <div className="yr-weekdays">{s.weekdays.map(d=><div key={d.weekday} data-favorite={d.runCount===best}>
        <div><i style={{height:d.runCount/Math.max(1,best)*100+"%"}}><b>{d.runCount}</b></i></div>
        <span>{weekdays[d.weekday-1].slice(0,3)}</span>
      </div>)}</div>
    </div>
    {measured>0&&<div className="yrf-card">
      <h2>How far you went</h2>
      <p>{long>0?long+" of "+count(measured,"measured run")+" reached 10K or more.":count(measured,"run")+" with recorded distance."}</p>
      <dl className="yr-mix">{s.distanceBands.map(({band,runCount})=><div key={band}>
        <dt>{labels[band]}</dt><dd><span><i style={{width:runCount/measured*100+"%"}}/></span><b>{runCount}</b></dd>
      </div>)}</dl>
    </div>}
  </section>;
}

export function Effort({recap:r}:Props) {
  const s=r.story;
  if(!s)return null;
  const {steps,energy}=s.milestones??{};
  const climb=s.elevationGainMeters;
  const rows=[
    ...(s.biggestWeekMeters>0&&s.activeWeeks>1?[["Biggest week",reviewDistance(s.biggestWeekMeters,r),reviewDistance(r.distanceMeters/s.activeWeeks,r)+" per active week on average"]]:[]),
    ...(climb&&climb>0?[["Total ascent",reviewElevation(climb,r),climb>=89?"About "+reviewNumber(Number((100*climb/everestHeightMeters).toFixed(1)))+"% of Everest’s height · "+count(s.elevationRunCount,"run"):count(s.elevationRunCount,"run")+" with elevation"]]:[]),
    ...(steps?[["Running steps",(steps.estimatedRuns?"≈":"")+reviewNumber(steps.total),count(steps.recordedRuns+steps.estimatedRuns,"run")+(steps.estimatedRuns?" · "+steps.estimatedRuns+" estimated from cadence":" · recorded")]]:[]),
    ...(energy?[["Active calories",reviewNumber(energy.kilocalories)+" kcal","Device-reported · "+count(energy.runCount,"run")]]:[])
  ];
  return rows.length?<section className="yr-effort" aria-labelledby="yrf-effort"><h2 id="yrf-effort">What it took</h2>
    <dl>{rows.map(([label,value,detail])=><div key={label}><dt>{label}</dt><dd>{value}<small>{detail}</small></dd></div>)}</dl>
  </section>:null;
}

