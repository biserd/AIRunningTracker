import {useEffect, useState} from 'react';
import {display, language, summary} from '@shared/webLanguage';
import {previewSentence} from '@shared/summaryCopy';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {Link} from 'wouter';
import {ArrowRight, HeartPulse, Watch} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {apiRequest} from '@/lib/queryClient';
import {VerifiedEmailForm} from '@/components/VerifiedEmailForm';
import { CoachingOffer, WeekExample } from '@/components/dashboard/ContinueCoaching';
import {DirectCheckoutButton} from '@/components/DirectCheckoutButton';
import {TrialOfferDetails, useTrialOffer} from '@/components/TrialOfferDetails';
import {trackFunnelEvent} from '@/lib/analytics';
import {trackStarterAction} from '@/lib/starterJourney';
import {useStarterVisibility} from '@/hooks/useStarterVisibility';
import {useAuth} from '@/hooks/useAuth';
import {STARTER_SOURCE} from '@shared/starterJourney';
import {buildUpgradeUrl} from '@shared/upgradeIntent';
import {GARMIN_AI_NOTICE, GARMIN_PREMIUM_BENEFIT, type GarminOnboarding as Setup} from '@shared/garminOnboarding';

type Surface = 'dashboard' | 'settings' | 'run';
const textLink = 'inline-flex min-h-11 items-center gap-2 py-2 text-sm font-semibold text-teal-800 underline underline-offset-4';
const primary = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-teal-800 px-5 py-3 text-center font-semibold text-white hover:bg-teal-900';

export function GarminOnboarding({surface='dashboard'}:{surface?:Surface}) {
  const {user} = useAuth();
  const account = user?.id;
  const query = useQuery<Setup>({
    queryKey:['/api/garmin/onboarding',account], enabled:!!account,
    queryFn:({signal})=>apiRequest('/api/garmin/onboarding','GET',undefined,signal),
    staleTime:0, gcTime:0,
    refetchInterval:q=>q.state.data?.state==='waiting_for_run' ? 30_000 : false,
  });
  if (query.isError) return <p role="alert" className="mb-5 rounded-xl border bg-white p-4 text-sm">
    Garmin setup could not load. <button className={textLink} onClick={()=>query.refetch()}>Try again</button>
  </p>;
  if (!query.data?.connected) return null;
  return <GarminOnboardingContent key={account} setup={query.data} surface={surface} account={account}
    emailHandoff={typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('setup')==='garmin-email'}/>;
}

function SampleRun({account}:{account?:number}) {
  const [long,setLong] = useState(false);
  return <details className="rounded-xl border border-teal-200 bg-teal-50 px-4"
    onToggle={event=>{if(event.currentTarget.open)trackStarterAction(account,'garmin_sample');}}>
    <summary className="cursor-pointer py-4 font-semibold text-teal-950">Explore a sample run</summary>
    <p className="text-sm text-teal-950">Example only. These are not your results.</p>
    <div className="my-3 flex flex-wrap gap-2" role="group" aria-label="Sample distance">
      {[false,true].map(isLong=><button type="button" key={String(isLong)} aria-pressed={long===isLong}
        onClick={()=>setLong(isLong)} className={long===isLong?primary:'min-h-12 rounded-lg border bg-white px-5 font-semibold'}>
        {isLong?'10 km':'5 km'}
      </button>)}
    </div>
    <div aria-live="polite" className="pb-4">
      <p className="text-xl font-bold tabular-nums">{long?'58:00 · 5:48/km':'27:30 · 5:30/km'}</p>
      <p>{long?'12 sec/km slower than the previous example 10K (5:36/km).':'6 sec/km faster than the previous example 5K (5:36/km).'}</p>
    </div>
  </details>;
}

function ReadyAlert({requested}:{requested:boolean}) {
  const client = useQueryClient();
  const change = useMutation({
    mutationFn:()=>apiRequest('/api/garmin/first-run-alert','POST',{enabled:!requested}),
    onSettled:()=>client.invalidateQueries({queryKey:['/api/garmin/onboarding']}),
  });
  return <div>
    <button type="button" className={textLink} disabled={change.isPending} onClick={()=>change.mutate()}>
      {requested?'Cancel my one-time email':'Email me once when my first report is ready'}
    </button>
    <p className="text-sm text-gray-600" role="status">{change.isError?'Could not update the alert. Please retry.':
      requested?'One email requested. No run details will be included.':'Optional. No run details or marketing. Expires in 30 days.'}</p>
  </div>;
}

export function GarminOnboardingContent({setup,surface='dashboard',account,emailHandoff=false}:{
  setup:Setup;surface?:Surface;account?:number;emailHandoff?:boolean;
}) {
  const [showEmail,setShowEmail] = useState(emailHandoff);
  const [priorState] = useState(setup.state);
  const {data:offer} = useTrialOffer();
  const source = 'garmin_'+surface;
  const preview = setup.preview;
  const tracked = surface==='dashboard' && !setup.hasPremium ? account : undefined;
  const visible = useStarterVisibility(tracked,preview?'garmin_report':'garmin_waiting');
  const upgradeUrl = buildUpgradeUrl({source,capability:'training_plans',benefitKey:'garmin_planning',returnTo:'/dashboard',experimentVariant:'contextual_v1'});
  const client = useQueryClient();
  useEffect(()=>{
    if(priorState==='waiting_for_run' && setup.state==='ready'){
      void client.invalidateQueries({queryKey:['/api/runs/overview']});
      void client.invalidateQueries({queryKey:['/api/runs']});
    }
  },[client,priorState,setup.state]);
  useEffect(()=>{
    trackFunnelEvent('garmin_onboarding_viewed',{source,action:setup.state,experimentVariant:'contextual_v1'},{oncePerSession:true,dedupeParts:[source,setup.state]});
    if(preview)trackFunnelEvent('garmin_preview_viewed',{source,experimentVariant:'contextual_v1'},{oncePerSession:true,dedupeParts:[source]});
  },[source,setup.state,!!preview]);

  return <section aria-labelledby={'garmin-setup-'+surface} className="mb-6 flex flex-col gap-4 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm sm:p-6" data-testid="garmin-onboarding">
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-teal-800"><Watch size={18} aria-hidden="true"/>Garmin connected</p>
      <Link className={textLink} href="/recovery"><HeartPulse aria-hidden="true" size={17}/>Sleep, HRV &amp; recovery</Link>
    </div>
    {(!setup.hasEmail||emailHandoff)&&<div className={emailHandoff?'rounded-xl border bg-gray-50 p-4':'order-last'}>
      {setup.hasEmail ? <p role="status">Your account already has an email. Return to the iPhone or iPad app, choose Sign in and use that same address.</p> :
        <details open={showEmail} onToggle={e=>setShowEmail(e.currentTarget.open)}>
          <summary className="cursor-pointer py-3 font-semibold text-teal-900">Use this account on iPhone or iPad</summary>
          <p className="mb-3 text-sm text-gray-600">Add and verify email here, then choose Sign in in the app with that same address. No second account needed. Email is optional for the web.</p>
          {showEmail&&<VerifiedEmailForm/>}
        </details>}
    </div>}
    <div role="status" className="text-sm font-semibold text-teal-800 empty:hidden">
      {preview&&priorState==='waiting_for_run'?'Your Garmin report is ready.':''}
    </div>
    {preview ? <div className="space-y-4" data-testid="garmin-run-preview">
      <div ref={visible}>
        <p className="mb-1 text-sm text-gray-600">Latest qualifying Garmin run · {new Date(preview.startDate).toLocaleDateString(language)}</p>
        <h2 id={'garmin-setup-'+surface} className="break-words text-2xl font-bold text-gray-950">{preview.name}</h2>
        <dl className="mt-4 grid grid-cols-1 gap-2 rounded-xl bg-teal-50 p-4 min-[380px]:grid-cols-3">
          {[['Distance',preview.metrics.distance],['Duration',preview.metrics.time],['Pace',preview.metrics.pace]].map(([label,value])=>
            <div key={label}><dt className="text-sm text-teal-900">{label}</dt>
              <dd className="text-lg font-bold tabular-nums text-teal-950 sm:text-2xl">{value}</dd></div>)}
        </dl>
      </div>
      {preview.comparison ? <div>
        <h3 className="text-xl font-bold text-teal-900">{previewSentence(preview.comparison.difference,display)}</h3>
        <p className="text-sm">{summary("Previous run within 20% of this distance: {0} on {1}. Terrain and effort may differ.", preview.comparison.priorPace, new Date(preview.comparison.priorDate).toLocaleDateString(language))}</p>
      </div> : <p className="font-medium">Your pace benchmark for runs within 20% of this distance.</p>}
      <p className="text-sm">{summary("Last 30 days in this feed: {0} · Garmin runs: {1}", preview.recent.distance, preview.recent.count)}</p>
      <p className="text-sm text-gray-700">{previewSentence(preview.findings[1],display)}</p>
      <Link href={preview.detailUrl} onClick={()=>trackStarterAction(tracked,'garmin_details')} className={primary+' self-start'}>
        Open this run <ArrowRight size={16} aria-hidden="true"/>
      </Link>
      <p className="text-xs text-gray-600">Rules-based preview · No AI processing</p>
      {!setup.hasPremium&&surface==='dashboard'&&<div className="border-t pt-3">
        {preview.durationMinutes && preview.durationMinutes>=10 ? <WeekExample userId={tracked} minutes={preview.durationMinutes} garmin/> :
        <p className="text-sm">Training for a race? Premium builds a schedule from your goals and available days. This report stays free.</p>}
        <CoachingOffer userId={tracked} garmin={{url:upgradeUrl,benefit:GARMIN_PREMIUM_BENEFIT}} />
        <Link className={textLink} href={upgradeUrl} onClick={()=>trackStarterAction(tracked,'garmin_plans')}>Explore Premium training plans</Link>
      </div>}
    </div> : <div className="space-y-4">
      <div ref={visible}>
        <h2 id={'garmin-setup-'+surface} className="mb-2 text-2xl font-bold">{setup.activityCount?'Your next qualifying run unlocks a report':'Waiting for your first Garmin run'}</h2>
        <p className="text-gray-700">Record on your watch and sync Garmin Connect. New runs appear automatically. Earlier history isn’t imported. Your free report needs a run of at least 1 km from the last 30 days.</p>
      </div>
      <SampleRun account={tracked}/>
      <Link className={primary} href={'/tools/race-predictor?source='+STARTER_SOURCE} onClick={()=>trackStarterAction(tracked,'garmin_predictor')}>Predict my race time</Link>
      {setup.alert&&setup.alert!=='off'&&<ReadyAlert requested={setup.alert==='requested'}/>}
      <div className="flex flex-wrap gap-x-5">
        <Link className={textLink} href="/garmin/setup#troubleshooting">Check sync steps</Link>
        <Link className={textLink} href="/activities">Browse received runs</Link>
      </div>
    </div>}
    <p className="text-sm text-gray-600">{GARMIN_AI_NOTICE}</p>
      {!setup.hasPremium&&preview&&surface==='settings'&&<div className="rounded-xl border border-orange-200 bg-orange-50 p-4 sm:p-5" data-testid="garmin-premium-offer"><h3 className="text-lg font-bold">Ready to plan your next goal?</h3><p className="mt-2 text-sm leading-6 text-gray-700">Premium adds training-plan creation and editing, plus goal-based coach conversations. It does not unlock AI analysis of this Garmin run. Your existing Garmin run feed and optional Recovery stay available without a subscription.</p><div className="mt-4"><DirectCheckoutButton upgradeUrl={upgradeUrl}><Button className="min-h-12 w-full bg-orange-700 text-white hover:bg-orange-800 sm:w-auto">{offer?.trialEligible?'Start my 7-day Premium trial':offer?'Explore Premium planning':'Check my trial eligibility'}</Button></DirectCheckoutButton></div><TrialOfferDetails className="mt-4" benefit={GARMIN_PREMIUM_BENEFIT}/><Link href={upgradeUrl} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-orange-800 underline">Compare monthly and annual plans</Link></div>}
  </section>;
}
