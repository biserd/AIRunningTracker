import React from "react";
import { yearInReviewLandingPath, yearInReviewSignInPath } from "./yearInReview";

export const yearReviewSamplePoster = "/year-review-sample-feed-v2.jpg";
export const yearReviewLandingCss = "/running-year-in-review-v1.css";
export const yearReviewLandingMeta = {
  title: "Running Year in Review | Run Analytics",
  description: "See your running year in monthly mileage, a daily activity grid, and running streaks. Download a shareable recap, free with a Run Analytics account.",
  canonical: "https://aitracker.run" + yearInReviewLandingPath,
};

export function YearReviewLandingContent({ siteOrigin = "", signInHref = siteOrigin + yearInReviewSignInPath }: {
  siteOrigin?: string; signInHref?: string;
}) {
  return <div className="yr-landing">
    <header className="yr-shell yr-header">
      <a className="yr-brand" href={siteOrigin + "/"} aria-label="Run Analytics home"><i aria-hidden="true"><span /></i> Run Analytics</a>
      <span className="yr-header-caption">YEAR IN REVIEW</span>
    </header>
    <main>
      <section className="yr-shell yr-hero" aria-labelledby="yr-heading">
        <div className="yr-intro">
          <p className="yr-kicker">FREE YEAR IN REVIEW</p>
          <h1 id="yr-heading">Your miles.<br /><span>Your story.</span></h1>
          <p className="yr-lead">See the months you found your rhythm, the runs that pushed you farther, and how it all added up. Then take your year with you in a poster worth sharing.</p>
          <div className="yr-hero-actions">
            <a className="yr-button" href={signInHref}>Get my recap <span aria-hidden="true">↗</span></a>
            <a className="yr-sample-link" href="#example">See the sample <span aria-hidden="true">↓</span></a>
          </div>
          <p className="yr-no-charge">Free with your account. No card or trial needed.</p>
        </div>
        <figure className="yr-example" id="example">
          <figcaption><strong>THE RUNNING EDITION</strong><span>SAMPLE DATA</span></figcaption>
          <img src={yearReviewSamplePoster} width="800" height="1000"
            alt="Example indigo running recap poster with abstract track lanes, total distance, a weekly streak, total runs and time on feet." />
        </figure>
      </section>
      <section className="yr-shell yr-contents" aria-labelledby="yr-contents-heading">
        <p className="yr-kicker">WHAT YOU'LL SEE</p>
        <h2 id="yr-contents-heading">A year that adds up.</h2>
        <div className="yr-grid">
          <article><span className="yr-number" aria-hidden="true">01</span><h3>See your rhythm</h3><p>Explore monthly mileage and tap any day in your calendar to see how often you ran. See your longest daily and weekly streaks.</p></article>
          <article><span className="yr-number" aria-hidden="true">02</span><h3>Find your standouts</h3><p>See your longest outing, biggest month, and the climb you accumulated. Recorded elevation and calorie highlights appear privately when available.</p></article>
          <article><span className="yr-number" aria-hidden="true">03</span><h3>Share the highlights</h3><p>Download a 4:5 recap poster. The optional weekly streak uses only runs recorded in Run Analytics.</p></article>
        </div>
      </section>
      <section className="yr-shell yr-start" aria-labelledby="yr-start-heading">
        <div><p className="yr-kicker">YOUR RECAP STAYS PRIVATE</p><h2 id="yr-start-heading">Start with the runs you have.</h2>
        <p>Sign in with your Run Analytics account. Runs you saved in the app or synced from <a href={siteOrigin + "/strava"}>Strava</a> or <a href={siteOrigin + "/garmin"}>Garmin</a> can count toward your private recap. You decide whether to share the poster; it doesn’t include your name, routes, or GPS data.</p></div>
        <a className="yr-button" href={signInHref}>Get my recap <span aria-hidden="true">↗</span></a>
      </section>
    </main>
    <footer className="yr-shell yr-footer"><a href={siteOrigin + "/"}>Run Analytics</a><a href={siteOrigin + "/privacy"}>Privacy</a></footer>
  </div>;
}
