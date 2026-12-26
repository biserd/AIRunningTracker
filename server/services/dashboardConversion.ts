import { audiences, devices, providers, sources, type Channel, type Context, type ConversionReport,
  type Counts, type Filters, type Period } from "@shared/dashboardConversion";
import type { SqlDatabase } from "../d1/activities";

const day = 86400000;
const week = 7 * day;
// First production Worker deployment of the redesigned dashboard (84468c7).
export const release = Date.parse("2026-12-12T15:51:39.000Z");
const beforeStart = release - 21 * day;
const afterEnd = release + 14 * day;
const iso = (t:number) => new Date(t).toISOString();

export function startOfPeriod(now: number, days: number) {
  // NY midnight: offset may differ from today's, including on DST switch days.
  const clock = new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York", year:"numeric",month:"numeric",day:"numeric",hour:"numeric",hourCycle:"h23"});
  const parts = (time:number) => Object.fromEntries(clock.formatToParts(time).map(p=>[p.type,Number(p.value)]));
  const p = parts(now);
  const date = Date.UTC(p.year,p.month-1,p.day-days+1);
  return date + (24-parts(date).hour)*3600000;
}

// Only the dashboard population and necessary scalar attributes leave D1.
// Keep the first-ever visit for classification even if it predates the filter.
export const eventsSql = `WITH firsts AS (
  SELECT user_id, MIN(occurred_at) AS first_at FROM funnel_events
  WHERE event='starter_journey' AND properties->>'action'='dashboard_started'
  GROUP BY user_id
)
SELECT f.user_id, f.event, f.occurred_at, x.first_at, u.created_at,
  COALESCE(f.properties->>'attributionSource',f.source) AS source,
  f.properties->>'action' AS action, f.properties->>'session' AS sid,
  f.properties->>'device' AS device, f.properties->>'provider' AS provider,
  f.properties->>'offer' AS offer, f.properties->>'trialEligible' AS eligible,
  f.properties->>'subscriptionId' AS sub, f.properties->>'checkoutRef' AS ref,
  f.properties->>'lifecycleCampaign' IS NOT NULL AS campaign
FROM funnel_events f JOIN firsts x ON x.user_id=f.user_id JOIN users u ON u.id=f.user_id
WHERE COALESCE(u.is_admin,0)=0
  AND f.event IN ('starter_journey','trial_started','subscription_payment_confirmed','billing_email_captured','signup_email_trial_started','checkout_session_created')
  AND f.occurred_at >= ? AND f.occurred_at <= ?
ORDER BY f.occurred_at,f.id LIMIT 20001`;

type Row = Context & { user_id: number; event:string; occurred_at:string; first_at:string; created_at:string;
  source:string|null; action:string|null; sid:string|null; eligible:number|null; sub:string|null; ref:string|null; campaign:number };
type Event = Row & { time:number };
function channel(row: Event): Channel {
  const src = row.source;
  if (row.campaign || src?.startsWith("lifecycle:") || /^signup_day(1|7|14)$/.test(src ?? "")) return "email";
  if (!src || ["stripe_webhook","guest_checkout","unknown"].includes(src)) return "unknown";
  if (src==="pricing" || src.startsWith("pricing_")) return "pricing";
  if (src==="garmin_dashboard" || src.startsWith("dashboard_") || ["free_analysis_result","premium_preview_dashboard","dashboard"].includes(src)) return "dashboard";
  if (["locked_activity","activity_deep_dive"].includes(src)) return "activity";
  return "other";
}

function observe(events: Event[], start: number, end: number, now: number) {
  const visits = events.filter(e=>e.action==="dashboard_started" && e.time>=start && e.time<end);
  const visit = visits[0];
  if (!visit) return;
  const age = visit.time - Date.parse(visit.created_at);
  const audience = visit.first_at===visit.occurred_at && age>=0 && age<=week ? "new" : "returning";
  const context = events.find(e=>e.action==="dashboard_context" && e.sid && e.sid===visit.sid);
  const provider = context?.provider ?? "unknown", device = visit.device ?? "unknown";
  let cursor = 0;
  const window = events.filter(e=>{
    while (cursor+1<visits.length && visits[cursor+1].time<=e.time) cursor++;
    return e.time>=visit.time && e.time<visits[cursor].time+week;
  });
  const actions = window.filter(e=>e.event==="starter_journey" && e.action);
  const seen = (name:string) => actions.find(a=>a.action===name);
  const followed = (a:string,b:string) => {
    const first = seen(a);
    return !!first && actions.some(e=>e.action===b && e.time>=first.time);
  };
  const checkouts = window.filter(e=>e.event==="checkout_session_created" && e.eligible===1);
  const trials = window.filter(e=>e.event==="trial_started" && e.sub);
  const trial = trials[0];
  // Distinct runners, in order, anchored to the first visit in this window.
  // The old Garmin mount event did not prove visibility. Never treat it as a result.
  const weekEvents = window.filter(e=>e.time < visit.time+week);
  const watchAction = (action:string, after = visit.time) => weekEvents.find(e =>
    e.event==="starter_journey" && e.action===action && e.time>=after);
  const waiting = watchAction("garmin_waiting");
  const report = watchAction("garmin_report");
  const plans = report && watchAction("garmin_plans",report.time);
  const planCheckouts = plans ? weekEvents.filter(e=>e.event==="checkout_session_created" &&
    e.source==="garmin_dashboard" && e.time>=plans.time) : [];
  const watch = {
    waiting, report, plans, checkout:planCheckouts[0],
    sample:watchAction("garmin_sample"), predictor:watchAction("garmin_predictor"),
    opened:report && watchAction("garmin_details",report.time),
    afterWaiting:waiting && watchAction("garmin_report",waiting.time),
    // A runner may abandon one checkout and finish a new one. Only a matching trial counts.
    trial:trials.find(e=>e.time < visit.time+week && planCheckouts.some(checkout=>
      e.time>=checkout.time && (checkout.ref ? checkout.ref===e.ref : !e.ref && e.source==="garmin_dashboard"))),
  };
  const matched = trial && checkouts.find(c=>c.time<=trial.time && (trial.ref || c.ref
    ? !!trial.ref && c.ref===trial.ref
    : !!c.source && c.source===trial.source && channel(c)!=="unknown"));
  const email = trial && events.some(e=>e.event==="signup_email_trial_started" && e.sub===trial.sub);
  const trialChannel = trial && (email ? "email" : channel(trial));
  const paid = !!trial && events.some(e=>e.event==="subscription_payment_confirmed" && e.sub===trial.sub &&
    e.time>=trial.time && e.time<trial.time+30*day);
  return {
    billingEmail: !!trial && events.some(e=>e.event==="billing_email_captured" && e.sub===trial.sub),
    trialOffer: actions.some(e=>e.action==="coaching_offer_visible" && e.offer==="trial"),
    audience, provider, device, watch, mature: visit.time+week<=now,
    currentDesign: visits.some(v=>v.time>=release), seen, followed, checkouts, trial, matched, trialChannel, paid,
    trialInWeek: !!trial && trial.time<visit.time+week,
    paidMature: !!trial && trial.time+30*day<=now,
    clicks: actions.filter(e=>e.action==="coaching_checkout_clicked"),
  };
}
type Runner = NonNullable<ReturnType<typeof observe>>;
const actionNames = ["email_prompt_visible","insight_visible","analysis_requested","analysis_visible","analysis_completed",
  "next_run_visible","coaching_requested","coaching_offer_visible","coaching_checkout_clicked",
  "week_example_visible","intro_verify_opened","intro_verified","checkout_redirect","checkout_failed"];

function summarize(list:Runner[]): Counts {
  const count = (test:(r:Runner)=>unknown) => list.filter(test).length;
  const pair = (eligible:(r:Runner)=>unknown, success:(r:Runner)=>unknown) =>
    ({total:count(eligible),count:count(r=>eligible(r) && success(r))});
  const garmin = list.filter(r=>r.provider==="garmin");
  const watchCount = (step:keyof Runner["watch"])=>garmin.filter(r=>r.watch[step]).length;
  const ordered = (a:string,b:string) => pair(r=>r.seen(a),r=>r.followed(a,b));
  return {
    garmin: {
      visitors:garmin.length,waiting:watchCount("waiting"),samples:watchCount("sample"),predictor:watchCount("predictor"),
      reports:watchCount("report"),opened:watchCount("opened"),plans:watchCount("plans"),
      checkout:watchCount("checkout"),trial:watchCount("trial"),afterWaiting:watchCount("afterWaiting"),
    },
    visitors:list.length, newVisitors:count(r=>r.audience==="new"),
    checkouts:count(r=>r.checkouts.length), trials:count(r=>r.trial), paid:count(r=>r.paid),
    billingEmails:count(r=>r.billingEmail), trialOffers:count(r=>r.trialOffer),
    trialClicks:count(r=>r.clicks.some(c=>c.offer==="trial")),
    monthlyClicks:count(r=>r.clicks.some(c=>c.offer==="monthly")),
    unclassifiedClicks:count(r=>r.clicks.some(c=>!c.offer)),
    actions:Object.fromEntries(actionNames.map(a=>[a,count(r=>r.seen(a))])),
    engagement:pair(r=>r.currentDesign,r=>r.seen("analysis_visible")),
    interest:ordered("analysis_visible","coaching_offer_visible"),
    intent:ordered("coaching_offer_visible","coaching_checkout_clicked"),
    completion:pair(r=>r.checkouts.length,r=>r.matched),
    conversion:pair(r=>r.mature,r=>r.trialInWeek),
    newConversion:pair(r=>r.mature && r.audience==="new",r=>r.trialInWeek),
    retention:pair(r=>r.paidMature,r=>r.paid),
    legacyMatches:count(r=>r.matched && !r.matched.ref),
    channels:Object.fromEntries(sources.map(s=>[s,{
      checkouts:count(r=>r.checkouts.some(c=>channel(c)===s)),
      trials:count(r=>r.trialChannel===s),paid:count(r=>r.paid && r.trialChannel===s),
    }])) as Counts["channels"],
  };
}

export async function dashboardConversion(db:SqlDatabase, filters:Filters, now=Date.now()): Promise<ConversionReport> {
  const start = startOfPeriod(now, Number(filters.days));
  const result = await db.prepare(eventsSql).bind(iso(Math.min(start,beforeStart)),iso(now)).all<Row>();
  if (result.results.length>20000) throw Error("Conversion report exceeds the safe event limit");
  const groups = new Map<number,Event[]>();
  let earliest = Infinity;
  for (const row of result.results) {
    earliest = Math.min(earliest, Date.parse(row.first_at));
    if (!groups.has(row.user_id)) groups.set(row.user_id,[]);
    groups.get(row.user_id)!.push({...row,time:Date.parse(row.occurred_at)});
  }
  const segments: ConversionReport["segments"] = [];
  function period(from:number,to:number,breakdown=false):Period {
    const runners:Runner[]=[];
    for (const events of Array.from(groups.values())) {
      const r = observe(events,from,to,now);
      if (r && (filters.audience==="all" || filters.audience===r.audience) &&
          (filters.provider==="all" || filters.provider===r.provider) &&
          (filters.device==="all" || filters.device===r.device)) runners.push(r);
    }
    if (breakdown) {
      for (const [group,values] of [["audience",audiences],["device",devices],["provider",providers]] as const) {
        for (const value of values) {
          const subset = runners.filter(r=>r[group]===value);
          if (!subset.length) continue;
          const counts = summarize(subset);
          segments.push({group,value,visitors:counts.visitors,trials:counts.trials,rate:counts.conversion});
        }
      }
    }
    return {start:iso(from),end:iso(to),counts:summarize(runners)};
  }
  // Leave a seven-day gap before rollout so old cohorts never see the new UI during follow-up.
  return {asOf:iso(now),release:iso(release),trackingStart:Number.isFinite(earliest)?iso(earliest):null,
    current:period(start,now+1,true),segments,
    before:period(beforeStart,release-week),after:period(release,afterEnd),
    comparable:now>=afterEnd+week && earliest<=beforeStart && filters.device==="all" && filters.provider==="all",
  };
}
