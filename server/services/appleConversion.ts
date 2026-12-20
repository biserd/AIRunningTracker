import { z } from "zod";
import { periods } from "@shared/dashboardConversion";
import type { SqlDatabase } from "../d1/activities";
import { startOfPeriod } from "./dashboardConversion";

export const appleWindow = z.object({days:z.enum(periods).default("30")}).strict();
export const appleEvent = z.object({
  event:z.enum(["result","offer","select","purchase","dismiss"]),
  source:z.enum(["strava","garmin","plans"]),
  plan:z.enum(["monthly","annual"]).optional(),
}).strict().refine(v => (v.event==="purchase" || v.event==="select") === !!v.plan);

// User actions indicate intent only. A payment is attributed to a trial only
// within the same signed Apple subscription chain. Never classify a historical
// renewal as a direct acquisition just because it's the first receipt we saw.
export async function appleConversion(db:SqlDatabase, days:number, now=Date.now()) {
  const start = startOfPeriod(now,days);
  const actions = await db.prepare(`
    SELECT f.source, f.properties->>'action' AS action, COUNT(DISTINCT f.user_id) AS runners
    FROM funnel_events f JOIN users u ON u.id=f.user_id
    WHERE f.event='native_apple_journey' AND COALESCE(u.is_admin,0)=0
      AND f.occurred_at>=? AND f.occurred_at<=?
    GROUP BY f.source,f.properties->>'action'`)
    .bind(new Date(start).toISOString(),new Date(now).toISOString())
    .all<{source:string;action:string;runners:number}>();
  const confirmed = await db.prepare(`
    WITH facts AS (
      SELECT a.* FROM apple_conversion_transactions a JOIN users u ON u.id=a.user_id
      WHERE COALESCE(u.is_admin,0)=0 AND a.revoked=0 AND a.purchased_at<=?
    ), chains AS (
      SELECT user_id, original_id,
        MIN(CASE WHEN kind='trial' THEN purchased_at END) AS trial,
        MIN(CASE WHEN kind='paid' AND transaction_id=original_id THEN purchased_at END) AS direct,
        MIN(CASE WHEN kind='paid' THEN purchased_at END) AS paid
      FROM facts GROUP BY user_id,original_id
    )
    SELECT COUNT(DISTINCT CASE WHEN trial>=? THEN user_id END) AS trials,
      COUNT(DISTINCT CASE WHEN direct>=? THEN user_id END) AS direct,
      COUNT(DISTINCT CASE WHEN paid>=? AND paid>trial THEN user_id END) AS converted,
      COUNT(DISTINCT CASE WHEN direct>=? OR (paid>=? AND paid>trial) THEN user_id END) AS paid,
      COUNT(DISTINCT CASE WHEN trial>=? AND trial<=? THEN user_id END) AS mature,
      COUNT(DISTINCT CASE WHEN trial>=? AND trial<=? AND paid>trial AND paid<=trial+2592000000 THEN user_id END) AS retained
    FROM chains`)
    .bind(now,start,start,start,start,start,start,now-30*86400000,start,now-30*86400000)
    .first<{trials:number;direct:number;converted:number;paid:number;mature:number;retained:number}>();
  return {actions:actions.results,confirmed};
}
