import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { strideReplay, strideReplayLink } from "@shared/strideReplay";
import { APP_STORE_URL, APP_STORE_LINK_REL } from "@shared/iosAppContent";
import { access, positiveTotal } from "@shared/acquisition";
import { SEO } from "@/components/SEO";
import Footer from "@/components/Footer";
import PublicHeader from "@/components/PublicHeader";
import { RunnerExample, AnalyzeLink } from "@/components/RunnerExample";
import { signal } from "@/lib/acquisitionEvents";

function PlatformProof(){
  const {data} = useQuery<{totalActivities:number;asOf?:string}>({queryKey:["/api/platform-stats"],staleTime:300000,retry:false});
  if (!positiveTotal(data?.totalActivities) || !data?.asOf || !Number.isFinite(Date.parse(data.asOf))) return null;
  return <p className="mt-4 text-sm text-slate-600">{data.totalActivities.toLocaleString()} activities recorded on RunAnalytics as of {new Date(data.asOf).toLocaleDateString()}.</p>;
}
const link="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 text-teal-800";
export default function LandingPage(){
  useEffect(()=>signal("/","home"),[]);
  return <><SEO structuredData={{"@context":"https://schema.org","@graph":[
    {"@type":"Organization","@id":"https://aitracker.run/#publisher",name:"RunAnalytics",url:"https://aitracker.run/"},
    {"@type":"SoftwareApplication","@id":"https://aitracker.run/#app",name:"RunAnalytics",url:"https://aitracker.run/",applicationCategory:"HealthApplication",operatingSystem:"Web, iOS, iPadOS",publisher:{"@id":"https://aitracker.run/#publisher"},description:"Review runs, estimate race times and plan your next session.",offers:{"@type":"Offer",name:"Free account",price:0,priceCurrency:"USD",url:"https://aitracker.run/pricing"}}
  ]}} title="What Should I Run Tomorrow? | RunAnalytics Running Coach"
    description="See a sample run analysis, compare your pace with recent runs and plan tomorrow’s effort. Record for free on iPhone or use Strava and Garmin Connect."
    url="https://aitracker.run/"/>
    <PublicHeader/><main>
    <section className="border-b bg-gradient-to-br from-orange-50 via-white to-teal-50">
      <div className="mx-auto grid max-w-6xl items-center gap-7 px-5 py-8 sm:px-8 sm:py-14 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-20">
        <div><h1 className="max-w-xl text-4xl font-bold tracking-tight text-charcoal sm:text-6xl">Know what to run <span className="text-orange-700">tomorrow.</span></h1>
          <p className="mt-4 max-w-lg text-lg leading-relaxed text-slate-700">See what changed on your last run, how it compares with recent efforts and what to try next.</p>
          <a className="my-4 inline-flex min-h-12 items-center gap-3 rounded-lg bg-orange-700 px-5 py-3 font-semibold text-white hover:bg-orange-800" href="/sample-run-analysis">See a sample run analysis <ArrowRight size={18} aria-hidden="true"/></a>
          <div className="flex flex-wrap gap-x-5"><a href={APP_STORE_URL} rel={APP_STORE_LINK_REL} className={link}>Record for free on iPhone</a><a href="/tools" className={link}>Use free calculators</a></div>
        </div>
        <div><RunnerExample/><div className="mt-2 px-1"><AnalyzeLink source="/"/></div></div>
      </div>
    </section>
    <div className="mx-auto max-w-6xl space-y-12 px-5 py-12 sm:px-8">
      <section><h2 className="text-3xl font-bold tracking-tight">What do you want to know?</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          <div><h3 className="text-lg font-bold">What should I run tomorrow?</h3><p className="mt-2">See when a lighter day makes sense after a long effort.</p><a className={link} href="/sample-run-analysis#long">Read a long-run example</a></div>
          <div><h3 className="text-lg font-bold">Am I getting better?</h3><p className="mt-2">{access.score}</p><a className={link} href="/features">Explore your training metrics</a></div>
          <div><h3 className="text-lg font-bold">Am I ready for my race?</h3><p className="mt-2">Set a goal pace, then compare it with a recent race. A target alone can’t tell you if you’re ready.</p><a className={link} href="/running-pace-calculator">Calculate your race pace</a></div>
        </div>
      </section>
      <section id="running-sources" className="rounded-2xl bg-slate-50 p-6"><h2 className="text-2xl font-bold">Keep tracking the way you like</h2>
        <dl className="my-4 divide-y">{[["iPhone & iPad","/ios-app",access.account],["Strava","/strava",access.strava],["Garmin Connect","/garmin",access.garmin]].map(([name,url,value])=>
          <div className="grid items-start gap-x-6 py-3 md:grid-cols-[12rem_1fr]" key={url}><dt><a className={link} href={url}>{name}</a></dt><dd className="py-2">{value}</dd></div>)}</dl>
        <a className={link} href="/integrations">Compare connection options</a></section>
      <section aria-labelledby="free-running-tools"><h2 id="free-running-tools" className="mb-4 text-2xl font-bold">Free running tools</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[[ "/running-pace-calculator","Running pace calculator"],["/tools/race-split-calculator","Race day splits"],["/tools/race-predictor","Race time predictor"],["/tools/training-pace-calculator","Training pace ranges"],["/tools/shoes/compare","Compare running shoes"]].map(([url,label])=>
            <a className="flex items-center justify-between rounded-xl border p-5 font-semibold hover:border-orange-600" key={url} href={url}>{label}<ArrowRight size={16} aria-hidden="true"/></a>)}
          <a {...strideReplayLink} data-testid="link-home-stridereplay" ><div className="bg-teal-50 h-full rounded-xl border border-teal-200 p-5 text-teal-950"><strong>{strideReplay.title} · External <ArrowUpRight className="inline" size={17} aria-hidden="true"/></strong><p className="text-sm">{strideReplay.description}</p></div></a>
        </div><a className={link} href="/tools">Explore all running tools</a></section>
      <section><h2 className="text-2xl font-bold">Stay free or get ongoing coaching</h2>
        <p className="mt-3 max-w-3xl">Start with a calculator or your first eligible Strava analysis. Choose Premium if you want to review each new run, ask follow-up questions or build a training plan.</p>
        <div className="flex flex-wrap gap-x-6"><a href="/pricing" className={link}>Compare free and Premium</a><a className={link} href="/proactive-running-coach">Explore coaching on WhatsApp</a><a className={link} href="/compare">Compare running apps</a><a className={link} href="/training-recap">Preview a weekly recap</a></div>
        <PlatformProof/></section>
    </div></main><Footer/></>;
}
