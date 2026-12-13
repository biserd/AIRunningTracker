import {access,authFor} from "@shared/acquisition";
import React from 'react';
import { Link } from 'wouter';
import { Activity, ArrowRight, CheckCircle, ChevronDown, ShieldCheck, Watch } from 'lucide-react';
import PublicHeader from '@/components/PublicHeader';
import Footer from '@/components/Footer';
import RunningSources from '@/components/RunningSources';
import { SEO } from '@/components/SEO';
import { useAuth } from '@/hooks/useAuth';
import { runningSources, type RunningSource } from '@shared/runningSources';
import { GarminResources } from './garmin-guides';

export default function IntegrationsPage() {
  return <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-orange-50">
    <SEO title="Garmin & Strava Running Connections | RunAnalytics" description="Compare Garmin run summaries and optional recovery trends with synced Strava history for analytics and AI coaching. See supported connections." url="https://aitracker.run/integrations"/>
    <PublicHeader/><main>
      <section className="mx-auto max-w-4xl px-6 pb-2 pt-16 text-center sm:pt-20"><p className="mb-4 text-sm font-semibold uppercase tracking-widest text-orange-700">Made for the way you record</p><h1 className="mb-6 text-4xl font-bold leading-tight text-charcoal sm:text-5xl">Your watch. Your running app.<br/><span className="text-orange-700">Your choice of connection.</span></h1><p className="text-lg leading-relaxed text-gray-600">Keep your familiar recording routine. Connect Garmin or Strava, or both, to one RunAnalytics account. The available data and features differ by source.</p></section>
      <RunningSources/>
      <GarminResources/>
      <section className="mx-auto max-w-6xl px-6 pb-16"><div className="rounded-2xl bg-charcoal p-6 text-white sm:p-10"><h2 className="mb-4 text-2xl font-bold">Which connection should I choose?</h2><div className="grid gap-6 md:grid-cols-2"><div><h3 className="mb-2 text-lg font-semibold">I want Garmin run and recovery summaries</h3><p className="mb-4 text-gray-300">Use the direct Garmin connection for new run summaries. Enable the separate Recovery dashboard if you also want available health and sleep trends. Strava is not required.</p><Link className="inline-flex min-h-11 items-center gap-2 font-semibold text-orange-200 hover:underline" href="/garmin">Explore Garmin sync <ArrowRight size={17} aria-hidden="true"/></Link></div><div><h3 className="mb-2 text-lg font-semibold">I want history-based analytics and coaching</h3><p className="mb-4 text-gray-300">Use Strava, including runs recorded on your Garmin watch and shared to Strava. Eligible Premium access is required for paid features.</p><Link className="inline-flex min-h-11 items-center gap-2 font-semibold text-orange-200 hover:underline" href="/strava">Explore Strava analytics <ArrowRight size={17} aria-hidden="true"/></Link></div></div></div></section>
      <PrivacyStrip/>
    </main><Footer/>
  </div>;
}

function PrivacyStrip() { return <section className="mx-auto flex max-w-6xl flex-col gap-5 px-6 pb-16 sm:flex-row sm:items-start"><ShieldCheck aria-hidden="true" className="h-9 w-9 shrink-0 text-orange-700"/><div><h2 className="mb-2 text-xl font-bold text-charcoal">A connection you control</h2><p className="max-w-3xl leading-relaxed text-gray-600">Authorize each provider yourself. Review connection status and disconnect from Settings. Read our <Link className="text-orange-700 underline" href="/privacy">privacy policy</Link> for details about stored data, AI processing and account deletion.</p></div></section>; }

export function SourceLanding({sourceKey}: {sourceKey: RunningSource}) {
  const source = runningSources[sourceKey], garmin = sourceKey === 'garmin';
  const { isAuthenticated } = useAuth();
  const Icon = garmin ? Watch : Activity;
  const schema = { '@context':'https://schema.org', '@graph':[
    { '@type':'WebPage', name:source.title, description:source.description, url:'https://aitracker.run'+source.path },
    { '@type':'FAQPage', mainEntity: source.faqs.map(f => ({ '@type':'Question', name:f.question, acceptedAnswer:{ '@type':'Answer', text:f.answer } })) },
    { '@type':'BreadcrumbList', itemListElement:[{ '@type':'ListItem', position:1, name:'Connections', item:'https://aitracker.run/integrations' },{ '@type':'ListItem', position:2, name:source.name, item:'https://aitracker.run'+source.path }] },
  ] };
  return <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-orange-50">
    <SEO title={source.title} description={source.description} url={'https://aitracker.run'+source.path} structuredData={schema}/>
    <PublicHeader/><main>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-12 sm:py-20 lg:grid-cols-2">
        <div><Link href="/integrations" className="mb-6 inline-flex min-h-11 items-center text-sm font-medium text-gray-600 hover:text-orange-700">← All running connections</Link><p className="mb-4 text-sm font-semibold uppercase tracking-widest text-orange-700">{source.label}</p><h1 className="mb-6 text-4xl font-bold leading-tight text-charcoal sm:text-5xl">{source.headline}</h1><p className="mb-7 text-lg leading-relaxed text-gray-600">{source.intro}</p>
          <Link href={isAuthenticated ? source.destination : authFor(garmin?'/settings#garmin':'/dashboard')} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-orange-700 px-6 py-3 font-semibold text-white shadow-sm hover:bg-orange-800">{isAuthenticated ? source.cta : 'Get started with '+source.name}<ArrowRight size={18} aria-hidden="true"/></Link>
          <p className="mt-4 text-sm text-gray-600">{garmin ? 'Connect from web Settings after sign-in. Strava is not required.' : access.strava}</p>
          {!garmin && <a className="mt-3 inline-block py-3 font-semibold text-teal-800 underline" href="/sample-run-analysis">See a sample run analysis</a>}
          {garmin && <div className="mt-5 flex flex-wrap gap-x-5"><Link href="/garmin/setup" className="inline-flex min-h-11 items-center font-semibold text-orange-700 underline">Step-by-step setup</Link><Link href="/garmin/recovery" className="inline-flex min-h-11 items-center font-semibold text-orange-700 underline">Sleep and HRV dashboard</Link></div>}
        </div>
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-lg sm:p-8"><span className="mb-6 inline-flex rounded-2xl bg-orange-50 p-4 text-orange-700"><Icon size={34} aria-hidden="true"/></span><h2 className="mb-3 text-2xl font-bold text-charcoal">{source.benefit}</h2><p className="mb-6 leading-relaxed text-gray-600">{source.summary}</p>
          <ol className="space-y-3" aria-label="Data flow">{[garmin?'Record on your Garmin':'Record and upload to Strava',garmin?'Sync with Garmin Connect':'Authorize and sync to RunAnalytics',garmin?'Review your private summary feed':'Review your history and ask your coach'].map((s,i)=><li key={s} className="flex items-center gap-3 rounded-xl bg-gray-50 p-4 text-sm font-medium text-gray-800"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-800">{i+1}</span>{s}</li>)}</ol>
          <p className="mt-6 text-xs text-gray-500">Connection overview, not a screenshot or sample account.</p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-6 pb-12"><div className="rounded-2xl border border-orange-200 bg-orange-50 p-6"><h2 className="mb-2 text-lg font-bold text-orange-950">What’s included today</h2><p className="leading-relaxed text-orange-950">{source.scope}</p>{garmin && <p className="mt-3 text-sm text-orange-950">Want coaching based on your Garmin-recorded runs today? If those runs also sync to Strava, <Link href="/strava" className="font-semibold underline">connect Strava for analytics and coaching</Link>.</p>}</div></section>
      <section className="mx-auto max-w-6xl px-6 py-8"><h2 className="mb-8 text-3xl font-bold text-charcoal">{garmin?'A simpler place for the essentials.':'From recorded miles to useful insight.'}</h2><div className="grid gap-6 md:grid-cols-3">{source.details.map(d=><article key={d.title} className="rounded-2xl border border-gray-200 bg-white p-6"><CheckCircle aria-hidden="true" className="mb-4 h-6 w-6 text-orange-700"/><h3 className="mb-3 text-xl font-bold text-charcoal">{d.title}</h3><p className="leading-relaxed text-gray-600">{d.text}</p></article>)}</div></section>
      {garmin && <section id="recovery" className="mx-auto max-w-6xl px-6 pt-12"><div className="rounded-3xl border border-teal-200 bg-teal-50 p-6 sm:p-10"><p className="mb-3 text-sm font-semibold uppercase tracking-widest text-teal-800">Optional · Separate health consent</p><h2 className="mb-4 text-3xl font-bold text-charcoal">See the nights behind your running days.</h2><p className="mb-6 max-w-3xl leading-relaxed text-gray-700">Explore available sleep duration, stages and score, overnight HRV, resting heart rate, stress and Body Battery in your private Recovery dashboard. Review 7- or 28-day trends and personal baselines when enough readings are available.</p><ul className="mb-6 grid gap-3 text-sm text-gray-700 sm:grid-cols-2"><li>• Requires Garmin health permission and a separate opt-in</li><li>• New summaries only; device and sensor support varies</li><li>• Health summaries retained for up to 90 days</li><li>• Export, or stop health sync and delete imported data</li></ul><p className="mb-6 text-sm leading-relaxed text-gray-700">Health data stays outside AI coaching, messaging and Strava. Missing readings stay missing. These wearable estimates are not medical advice or a guarantee that you’re ready to train.</p><div className="flex flex-wrap items-center gap-5"><Link href={isAuthenticated?'/recovery':authFor('/recovery')} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-teal-800 px-6 font-semibold text-white hover:bg-teal-900">Explore my recovery <ArrowRight size={17} aria-hidden="true"/></Link><Link href="/privacy#garmin-health" className="py-3 text-sm font-semibold text-teal-900 underline">Read the health and sleep privacy notice</Link></div></div></section>}
      <section id="setup" className="mx-auto max-w-6xl px-6 py-16"><h2 className="mb-8 text-3xl font-bold text-charcoal">Connect in three steps</h2><ol className="grid gap-8 md:grid-cols-3">{source.steps.map((s,i)=><li key={s.title}><span className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-800">{i+1}</span><h3 className="mb-3 text-xl font-bold text-charcoal">{s.title}</h3><p className="leading-relaxed text-gray-600">{s.text}</p></li>)}</ol>{garmin && <p className="mt-8 text-sm text-gray-600">For health and sleep: after connecting, open Recovery, review the separate notice and enable health sharing. Wear and sync your supported device; sleep and HRV may require overnight data.</p>}</section>
      <PrivacyStrip/>
      {garmin && <GarminResources/>}
      <section className="mx-auto max-w-4xl px-6 pb-16"><h2 className="mb-8 text-3xl font-bold text-charcoal">Before you connect</h2><div className="space-y-3">{source.faqs.map(f=><details key={f.question} className="rounded-2xl border border-gray-200 bg-white p-5"><summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-4 font-semibold text-charcoal">{f.question}<ChevronDown size={18} aria-hidden="true" className="shrink-0"/></summary><p className="mt-4 leading-relaxed text-gray-600">{f.answer}</p></details>)}</div></section>
      <section className="bg-charcoal px-6 py-12 text-center text-white"><h2 className="mb-4 text-3xl font-bold">Keep your routine. Choose your connection.</h2><p className="mx-auto mb-6 max-w-2xl text-gray-300">{garmin?'Start with a new-run summary feed you control. Explore Strava separately if you want history-based coaching.':'Explore the tools, review current Premium terms, and connect your running history when you’re ready.'}</p><div className="flex flex-wrap justify-center gap-4"><Link href={isAuthenticated?source.destination:authFor(garmin?'/settings#garmin':'/dashboard')} className="inline-flex min-h-12 items-center rounded-xl bg-orange-700 px-6 font-semibold text-white hover:bg-orange-800">{source.cta}</Link><Link href={garmin?'/strava':'/pricing'} className="inline-flex min-h-12 items-center rounded-xl border border-gray-500 px-6 font-semibold hover:bg-gray-800">{garmin?'Explore Strava analytics':'See trial and pricing'}</Link></div></section>
    </main><Footer/>
  </div>;
}
export function GarminLandingPage(){return <SourceLanding sourceKey="garmin"/>;}
export function StravaLandingPage(){return <SourceLanding sourceKey="strava"/>;}
