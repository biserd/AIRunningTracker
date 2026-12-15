import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { PosterFormat } from "@shared/yearReviewNarrative";
import { Link } from "wouter";
import { ChevronDown, Download, Film, Footprints, Mountain, Zap } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { type ReviewStreak, type YearInReview, type YearReviewStory } from "@shared/yearInReview";
import { figmaRecapAssets as assets, figmaReviewShareData, parsePosterEntries, posterFields, type PosterEntries, reviewClock, reviewDayKey, reviewDayMs, reviewDistance, reviewDuration, reviewElevation, reviewLocalClock, reviewLongDay, reviewMonth, reviewNumber, reviewShortDay, reviewStreakRange, reviewUnits, reviewWeekMs, reviewWeeks } from "@shared/yearReviewFigma";
import "./year-review-dashboard.css";

const plural = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");
const weekLabels = ["Mon", "", "Wed", "", "Fri", "", "Sun"];
const sectionLabel = (recap: YearInReview) => `JAN – ${reviewMonth(Number(recap.asOfDate.slice(5,7)),true).toUpperCase()} ${recap.year}`;

export function RecapHeading({ year, years, onYear }: { year:number; years:number[]; onYear:(year:number)=>void }) {
  return <div className="yrf-breadcrumb">
    <h1 className="sr-only">Year in Review</h1>
    <nav aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span><span aria-current="page">Year in Review</span></nav>
    <label className="yrf-year"><span className="sr-only">Recap year</span>
      <select value={year} onChange={e=>onYear(Number(e.target.value))}>{years.map(y=><option key={y}>{y}</option>)}</select>
      <ChevronDown aria-hidden="true" size={14} />
    </label>
  </div>;
}

function SectionHeader({ id, name, tag }: { id:string; name:string; tag?:string }) {
  return <div className="yrf-section-heading"><h2 id={id}>{name}</h2>{tag&&<span>{tag}</span>}</div>;
}

function AnnualTotals({ recap }: { recap:YearInReview }) {
  const distance = reviewDistance(recap.distanceMeters,recap).split(" ");
  const elevation = recap.story?.elevationGainMeters;
  const climb = typeof elevation==="number" ? reviewElevation(elevation,recap).split(" ") : ["—"];
  const values = [
    ["Distance", distance[0], distance[1]],
    ["Runs", reviewNumber(recap.runCount), recap.runCount===1 ? "run" : "runs"],
    ["Time on feet", reviewDuration(recap.movingSeconds)],
    ["Elevation gain", climb[0], climb[1]],
  ];
  return <section aria-labelledby="yrf-totals"><SectionHeader id="yrf-totals" name="Your year at a glance" tag={recap.inProgress ? "YEAR TO DATE" : "ALL LOGGED RUNS"}/>
    <dl className="yrf-totals">{values.map(([label,value,unit])=><div className="yrf-card" key={label}><dt>{label}</dt><dd>{value}{unit&&<small> {unit}</small>}</dd></div>)}</dl>
  </section>;
}

function MonthlyDistance({ recap }: { recap:YearInReview }) {
  const [selection,select] = useState<number|null>(null);
  const unit = reviewUnits(recap), cutoff = Number(recap.asOfDate.slice(5,7));
  const divisor = unit==="mi" ? 1609.344 : 1000;
  const values = recap.months.map(m=>m.distanceMeters/divisor);
  const peak = recap.months.find(m=>m.month===recap.biggestMonth);
  const selected = recap.months.find(m=>m.month===selection) ?? peak;
  const max = Math.max(1,...values), mag=10**Math.floor(Math.log10(max/3));
  const step=[1,2,2.5,5,10].map(n=>n*mag).find(n=>n>=max/3)??max/3;
  const scale=step*3;
  return <section aria-labelledby="yrf-months"><SectionHeader id="yrf-months" name="Month by month" tag={`DISTANCE / ${unit.toUpperCase()}`}/>
    <div className="yrf-card yrf-month-panel">
      <div><h3>Distance by month</h3>
        <div className="yrf-chart">
          <div className="yrf-chart-scale" aria-hidden="true">{[3,2,1,0].map(n=><span key={n}>{reviewNumber(Number((n*step).toFixed(2)))}</span>)}</div>
          <div className="yrf-chart-lines" aria-hidden="true"><span/><span/><span/><span/></div>
          <div className="yrf-chart-columns">
            {recap.months.map((m,i)=>{
              const title=`${reviewMonth(m.month)}: ${m.month>cutoff?"Not yet in this recap":`${reviewDistance(m.distanceMeters,recap)}, ${plural(m.runCount,"run")}`}`;
              return <div className="yrf-month-slot" key={m.month}>
                {m.month<=cutoff ? <button type="button" title={title} aria-label={title} aria-pressed={selected?.month===m.month}
                  data-peak={m.month===recap.biggestMonth} onClick={()=>select(current=>current===m.month?null:m.month)}>
                  <span style={{height:`${values[i]/scale*100}%`}} aria-hidden="true"/>
                </button> : <span className="yrf-future-month" title={title} />}
                <small data-peak={m.month===recap.biggestMonth}>{reviewMonth(m.month,true)}</small>
              </div>;
            })}
          </div>
        </div>
      </div>
      <aside className="yrf-peak" aria-live="polite">
        <small>{selected&&selected.month!==peak?.month?"SELECTED MONTH":"PEAK MONTH"}</small>
        {selected ? <><strong>{reviewMonth(selected.month)}</strong><b>{reviewDistance(selected.distanceMeters,recap)}</b><p>across {plural(selected.runCount,"run")}</p></>
          : <p>No recorded distance yet.</p>}
      </aside>
    </div>
  </section>;
}

function Calendar({ recap }: { recap:YearInReview }) {
  const activity=recap.story?.activity;
  const allWeeks=reviewWeeks(recap), start=Date.UTC(recap.year,0,1), end=Date.parse(recap.asOfDate);
  const counts=new Map(activity?.days.map(d=>[d.date,d.runCount]));
  const [cursor,move] = useState<number|null>(null);
  const [detail,setDetail] = useState<number|null>(null);
  const dayRefs=useRef(new Map<number,HTMLButtonElement>());
  const first=allWeeks[0], active=cursor??start;
  const cols={ "--yrf-weeks": allWeeks.length } as CSSProperties;
  function jump(e:KeyboardEvent<HTMLButtonElement>, t:number) {
    const step=({ArrowRight:7,ArrowLeft:-7,ArrowDown:1,ArrowUp:-1} as Record<string,number>)[e.key];
    const next=e.key==="Home"?start:e.key==="End"?end:step!==undefined?t+reviewDayMs*step:null;
    if(next===null)return;
    e.preventDefault();
    const target=Math.min(end,Math.max(start,next)); move(target); setDetail(target); dayRefs.current.get(target)?.focus();
  }
  const card=(title:string, streak:ReviewStreak|null|undefined, unit:string, color:string)=><div className={`yrf-streak ${color}`}>
    <div>{title}<strong>{streak?plural(streak.length,unit):"—"}</strong></div>
    <small>{streak?reviewStreakRange(streak):"No streak yet"}</small></div>;
  return <section aria-labelledby="yrf-activity"><SectionHeader id="yrf-activity" name="Activity and streaks" tag={sectionLabel(recap)}/>
    <div className="yrf-card yrf-calendar">
      <div className="yrf-calendar-head"><div><h3>Your year, day by day</h3><p>Each square is one day, shaded by how many runs you logged.</p></div>
        <ul aria-label="Runs per day">{["No runs","1 run","2+ runs"].map((label,i)=><li key={label}><i data-runs={i} aria-hidden="true"/>{label}</li>)}</ul>
      </div>
      {!activity ? <p>The day-by-day history is temporarily unavailable.</p> :
        <div className="yrf-calendar-overflow">
          <div className="yrf-heatmap" style={cols}>
            {Array.from({length:12},(_,n)=>{
              const t=Date.UTC(recap.year,n,1), col=Math.floor((t-first)/reviewWeekMs)+2;
              return <span key={n} className="yrf-grid-month" style={{gridArea:`1 / ${col}`}}>{reviewMonth(n+1,true)}</span>;
            })}
            {weekLabels.map((label,i)=><span key={i} className="yrf-grid-weekday" style={{gridArea:`${i+2} / 1`}}>{label}</span>)}
            {allWeeks.flatMap((week,i)=>weekLabels.map((_,j)=>{
              const t=week+j*reviewDayMs, date=reviewDayKey(t), c=counts.get(date)??0;
              if(t<start || Number(date.slice(0,4))!==recap.year)return null;
              const style={gridArea:`${j+2} / ${i+2}`};
              if(t>end)return <span key={date} className="yrf-day" data-future="" style={style} aria-hidden="true"/>;
              const label=`${reviewLongDay(date)}: ${plural(c,"run")}`;
              return <button type="button" key={date} className="yrf-day"
                ref={el=>{if(el)dayRefs.current.set(t,el);else dayRefs.current.delete(t);}}
                data-runs={Math.min(2,c)} data-date={date} style={style} aria-label={label} title={label}
                tabIndex={t===active?0:-1} onKeyDown={e=>jump(e,t)} onFocus={()=>{move(t);setDetail(t);}}
                onMouseEnter={()=>setDetail(t)} onClick={()=>{move(t);setDetail(t);}} />;
            }))}
          </div>
        </div>}
      <p className="yrf-day-detail" aria-live="polite" data-testid="recap-day-detail">{detail===null
        ? "Dates and weeks use UTC." : `${reviewLongDay(reviewDayKey(detail))}: ${plural(counts.get(reviewDayKey(detail))??0,"run")}`}</p>
      <div className="yrf-streaks">
        {card("Longest weekly streak",activity?.longestWeekly,"week","yrf-lime")}
        {card("Longest daily streak",activity?.longestDaily,"day","yrf-lavender")}
        <div className="yrf-streak yrf-muted"><div>Active weeks<strong>{activity?`${activity.activeCompletedWeeks} of ${activity.completedWeeks}`:"—"}</strong></div>
          <small>{recap.inProgress?"Weeks ending by the recap date":"Weeks ending in "+recap.year} with a run</small></div>
      </div>
    </div>
  </section>;
}

function Milestones({ recap }: { recap:YearInReview }) {
  const s=recap.story, st=s?.activity?.standouts;
  const peak=s?.weekdays.reduce<YearReviewStory["weekdays"][number]|undefined>((p,row)=>!p||row.runCount>p.runCount?row:p,undefined);
  const names=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
  const unit=reviewUnits(recap), pace=s?.paceSecondsPerKm;
  const rows = [
    ["Longest run","distance",st?.longestRun, (n:number)=>reviewDistance(n,recap)],
    ["Fastest recorded 5K","5k",st?.fastest5k,reviewClock],
    ["Fastest logged 10K","5k",st?.fastest10k,reviewClock],
    ["Most elevation gained","elevation",st?.biggestClimb,(n:number)=>reviewElevation(n,recap)],
    ["Highest point reached","distance",st?.highestPoint,(n:number)=>reviewElevation(n,recap)],
    ["Most calories burned","streak",st?.mostCalories,(n:number)=>`≈${reviewNumber(n)} kcal`],
  ] as const;
  const rhythm=[
    ["Average run","Distance per run with recorded distance",s?.averageRunMeters?reviewDistance(s.averageRunMeters,recap):"—"],
    ["Average pace","Based on recorded distance and moving time",pace?`${reviewClock(pace*(unit==="mi"?1.609344:1))} /${unit}`:"—"],
    ["Favorite day to run",peak?.runCount?`${plural(peak.runCount,"run")} started on this day`:"No weekday available",peak?.runCount?names[peak.weekday-1]:"—"],
    ["Earliest start",st?.earliestLocalStart?`${reviewShortDay(st.earliestLocalStart.date)} · Activity local time`:"Activity local time not recorded",
      st?.earliestLocalStart?reviewLocalClock(st.earliestLocalStart.value):"—"],
  ];
  return <section aria-labelledby="yrf-runs"><SectionHeader id="yrf-runs" name="The runs behind the numbers"/>
    <div className="yrf-milestones">
      <div className="yrf-card"><h3>Standout runs</h3>
        <dl className="yrf-run-list">{rows.map(([title,type,item,formatter])=><div key={title}>
          <dt><span>{type==="distance" ? <Footprints aria-hidden="true" size={16}/> : type==="elevation" ? <Mountain aria-hidden="true" size={16}/> : <Zap aria-hidden="true" size={16}/>}</span>{title}</dt>
          <dd>{item?formatter(item.value):"—"}<small>{item?reviewShortDay(item.date):<span className="sr-only">Not available</span>}</small></dd>
        </div>)}</dl>
        <p className="yrf-milestone-note">5K uses available Strava Best Efforts or a whole run within 1% of 5K. 10K uses whole runs only. No pace estimates.</p>
      </div>
      <div className="yrf-card"><h3>Your running rhythm</h3>
        <dl className="yrf-rhythm">{rhythm.map(([title,note,value])=><div key={title}><dt>{title}<small>{note}</small></dt><dd>{value}</dd></div>)}</dl>
      </div>
    </div>
  </section>;
}

function Storyboard({ recap }: { recap:YearInReview }) {
  const d=figmaReviewShareData(recap), peak=Math.max(1,...d.monthly);
  const frame=(number:string, kind:string, content:ReactNode, footer:string, art?:string)=><article className={`yrf-reel-frame yrf-reel-${kind}`}>
    {art&&<img className="yrf-reel-track" alt="" src={assets+art}/>}
    <header><b>aitracker.run</b><small>{number} / 03</small></header>
    <div>{content}</div><footer>{footer}</footer>
  </article>;
  return <div className="yrf-storyboard">
    {frame("01","distance",<><small>A YEAR IN MOTION</small><strong>{d.headline}</strong><h3>{d.unit==="mi"?"miles run":"kilometers run"}</h3></>,
      `${d.runs} runs across ${d.activeDays} active days.`,"story-distance-track.svg")}
    {frame("02","peak",<><small>PEAK MONTH</small><h3>{d.peak?.month??"Month by month"}</h3>
      <p>{d.peak?.distance??"Two months of in-app recordings are needed for this chart."}</p>
      {!!d.monthly.length&&<><div className="yrf-reel-bars" aria-hidden="true">{d.monthly.map((v,i)=><i key={i} data-peak={v===peak} style={{height:`${v/peak*100}%`}} />)}</div>
      <p className="yrf-reel-axis"><span>JAN</span><span>APR</span><span>JUL</span><span>SEP</span><span>DEC</span></p></>}</>,"RUN ANALYTICS RECORDINGS")}
    {frame("03","signoff",<><small>{d.year} / FINAL LAP</small><h3>See you<br/>out there.</h3><p>Here’s to the next one.</p>
      <div className="yrf-reel-badge"><b>{d.streakLength?plural(d.streakLength,"week"):"—"}</b><small>LONGEST STREAK</small></div></>,
      "SAVED RUNS. REAL PROGRESS.","story-signoff-track.svg")}
  </div>;
}

function ShareYear({ recap }: { recap: YearInReview }) {
  const [entries, setEntries] = useState<PosterEntries>({});
  const [format, setFormat] = useState<PosterFormat>("feed");
  const [retry, setRetry] = useState(0);
  const { errors } = parsePosterEntries(entries, recap);
  const invalid = Object.keys(errors).length > 0;
  const data = useMemo(() => figmaReviewShareData(recap, entries), [recap, entries]);
  const [preview, setPreview] = useState<{ data: typeof data; format: PosterFormat; url?: string }>();
  const current = preview?.data === data && preview.format === format ? preview : undefined;
  const file = "run-analytics-" + recap.year + "-year-in-review" + (format === "stories" ? "-stories" : "") + ".png";
  const fields = {
    longest: "Longest run (" + data.unit + ")", five: "5K time (m:ss)", ten: "10K time (m:ss)",
    climb: "Elevation gain (" + (data.unit === "mi" ? "ft" : "m") + ")",
    pace: "Avg. pace (m:ss/" + data.unit + ")",
  };

  useEffect(() => {
    if (invalid) return;
    let cancelled = false;
    let url: string | undefined;
    const timer = window.setTimeout(async () => {
      try {
        const { renderFigmaYearPoster } = await import("@/lib/yearReviewFigmaPoster");
        if (cancelled) return;
        const image = await renderFigmaYearPoster(data, format);
        if (cancelled) return;
        url = URL.createObjectURL(image);
        setPreview({ data, format, url });
      } catch {
        if (!cancelled) setPreview({ data, format });
      }
    }, 140);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, format, invalid, retry]);

  const description = [
    recap.year + " Year in Review", data.headline !== "—" && data.headline + " " + data.unit,
    data.runs + " runs", data.activeDays + " active days", data.moving !== "—" && data.moving + " moving",
    ...data.highlights.map(s => s.label + ": " + s.value + (s.source==="entered" ? " (self-reported)" : s.source==="recorded" ? " (in app)" : "")),
    data.peak ? "Top month in Run Analytics recordings: " + data.peak.month + ", " + data.peak.distance
      : data.equivalent && "About " + data.equivalent.value.toFixed(1) + " times the " + data.equivalent.name + " distance",
  ].filter(Boolean).join(". ");

  return <section className="yrf-share" aria-labelledby="yrf-share-title">
    <div className="yrf-share-copy">
      <h2 id="yrf-share-title">Share your year</h2>
      <p>Totals include synced runs. Detailed highlights and charts use Run Analytics recordings. Routes and start locations stay private.</p>
      <label className="yrf-size">Poster size
        <select value={format} onChange={event => setFormat(event.target.value as PosterFormat)}>
          <option value="feed">Feed · 4:5</option>
          <option value="stories">Stories · 9:16</option>
        </select>
      </label>
      <details className="yrf-entries" data-clarity-mask="true">
        <summary>Add your own highlights</summary>
        <p>Optional. Your entries replace matching stats, appear as self-reported and stay on this device. Clear a field to reset it.</p>
        <div>
          {posterFields.map(key => {
            const timed = key==="five" || key==="ten" || key==="pace";
            const id = "yrf-entry-" + key;
            return <label key={key} htmlFor={id}>{fields[key]}
              <input id={id} autoComplete="off" inputMode={timed ? "text" : "decimal"} maxLength={12}
                value={entries[key] ?? ""} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? id+"-error" : undefined}
                onChange={e => setEntries({ ...entries, [key]: e.target.value })}/>
              {errors[key] && <span id={id+"-error"}>{errors[key]}</span>}
            </label>;
          })}
        </div>
      </details>
      {invalid && <p role="alert">Check your highlights before downloading.</p>}
      {current && !current.url && <p role="alert">Couldn’t prepare the poster. <button className="underline" type="button"
        onClick={() => { setPreview(undefined); setRetry(n => n + 1); }}>Try again</button></p>}
    </div>
    <div className="yrf-share-actions">
      <Button type="button" className="yrf-share-main" disabled={!current?.url || invalid} onClick={()=>{
        if (!current?.url || invalid) return;
        const link=document.createElement("a");
        link.href=current.url; link.download=file;
        document.body.append(link);link.click();link.remove();
      }}>
        <Download aria-hidden="true" size={16}/>{!current && !invalid ? "Preparing image…" : "Download share image"}</Button>
      <Dialog><DialogTrigger asChild><Button variant="outline" className="yrf-share-secondary"><Film aria-hidden="true" size={16}/>Preview storyboard</Button></DialogTrigger>
        <DialogContent className="yrf-dialog"><DialogTitle>Your year in three frames</DialogTitle>
          <DialogDescription>A storyboard preview, not a playable video.</DialogDescription><Storyboard recap={recap}/></DialogContent>
      </Dialog>
    </div>
    <div className="yrf-share-art" aria-busy={!current && !invalid}>
      {current?.url && !invalid && <img src={current.url} alt={description} width={1080} height={format==="stories"?1920:1350}/>}
    </div>
  </section>;
}

export function YearReviewDashboard({ recap }: { recap:YearInReview }) {
  return <>
    <ShareYear recap={recap}/>
    <AnnualTotals recap={recap}/>
    <Milestones recap={recap}/>
    <MonthlyDistance key={recap.year} recap={recap}/>
    <Calendar key={`days-${recap.year}`} recap={recap}/>
    <nav aria-label="Next goal" className="flex gap-x-5 flex-wrap text-teal-800 font-semibold underline"><a className="py-3" href="/running-pace-calculator">Plan your next goal for free</a><a className="py-3" href="/training-recap">Make a weekly or monthly recap</a></nav>
    <footer className="yrf-footer"><p>Only you can see your {recap.year} recap.</p></footer>
  </>;
}
