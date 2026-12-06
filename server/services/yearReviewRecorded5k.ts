import type { FeedRun } from "../../shared/runningFeed";

export function recordedStrava5k(efforts: unknown): number | undefined {
  if (!Array.isArray(efforts)) return;
  let best: number | undefined;
  for (const entry of efforts) {
    if (!entry || typeof entry !== "object") continue;
    const {name, distance, elapsed_time: seconds} = entry;
    if (!Number.isSafeInteger(seconds) || seconds <= 0) continue;
    // Require the provider's 5K effort, not a shorter/labeled segment or moving time.
    if (typeof name !== "string" || !/^5\s*(?:k|km|kilometers?)$/i.test(name.trim())) continue;
    if (typeof distance !== "number" || !Number.isFinite(distance) || Math.abs(distance - 5000) > 10) continue;
    if (best === undefined || seconds < best) best = seconds;
  }
  return best;
}

type LoadEfforts = (userId: number, stravaId: string, signal: AbortSignal) => Promise<unknown>;
type CacheEntry = {until: number; seconds?: number};
const quarterHour = 15 * 60_000;

/** Bounded private enrichment; no full season resync or persistent provider cache. */
export function createYearReviewRecorded5k(load: LoadEfforts, clock = Date.now) {
  const cache = new Map<string, CacheEntry>();
  const pending = new Map<string, Promise<number | undefined>>();
  let requestTimes: number[] = [];

  function lookup(owner: number, id: string) {
    const key = `${owner}:${id}`;
    const now = clock();
    const saved = cache.get(key);
    if (saved && saved.until > now) return Promise.resolve(saved.seconds);
    if (saved) cache.delete(key);
    const existing = pending.get(key);
    if (existing) return existing;
    requestTimes = requestTimes.filter(time => time > now - quarterHour);
    if (requestTimes.length >= 16 || pending.size >= 6) return Promise.resolve(undefined);
    requestTimes.push(now);

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error("Recorded effort lookup timed out")); }, 2800);
    });
    const read = Promise.race([Promise.resolve().then(() => load(owner, id, controller.signal)), timeout])
      .then(efforts => ({until:clock() + (Array.isArray(efforts) ? 12 * 60 * 60_000 : quarterHour),seconds:recordedStrava5k(efforts)}))
      .catch((): CacheEntry => ({until:clock() + quarterHour}))
      .then(result => {
        cache.set(key, result);
        if (cache.size > 2048) cache.delete(cache.keys().next().value!);
        return result.seconds;
      })
      .finally(() => { clearTimeout(timer); pending.delete(key); });
    pending.set(key, read);
    return read;
  }

  return async (owner: number, runs: FeedRun[], year: number, now: Date) => {
    const start = Date.UTC(year, 0, 1), end = Math.min(now.getTime(), Date.UTC(year + 1, 0, 1) - 1);
    const candidates = runs.filter(run => {
      const at = Date.parse(run.startDate);
      return run.source === "strava" && /^[1-9]\d{0,18}$/.test(run.reviewStravaActivityId ?? "") &&
        at >= start && at <= end && run.distance >= 4950 && run.movingTime > 0;
    });
    const byPace = (a: FeedRun, b: FeedRun) => a.movingTime/a.distance - b.movingTime/b.distance ||
      Date.parse(b.startDate) - Date.parse(a.startDate);
    // Check recognizable 5K races first, then fast longer runs. Pace only ranks
    // candidates; it never fills a result.
    const named = candidates.filter(run => /\b5\s*(?:k|km|kilometers?)\b/i.test(run.name)).sort(byPace);
    const near = candidates.filter(run => run.distance <= 5500).sort(byPace);
    const shortlist = Array.from(new Set([...named.slice(0, 2), ...near.slice(0, 1), ...candidates.sort(byPace)])).slice(0, 4);
    await Promise.all(shortlist.map(async run => {
      const seconds = await lookup(owner, run.reviewStravaActivityId!);
      if (seconds !== undefined && (!run.elapsedTime || seconds <= run.elapsedTime + 1)) run.reviewRecorded5k = seconds;
    }));
  };
}
