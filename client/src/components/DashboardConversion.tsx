import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { audiences, devices, periods, providers, sources, type Filters, type Pair, type ConversionReport } from "@shared/dashboardConversion";

const defaults: Filters = { days:"30", audience:"all", device:"all", provider:"all" };
const labels:Record<string,string> = {
  all:"All",new:"New",returning:"Returning",mobile:"Mobile",desktop:"Desktop",unknown:"Unknown",
  strava:"Strava",garmin:"Garmin",both:"Both",none:"Neither",dashboard:"Dashboard",activity:"Activity",
  pricing:"Pricing",email:"Email",other:"Other",audience:"Runner",device:"Screen",provider:"Connection",
};
const card = "rounded-xl border bg-white p-4 shadow-sm sm:p-5";
const note = "text-sm leading-5 text-slate-600";
const date = (v:string,time=false) => new Date(v).toLocaleString("en-US",{
  month:"short",day:"numeric",year:"numeric",timeZone:"America/New_York",
  ...(time?{hour:"numeric",minute:"2-digit"}:{}),
});
const pct = (p:Pair) => p.total ? (100*p.count/p.total).toFixed(1)+"%" : "—";
function Rate({pair}:{pair:Pair}) {
  return <span className="tabular-nums">{pair.total ? <>{pct(pair)} <span className="text-xs font-normal text-slate-600">({pair.count}/{pair.total})</span></> : "—"}</span>;
}

export function DashboardConversion() {
  const [filters, set] = useState<Filters>(defaults);
  const url = "/api/admin/dashboard-conversion?" + new URLSearchParams(filters).toString();
  const q = useQuery<ConversionReport>({queryKey:[url],staleTime:30000,retry:1});
  function select(key:keyof Filters, title:string, values:readonly string[]) {
    return <label className="text-sm font-medium text-slate-700">{title}
      <select className="mt-1 block h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base"
        value={filters[key]} name={key} onChange={e=>set({...filters,[key]:e.target.value})}>
        {values.map(v=><option key={v} value={v}>{key==="days" ? v==="1" ? "Today" : v+" days" : labels[v]}</option>)}
      </select>
    </label>;
  }
  return <div className="space-y-5" data-testid="dashboard-conversion">
    <div><h2 className="text-2xl font-bold">Dashboard Conversion</h2>
      <p className={note}>Free web dashboard visitors · Unique runners · Eastern time</p></div>
    <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4 xl:grid-cols-[repeat(4,1fr)_auto]">
      {select("days","Visit window",periods)}{select("audience","Runner",["all",...audiences])}
      {select("device","Screen",["all",...devices])}{select("provider","Connection",["all",...providers])}
      <button className="min-h-11 text-left text-sm font-medium text-teal-800 underline" onClick={()=>set(defaults)}>Reset filters</button>
    </div>
    {q.isError ? <p className={card} role="alert">Can’t load conversions. <button className="underline" onClick={()=>q.refetch()}>Retry</button></p>
      : q.data ? <Results data={q.data} filters={filters}/> : <p role="status">Loading conversion data…</p>}
    <AppleConversions days={filters.days}/>
  </div>;
}

type AppleReport = {
  actions: {source:string;action:string;runners:number}[];
  confirmed: {trials:number;direct:number;converted:number;paid:number;mature:number;retained:number};
};

function AppleConversions({days}:{days:Filters["days"]}) {
  const q = useQuery<AppleReport>({queryKey:["/api/admin/apple-conversion?days="+days],staleTime:30000,retry:1});
  const c = q.data?.confirmed;
  const count = (source:string,action:string) =>
    q.data?.actions.find(a=>a.source===source && a.action===action)?.runners ?? 0;
  return <section className={card} data-testid="apple-conversion">
    <h3 className="text-xl font-bold">Apple · iPhone and iPad</h3>
    <p className={note}>Unique non-admin runners · {days==="1"?"Today":"Last "+days+" days"} ET. Only the date filter applies.</p>
    {q.isError ? <p role="alert">Apple data unavailable. <button className="min-h-11 underline" onClick={()=>q.refetch()}>Retry</button></p>
      : !c ? <p role="status">Loading Apple conversions…</p> : <>
      <dl className="my-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {([["Verified trials",c.trials],["Direct paid starts",c.direct],["Trial to paid",c.converted],["New paying runners",c.paid]] as const)
          .map(([label,value])=><div key={label}><dt className={note}>{label}</dt><dd className="text-2xl font-bold tabular-nums">{value}</dd></div>)}
      </dl>
      <p className={note}>Verified production transactions only, by purchase date. Excludes refunds, sandbox activity and repeat renewals. No historical backfill.</p>
      <p className="my-3 text-sm">Paid within 30 days of starting a trial: <Rate pair={{count:c.retained,total:c.mature}}/> · Only trials with 30 days of follow-up.</p>
      <h4 className="font-semibold">App activity · version 1.3 onward</h4>
      <div className="mt-2 grid gap-4 md:grid-cols-3">
        {([["strava","Strava report"],["garmin","Garmin report"],["plans","Other plan screens"]] as const)
          .map(([key,title])=><div key={key}>
            <h5 className="text-sm font-medium">{title}</h5>
            <dl>{[["result","Saw result"],["offer","Saw offer"],["select","Changed plan selection"],["purchase","Tapped purchase"],["dismiss","Dismissed"]]
              .filter(([event])=>key!=="plans" || !["result","dismiss"].includes(event))
              .map(([event,label])=><div key={event} className="flex justify-between gap-2 border-b py-2 text-sm">
                <dt>{label}</dt><dd className="font-medium tabular-nums">{count(key,event)}</dd>
              </div>)}</dl>
          </div>)}
      </div>
      <p className={note+" mt-3"}>Actions are not purchases. One runner may use multiple screens. Apple totals include all purchase paths.</p>
    </>}
  </section>;
}

function Results({data:d, filters}:{data:ConversionReport;filters:Filters}) {
  const c=d.current.counts, b=d.before.counts, a=d.after.counts;
  const kpi = filters.audience==="returning" ? c.conversion : c.newConversion;
  const baseline = filters.audience==="returning" ? b.conversion : b.newConversion;
  const latest = filters.audience==="returning" ? a.conversion : a.newConversion;
  const pending = (filters.audience==="returning"?c.visitors:c.newVisitors)-kpi.total;
  const steps:[string,number][] = [
    ["Saw first insight",c.actions.insight_visible],
    ["Opened run details",c.actions.analysis_requested],["Viewed free analysis",c.actions.analysis_visible],
    ["Completed analysis",c.actions.analysis_completed],["Saw next-run comparison",c.actions.next_run_visible],
    ["Saw sample week",c.actions.week_example_visible ?? 0],
    ["Viewed offer",c.actions.coaching_offer_visible],["Saw trial button",c.trialOffers],
    ["Opened offer verification",c.actions.intro_verify_opened ?? 0],
    ["Verification seen in original tab",c.actions.intro_verified ?? 0],
    ["Clicked checkout",c.actions.coaching_checkout_clicked],
    ["Checkout request failed",c.actions.checkout_failed ?? 0],
    ["Received checkout URL",c.actions.checkout_redirect ?? 0],
    ["Trials with billing email",c.billingEmails],
  ];
  const rates:[string,Pair,string][] = [
    ["Analysis engagement",c.engagement,"Viewed analysis / visitors since rollout"],
    ["Offer reach",c.interest,"Viewed offer after viewing analysis"],
    ["Offer click-through",c.intent,"Clicked after viewing the offer"],
    ["Checkout completion",c.completion,"Matched trials / trial-eligible checkouts"],
    ["Trial to paid",c.retention,"Paid invoice within 30 days / trials with full follow-up"],
  ];
  return <>
    <p className={note} role="status">{date(d.current.start)} to {date(d.asOf,true)} ET
      {d.trackingStart && d.current.start<d.trackingStart && " · First recorded visit "+date(d.trackingStart)}
      {!c.visitors && " · No matching visits. Try a wider window."}</p>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {([["Free visitors",c.visitors],["Viewed analysis",c.actions.analysis_visible],
        ["Clicked trial",c.trialClicks],["Started a trial",c.trials]] as const).map(([title,n])=>
        <div key={title} className={card}><div className={note}>{title}</div>
          <strong className="text-3xl tracking-tight text-slate-950">{n}</strong></div>)}
    </div>
    {c.garmin && (filters.provider==="all"||filters.provider==="garmin") && <article className={card} data-testid="garmin-conversion">
      <h3 className="font-semibold">Garmin only · first 7 days</h3>
      <p className={note}>Unique free visitors without Strava at their first dashboard visit in the selected window. Recent weeks are still filling in. Examples never count as personal reports.</p>
      <dl className="mt-3 grid gap-x-6 sm:grid-cols-2">
        {([["Visitors",c.garmin.visitors],["Waiting for a run",c.garmin.waiting],
          ["Explored a sample",c.garmin.samples],["Opened race predictor",c.garmin.predictor],
          ["Viewed personal report",c.garmin.reports],["Viewed report after waiting",c.garmin.afterWaiting],
          ["Opened run from report",c.garmin.opened],["Explored plans after report",c.garmin.plans],
          ["Created plan checkout",c.garmin.checkout],["Matched Stripe trial",c.garmin.trial]] as const)
          .map(([title,count])=><div key={title} className="flex justify-between gap-3 border-b py-2 text-sm">
            <dt>{title}</dt><dd className="font-semibold tabular-nums">{count}</dd>
          </div>)}
      </dl>
      <p className={note}>Report views require one second in view. The plan path requires report → plans → Garmin dashboard checkout → confirmed trial. Earlier page loads aren’t counted as views.</p>
    </article>}
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-teal-950 p-5 text-white">
      <div><h3 className="font-semibold">{filters.audience==="returning"?"Returning":"New"} runner → trial in 7 days</h3>
        <p className="text-sm text-teal-100">{kpi.total ? kpi.count+" of "+kpi.total+" with full follow-up" : "No completed weeks"} · {pending} pending</p></div>
      <strong className="text-3xl">{kpi.total ? pct(kpi) : pending ? "Pending" : "—"}</strong>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <article className={card}><h3 className="mb-3 font-semibold">Free analysis & offer</h3>
        {steps.map(([title,n])=><div key={title} className="mb-2">
          <div className="mb-1 flex justify-between gap-2 text-sm"><span>{title}</span><strong>{n}</strong></div>
          <div className="h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-700" style={{width:(c.visitors ? n/c.visitors*100 : 0)+"%"}}/></div>
        </div>)}
        <p className={note}>Checkout clicks: {c.trialClicks} trial · {c.monthlyClicks} monthly · {c.unclassifiedClicks} unclassified. Runners can skip steps.</p>
      </article>
      <article className={card}><h3 className="font-semibold">Step conversions</h3>
        {rates.map(([title,pair,hint])=><div key={title} className="border-b py-3 last:border-none">
          <div className="flex flex-wrap justify-between gap-1 text-sm font-semibold"><span>{title}</span><Rate pair={pair}/></div>
          <p className={note}>{hint}</p>
        </div>)}
        <p className={note}>{c.checkouts} started eligible checkout · {c.trials} Stripe trials · {c.paid} converted within 30 days.</p>
      </article>
    </div>
    <article className={card}><h3 className="font-semibold">Before & after · December 12 redesign</h3>
      <p className={note}>Fixed 14-day groups at 10:51 a.m. ET. The visit window above does not change these dates. Runner, screen and connection filters apply.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {([["Before",d.before],["After",d.after]] as const).map(([title,period])=>{
          const group=period.counts;
          const missing=title==="Before" && (filters.provider!=="all" || filters.device!=="all");
          return <div key={title} className="rounded-lg bg-slate-50 p-4">
            <strong>{title}{period.end>d.asOf ? " · In progress" : ""}</strong>
            <p className={note}>{date(period.start)} to {date(period.end)}</p>
            {missing?<p className={note}>No historical screen or connection data.</p>:<>
              <div className="mt-3 text-xl font-semibold"><Rate pair={group.conversion}/></div>
              <div className={note}>7-day trial rate · New: <Rate pair={group.newConversion}/></div>
              <p className="mt-2 text-sm">{group.visitors} visitors · {group.checkouts} checkouts · {group.trials} trials</p>
            </>}
          </div>;
        })}
      </div>
      <p className={"mt-3 "+note}>{d.comparable && baseline.total && latest.total
        ? "Observed change for "+(filters.audience==="returning"?"returning":"new")+" runners: "+((latest.count/latest.total-baseline.count/baseline.total)*100).toFixed(1)+" percentage points. Not a controlled experiment."
        : "No lift estimate yet. Both groups need full seven-day follow-up and comparable data."} The week before launch is excluded to prevent overlap.</p>
    </article>
    <article className={card}><h3 className="font-semibold">Where trials came from</h3>
      <table className="mt-3 w-full text-right text-sm tabular-nums"><thead><tr className="text-slate-600">
        <th className="text-left">Source</th><th>Checkouts</th><th>Trials</th><th>Paid</th></tr></thead>
        <tbody>{sources.map(key=><tr key={key} className="border-b"><th className="py-2 text-left font-medium">{labels[key]}</th>
          <td>{c.channels[key].checkouts}</td><td>{c.channels[key].trials}</td><td>{c.channels[key].paid}</td></tr>)}</tbody>
      </table>
      <p className={"mt-3 "+note}>Only visitors in this group. A runner can try several sources. Each first trial is credited once using Stripe’s source, with linked reminder emails taking priority. Paid follows the same subscription.</p>
    </article>
    {d.segments.length>0 && <article className={card}><h3 className="font-semibold">Runner segments</h3>
      <table className="mt-3 w-full text-right text-sm tabular-nums"><thead><tr className="text-slate-600">
        <th className="text-left">Group</th><th>Visitors</th><th>Trials</th><th>7-day rate</th></tr></thead>
        <tbody>{d.segments.map(row=><tr key={row.group+row.value} className="border-b">
          <th className="py-2 text-left font-medium"><span className="block text-xs text-slate-500 sm:inline">{labels[row.group]} </span>{labels[row.value]}</th>
          <td>{row.visitors}</td><td>{row.trials}</td><td><Rate pair={row.rate}/></td>
        </tr>)}</tbody>
      </table>
    </article>}
    <details className={card}><summary className="cursor-pointer font-semibold">How to read the numbers</summary>
      <div className={note+" mt-3 space-y-2"}>
        <p>Non-admin accounts only. New means the first recorded free dashboard visit was in this window and within seven days of signup. All others are returning. Screen and linked accounts are taken at entry. Mobile means under 768 px. Missing history stays unknown.</p>
        <p>Activity totals count each runner once per step within seven days of any qualifying visit. Rates labeled 7-day use only the first visit in each group and exclude unfinished weeks. Dashes mean no eligible denominator.</p>
        <p>Analysis and offer views require at least half the content on screen for one second. These signals began December 12; trial vs monthly click and segment tracking began later that day. Earlier activity cannot be reconstructed.</p>
        <p>Checkouts are trial-eligible Stripe sessions, not button taps. Completion matches checkout and subscription references. {c.legacyMatches} older matches used the same account and source in order. Paid requires a positive Stripe payment for the same subscription within 30 days. Payment, billing email and trial-button visibility signals start with the new inline report; earlier records are not backfilled.</p>
      </div>
    </details>
  </>;
}
