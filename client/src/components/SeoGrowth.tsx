import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
type Period="current"|"previous";
type Account={period:Period;path:string;ref:string;signups:number;paid:number;trials:number;mature:number};
type EventRow={period:Period;event:string;source:string;kind:string;n:number};
type Job={key:string;state:string;reason?:string;checked?:number;total?:number;alerts?:number;providers?:{searchConsole:string;dataForSEO:string};ranked?:{query:string;position:number;observed:string;url:string}[]};
type Check={keyword:string;week:string;prompt?:string;google?:{ours:{position:number;path:string}[];depth:number;otherPage:boolean;overlap:boolean;leaders:string[];overview?:{cited:boolean|null;links:string[]}};assistant?:{model:string;mentioned:boolean;cited:boolean;links:string[];competitors:string[]}};
type Report={start:string;prior:string;end:string;asOf:string;accounts:Account[];events:EventRow[];history:Job[];visibility:Check[];watch:string[][];configured:{searchConsole:boolean}};
const box="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3";
const note="text-sm text-slate-600";
const grid="w-full text-left text-sm [&_td]:py-3 [&_td]:pr-4 [&_th]:pr-4 [&_th]:pb-2 [&_tr]:border-b";
const label=(s:string)=>s.startsWith("ai:")?"AI · "+s.slice(3):s;
function citations(urls:string[]){
 return urls.filter(u=>u.startsWith("https://")).map((url,i)=><a className="block break-all py-1 text-teal-800 underline" key={i} href={url} target="_blank" rel="noreferrer">{url.split("/")[2]}</a>);
}
export function SeoGrowth(){
 const [days,setDays]=useState(28),[channel,setChannel]=useState("all");
 const {data:d,isLoading,isError,refetch}=useQuery<Report>({queryKey:["/api/admin/seo/growth?days="+days],staleTime:60000,retry:false});
 if(isLoading)return <p role="status">Loading search and subscription data…</p>;
 if(isError||!d)return <div role="alert">Growth data unavailable. <Button onClick={()=>refetch()}>Retry</Button></div>;
 const accounts=d.accounts.filter(a=>channel==="all"||a.ref===channel);
 const total=(p:Period,key:"paid"|"signups"|"trials"|"mature")=>accounts.reduce((n,a)=>n+(a.period===p?a[key]:0),0);
 const arrivals=(p:Period)=>d.events.filter(e=>e.period===p&&e.event==="search_arrival"&&(channel==="all"||e.source===channel)).reduce((n,e)=>n+e.n,0);
 const weeks=Array.from(new Set(d.visibility.map(c=>c.week)));
 const checks=d.visibility.filter(c=>c.week===weeks[0]);
 const ai=checks.filter(c=>c.assistant);
 const snapshots=d.history.filter(j=>j.ranked);
 const latest=d.history.find(j=>j.key.startsWith("weekly:"));
 const sources=Array.from(new Set([...d.accounts.map(a=>a.ref),...d.events.filter(e=>e.event==="search_arrival").map(e=>e.source)]));
 return <div className="space-y-5">
 <header className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold">SEO &amp; AI Growth</h2>
 <label className="text-sm">Acquisition window <select className="rounded-lg border p-2" value={days} onChange={e=>{setDays(Number(e.target.value));setChannel("all")}}><option value={7}>7 days</option><option value={28}>28 days</option></select></label></header>
 <section className={box}>
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">New accounts from search</h3>
 <select aria-label="Acquisition source" value={channel} onChange={e=>setChannel(e.target.value)} className="rounded-lg border p-2 text-sm"><option value="all">All sources</option>{sources.map(s=><option value={s} key={s}>{label(s)}</option>)}</select></div>
 <p className={note}>{days} complete UTC days from {d.start} vs. {d.prior}. Outcomes through {d.asOf.slice(0,10)}.</p>
 <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{(["signups","trials","paid","mature"] as const).map((k,i)=><div key={k} className="rounded-lg bg-slate-50 p-3"><p className={note}>{["Signups","Stripe trials","Paid in 30d","30d observed"][i]}</p><strong className="block text-2xl tabular-nums">{total("current",k)}</strong><small>Prior: {total("previous",k)}</small></div>)}</div>
 <p className={note}>Tracked arrivals: {arrivals("current")||"None recorded"} · prior: {arrivals("previous")||"None recorded"}. First-touch tracking is partial. Arrivals and AI attribution begin with this release. Trials and paid invoices count distinct accounts within 30 days of signup. Recent cohorts are incomplete.</p>
 <div className="overflow-auto"><table className={grid}><thead><tr><th>Landing page</th><th>Source</th><th>Signups</th><th>Trials</th><th>Paid</th></tr></thead><tbody>
 {accounts.filter(a=>a.period==="current").sort((a,b)=>b.signups-a.signups).map(a=><tr key={a.path+a.ref}><td className="break-all">{a.path}</td><td>{label(a.ref)}</td><td>{a.signups}</td><td>{a.trials}</td><td>{a.paid}</td></tr>)}</tbody></table></div>
 {!total("current","signups")&&<p>No attributed signups in this window.</p>}</section>
<section className={box}><h3 className="font-semibold">Tool use · all sources, {days} days</h3>
 <p className={note}>Event counts, not unique runners. Guide loads are not calculations. Views and interactions start with this release.</p>
 <div className="overflow-auto"><table className={grid}><thead><tr><th>Tool</th><th>Views</th><th>Actions</th><th>Calculated</th><th>Result seen</th><th>Offer clicks</th></tr></thead>
 <tbody>{Array.from(new Set(d.events.filter(e=>e.period==="current"&&e.event!=="search_arrival").map(e=>e.source))).map(s=>{
   const n=(event:string,kind="")=>d.events.find(e=>e.source===s&&e.event===event&&e.period==="current"&&e.kind===kind)?.n||0;
   const guide=s==="shoe_guide_result";
   return <tr key={s}><td>{s.replace(/_result$/,"").replaceAll("_"," ")}</td><td>{n("tool_viewed")+(guide?n("tool_completed"):0)}</td><td>{n("tool_action")}</td><td>{guide?"—":n("tool_completed")}</td><td>{n("tool_action","visible")}</td><td>{n("offer_clicked")}</td></tr>})}</tbody></table></div></section>
 <section className={box}><h3 className="font-semibold">Weekly search &amp; AI visibility</h3>
 <p className={note}>US English · Google desktop, first 30 results requested. {weeks[0]?"Week of "+weeks[0]:"Awaiting first checks"}. Select a query for sources and competing pages.</p>
 <div className="grid gap-3 sm:grid-cols-3">{[["Google top 10",checks.filter(c=>c.google?.ours.some(o=>o.position<=10)).length,checks.filter(c=>c.google).length],["OpenAI mentions",ai.filter(c=>c.assistant?.mentioned).length,ai.length],["OpenAI citations",ai.filter(c=>c.assistant?.cited).length,ai.length]].map(([title,n,count])=><div key={title} className="rounded-lg bg-slate-50 p-3"><span className={note}>{title}</span><strong className="block text-xl">{count?n+" / "+count:"Pending"}</strong><progress aria-label={String(title)} className="w-full accent-teal-700" value={Number(n)} max={Number(count)||1}/></div>)}</div>
 <p className={note}>Successful checks only. A mention is not an endorsement. Rank is the first aitracker.run URL. “Outside” refers to the results returned, not the entire index.</p>
 {d.watch.map(([keyword,owner,prompt])=>{
 const check=checks.find(c=>c.keyword===keyword),g=check?.google,a=check?.assistant;
 const last=d.visibility.find(c=>c.keyword===keyword&&c.week===weeks[1])?.google;
 const snapshot=snapshots[0]?.ranked?.find(r=>r.query===keyword);
 return <details key={keyword} className="border-b pb-2"><summary className="cursor-pointer py-2 font-medium">{keyword} · {g?(g.ours.length?"#"+g.ours[0].position:"Outside "+g.depth):check?"Unavailable":"Pending"} {last?.ours.length?"(prior #"+last.ours[0].position+")":""}
 {(g?.overlap||g?.otherPage)&&<span className="ml-2 text-amber-800">Review landing page</span>}</summary>
 <div className="space-y-2 break-words text-sm"><p>Intended page: {owner}</p>
 {snapshot&&<p>DataForSEO Labs: #{snapshot.position} on {snapshot.observed?.slice(0,10)} · {snapshot.url}</p>}
 {g&&<><p>Ranking pages: {g.ours.map(o=>o.path+" #"+o.position).join(", ")||"None observed"}</p>
 <p>Top results</p>{citations(g.leaders)}
 <p>AI Overview: {!g.overview?"Not observed":g.overview.cited===null?"No references available":g.overview.cited?"Cited":"Not cited"}</p>{citations(g.overview?.links||[])}</>}
 {prompt&&<><p>{prompt}</p>{a?<><p>{a.model} with web search · {a.mentioned?"Mentioned":"Not mentioned"} · {a.cited?"Cited":"Not cited"}</p><p>Other brands detected: {a.competitors.join(", ")||"None"}</p>{citations(a.links)}</>:<p>Answer unavailable</p>}</>}</div></details>})}
 </section>
 <section className={box}><h3 className="font-semibold">Autopilot health</h3>
 <p>Search Console: {d.configured.searchConsole?latest?.providers?.searchConsole||"Awaiting data":"Not connected. CTR optimization paused."}</p>
 <p>DataForSEO Labs: {latest?.providers?.dataForSEO||"Pending"} · {latest?.ranked?.length??"No"} rankings in latest snapshot. Observation dates vary.</p>
 {d.history.slice(0,12).map(j=><div className="flex flex-wrap justify-between gap-2 border-t pt-2 text-sm" key={j.key}><span>{j.key.replace(":"," · ")}</span><span className="break-all">{j.state} {j.reason} {j.total!=null&&j.checked+"/"+j.total} {j.alerts!=null&&j.alerts+" sitemap alerts"}</span></div>)}</section>
 </div>
}
