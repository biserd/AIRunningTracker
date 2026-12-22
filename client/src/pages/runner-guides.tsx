import { GuideCalculator } from "@/components/GuideCalculator";
import {EditorialContext} from "@/lib/editorialContext";
import {useContext,useEffect} from "react";
import {useLocation} from "wouter";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { SEO } from "@/components/SEO";
import { signal } from "@/lib/acquisitionEvents";
import { dateLabel,runnersGuides,alternatives } from "@shared/runnerGuides";
import { access } from "@shared/acquisition";

const vendors={
  strava:{
    name:"Strava", reason:"Choose Strava if sharing activities with friends and exploring routes matter more than deciding what to do tomorrow.",
    setup:"Record in Strava or connect a compatible device. Keep your feed there. In RunAnalytics, sign in, authorize Strava separately and inspect an imported effort.",
    terms:"Recording and sharing are free. The Strava subscription adds advanced analysis, segment leaderboards and route tools. US individual pricing: $11.99/month or $79.99/year before tax. Strava + Runna is a different bundle.",
    sources:[["Subscription features","https://support.strava.com/en-us/articles/15402044-what-features-are-included-in-a-strava-subscription"],["Regional pricing","https://www.strava.com/pricing"]],
    situation:"For a hilly group run, use Strava to check segments and friends’ efforts. For your own next session, compare against similar runs, not the fastest person in the group. RunAnalytics does not replace your social feed."
  },
  runna:{
    name:"Runna", reason:"Choose Runna when the most important thing is seeing the next workout in a structured race plan.",
    setup:"Set your race goal and schedule in Runna. For a second look at a completed effort, use a single synced Strava copy in RunAnalytics. The two training plans do not synchronize.",
    terms:"Runna advertises personalized plans with a first week free on eligible offers. Its dollar pricing page lists $19.99/month or $119.99/year. Don’t assume a beginner plan stays free. Check your existing bundle before buying.",
    sources:[["Plans and terms","https://www.runna.com/en-gb/pricing"],["Beginner plans","https://support.runna.com/en/articles/15396688-new-to-running-and-return-to-running-plans"],["Strava bundle","https://support.runna.com/en/articles/11626438-strava-runna-subscription-guide"]],
    situation:"If you want a schedule leading to a race, start with the plan. If yesterday’s session felt unexpectedly hard, review what changed before adding another workout. Use one schedule rather than stacking both."
  },
  "garmin-connect":{
    name:"Garmin Connect",reason:"Choose Garmin Connect for device setup, watch history and Garmin’s own health and activity reporting.",
    setup:"Pair a compatible device with Garmin Connect and sync it. If you want another view, connect Garmin separately in RunAnalytics settings. You can decline optional health sharing.",
    terms:"Core features remain free. Garmin announced optional Garmin Connect+ with additional insights and dashboards at US launch prices of $6.99/month or $69.99/year after a 30-day trial. Confirm today’s terms in Garmin Connect.",
    sources:[["Garmin’s US announcement","https://www.garmin.com/en-US/newsroom/press-release/wearables-health/elevate-your-health-and-fitness-goals-with-garmin-connect/"]],
    situation:"For a watch-only history, start in Garmin Connect. Paying for RunAnalytics will not turn direct Garmin data into AI coaching. A separate eligible Strava history can support those features."
  }
};
const link="font-semibold underline text-teal-800 underline-offset-4 inline-block py-2";
const heading="font-bold text-2xl mt-8 mb-2 tracking-tight";
export default function RunnerGuides(){
 const [location]=useLocation(), path=location.replace(/\/$/,"");
 const edition=useContext(EditorialContext);
 const guide=edition.guide ?? runnersGuides.find(g=>path==="/blog/"+g.slug);
 const match=alternatives.find(id=>path==="/compare/"+id+"-vs-runanalytics");
 const vendor=match&&vendors[match];
 const article=path.startsWith("/blog/");
 const title=guide?.title||(vendor?vendor.name+" vs RunAnalytics":article?"Best Strava analytics tools for runners in 2026":"Compare running apps by the job you need");
 const description=guide?.description||vendor?.reason||(article?"Compare free and paid ways to analyze Strava efforts, plan training or review a Garmin run, with cost examples and official sources.":"Decide whether to keep your current tracker, add coaching or choose a structured plan. Compare Strava, Garmin Connect, Runna and RunAnalytics.");
 useEffect(()=>signal(path,article?"guide":"comparison"),[path,article]);
 return <><SEO title={title+(vendor?" | Plans, sources and setup":" | RunAnalytics")} description={description} url={"https://aitracker.run"+path} structuredData={guide?{"@context":"https://schema.org","@type":"Article",headline:title,description,datePublished:guide.published,author:{"@type":"Organization",name:"RunAnalytics"},mainEntityOfPage:"https://aitracker.run"+path}:undefined}/>
 <PublicHeader/><main className="mx-auto max-w-3xl px-5 py-8 leading-7 text-slate-900">
 <a className={link} href={vendor?"/compare":"/blog"}>{vendor?"Compare running apps":"Runner guides"}</a>
 <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mt-4">{title}</h1>
 <p className="mt-4 text-lg">{description}</p>
 {match==="runna"&&<section className="my-6 rounded-xl border border-orange-200 bg-orange-50 p-5">
   <h2 className="text-xl font-bold">Is RunAnalytics a good Runna alternative?</h2>
   <p className="mt-2">If you want to know why yesterday’s run felt harder and how to adjust tomorrow, try the <a className={link} href="/ai-running-coach">AI running coach</a>. If your main priority is following a structured race schedule, start by comparing the workout plans below.</p>
   <p className="mt-2"><a className={link} href="/sample-run-analysis">Read a sample run review</a> without signing in, then <a className={link} href="/pricing">compare free access and Premium</a>.</p>
 </section>}
 {guide?.slug==="ai-running-coach-vs-training-plan"&&<p className="mt-4">Want to see a follow-up question in action? <a className={link} href="/ai-running-coach">Try the RunAnalytics AI running coach</a>.</p>}
 <p className="mt-4 text-sm text-slate-600">By RunAnalytics · {guide?"Published "+dateLabel(guide.published):"Last checked December 12, 2026"}. {guide?"Examples use fictional runs.":"We sell RunAnalytics Premium. This comparison uses vendor documentation, not hands-on ratings. Prices, taxes, trials and availability vary by region, store and account."}</p>
 {guide?<>{edition.guide&&<GuideCalculator guide={guide} key={guide.slug}/>}
   {guide.sections.map(([head,body])=><section key={head}><h2 className={heading}>{head}</h2><p>{body}</p></section>)}
   <a className={link+" mt-5"} href={guide.tool[0]}>{guide.tool[1]}</a>
   {guide.sources?.length ? <section><h2 className={heading}>Sources</h2><ul>{guide.sources.map(([url,label])=><li key={url}><a className={link} href={url}>{label}</a></li>)}</ul></section> : null}</>:<>
   {alternatives.filter(id=>!match||id===match).map(id=>{
     const entry=vendors[id];
     return <section key={id}>
       <h2 className={heading}>{entry.name}</h2>
       {!vendor&&<p>{entry.reason}</p>}
       <p className="mt-2">{entry.terms}</p>
       <div className="flex flex-wrap gap-x-5 text-sm">{entry.sources.map(([text,url])=><a className={link} href={url} key={url}>{text}</a>)}</div>
       {vendor?<><h2 className={heading}>How to use them together</h2><p>{entry.setup}</p>
         <h2 className={heading}>Which one fits this run?</h2><p>{entry.situation}</p></>:
         <a className={link} href={"/compare/"+id+"-vs-runanalytics"}>{entry.name} vs RunAnalytics</a>}
     </section>})}
   {!vendor&&<><h2 className={heading}>Intervals.icu for self-directed analysis</h2>
     <p>If you like examining intervals and training load yourself, the free core includes activity analysis and fitness trends with Strava and Garmin sync. Supporter extras are listed at $4/month. <a className={link} href="https://www.intervals.icu/pricing/">Intervals.icu features and cost</a></p></>}
   <h2 className={heading}>What RunAnalytics adds</h2>
   <p>Use a post-run comparison when your question is what to do next. For instance, if a familiar easy loop was 12 seconds/km faster but felt harder, a sensible next step might be a conversational outing rather than increasing the target again.</p>
   <a className={link} href="/sample-run-analysis">Inspect the evidence for that example</a>
   <p>{access.strava}</p><p className="mt-3">{access.garmin}</p>
   <p className="mt-3">{access.account} No account needed for manual calculations. <a className={link} href="/pricing">Check web prices and eligibility</a>. Subscriptions are separate and renew until canceled.</p>
   <a className={link} href="/integrations">Choose a data connection</a>
 </>}
 <nav className="mt-7 border-t flex gap-x-5 flex-wrap" aria-label="Related guides">
 {[...(edition.links??[]), ...runnersGuides.filter(g=>g.slug!==guide?.slug).slice(0,4)].map(g=><a key={g.slug} className={link} href={"/blog/"+g.slug}>{g.title}</a>)}
 <a className={link} href="/blog/how-to-improve-running-pace">Why pace slows down</a>
 <a className={link} href="/marathon-pace-chart">Print a marathon chart</a>
 <a className={link} href="/running-pace-calculator">Calculate your pace</a>
 {path!=="/compare"&&<a className={link} href="/compare">Compare running apps</a>}</nav>
 </main><Footer/></>;
}
