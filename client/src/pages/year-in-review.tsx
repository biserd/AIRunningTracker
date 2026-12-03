import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Flag } from "lucide-react";
import { Helmet } from "react-helmet";
import { Link } from "wouter";
import { defaultReviewYear, yearInReviewPath, type YearInReview } from "@shared/yearInReview";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";

function distance(meters: number, units: YearInReview["unitPreference"]) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(meters / (units === "miles" ? 1609.344 : 1000));
}
const monthName = (month: number, style: "short" | "long" = "long") =>
  new Intl.DateTimeFormat(undefined, { month: style, timeZone: "UTC" }).format(new Date(Date.UTC(2026, month - 1, 1)));

function Highlights({ recap }: { recap: YearInReview }) {
  const unit = recap.unitPreference === "miles" ? "mi" : "km";
  const formatDistance = (meters: number) => `${distance(meters, recap.unitPreference)} ${unit}`;
  const minutes = Math.round(recap.movingSeconds / 60);
  const time = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
  const months = recap.months.filter(({ month }) => !recap.inProgress || month <= Number(recap.asOfDate.slice(5, 7)));
  const peak = Math.max(1, ...months.map(({ distanceMeters }) => distanceMeters));
  return <>
    <section aria-label="Your yearly totals" className="rounded-3xl bg-slate-950 p-6 text-white sm:p-9">
      <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-orange-300">{recap.inProgress ? "The year so far" : "Your year on the run"}</p>
      <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">{formatDistance(recap.distanceMeters)}</h2>
      <p className="mt-1 text-slate-300">Total distance</p>
      <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-700 pt-5 sm:grid-cols-3">
        {[["Runs", recap.runCount], ["Active days", recap.activeDays], ["Moving time", time]].map(([label, value]) =>
          <div key={label}><dt className="text-sm text-slate-300">{label}</dt><dd className="mt-0.5 text-2xl font-semibold tabular-nums">{value}</dd></div>)}
      </dl>
    </section>
    <section aria-labelledby="review-months" className="my-6 rounded-2xl border bg-card p-5 sm:p-7">
      <h2 id="review-months" className="text-xl font-bold">Distance by month</h2>
      <p className="mb-5 text-sm text-muted-foreground">{recap.biggestMonth ? `${monthName(recap.biggestMonth)} was your biggest month by distance.` : "Monthly distances appear when you log a run with distance."}</p>
      <ol className="grid gap-2 sm:grid-cols-2 sm:gap-x-8">
        {months.map(({ month, distanceMeters }) => <li key={month} className="grid grid-cols-[3.25rem_1fr_auto] items-center gap-3 py-0.5">
          <span aria-label={monthName(month)}>{monthName(month, "short")}</span>
          <span aria-hidden className="h-2 rounded-full bg-muted"><span className="block h-2 rounded-full bg-orange-600" style={{ width: `${distanceMeters / peak * 100}%` }} /></span>
          <span className="text-sm tabular-nums">{formatDistance(distanceMeters)}</span>
        </li>)}
      </ol>
    </section>
    {recap.longestRunMeters > 0 && <section className="rounded-2xl border bg-card p-5 sm:p-7">
      <h2 className="flex items-center gap-2 font-semibold"><Flag aria-hidden className="size-5 text-orange-600" /> Your longest run</h2>
      <p className="mt-1 text-3xl font-bold">{formatDistance(recap.longestRunMeters)}</p>
    </section>}
  </>;
}

export default function YearInReviewPage() {
  const { user } = useAuth();
  const now = new Date();
  const [year, setYear] = useState(() => defaultReviewYear(now));
  const review = useQuery<YearInReview>({
    queryKey: [yearInReviewPath, user?.id, year],
    enabled: Boolean(user?.id),
    queryFn: () => apiRequest(`${yearInReviewPath}?year=${year}`),
    staleTime: 60_000,
    gcTime: 0,
  });
  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-6 sm:px-8 sm:py-10">
    <Helmet><title>Year in Review | RunAnalytics</title><meta name="robots" content="noindex, nofollow" /></Helmet>
    <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">
      <ArrowLeft className="size-4" aria-hidden /> Back to dashboard
    </Link>
    <header className="mb-5 mt-3 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Year in Review</h1><p className="mt-1 text-sm text-muted-foreground">Your running highlights, free with your account.</p></div>
      <label className="flex items-center gap-2 text-sm font-semibold" htmlFor="recap-year">Year
        <select id="recap-year" className="min-h-11 rounded-md border bg-background px-3" value={year} onChange={event => setYear(Number(event.target.value))}>
          {[now.getUTCFullYear(), now.getUTCFullYear() - 1].map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
    </header>
    {review.isPending ? <p role="status" className="rounded-xl border p-6">Gathering your runs…</p>
      : review.isError ? <section className="rounded-xl border p-6"><p role="alert">Your recap couldn’t load.</p>
        <button type="button" className="mt-3 min-h-11 rounded-md border px-4 font-semibold" onClick={() => void review.refetch()}>Try again</button></section>
      : review.data.runCount === 0 ? <section className="rounded-2xl border bg-card p-6">
        <CalendarDays className="mb-2 size-6 text-orange-600" aria-hidden />
        <h2 className="text-xl font-bold">No runs saved for {year} yet</h2>
        <p className="mt-2 text-muted-foreground">Record a run in RunAnalytics or sync your running history. When a run is saved here, it will count toward your recap.</p>
      </section> : <Highlights recap={review.data}/>}
    <p className="mt-5 text-xs leading-relaxed text-muted-foreground">Only you can see this recap. It uses runs saved to your account, groups dates in UTC, and counts clearly matched Garmin and Strava runs once. Unsynced phone recordings aren’t included.</p>
  </main>;
}
