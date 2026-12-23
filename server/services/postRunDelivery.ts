import { randomUUID } from "node:crypto";
import type { SqlDatabase } from "../d1/activities";
import { recapEmail, runCard, type Run } from "./postRunCard";
import { emailService } from "./email";

export async function prepareRecap(db:SqlDatabase,user:number,activity:number,free:boolean,testId?:string) {
  const row=await db.prepare(`SELECT a.distance,a.moving_time,a.total_elevation_gain,a.average_heartrate,a.start_date,
      a.streams_data,u.unit_preference,u.onboarding_goal
    FROM activities a JOIN users u ON u.id=a.user_id
    WHERE a.id=? AND a.user_id=? AND a.type IN ('Run','TrailRun','VirtualRun') AND u.strava_connected=1`)
    .bind(activity,user).first<Run & {streams_data:string|null;unit_preference:string;onboarding_goal:string|null}>();
  if(!row || !row.distance || !row.moving_time) return null;
  const prior=await db.prepare(`SELECT start_date,distance,moving_time FROM activities WHERE user_id=?
    AND type IN ('Run','TrailRun','VirtualRun') AND start_date<? AND start_date>=? ORDER BY start_date DESC LIMIT 2000`)
    .bind(user,row.start_date,new Date(Date.parse(row.start_date)-365*86400000).toISOString()).all<Run>();
  let streams;
  try { streams=JSON.parse(row.streams_data||"null"); } catch { /* Summary-only run. */ }
  const card=runCard(row,prior.results,streams,row.unit_preference==="km",row.onboarding_goal);
  const id=testId||randomUUID();
  const claim=testId
    ? db.prepare("UPDATE post_run_recaps SET tip=?,state='prepared' WHERE id=? AND is_test=1 AND user_id=? AND activity_id=? AND state='requested' RETURNING id")
      .bind(card.tip,id,user,activity)
    : db.prepare("INSERT OR IGNORE INTO post_run_recaps(id,user_id,activity_id,free,state,tip,created_at) VALUES(?,?,?,?,'prepared',?,?) RETURNING id")
      .bind(id,user,activity,Number(free),card.tip,Date.now());
  return await claim.first() ? {id,activity,user,card,test:!!testId} : null;
}

export async function deliverRecap(db:SqlDatabase, recap:NonNullable<Awaited<ReturnType<typeof prepareRecap>>>,token:string) {
  const {id,user,activity,card,test}=recap;
  const runner=await db.prepare("SELECT email,first_name FROM users WHERE id=? AND notify_post_run=1 AND strava_connected=1")
    .bind(user).first<{email:string;first_name:string}>();
  const claimed=await db.prepare("UPDATE post_run_recaps SET state=? WHERE id=? AND state='prepared' RETURNING id")
    .bind(runner?.email?"sending":"skipped",id).first();
  if(!claimed || !runner?.email) return false;
  const message=recapEmail(card,runner.first_name,activity,id,token,test);
  const sent=await emailService.sendEmailDetailed({to:runner.email,...message},1);
  await db.prepare("UPDATE post_run_recaps SET state=?,accepted_at=?,provider_ref=?,delivered=? WHERE id=?")
    .bind(sent.success?"accepted":"failed",sent.success?Date.now():null,sent.providerMessageId??null,Number(!!sent.delivered),id).run();
  return sent.success;
}

// Only a DB operator can request a preview. No HTTP trigger or recipient override.
// Require a fresh request, the owner's latest run, normal opt-in and one atomic claim.
export async function testRecapTick(db:SqlDatabase, sign:(id:number)=>string) {
  const request=await db.prepare(`SELECT id,user_id,activity_id FROM post_run_recaps r WHERE state='requested' AND is_test=1
    AND created_at BETWEEN ? AND ? AND activity_id=(SELECT id FROM activities WHERE user_id=r.user_id AND type IN ('Run','TrailRun','VirtualRun') ORDER BY start_date DESC LIMIT 1)
    ORDER BY created_at LIMIT 1`).bind(Date.now()-900000,Date.now()).first<{user_id:number;activity_id:number;id:string}>();
  if(!request)return;
  const preview=await prepareRecap(db,request.user_id,request.activity_id,false,request.id);
  if(preview) await deliverRecap(db,preview,sign(request.user_id));
}
