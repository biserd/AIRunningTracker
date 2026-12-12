import type { AtomicSqlDatabase } from "../d1/jobStore";
import { formatRunDistance, formatRunDuration, formatRunPace, runUnitLabels } from "@shared/runFormatting";
import type { NextRunSummary } from "@shared/runnerAssessment";

// Compare only preview-safe totals. Check ownership on both sides, and exclude
// retrospective imports, non-Strava entries, and runs preceding the free report.
export async function nextRunSummary(db: AtomicSqlDatabase, userId: number, pinnedId: number,
  units: string | null | undefined): Promise<NextRunSummary | null> {
  const row = await db.prepare(`
    SELECT a.id, a.start_date, a.distance, a.moving_time, p.distance AS previous_distance,
           p.moving_time AS previous_time
    FROM users u
    JOIN activities p ON p.user_id=u.id AND p.id=? AND p.strava_id IS NOT NULL
    JOIN activities a ON a.user_id=u.id AND a.id<>p.id
    WHERE u.id=? AND u.strava_connected=1 AND a.locked_for_free=1 AND a.strava_id IS NOT NULL
      AND lower(replace(trim(a.type),' ','')) IN ('run','trailrun','virtualrun')
      AND a.distance>=1000 AND a.moving_time>0 AND p.distance>0 AND p.moving_time>0
      AND julianday(a.start_date)>julianday(p.start_date)
      AND julianday(a.start_date)>julianday(u.created_at)
    ORDER BY a.start_date DESC,a.id DESC LIMIT 1`).bind(pinnedId,userId).first<{
      id:number;start_date:string;distance:number;moving_time:number;previous_distance:number;previous_time:number;
    }>();
  if (!row) return null;
  const { distanceUnit, paceUnit } = runUnitLabels(units);
  const difference = row.distance - row.previous_distance;
  const delta = Math.round((row.moving_time / row.distance - row.previous_time / row.previous_distance)
    * (distanceUnit === "mi" ? 1609.344 : 1000));
  const change = Math.abs(difference) > row.previous_distance * 0.2
    ? formatRunDistance(Math.abs(difference), units) + " " + distanceUnit + (difference > 0 ? " longer" : " shorter")
    : Math.abs(delta) <= 5 ? "Similar pace" : Math.abs(delta) + " sec" + paceUnit + (delta < 0 ? " faster" : " slower");
  return {
    id: row.id, startDate: row.start_date,
    distance: formatRunDistance(row.distance, units) + " " + distanceUnit,
    duration: formatRunDuration(row.moving_time),
    pace: formatRunPace(row.moving_time, row.distance, units) + paceUnit,
    change,
  };
}
