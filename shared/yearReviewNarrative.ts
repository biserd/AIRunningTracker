import type { YearInReview } from "./yearInReview";

export const yearReviewEditorialPath = "/api/runs/year-review-editorial";
export const editorialTones = ["quiet", "forward", "reflective"] as const;
export type EditorialTone = typeof editorialTones[number];
export const isEditorialTone = (value: unknown): value is EditorialTone =>
  typeof value === "string" && editorialTones.some(tone => tone === value);

const closingLines: Record<EditorialTone, string> = {
  quiet: "Take a moment to remember the run you’d do again, just because.",
  forward: "Of all the runs you did, which one makes you want to head out again?",
  reflective: "The numbers tell you how far you went. Only you know which run meant the most.",
};

export type ReviewScene = {
  id: "open" | "momentum" | "rhythm" | "moment" | "effort" | "comparison" | "finish";
  label: string;
  title: string;
  body: string;
  fact?: { label: string; value: string };
  milestones?: { label: string; value: string; detail: string }[];
};

const int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const precise = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const month = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });
const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const plural = (n: number, word: string) => int.format(n) + " " + word + (n === 1 ? "" : "s");
const dayName = (n: number) => month.format(Date.UTC(2024, n - 1, 1));
const asOf = (r: YearInReview) => date.format(Date.parse(r.asOfDate));
// Nepal Survey Department's official summit height. Compare vertical gain with
// height above sea level, not with distance on a summit route.
export const everestHeightMeters = 8_848.86;
export function climbMilestone(meters: number, units: YearInReview["unitPreference"]) {
  if (!Number.isFinite(meters) || meters <= 0) return null;
  const climb = `${int.format(meters * (units === "miles" ? 3.28084 : 1))} ${units === "miles" ? "ft" : "m"}`;
  return { climb, everests: meters >= everestHeightMeters / 4 ? `${decimal.format(meters / everestHeightMeters)}× Everest` : null };
}

export function recapDistance(meters: number, r: YearInReview): string {
  const miles = r.unitPreference === "miles", value = meters / (miles ? 1609.344 : 1000);
  const n = value > 0 && value < 0.01 ? "<0.01" : (value < 0.1 ? precise : decimal).format(value);
  return n + (miles ? " mi" : " km");
}

export function buildReviewNarrative(r: YearInReview, tone: EditorialTone = "reflective"): ReviewScene[] {
  if (r.runCount === 0) return [];
  const s = r.story;
  const earlier = s?.previous;
  const more = earlier && earlier.distanceMeters > 0 && r.distanceMeters - earlier.distanceMeters >= Math.max(1000, earlier.distanceMeters * .1);
  const steady = (s?.longestWeekStreak ?? 0) >= 6;
  const title = steady ? "You kept showing up." : more ? "You went farther." :
    r.longestRunMeters >= 21_097.5 ? "You went the distance." :
      r.runCount === 1 ? "One run. Yours." : "The runs that made your year.";
  const distance = r.distanceMeters > 0 ? recapDistance(r.distanceMeters, r) : null;
  const scenes: ReviewScene[] = [{
    id: "open", label: "The opening", title,
    body: steady ? "Run after run, you made time to get out. Here’s what those weeks added up to." :
      more ? `You logged ${recapDistance(r.distanceMeters - earlier.distanceMeters, r)} more than ${r.inProgress ? "at this point in" : "in"} ${earlier.year}.` :
        r.runCount === 1 ? "You got out and logged a run. That’s a moment worth keeping." :
          "No two runs are quite the same. Here’s what stood out in the ones you logged.",
    fact: distance ? { label: `Across ${plural(r.runCount, "run")}`, value: distance } :
      { label: "Logged", value: plural(r.runCount, "run") },
  }];
  const limit = r.inProgress ? Number(r.asOfDate.slice(5, 7)) : 12;
  const months = r.months.filter(m => m.month <= limit);
  const biggest = months.find(m => m.month === r.biggestMonth && m.distanceMeters > 0);
  const joint = biggest && months.filter(m => m.distanceMeters === biggest.distanceMeters).length > 1;
  if (r.runCount > 1) {
    scenes.push({
      id: "momentum", label: "The year in motion",
      title: biggest ? `${dayName(biggest.month)} stood out.` : "Run by run.",
      body: biggest ? `In ${dayName(biggest.month)}, ${plural(biggest.runCount, "run")} added up to ${recapDistance(biggest.distanceMeters, r)}${joint ? ", tied for your biggest month by distance." : ", more than in any other month."}` :
        "See how your logged runs were spread across the months.",
    });
  }
  if (r.runCount > 1 && s) scenes.push({
    id: "rhythm", label: "Finding your rhythm",
    title: steady ? `${int.format(s.longestWeekStreak)} weeks in a row.` : "Making time to run.",
    body: s.activeWeeks > 1 ? `You logged at least one run in ${plural(s.activeWeeks, "week")}.` :
      "See which days you got out and how often you ran.",
  });
  if (r.runCount > 1 && r.longestRunMeters > 0) {
    scenes.push({
      id: "moment", label: "The standout", title: "Your longest distance.",
      body: "However it felt on the day, this was the farthest you ran in a single outing this year.",
      fact: { label: "Longest recorded run", value: recapDistance(r.longestRunMeters, r) },
    });
  }
  const climb = climbMilestone(s?.elevationGainMeters ?? 0, r.unitPreference), step = s?.milestones?.steps, energy = s?.milestones?.energy;
  const milestones: NonNullable<ReviewScene["milestones"]> = [];
  if (climb) milestones.push({ label: "Recorded elevation gain", value: climb.everests || climb.climb,
    detail: `${climb.everests ? `${climb.climb} of ascent · Approximate height equivalent · ` : ""}${s!.elevationRunCount} of ${plural(r.runCount, "run")}` });
  if (step) {
    const stepRuns = step.recordedRuns + step.estimatedRuns;
    milestones.push({ label: step.estimatedRuns > 0 ? "Running steps · includes estimates" : "Recorded running steps",
      value: `${step.estimatedRuns > 0 ? "≈" : ""}${int.format(step.total)}`,
      detail: `${stepRuns} of ${plural(r.runCount, "run")}${step.estimatedRuns > 0 ? " · Cadence × duration where steps weren’t recorded" : ""}` });
  }
  if (energy) milestones.push({ label: "Recorded active calories", value: `${int.format(energy.kilocalories)} kcal`,
    detail: `${energy.runCount} of ${plural(r.runCount, "run")} · Device-reported` });
  if (milestones.length > 0 || (r.runCount > 1 && s?.paceRunCount)) scenes.push({
    id: "effort", label: "What it took",
    title: climb?.everests ? "The climb adds up." : "The effort adds up.",
    body: "This is what your devices captured on the runs with enough data.",
    milestones,
  });
  if (earlier) scenes.push({
    id: "comparison", label: "A year apart", title: "Two years, side by side.",
    body: r.inProgress ? "See how your distance added up through the same point last year." : "See how your distance added up across both calendar years.",
  });
  scenes.push({
    id: "finish", label: "The closing frame", title: r.inProgress ? "The year isn’t over." : "That was your year on the run.",
    body: closingLines[tone],
    fact: { label: r.inProgress ? `Through ${asOf(r)} UTC` : "In your running log",
      value: plural(r.activeDays, "active day") },
  });
  return scenes;
}

export const reviewPosterArtwork = "/year-review-dusk-v1.jpg";
export const reviewCityScenes = {
  default: { label: "Mountain sunset", artwork: reviewPosterArtwork, crop: .87, accent: "#ffc397" },
  nyc: { label: "New York", artwork: "/year-review-new-york-v1.jpg", crop: .65, accent: "#ffcc9e" },
  london: { label: "London", artwork: "/year-review-london-v1.jpg", crop: .65, accent: "#fbd68e" },
  sf: { label: "San Francisco", artwork: "/year-review-san-francisco-v1.jpg", crop: .6, accent: "#a6ebdc" },
  tokyo: { label: "Tokyo", artwork: "/year-review-tokyo-v1.jpg", crop: .6, accent: "#ffd0e7" },
} as const;
export type ReviewCityScene = keyof typeof reviewCityScenes;
export const isReviewCityScene = (s: string): s is ReviewCityScene => Object.hasOwn(reviewCityScenes, s);
export const posterFormats = {
  feed: { label: "Feed", width: 1080, height: 1350 },
  stories: { label: "Stories", width: 1080, height: 1920 },
} as const;
export type PosterFormat = keyof typeof posterFormats;

/** Explicit allowlist. No names, routes, individual runs, heart rate or user identifiers. */
export function reviewPosterData(r: YearInReview, enteredClimbMeters?: number) {
  const headline = buildReviewNarrative(r)[0]?.title ?? "My year on the run.";
  const recordedClimb = r.story?.milestones?.ownClimb;
  const entered = typeof enteredClimbMeters === "number" && enteredClimbMeters > 0 && enteredClimbMeters <= 5_000_000
    ? enteredClimbMeters : undefined;
  const climb = climbMilestone(entered ?? recordedClimb?.meters ?? 0, r.unitPreference);
  const lastMonth = r.inProgress ? Number(r.asOfDate.slice(5, 7)) : 12;
  // Do not use the private recap's all-source months for a social export.
  const mileage = r.story?.shareableMileage;
  const chartMonths = mileage?.months.filter(m => m.month <= lastMonth);
  const hasChart = chartMonths && chartMonths.filter(m => m.distanceMeters > 0).length >= 2;
  return {
    headline: headline.replace(/^You kept/, "I kept").replace(/^You went/, "I went").replace(/Yours\.$/, "Mine."),
    period: r.inProgress ? `${r.year} SO FAR / THROUGH ${asOf(r).toUpperCase()} UTC` : String(r.year),
    primary: r.distanceMeters > 0 ? { value: recapDistance(r.distanceMeters, r), label: "TOTAL DISTANCE" }
      : { value: int.format(r.runCount), label: r.runCount === 1 ? "RUN LOGGED" : "RUNS LOGGED" },
    stats: r.distanceMeters > 0
      ? [{ value: int.format(r.runCount), label: "RUNS" }, { value: int.format(r.activeDays), label: "ACTIVE DAYS" }]
      : [{ value: int.format(r.activeDays), label: "ACTIVE DAYS" }],
    climb: climb ? { value: climb.everests ? `≈ ${climb.everests}` : climb.climb, detail: climb.everests ? climb.climb : undefined,
      label: entered ? "SELF-REPORTED CLIMB" : "RUNANALYTICS RECORDED CLIMB" } : null,
    monthlyChart: mileage && hasChart && chartMonths ? {
      months: chartMonths.map(m => ({ month: m.month, distanceMeters: m.distanceMeters, distance: recapDistance(m.distanceMeters, r) })),
      runCount: mileage.runCount,
    } : null,
  };
}
