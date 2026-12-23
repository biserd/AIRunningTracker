import type {SqlDatabase} from "../d1/activities";

export const reportSql=`
WITH cohort AS (
 SELECT r.* FROM post_run_recaps r JOIN users u ON u.id=r.user_id
 WHERE r.is_test=0 AND coalesce(u.is_admin,0)=0 AND r.created_at>=? AND r.state IN ('accepted','failed','sending')
), conversions AS (
 SELECT user_id,CASE event WHEN 'trial_started' THEN 'trial' ELSE 'paid' END kind,
        CAST((julianday(occurred_at)-2440587.5)*86400000 AS INTEGER) ts
 FROM funnel_events WHERE event IN ('trial_started','subscription_payment_confirmed')
 AND occurred_at>=? AND properties->>'subscriptionId' IS NOT NULL
 UNION ALL
 SELECT user_id,kind,purchased_at FROM apple_conversion_transactions a
 WHERE purchased_at>=? AND revoked=0 AND kind IN ('trial','paid') AND NOT EXISTS (
   SELECT 1 FROM apple_conversion_transactions b WHERE b.user_id=a.user_id AND b.original_id=a.original_id
   AND b.kind=a.kind AND b.revoked=0 AND b.purchased_at<a.purchased_at)
), outcomes AS (
 SELECT DISTINCT c.user_id,e.kind FROM cohort c JOIN conversions e ON c.user_id=e.user_id
 WHERE c.free=1 AND c.viewed_at>=c.accepted_at AND e.ts BETWEEN c.viewed_at AND c.viewed_at+
 (CASE e.kind WHEN 'trial' THEN 7 ELSE 30 END)*86400000
)
SELECT count(accepted_at) accepted,coalesce(sum(delivered),0) delivered,
 count(CASE WHEN state='failed' THEN 1 END) failed,
 count(DISTINCT CASE WHEN opened_at IS NOT NULL THEN user_id END) clicks,
 count(DISTINCT CASE WHEN ios_at IS NOT NULL THEN user_id END) ios,
 count(DISTINCT CASE WHEN viewed_at IS NOT NULL THEN user_id END) views,
 count(DISTINCT CASE WHEN advanced_at IS NOT NULL THEN user_id END) advanced,
 count(DISTINCT CASE WHEN unsubscribed_at IS NOT NULL THEN user_id END) unsubscribes,
 (SELECT count(*) FROM outcomes WHERE kind='trial') trials,
 (SELECT count(*) FROM outcomes WHERE kind='paid') paid FROM cohort`;

export async function postRunReport(db:SqlDatabase,now=Date.now()) {
  const since=now-30*86400000;
  return db.prepare(reportSql).bind(since,new Date(since).toISOString(),since).first();
}

export async function postRunEvent(db:SqlDatabase,user:number,entry:{recap:string;activity:number;event:string;platform:string}) {
  const now=Date.now();
  await db.prepare(`UPDATE post_run_recaps SET opened_at=coalesce(opened_at,?),
    ios_at=coalesce(ios_at,?), viewed_at=coalesce(viewed_at,?),advanced_at=coalesce(advanced_at,?)
    WHERE user_id=? AND activity_id=? AND id=? AND state='accepted' AND accepted_at>=?`)
    .bind(now,entry.platform==="ios"?now:null,entry.event!=="opened"?now:null,
      entry.event==="advanced"?now:null,user,entry.activity,entry.recap,now-30*86400000).run();
}
