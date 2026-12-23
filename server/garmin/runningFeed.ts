import type {Express,RequestHandler} from 'express';
import type {AtomicSqlDatabase} from '../d1/jobStore';
import {garminFeedRun,mergeRunningFeed,type FeedRun} from '../../shared/runningFeed';
import {phoneFeedRun,type PhoneRunRow} from '../services/phoneRuns';
import type {GarminRun} from '../../shared/garmin';
import {FREE_ACTIVITY_LIMIT,hasPremiumAccess} from '../../shared/entitlements';
import {previewCoachingTip} from '../../shared/previewCoachingTip';
import {getDashboardCalendarPeriods,getLastMonthComparisonEnd,partitionDashboardActivities} from '../services/dashboardPeriods';
import {recapPeriods,reviewWeekStart,trainingRecapPath,defaultReviewYear,summarizeYear,yearInReviewPath} from '../../shared/yearInReview';
import {yearReviewEditorialPath} from '../../shared/yearReviewNarrative';
import {selectYearReviewTone} from '../services/yearReviewEditorial';
interface StravaRow {id:number;name:string;start_date:string;type:string;distance:number;moving_time:number;elapsed_time:number|null;average_speed:number;average_heartrate:number|null;total_elevation_gain:number|null;cached_grade:string|null;locked_for_free:number|null;elev_high?:number|null;timezone?:string|null;strava_id?:string|null;}
function localStart(shifted: number) {
  if (!Number.isFinite(shifted)) return undefined;
  const date = new Date(shifted);
  return {date:date.toISOString().slice(0,10),minutes:date.getUTCHours()*60+date.getUTCMinutes()};
}
function stravaLocalStart(start: string, zone: string | null | undefined,
  formatters: Map<string, Intl.DateTimeFormat>) {
  if (!zone || !Number.isFinite(Date.parse(start))) return undefined;
  const zoneName = zone.replace(/^\(GMT[+-]\d\d:\d\d\)\s*/, "").trim();
  try {
    const formatter = formatters.get(zoneName) ?? new Intl.DateTimeFormat("en-US", {
      timeZone:zoneName, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23",
    });
    formatters.set(zoneName, formatter);
    const p = Object.fromEntries(formatter.formatToParts(new Date(start)).map(p=>[p.type,p.value]));
    return {date:`${p.year}-${p.month}-${p.day}`,minutes:Number(p.hour)*60+Number(p.minute)};
  } catch { return undefined; }
}
function stravaRun(row:StravaRow):FeedRun {
  return {id:'strava:'+row.id,source:'strava',sources:['strava'],stravaRecordId:row.id,garminActivityId:null,name:row.name,startDate:row.start_date,type:row.type,distance:row.distance,movingTime:row.moving_time,elapsedTime:row.elapsed_time,averageSpeed:row.average_speed,averageHeartrate:row.average_heartrate,totalElevationGain:row.total_elevation_gain,grade:row.cached_grade,detailUrl:'/activity/'+row.id,deleteUrl:'/api/activities/'+row.id};
}
export class RunningFeed {
  constructor(private db:AtomicSqlDatabase){}
  async read(userId:number, recapYear?: number, comparePreviousYear = false){
    const user=await this.db.prepare('SELECT unit_preference,subscription_plan,subscription_status,strava_connected FROM users WHERE id=?').bind(userId).first<{unit_preference:string;subscription_plan:string|null;subscription_status:string|null;strava_connected:number}>();
    if(!user)throw new Error('RUNNER_NOT_FOUND');
    const cap=recapYear!==undefined||hasPremiumAccess({subscriptionPlan:user.subscription_plan,subscriptionStatus:user.subscription_status})?null:FREE_ACTIVITY_LIMIT;
    // Pad the query for historic timestamps with explicit offsets; summarizeYear
    // owns the precise UTC cutoff. Match possible cross-boundary duplicate runs.
    const window = recapYear===undefined ? [] : [
      new Date(Date.UTC(recapYear-(comparePreviousYear ? 1 : 0),0,1)-86400000).toISOString(),
      new Date(Date.UTC(recapYear+1,0,2)).toISOString(),
    ];
    const within = window.length ? ' AND start_date >= ? AND start_date < ?' : '';
    const strava:FeedRun[]=[];
    const visibleStrava:FeedRun[]=[];
    let historicalCount=0;
    const recapFormatters = new Map<string, Intl.DateTimeFormat>();
    // Fetch bounded transport pages, not a truncated history. Deduplicate before
    // distance/date filtering or pagination so page boundaries cannot double-count.
    for(let offset=0;recapYear===undefined||user.strava_connected;offset+=1000){
      const rows=await this.db.prepare(`SELECT id,name,start_date,type,distance,moving_time,elapsed_time,average_speed,average_heartrate,total_elevation_gain,cached_grade,locked_for_free${window.length?",elev_high,timezone,strava_id":""} FROM activities
        WHERE user_id=? AND type IN ('Run','TrailRun','VirtualRun')${within} ORDER BY start_date DESC,id DESC LIMIT 1000 OFFSET ?`).bind(userId,...window,offset).all<StravaRow>();
      strava.push(...rows.results.map(row=>{
        const run=stravaRun(row);
        // A webhook lock restricts analysis, not the athlete's own run summary.
        // New syncs never displace the initial history allowance.
        if(cap!==null){
          run.grade=null;
          if(row.locked_for_free)run.averageHeartrate=null;
          if(row.locked_for_free || ++historicalCount<=cap)visibleStrava.push(run);
        }
        if(window.length) {
          run.reviewHighestPoint=row.elev_high??undefined;
          run.reviewLocalStart=stravaLocalStart(row.start_date,row.timezone,recapFormatters);
          run.reviewStravaActivityId=row.strava_id??undefined;
        }
        return run;
      }));if(rows.results.length<1000)break;
    }
    const connection=await this.db.prepare('SELECT status,permissions FROM garmin_connections WHERE user_id=?').bind(userId).first<{status:string;permissions:string}>();
    // Only currently authorized workout summaries. No Garmin Health steps or energy.
    const allowGarminEffort=recapYear!==undefined&&connection?.status==='connected'&&
      (()=>{try{const p:unknown=JSON.parse(connection.permissions);return Array.isArray(p)&&p.includes('ACTIVITY_EXPORT');}catch{return false;}})();
    const garmin:FeedRun[]=[];
    if(connection&&!['not_connected','disconnect_pending'].includes(connection.status)){
      for(let offset=0;;offset+=1000){
        const rows=await this.db.prepare(`SELECT summary FROM garmin_activity_summaries WHERE user_id=?${within} ORDER BY start_date DESC,activity_id DESC LIMIT 1000 OFFSET ?`).bind(userId,...window,offset).all<{summary:string}>();
        garmin.push(...rows.results.map(row=>{
          const summary=JSON.parse(row.summary) as GarminRun, run=garminFeedRun(summary);
          // Keep the source's own duration alongside cadence after deduplication.
          if(allowGarminEffort)run.reviewEffort={cadenceSpm:summary.cadence??undefined,activeKilocalories:summary.calories??undefined};
          // Historical Garmin summaries used 0 as the fallback for an unreported offset.
          if(window.length&&typeof summary.offsetSeconds==="number"&&Number.isInteger(summary.offsetSeconds)&&summary.offsetSeconds!==0&&Math.abs(summary.offsetSeconds)<86400) {
            run.reviewLocalStart=localStart(Date.parse(run.startDate)+summary.offsetSeconds*1000);
          }
          return run;
        }));if(rows.results.length<1000)break;
      }
    }
    const phone:FeedRun[]=[];
    for(let offset=0;;offset+=1000){
      const columns = window.length ? `id,'' AS name,start_date,distance,moving_time,elapsed_time,
        CASE WHEN json_valid(metadata) THEN json_object(
          'totalElevationGain',json_extract(metadata,'$.totalElevationGain'),
          'stepCount',json_extract(metadata,'$.stepCount'),
          'averageCadenceSpm',json_extract(metadata,'$.averageCadenceSpm'),
          'activeKilocalories',json_extract(metadata,'$.activeKilocalories'))
          ELSE '{}' END AS metadata` : "*";
      const rows=await this.db.prepare(`SELECT ${columns} FROM phone_runs WHERE user_id=?${within} ORDER BY start_date DESC,id DESC LIMIT 1000 OFFSET ?`).bind(userId,...window,offset).all<PhoneRunRow>();
      phone.push(...rows.results.map(phoneFeedRun));if(rows.results.length<1000)break;
    }
    const combine=(rows:FeedRun[])=>[...rows,...phone].sort((a,b)=>Date.parse(b.startDate)-Date.parse(a.startDate)||a.id.localeCompare(b.id));
    const exclusions=await this.db.prepare('SELECT strava_record_id,garmin_activity_id FROM garmin_run_match_exclusions WHERE user_id=?').bind(userId).all<{strava_record_id:number;garmin_activity_id:string}>();
    const all=combine(mergeRunningFeed(strava,garmin,exclusions.results));
    const visible=cap===null?all:combine(mergeRunningFeed(visibleStrava,garmin,exclusions.results));
    if(cap!==null)for(const run of visible){
      run.coachingTip=previewCoachingTip({distanceMeters:run.distance,movingTimeSec:run.movingTime});
    }
    return {unitPreference:user.unit_preference||'km',garminConnected:connection?.status==='connected',stravaConnected:!!user.strava_connected,
      all,visible,freeTier:cap!==null&&historicalCount>cap?{capped:true as const,limit:cap,source:'strava'}:undefined};
  }
}
const distance=(rows:FeedRun[])=>rows.reduce((sum,row)=>sum+row.distance,0);
const duration=(rows:FeedRun[])=>rows.reduce((sum,row)=>sum+row.movingTime,0);
function pace(meters:number,seconds:number,divisor:number){if(meters<=0||seconds<=0)return '—';const total=Math.round(seconds/meters*divisor);return `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`;}
export function runningOverview(rows:FeedRun[],units:string,range:string,now=new Date()){
  const divisor=units==='miles'?1609.344:1000,p=getDashboardCalendarPeriods(now),periods=partitionDashboardActivities(rows,p);
  const previousMonth=periods.lastMonth.filter(row=>new Date(row.startDate)<=getLastMonthComparisonEnd(p));
  const change=(current:number,previous:number)=>previous>0?Math.round((current-previous)/previous*100):null;
  const month=periods.thisMonth,week=periods.thisWeek,lastWeek=periods.lastWeek;
  const stats={asOf:now.toISOString(),unitPreference:units,recovery:'See Recovery',
    monthlyTotalDistance:(distance(month)/divisor).toFixed(1),monthlyAvgPace:pace(distance(month),duration(month),divisor),monthlyTotalMinutes:Math.round(duration(month)/60),monthlyTotalActivities:month.length,monthlyPreviousActivities:previousMonth.length,
    weeklyTotalDistance:(distance(week)/divisor).toFixed(1),weeklyAvgPace:pace(distance(week),duration(week),divisor),weeklyTotalMinutes:Math.round(duration(week)/60),weeklyTotalActivities:week.length,weeklyPreviousActivities:lastWeek.length,
    monthlyDistanceChange:change(distance(month),distance(previousMonth)),monthlyActivitiesChange:change(month.length,previousMonth.length),monthlyRunningTimeChange:change(duration(month),duration(previousMonth)),monthlyPaceChange:null,
    weeklyDistanceChange:change(distance(week),distance(lastWeek)),weeklyActivitiesChange:change(week.length,lastWeek.length),weeklyRunningTimeChange:change(duration(week),duration(lastWeek)),weeklyPaceChange:null,
    totalDistance:(distance(month)/divisor).toFixed(1),avgPace:pace(distance(month),duration(month),divisor),runningTimeMinutes:Math.round(duration(month)/60),totalActivities:month.length};
  const start=new Date(now);start.setHours(0,0,0,0);
  if(range==='year')start.setMonth(0,1);else if(range==='1year')start.setFullYear(start.getFullYear()-1);else start.setDate(start.getDate()-({'7days':6,'30days':29,'3months':89,'6months':179}[range]??29));
  const buckets=new Map<string,FeedRun[]>();
  for(const row of rows){const date=new Date(row.startDate);if(date<start||date>now)continue;
    if(range==='year'||range==='1year')date.setDate(1);else if(range!=='7days')date.setDate(date.getDate()-(date.getDay()+6)%7);
    const key=date.toISOString().slice(0,10);buckets.set(key,[...(buckets.get(key)||[]),row]);
  }
  const chartData=Array.from(buckets).sort(([a],[b])=>a.localeCompare(b)).map(([key,runs])=>({week:key,pace:distance(runs)>0?duration(runs)/60/(distance(runs)/divisor):null,distance:distance(runs)/divisor}));
  return {stats,chartData};
}
// Direct activity summaries only. Never source exports from the merged feed,
// wellness tables, provider notes, or the private annual story.
const permittedConnection = `c.status='connected' AND EXISTS (
  SELECT 1 FROM json_each(c.permissions) WHERE value='ACTIVITY_EXPORT')`;
async function garminRecap(db:AtomicSqlDatabase, owner:number, now:Date) {
  const week = new Date(reviewWeekStart(now.getTime())).toISOString();
  const month = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString();
  // Check current consent in the same statement as the read, including rechecks
  // at download time. Two aggregates, no activity names, routes or timestamps.
  const totals=await db.prepare(`WITH periods(label,start) AS (VALUES ('week',?),('month',?))
    SELECT p.label,u.unit_preference,COUNT(a.activity_id) AS runs,COUNT(DISTINCT substr(a.start_date,1,10)) AS days,
      COALESCE(SUM(json_extract(a.summary,'$.distance')),0) AS meters,
      GROUP_CONCAT(DISTINCT json_extract(a.summary,'$.device')) AS devices
    FROM garmin_connections c JOIN users u ON u.id=c.user_id CROSS JOIN periods p
    LEFT JOIN garmin_activity_summaries a ON a.user_id=c.user_id AND a.start_date>=p.start AND a.start_date<=?
      AND json_extract(a.summary,'$.manual')=0 AND json_extract(a.summary,'$.distance') BETWEEN 0 AND 2000000
    WHERE c.user_id=? AND ${permittedConnection} GROUP BY p.label`)
    .bind(week,month,now.toISOString(),owner)
    .all<{label:string;unit_preference:string;runs:number;days:number;meters:number;devices:string|null}>();
  if(totals.results.length!==2)return null;
  function period(label:string){
    const {runs,days,meters,devices}=totals.results.find(row=>row.label===label)!;
    const models=Array.from(new Set((devices??"").split(",").map(v=>v.replace(/^garmin\b/i,"").trim()).filter(Boolean)));
    if(models.some(v=>!/^[-A-Za-z0-9 +.®™()]{1,50}$/.test(v)) || models.join(", ").length>56)
      return {runs,days,meters,attribution:"Garmin · multiple or unidentified devices"};
    return {runs,days,meters,attribution:models.length?"Garmin "+models.join(", "):"Garmin"};
  }
  return {week:period("week"),month:period("month"),miles:totals.results[0].unit_preference==="miles"};
}

export function registerRunningFeed(app:Express,deps:{authenticate:RequestHandler;db:()=>Promise<AtomicSqlDatabase>;now?:()=>Date;
  garminExportApproved?:()=>boolean;
  recorded5k?:(owner:number, rows:FeedRun[],year:number,now:Date)=>Promise<void>}){
  const read=async(userId:number)=>new RunningFeed(await deps.db()).read(userId);
  const withRecaps=async(userId:number,activities:FeedRun[])=>{
      const ids=activities.flatMap(r=>r.stravaRecordId?[r.stravaRecordId]:[]);
      if(ids.length){
        try{
          const rows=await (await deps.db()).prepare(`SELECT activity_id,tip FROM post_run_recaps WHERE user_id=? AND activity_id IN (${ids.map(()=>"?").join(",")}) AND tip IS NOT NULL ORDER BY created_at`)
            .bind(userId,...ids).all<{activity_id:number;tip:string}>();
          const tips=new Map(rows.results.map(r=>[r.activity_id,r.tip]));
          for(const run of activities)if(run.stravaRecordId)run.coachingTip=tips.get(run.stravaRecordId)??run.coachingTip;
        }catch{ /* Keep the base feed available during migration. */ }
      }
      return activities;
  };
  app.get(yearReviewEditorialPath,deps.authenticate,async(_req,res)=>{
    res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'});
    return res.json({tone:await selectYearReviewTone()});
  });
  const approved = deps.garminExportApproved ?? (()=>process.env.GARMIN_RECAP_EXPORT_APPROVED==="true" && process.env.GARMIN_SYNC_ENABLED==="true");
  app.post(trainingRecapPath,deps.authenticate,async(req,res)=>{
    res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'});
    if(req.body?.source!=="garmin" || req.body?.shareConsent!==true)return res.sendStatus(400);
    if(!approved())return res.sendStatus(403);
    try {
      const result=await garminRecap(await deps.db(),(req as any).user.id,deps.now?.()||new Date());
      if(!result)return res.sendStatus(403);
      return res.json(result);
    }catch{return res.status(503).json({message:"Garmin recap unavailable."})}
  });
  app.get(trainingRecapPath,deps.authenticate,async(req,res)=>{
    res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'});
    try {
      const owner=(req as any).user.id, db=await deps.db(), now=deps.now?.()||new Date();
      const start=Math.min(reviewWeekStart(now.getTime()),Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
      const user=await db.prepare('SELECT unit_preference FROM users WHERE id=?').bind(owner).first<{unit_preference:string|null}>();
      if(!user)return res.sendStatus(404);
      const rows:FeedRun[]=[];
      for(let offset=0;;offset+=1000){
        const batch=await db.prepare(`SELECT id,'' AS name,start_date,distance,moving_time,elapsed_time FROM phone_runs
          WHERE user_id=? AND start_date>=? AND start_date<=? ORDER BY start_date,id LIMIT 1000 OFFSET ?`)
          .bind(owner,new Date(start).toISOString(),now.toISOString(),offset).all<PhoneRunRow>();
        rows.push(...batch.results.map(phoneFeedRun));
        if(batch.results.length<1000)break;
      }
      const data=recapPeriods(rows,user.unit_preference||"km",now);
      if(approved() && await db.prepare(`SELECT 1 FROM garmin_connections c WHERE c.user_id=? AND ${permittedConnection}`).bind(owner).first())
        return res.json({...data,garminAvailable:true});
      return res.json(data);
    }catch{return res.status(503).json({message:"Recap unavailable."})}
  });
  app.get(yearInReviewPath,deps.authenticate,async(req,res)=>{
    res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'});
    const now=deps.now?.()||new Date(), requested=req.query.year;
    const year=requested===undefined?defaultReviewYear(now):
      typeof requested==='string'&&/^\d{4}$/.test(requested)?Number(requested):NaN;
    if(!Number.isInteger(year)||year<2000||year>now.getUTCFullYear())return res.status(400).json({message:'Invalid recap year.'});
    try{
      const owner=(req as any).user.id;
      const feed=await new RunningFeed(await deps.db()).read(owner,year,true);
      if(feed.stravaConnected&&deps.recorded5k)await deps.recorded5k(owner,feed.all,year,now);
      return res.json(summarizeYear(feed.all,year,feed.unitPreference,now));
    }catch{return res.status(503).json({message:'Your Year in Review is temporarily unavailable.'});}
  });
  app.get('/api/runs/overview',deps.authenticate,async(req,res)=>{
    res.set('Cache-Control','private, no-store');const range=String(req.query.range||'30days');
    if(!['7days','30days','3months','6months','year','1year'].includes(range))return res.status(400).json({message:'Invalid date range.'});
    try{const feed=await read((req as any).user.id);return res.json({...runningOverview(feed.all,feed.unitPreference,range,deps.now?.()||new Date()),recent:await withRecaps((req as any).user.id,feed.visible.slice(0,10)),garminConnected:feed.garminConnected,stravaConnected:feed.stravaConnected,unitPreference:feed.unitPreference});}
    catch{return res.status(503).json({message:'Your running overview is temporarily unavailable.'});}
  });
  app.get('/api/runs/calendar',deps.authenticate,async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    try{const feed=await read((req as any).user.id),now=deps.now?.()||new Date(),start=new Date(now);start.setMonth(start.getMonth()-6);start.setHours(0,0,0,0);
      const days=[];for(let at=new Date(start);at<=now;at.setDate(at.getDate()+1)){const date=at.toISOString().slice(0,10),runs=feed.visible.filter(run=>run.startDate.slice(0,10)===date&&new Date(run.startDate)<=now);days.push({date,totalDistanceKm:distance(runs)/1000,activities:runs.map(run=>({id:run.id,name:run.name,distanceKm:run.distance/1000,detailUrl:run.detailUrl}))});}
      return res.json({days,maxDistance:Math.max(0,...days.map(day=>day.totalDistanceKm)),rangeStart:start.toISOString(),rangeEnd:now.toISOString(),unitPreference:feed.unitPreference,combinedSources:true,hasStrava:feed.visible.some(run=>run.sources.includes('strava'))});
    }catch{return res.status(503).json({message:'Your activity calendar is temporarily unavailable.'});}
  });
  app.get('/api/runs/garmin/:id',deps.authenticate,async(req,res)=>{
    res.set('Cache-Control','private, no-store');if(!/^[\w-]{1,128}$/.test(req.params.id))return res.sendStatus(400);
    try{const db=await deps.db(),row=await db.prepare(`SELECT s.summary FROM garmin_activity_summaries s JOIN garmin_connections c ON c.user_id=s.user_id
      WHERE s.user_id=? AND s.activity_id=? AND c.status NOT IN ('not_connected','disconnect_pending')`).bind((req as any).user.id,req.params.id).first<{summary:string}>();
      return row?res.json({activity:garminFeedRun(JSON.parse(row.summary))}):res.status(404).json({message:'Garmin run not found.'});
    }catch{return res.status(503).json({message:'Your Garmin run is temporarily unavailable.'});}
  });
  app.get('/api/runs',deps.authenticate,async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    const page=Number(req.query.page||1),pageSize=Number(req.query.pageSize||25),min=req.query.minDistance===undefined?undefined:Number(req.query.minDistance),max=req.query.maxDistance===undefined?undefined:Number(req.query.maxDistance);
    const start=req.query.startDate===undefined?undefined:String(req.query.startDate),end=req.query.endDate===undefined?undefined:String(req.query.endDate);
    if(!Number.isInteger(page)||page<1||page>100000||!Number.isInteger(pageSize)||pageSize<1||pageSize>100||[min,max].some(value=>value!==undefined&&(!Number.isFinite(value)||value<0))||(min!==undefined&&max!==undefined&&min>max)||[start,end].some(value=>value!==undefined&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))||(start&&end&&start>end))return res.status(400).json({message:'Invalid activity filters.'});
    try{const feed=await read((req as any).user.id),divisor=feed.unitPreference==='miles'?1609.344:1000;
      const linked=req.query.stravaRecordId===undefined?null:Number(req.query.stravaRecordId);
      if(linked!==null&&(!Number.isSafeInteger(linked)||linked<1))return res.status(400).json({message:"Invalid run."});
      const filtered=feed.visible.filter(run=>(linked===null||run.stravaRecordId===linked)&&(min===undefined||run.distance>=min*divisor)&&(max===undefined||run.distance<=max*divisor)&&(!start||run.startDate>=start)&&(!end||run.startDate<=end+'T23:59:59.999Z'));
      const activities=filtered.slice((page-1)*pageSize,page*pageSize);
      await withRecaps((req as any).user.id,activities);
      return res.json({activities,total:filtered.length,page,pageSize,totalPages:Math.ceil(filtered.length/pageSize),freeTier:feed.freeTier,unitPreference:feed.unitPreference,garminConnected:feed.garminConnected,stravaConnected:feed.stravaConnected});
    }catch{return res.status(503).json({message:'Your activities are temporarily unavailable.'});}
  });
  for(const method of ['post','delete'] as const)app[method]('/api/runs/keep-separate',deps.authenticate,async(req,res)=>{
    res.set('Cache-Control','private, no-store');const {stravaRecordId,garminActivityId}=req.body||{};
    if(!Number.isSafeInteger(stravaRecordId)||stravaRecordId<=0||typeof garminActivityId!=='string'||! /^[\w-]{1,128}$/.test(garminActivityId))return res.status(400).json({message:'Invalid source copies.'});
    try{const db=await deps.db(),userId=(req as any).user.id;
      if(method==='delete'){await db.prepare('DELETE FROM garmin_run_match_exclusions WHERE user_id=? AND strava_record_id=? AND garmin_activity_id=?').bind(userId,stravaRecordId,garminActivityId).run();return res.json({separated:false});}
      const result=await db.prepare(`INSERT INTO garmin_run_match_exclusions(user_id,strava_record_id,garmin_activity_id,created_at)
        SELECT a.user_id,a.id,g.activity_id,? FROM activities a JOIN garmin_activity_summaries g ON g.user_id=a.user_id
        WHERE a.user_id=? AND a.id=? AND g.activity_id=?
        ON CONFLICT(user_id,strava_record_id,garmin_activity_id) DO UPDATE SET created_at=excluded.created_at`).bind(new Date().toISOString(),userId,stravaRecordId,garminActivityId).run();
      return result.meta.changes===1?res.json({separated:true}):res.status(404).json({message:'Source copies not found.'});
    }catch{return res.status(503).json({message:'The matching preference could not be saved.'});}
  });
}
