import { formatRunDuration } from "./runFormatting";

type Lap = { distance?: number; moving_time?: number; average_heartrate?: number; total_elevation_gain?: number };
type Streams = Partial<Record<"distance" | "time" | "heartrate" | "altitude", { data?: number[] }>>;
export interface SplitData {
  split: string;
  splitNumber: number;
  pace: number;
  paceFormatted: string;
  time: number;
  timeFormatted: string;
  distance: number;
  distanceFormatted: string;
  elevation?: number;
  avgHeartRate?: number;
  source: "lap" | "stream";
  paceVariation: number;
}

const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

// Summary totals are never enough to infer individual splits. Prefer the device's
// own moving-time laps. Otherwise use elapsed time between measured samples.
export function recordedSplits(laps?: Lap[] | null, streams?: Streams | null, units?: string): SplitData[] {
  const imperial = units === "mi" || units === "miles";
  const unit = imperial ? "mi" : "km";
  const meters = imperial ? 1609.344 : 1000;
  const rows: SplitData[] = [];
  function add(source: SplitData["source"], n: number, distanceM: number, seconds: number, hr?: number, gain?: number) {
    const distance = distanceM / meters;
    const pace = seconds / distance;
    if (!positive(pace)) return;
    rows.push({
      source, split: source === "lap" ? "Lap " + n : n + " " + unit, splitNumber: n,
      time: seconds, timeFormatted: formatRunDuration(seconds), pace, paceFormatted: formatRunDuration(pace),
      distance, distanceFormatted: distance.toFixed(2) + " " + unit,
      avgHeartRate: positive(hr) ? Math.round(hr) : undefined,
      elevation: gain != null && Number.isFinite(gain) && gain >= 0 ? Math.round(gain) : undefined,
      paceVariation: 0,
    });
  }
  if (Array.isArray(laps)) laps.forEach((lap, i) => {
    if (positive(lap?.distance) && positive(lap?.moving_time))
      add("lap", i + 1, lap.distance, lap.moving_time, lap.average_heartrate, lap.total_elevation_gain);
  });

  if (!rows.length) {
    const d = streams?.distance?.data, t = streams?.time?.data;
    if (!Array.isArray(d) || !Array.isArray(t) || d.length !== t.length || d.length < 2) return [];
    const hr = streams?.heartrate?.data, alt = streams?.altitude?.data;
    let start = 0, target = 1;
    for (let i = 0; i < d.length; i++) {
      if (!Number.isFinite(d[i]) || !Number.isFinite(t[i]) || d[i] < 0 || t[i] < 0 ||
        (i > 0 && (d[i] < d[i-1] || t[i] < t[i-1]))) return [];
      if (d[i] - d[0] < target * meters) continue;
      // Don't interpolate missing boundaries across large gaps in recording.
      if (d[i] - d[0] >= (target + 1) * meters || t[i] <= t[start]) return [];
      const samples = Array.isArray(hr) && hr.length === d.length ? hr.slice(start + 1, i + 1).filter(positive) : [];
      let gain: number | undefined;
      if (Array.isArray(alt) && alt.length === d.length) {
        gain = 0;
        for (let j = start + 1; j <= i; j++) {
          if (!Number.isFinite(alt[j]) || !Number.isFinite(alt[j-1])) { gain = undefined; break; }
          gain += Math.max(0, alt[j] - alt[j-1]);
        }
      }
      add("stream", target++, d[i] - d[start], t[i] - t[start],
        samples.length ? samples.reduce((sum, v) => sum + v, 0) / samples.length : undefined, gain);
      start = i;
    }
  }
  if (!rows.length) return [];
  const mean = rows.reduce((sum, row) => sum + row.time, 0) / rows.reduce((sum, row) => sum + row.distance, 0);
  return rows.map(row => ({ ...row, paceVariation: (row.pace / mean - 1) * 100 }));
}
