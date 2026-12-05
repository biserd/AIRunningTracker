import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarDays, ImagePlus } from "lucide-react";
import { Helmet } from "react-helmet";
import { Link } from "wouter";
import { defaultReviewYear, yearInReviewPath, type ReviewDistanceBand, type YearInReview } from "@shared/yearInReview";
import { buildReviewNarrative, isEditorialTone, reviewCityScenes, yearReviewEditorialPath, type ReviewCityScene, type ReviewScene } from "@shared/yearReviewNarrative";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { YearReviewPoster } from "./year-review-poster";
import { ReviewScenePicker } from "./year-review-scene-picker";
import "./year-in-review.css";

const chapterNames: Record<ReviewScene["id"], string> = {
  open: "Opening", momentum: "By month", rhythm: "Running rhythm",
  moment: "Distance mix", effort: "Pace & effort", comparison: "Year over year", finish: "Closing",
};
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const monthLong = new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" });
const dateShort = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const monthName = (month: number, short = false) => (short ? monthShort : monthLong).format(Date.UTC(2024, month - 1, 15));
const weekdayName = (weekday: number) => weekdayLong.format(Date.UTC(2024, 0, weekday)); // Jan 1, 2024 was a Monday.
const count = (n: number) => number.format(n);
const runLabel = (n: number) => `${count(n)} ${n === 1 ? "run" : "runs"}`;
const unit = (recap: YearInReview) => recap.unitPreference === "miles" ? "mi" : "km";
const distance = (meters: number, recap: YearInReview) => `${decimal.format(meters / (unit(recap) === "mi" ? 1609.344 : 1000))} ${unit(recap)}`;
const time = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  return minutes >= 60 ? `${count(Math.floor(minutes / 60))}h ${minutes % 60}m` : `${minutes}m`;
};
const movingPace = (recap: YearInReview) => {
  const perKm = recap.story?.paceSecondsPerKm;
  if (perKm == null) return null;
  const seconds = Math.round(perKm * (unit(recap) === "mi" ? 1.609344 : 1));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} /${unit(recap)}`;
};
const monthLimit = (recap: YearInReview) => recap.inProgress ? Number(recap.asOfDate.slice(5, 7)) || 12 : 12;
const bandLabels: Record<ReviewDistanceBand, string> = {
  under5k: "Under 5K", fiveTo10k: "5K to under 10K", tenToHalf: "10K to under half", halfPlus: "Half marathon or longer",
};
const panel = "rounded-2xl border border-border bg-card px-4 py-5 text-card-foreground sm:px-7 sm:py-7";
const control = "min-h-11 rounded-lg border border-border bg-background px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600";

function Metrics({ values }: { values: [string, string][] }) {
  return <dl className="recap-analytics-metrics">
    {values.map(([label, value]) => <div key={label}>
      <dt className="text-sm opacity-80">{label}</dt>
      <dd className="mt-1 break-words text-lg font-bold tabular-nums sm:text-xl">{value}</dd>
    </div>)}
  </dl>;
}

function Momentum({ recap }: { recap: YearInReview }) {
  const [metric, setMetric] = useState<"distance" | "runs">("distance");
  const months = recap.months.filter(m => m.month <= monthLimit(recap));
  const amount = (m: typeof months[number]) => metric === "distance" ? m.distanceMeters : m.runCount;
  const label = (m: typeof months[number]) => metric === "distance" ? distance(m.distanceMeters, recap) : runLabel(m.runCount);
  const peak = Math.max(0, ...months.map(amount)), scale = Math.max(1, peak);
  const busiest = months.filter(m => m.runCount === peak);
  // The opening copy already calls out the distance peak. Add context only for the alternate measure.
  const callout = metric === "distance" || peak === 0 ? null
    : busiest.length === 1 ? `${monthName(busiest[0].month)} led with ${runLabel(peak)}.` : `${runLabel(peak)} in your busiest months.`;
  return <section className="recap-analytics-panel" aria-label="Monthly progress">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="text-lg font-bold">{metric === "distance" ? "Distance by month" : "Runs by month"}</h3>
        {callout && <p className="mt-1 text-sm text-muted-foreground">{callout}</p>}
      </div>
      <div className="recap-chart-switch" role="group" aria-label="Chart measure">
        {(["distance", "runs"] as const).map(value => <button key={value} type="button"
          aria-pressed={metric === value} onClick={() => setMetric(value)}
          className="min-h-11 rounded-md px-3 text-sm font-semibold capitalize aria-pressed:bg-slate-900 aria-pressed:text-white">{value}</button>)}
      </div>
    </div>
    <figure className="mt-4" aria-label="Bar chart. Open monthly values for exact figures.">
      <div aria-hidden="true" className="recap-month-bars grid h-28 items-end gap-1 border-b border-border sm:h-36 sm:gap-1.5"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, months.length)}, minmax(0,1fr))` }}>
        {months.map(m => <div key={m.month} className="recap-bar h-full min-w-0">
          <span title={`${monthName(m.month)}: ${label(m)}`} data-peak={amount(m) === peak && peak > 0}
            style={{ height: `${amount(m) / scale * 100}%` }} />
        </div>)}
      </div>
      <div aria-hidden="true" className="mt-1 grid min-h-6 gap-1 text-center text-[11px] text-muted-foreground sm:text-xs"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, months.length)}, minmax(0,1fr))` }}>
        {months.map((m, index) => <span key={m.month} className={index % 3 === 0 || months.length <= 4 || (peak > 0 && amount(m) === peak) ? "" : "invisible sm:visible"}>{monthName(m.month, true)}</span>)}
      </div>
    </figure>
    <Values title="Monthly values" rows={months.map(m => [monthName(m.month), label(m)])} />
  </section>;
}

function Values({ title, rows }: { title: string; rows: [string, string][] }) {
  return <details className="mt-3 border-t border-border">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold underline underline-offset-4 first-letter:uppercase">
      <span aria-hidden="true" className="recap-disclosure text-base">＋</span>{title}
    </summary>
    <dl className="grid gap-x-8 sm:grid-cols-2">
      {rows.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-2 border-t border-border/60 py-1.5 text-sm">
        <dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd>
      </div>)}
    </dl>
  </details>;
}

function RankedBars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(...rows.map(item => item.value), 1);
  return <ul className="mt-3 grid gap-2 sm:grid-cols-2 sm:gap-x-6">
    {rows.map(({ label, value }) => <li key={label} className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span><span className="shrink-0 font-semibold tabular-nums">{runLabel(value)}</span>
      </div>
      <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-muted">
        <span className="block h-full rounded-full bg-orange-600" style={{ width: `${value / max * 100}%` }} />
      </div>
    </li>)}
  </ul>;
}

function Rhythm({ recap }: { recap: YearInReview }) {
  const story = recap.story!;
  const peak = Math.max(...story.weekdays.map(item => item.runCount), 0);
  const busiest = story.weekdays.filter(item => item.runCount === peak);
  return <section className="recap-analytics-panel" aria-label="Running rhythm">
    <Metrics values={[["Active weeks", count(story.activeWeeks)], ["Longest weekly streak", `${count(story.longestWeekStreak)} wk`]]} />
    <h3 className="mt-6 text-lg font-bold">Runs by weekday</h3>
    {busiest.length === 1 && <p className="mt-1 text-sm text-muted-foreground">{weekdayName(busiest[0].weekday)} was your most frequent run day.</p>}
    <RankedBars rows={story.weekdays.map(day => ({ label: weekdayName(day.weekday), value: day.runCount }))} />
    <p className="mt-4 text-xs text-muted-foreground">Weeks start Monday. Days are based on UTC.</p>
  </section>;
}

function DistanceMix({ recap }: { recap: YearInReview }) {
  const story = recap.story!;
  return <section className="recap-analytics-panel" aria-label="Running distances">
    <Metrics values={[
      ["Average run", story.averageRunMeters === null ? "Not recorded" : distance(story.averageRunMeters, recap)],
      ["Biggest week", story.biggestWeekMeters > 0 ? distance(story.biggestWeekMeters, recap) : "Not recorded"],
    ]} />
    <h3 className="mt-6 text-lg font-bold">Runs by distance</h3>
    <RankedBars rows={story.distanceBands.map(band => ({ label: bandLabels[band.band], value: band.runCount }))} />
    <p className="mt-4 text-xs text-muted-foreground">Only runs with recorded distance are counted here.</p>
  </section>;
}

function Effort({ recap, milestones }: { recap: YearInReview; milestones: ReviewScene["milestones"] }) {
  const story = recap.story!, pace = movingPace(recap);
  return <section aria-label="Pace and elevation" className="recap-analytics-panel">
    <h3 className="text-lg font-bold">Pace & effort</h3>
    <dl className="recap-milestones">
      {pace && <div><dt>Average moving pace</dt><dd>{pace}<small>{count(story.paceRunCount)} of {runLabel(recap.runCount)}</small></dd></div>}
      {milestones?.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}<small>{item.detail}</small></dd></div>)}
    </dl>
  </section>;
}

function cumulative(months: YearInReview["months"], limit: number) {
  let total = 0;
  return months.filter(m => m.month <= limit).map(m => ({ ...m, distanceMeters: total += m.distanceMeters }));
}

function Comparison({ recap }: { recap: YearInReview }) {
  const previous = recap.story?.previous;
  if (!previous) return <section className={panel}>
    <h3 className="text-xl font-bold">No earlier runs in this period</h3>
    <p className="mt-2 text-sm text-muted-foreground">There’s nothing to compare yet. The other chapters show what you logged in {recap.year}.</p>
  </section>;
  const limit = monthLimit(recap);
  const now = cumulative(recap.months, limit), then = cumulative(previous.months, limit);
  const peak = Math.max(1, recap.distanceMeters, previous.distanceMeters);
  const difference = recap.distanceMeters - previous.distanceMeters;
  const x = (month: number) => limit <= 1 ? 300 : 10 + (month - 1) * 580 / (limit - 1);
  const y = (meters: number) => 152 - 142 * meters / peak;
  const path = (series: typeof now) => series.map(m => `${x(m.month)},${y(m.distanceMeters)}`).join(" ");
  return <section className="recap-analytics-panel" aria-label="Year over year comparison">
    <p className="mb-4 text-sm text-muted-foreground">{recap.inProgress
      ? `Through ${dateShort.format(Date.parse(recap.asOfDate))} for ${recap.year} and ${dateShort.format(Date.parse(previous.asOfDate))} for ${previous.year} (UTC).`
      : "Comparing two complete calendar years."}</p>
    <Metrics values={[[`${recap.year} distance`, distance(recap.distanceMeters, recap)],
      [`${previous.year} distance`, distance(previous.distanceMeters, recap)],
      ["Runs", `${count(recap.runCount)} vs ${count(previous.runCount)}`]]} />
    {Math.abs(difference) >= 100 && <p className="mt-3 font-semibold">
      {distance(Math.abs(difference), recap)} {difference > 0 ? "more" : "less"} than in {previous.year}.
    </p>}
    <h3 className="mt-5 text-lg font-bold">Cumulative distance</h3>
    <div className="my-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      <span><span aria-hidden="true" className="mr-1 inline-block w-5 align-middle border-t-2 border-orange-600" />{recap.year} (solid)</span>
      <span><span aria-hidden="true" className="mr-1 inline-block w-5 align-middle border-t-2 border-dashed border-muted-foreground" />{previous.year} (dashed)</span>
    </div>
    <svg aria-hidden="true" className="block h-32 w-full overflow-visible sm:h-44" viewBox="0 0 600 160" preserveAspectRatio="none">
      {[10, 81, 152].map(pos => <line key={pos} x1="10" x2="590" y1={pos} y2={pos} stroke="currentColor" opacity=".14" vectorEffect="non-scaling-stroke" />)}
      <polyline points={path(then)} fill="none" stroke="currentColor" opacity=".65" strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
      <polyline points={path(now)} fill="none" stroke="#ea580c" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {limit === 1 && <><circle cx={x(1)} cy={y(then[0]?.distanceMeters ?? 0)} r="4" fill="currentColor" />
        <circle cx={x(1)} cy={y(now[0]?.distanceMeters ?? 0)} r="4" fill="#ea580c" /></>}
    </svg>
    <div aria-hidden="true" className={`flex text-xs text-muted-foreground ${limit > 1 ? "justify-between" : "justify-center"}`}>
      <span>{monthName(1, true)}</span>{limit > 2 && <span>{monthName(Math.ceil(limit / 2), true)}</span>}{limit > 1 && <span>{monthName(limit, true)}</span>}
    </div>
    <Values title="Compare monthly totals" rows={now.map((m, index) => [monthName(m.month),
      `${recap.year}: ${distance(m.distanceMeters, recap)} · ${previous.year}: ${distance(then[index]?.distanceMeters ?? 0, recap)}`])} />
  </section>;
}

function RecapStory({ recap, scene, onSceneChange }: { recap: YearInReview; scene: ReviewCityScene; onSceneChange: (value: ReviewCityScene) => void }) {
  const [chapter, setChapter] = useState<ReviewScene["id"]>("open");
  const [posterOpen, setPosterOpen] = useState(false);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const focusNextFrame = useRef(false);
  const posterHeading = useRef<HTMLHeadingElement>(null);
  const posterTrigger = useRef<HTMLButtonElement | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const { data: editorial } = useQuery<{ tone: unknown }>({
    queryKey: [yearReviewEditorialPath],
    queryFn: ({ signal }) => apiRequest(yearReviewEditorialPath, "GET", undefined, signal),
    staleTime: 15 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const tone = isEditorialTone(editorial?.tone) ? editorial.tone : undefined;
  const scenes = buildReviewNarrative(recap, tone);
  const index = Math.max(0, scenes.findIndex(item => item.id === chapter));
  const frame = scenes[index];
  const theme = reviewCityScenes[scene];
  const singleRunPace = recap.runCount === 1 ? movingPace(recap) : null;
  const last = index === scenes.length - 1;
  const chart = frame.id === "momentum" ? <Momentum recap={recap} /> :
    frame.id === "rhythm" ? <Rhythm recap={recap} /> :
    frame.id === "moment" && recap.story ? <DistanceMix recap={recap} /> :
    frame.id === "effort" && recap.story ? <Effort recap={recap} milestones={frame.milestones} /> :
    frame.id === "comparison" ? <Comparison recap={recap} /> : null;
  useLayoutEffect(() => {
    if (focusNextFrame.current) {
      focusNextFrame.current = false;
      panelHeading.current?.focus({ preventScroll: true });
      // A data chapter can be taller than the preceding chapter on a phone.
      const heading = panelHeading.current;
      const bounds = heading?.getBoundingClientRect();
      if (heading && bounds && (bounds.top < 12 || bounds.bottom > window.innerHeight)) {
        heading.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    }
  }, [index]);
  function go(step: number, focus: boolean) {
    const next = Math.max(0, Math.min(step, scenes.length - 1));
    if (index === next) return;
    focusNextFrame.current = focus;
    setChapter(scenes[next].id);
  }
  function open(trigger: HTMLButtonElement) {
    posterTrigger.current = trigger;
    if (posterOpen) { posterHeading.current?.focus(); return; }
    setPosterOpen(true);
  }
  return <>
    <section aria-label="Your running story">
      <div className="recap-story-meta">
        <p className="text-sm font-semibold text-muted-foreground">
          {recap.inProgress ? `${recap.year} through ${dateShort.format(Date.parse(recap.asOfDate))} UTC` : recap.year}
        </p>
        <ReviewScenePicker value={scene} onChange={onSceneChange} />
        <button className="recap-action" type="button" onClick={e => open(e.currentTarget)}>
          <ImagePlus size={17} aria-hidden="true" /> Make a poster
        </button>
      </div>
      <article className={`recap-frame recap-frame-${frame.id}${chart ? " recap-frame-with-chart" : ""}`} style={{ "--recap-art": `url(${theme.artwork})`, "--recap-accent": theme.accent } as CSSProperties}
        onKeyDown={event => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" || event.altKey || event.metaKey || event.ctrlKey) return;
          if ((event.target as HTMLElement).closest("button, select, a, input, summary")) return;
          event.preventDefault();
          go(index + (event.key === "ArrowRight" ? 1 : -1), true);
        }}
        onTouchStart={e => {
          const point = e.touches[0];
          touchStart.current = e.touches.length === 1 && !(e.target as Element).closest("button, select, a, input, summary") ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchCancel={() => { touchStart.current = null; }}
        onTouchEnd={e => {
          const from = touchStart.current, to = e.changedTouches[0];
          touchStart.current = null;
          if (!from || !to || e.touches.length) return;
          const dx = to.clientX - from.x, dy = to.clientY - from.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1), false);
        }}>
        <div className="recap-story-progress" aria-hidden="true">
          {scenes.map((item, i) => <span key={item.id} data-past={i < index} data-current={i === index} />)}
        </div>
        <div key={frame.id} className="recap-chapter recap-frame-layout" data-testid={`recap-story-${frame.id}`}>
          <div className="recap-frame-copy">
            <p className="recap-kicker">{frame.label}</p>
            <h2 ref={panelHeading} tabIndex={-1}>{frame.title}</h2>
            <p className="recap-frame-body">{frame.body}</p>
            {frame.fact && <dl className="recap-frame-fact"><dt>{frame.fact.label}</dt><dd>{frame.fact.value}</dd></dl>}
            {frame.id === "open" && <dl className="recap-cover-stats">
              <div><dt>Active days</dt><dd>{count(recap.activeDays)}</dd></div>
              {recap.movingSeconds > 0 && <div><dt>Moving time</dt><dd>{time(recap.movingSeconds)}</dd></div>}
              {singleRunPace && <div><dt>Moving pace</dt><dd>{singleRunPace}</dd></div>}
            </dl>}
          </div>
          {chart}
        </div>
      </article>
      <nav className="recap-story-nav" aria-label="Running story navigation">
        {index > 0 && <button className="recap-action" type="button" onClick={() => go(index - 1, true)}>
          <ArrowLeft size={17} aria-hidden="true" /> Back
        </button>}
        <label className="recap-story-position">
          <span className="sr-only">Jump to a chapter</span>
          <select className="recap-action recap-chapter-selector" value={index} onChange={event => go(Number(event.target.value), true)}>
            {scenes.map((item, i) => <option key={item.id} value={i}>{i + 1}. {chapterNames[item.id]}</option>)}
          </select>
        </label>
        <span role="status" className="sr-only">{index + 1} of {scenes.length}: {frame.label}</span>
        {!last ? <button className="recap-action recap-action-primary" type="button" onClick={() => go(index + 1, true)}>
          {index === 0 ? "Continue story" : "Next"} <ArrowRight size={17} aria-hidden="true" />
        </button> : <button className="recap-action recap-action-primary" type="button" onClick={e => open(e.currentTarget)}>
            <ImagePlus size={17} aria-hidden="true" /> Make a poster
          </button>}
      </nav>
    </section>
    {posterOpen && <YearReviewPoster recap={recap} scene={scene} onSceneChange={onSceneChange} onClose={() => {
      setPosterOpen(false);
      requestAnimationFrame(() => posterTrigger.current?.focus());
    }} focusRef={posterHeading} />}
  </>;
}

export default function YearInReviewPage() {
  const { user } = useAuth();
  const now = new Date();
  const [year, setYear] = useState(() => defaultReviewYear(now));
  const [sceneChoice, setSceneChoice] = useState<{ owner: number | string; scene: ReviewCityScene }>();
  const scene = sceneChoice && user?.id === sceneChoice.owner ? sceneChoice.scene : "default";
  const review = useQuery<YearInReview>({
    queryKey: [yearInReviewPath, user?.id, year],
    enabled: Boolean(user?.id),
    queryFn: ({ signal }) => apiRequest(`${yearInReviewPath}?year=${year}`, "GET", undefined, signal),
    staleTime: 60_000,
    gcTime: 0,
  });
  return <main className="mx-auto min-h-screen max-w-4xl px-4 pb-10 pt-4 sm:px-8 sm:pt-7">
    <Helmet><title>Year in Review | RunAnalytics</title><meta name="robots" content="noindex, nofollow" /></Helmet>
    <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">
      <ArrowLeft className="size-4" aria-hidden="true" /> Back to dashboard
    </Link>
    <header className="mb-4 mt-2 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-3xl font-black tracking-tight sm:text-4xl">Year in Review</h1><p className="mt-1 text-sm text-muted-foreground">The story of the runs you logged. Free with your account.</p></div>
      <label className="flex items-center gap-2 text-sm font-semibold" htmlFor="recap-year">Year
        <select id="recap-year" className={control} value={year} onChange={event => setYear(Number(event.target.value))}>
          {[now.getUTCFullYear(), now.getUTCFullYear() - 1].map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
    </header>
    {review.data && review.data.runCount > 0 ? <RecapStory key={year} recap={review.data} scene={scene}
      onSceneChange={value => { if (user?.id) setSceneChoice({ owner: user.id, scene: value }); }} />
      : review.isPending ? <div className="min-h-64 rounded-2xl border border-border bg-muted/40 p-5 text-muted-foreground" role="status">Gathering your runs…</div>
      : review.isError ? <section className={panel}><p role="alert">Your recap couldn’t load.</p>
        <button type="button" className={`${control} mt-3`} onClick={() => void review.refetch()}>Try again</button></section>
      : <section className={panel}>
        <CalendarDays className="mb-2 size-6 text-orange-700 dark:text-orange-400" aria-hidden="true" />
        <h2 className="text-xl font-bold">No runs saved for {year} yet</h2>
        <p className="mt-2 text-muted-foreground">Record a run in RunAnalytics or sync your running history. Once a run is saved to your account, it counts here.</p>
      </section>}
    <p className="mt-5 text-xs leading-relaxed text-muted-foreground">Only you can see this recap. It uses saved runs and UTC dates. Clear Garmin and Strava matches count once. Unsynced phone recordings aren’t included.</p>
  </main>;
}
