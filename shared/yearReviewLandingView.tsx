import React from "react";
import { storeLink } from "./storeLinks";
import { APP_STORE_LINK_REL } from "./iosAppContent";
import { Activity, ArrowRight, ChevronDown } from "lucide-react";
import { PublicNavigation } from "./publicSiteNavigationView";
import { yearInReviewLandingPath, yearInReviewPagePath, yearInReviewSignInPath } from "./yearInReview";

export const yearReviewSamplePoster = "/year-review-sample-feed-v5.png";
export const yearReviewLandingCss = "/running-year-in-review-v2.css";
export const yearReviewLandingMeta = {
  title: "Running Year in Review | Run Analytics",
  description: "See your running year in monthly mileage, a daily activity grid, and running streaks. Download a shareable recap, free with a Run Analytics account.",
  canonical: "https://aitracker.run" + yearInReviewLandingPath,
};

export function YearReviewLandingContent({ siteOrigin = "", signInHref = siteOrigin + yearInReviewSignInPath }: {
  siteOrigin?: string; signInHref?: string;
}) {
  return <div className="yr-landing">
    <a className="yr-skip" href="#yr-main">Skip to content</a>
    <PublicNavigation path={yearInReviewLandingPath} origin={siteOrigin} signedIn={signInHref===yearInReviewPagePath} signIn={signInHref}/>
    <main id="yr-main">
      <section className="yr-hero" aria-labelledby="yr-heading">
        <div className="yr-shell yr-hero-grid">
        <div className="yr-intro">
          <p className="yr-kicker">FREE YEAR IN REVIEW</p>
          <h1 id="yr-heading">Your miles.<br /><span>Your story.</span></h1>
          <p className="yr-lead">Replay the week you found your stride, the month you ran farthest, and the climb that added up. Compare years and take your highlights home in a free poster.</p>
          <div className="yr-hero-actions">
            <a className="yr-button" href={signInHref}>Get my recap <ArrowRight size={18} aria-hidden="true"/></a>
            <a className="yr-sample-link" href="#example">See the sample <ChevronDown size={17} aria-hidden="true"/></a>
          </div>
          <p className="yr-no-charge">Free with your account. No card or trial needed.</p>
          <a className="yr-sample-link" href={storeLink('recap')} rel={APP_STORE_LINK_REL}>Make a reel on iPhone or iPad <ArrowRight size={17} aria-hidden="true"/></a>
        </div>
        <figure className="yr-example" id="example">
          <figcaption><strong>THE RUNNING EDITION</strong><span>SAMPLE DATA</span></figcaption>
          <img src={yearReviewSamplePoster} width="2160" height="2700"
            alt="Sample running year: 512.3 km, 47 runs, a 12-week streak and a month-by-month distance chart." />
        </figure>
        </div>
      </section>
      <section className="yr-shell yr-contents" aria-labelledby="yr-contents-heading">
        <p className="yr-kicker">WHAT YOU'LL SEE</p>
        <h2 id="yr-contents-heading">A year that adds up.</h2>
        <div className="yr-grid">
          <article><span className="yr-number" aria-hidden="true">01</span><h3>Play your year</h3><p>Step through your personal highlights. See how your distance and run count compare with the same months last year when both years are available.</p></article>
          <article><span className="yr-number" aria-hidden="true">02</span><h3>Find your standouts</h3><p>See your longest outing, biggest month, and the climb you accumulated. Recorded elevation and calorie highlights appear privately when available.</p></article>
          <article><span className="yr-number" aria-hidden="true">03</span><h3>Make it yours</h3><p>Save a 4:5 Feed or 9:16 Stories poster. Highlights and charts fill in automatically from eligible Strava and Run Analytics runs. You can edit them before downloading.</p></article>
        </div>
      </section>
      <div className="yr-shell"><a style={{display:"inline-block",padding:"14px 0",textDecoration:"underline"}} href={siteOrigin+"/running-pace-calculator"}>Plan your next goal for free</a> · <a style={{display:"inline-block",padding:"14px 0",textDecoration:"underline"}} href={siteOrigin+"/training-recap"}>Try a weekly or monthly recap</a></div>
      <section className="yr-start-wrap" aria-labelledby="yr-start-heading"><div className="yr-shell yr-start">
        <div><p className="yr-kicker">YOUR RECAP STAYS PRIVATE</p><h2 id="yr-start-heading">Start with the runs you have.</h2>
        <p>Sign in with your Run Analytics account. Runs you saved in the app or synced from <a href={siteOrigin + "/strava"}>Strava</a> or <a href={siteOrigin + "/garmin"}>Garmin</a> can count toward your private recap. You decide whether to share the poster; it doesn’t include your name, routes, or GPS data.</p></div>
        <a className="yr-button" href={signInHref}>Get my recap <ArrowRight size={18} aria-hidden="true"/></a>
      </div></section>
    </main>
    <footer className="yr-footer"><div className="yr-shell yr-footer-inner">
      <a className="yr-brand" href={siteOrigin + "/"}><span><Activity size={17} aria-hidden="true"/></span>RunAnalytics</a>
      <nav aria-label="Footer">
        <a href={siteOrigin + "/ios-app"}>iPhone &amp; iPad</a>
        <a href={siteOrigin + "/tools"}>Free tools</a>
        <a href={siteOrigin + "/privacy"}>Privacy</a>
        <a href={siteOrigin + "/terms"}>Terms</a>
      </nav>
    </div></footer>
  </div>;
}
