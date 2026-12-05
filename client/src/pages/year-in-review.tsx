import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet";
import { Link } from "wouter";
import { defaultReviewYear, yearInReviewPath, type YearInReview } from "@shared/yearInReview";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { RecapHeading, RecapNavigation, YearReviewDashboard } from "./year-review-dashboard";

export default function YearInReviewPage() {
  const { user, logout } = useAuth();
  const now = new Date();
  const [year, setYear] = useState(() => defaultReviewYear(now));
  const thisYear=now.getUTCFullYear();
  const runner=[user?.firstName,user?.lastName].filter(Boolean).join(" ");
  const review=useQuery<YearInReview>({
    queryKey:[yearInReviewPath,user?.id,year],
    enabled:Boolean(user?.id),
    queryFn:({signal})=>apiRequest(`${yearInReviewPath}?year=${year}`,"GET",undefined,signal),
    staleTime:60_000,
    gcTime:0,
  });
  return <div className="yrf-root">
    <Helmet><title>Year in Review | Run Analytics</title><meta name="robots" content="noindex, nofollow"/></Helmet>
    <RecapNavigation runner={runner} logout={logout}/>
    <main className="yrf-width yrf-main">
      <RecapHeading year={year} years={[thisYear,thisYear-1]} onYear={setYear}/>
      {review.data&&review.data.runCount>0 ? <YearReviewDashboard key={`${user?.id}:${year}`} recap={review.data} runner={runner}/> :
        <section className="yrf-card yrf-empty">
          <h1 className="yrf-section-heading"><strong>Year in Review</strong></h1>
          {review.isPending?<p role="status">Gathering your runs…</p>:
            review.isError?<><p role="alert">Your recap couldn’t load.</p><button className="underline" type="button" onClick={()=>void review.refetch()}>Try again</button></>:
            <><h2>No runs saved for {year}</h2><p>Record a run in Run Analytics or sync your runs from Garmin or Strava. Saved runs will appear here when they’re available.</p>
              <Link className="underline" href="/activities">View your activities</Link></>}
        </section>}
    </main>
  </div>;
}
