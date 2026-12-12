import React from "react";
import { Activity, ArrowRight, ChevronDown, Menu } from "lucide-react";
import { publicSiteNavigation } from "./publicSiteNavigation";
import { yearInReviewLandingPath, yearInReviewPagePath, yearInReviewSignInPath } from "./yearInReview";

export const yearReviewSamplePoster = "/year-review-sample-feed-v3.jpg";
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
    <header className="yr-header">
      <div className="yr-shell yr-header-inner">
        <a className="yr-brand" href={siteOrigin + "/"} aria-label="RunAnalytics home"><span><Activity size={20} aria-hidden="true"/></span>RunAnalytics</a>
        <nav className="yr-desktop-nav" aria-label="Main navigation">
          {publicSiteNavigation.map(link => <a key={link.href} href={siteOrigin + link.href}>{link.label}</a>)}
        </nav>
        <a className="yr-header-signin" href={signInHref}>{signInHref === yearInReviewPagePath ? "My recap" : "Sign in"}</a>
        <details className="yr-menu">
          <summary><Menu size={20} aria-hidden="true"/> <span>Menu</span></summary>
          <nav aria-label="Mobile navigation">
            {publicSiteNavigation.map(link => <a key={link.href} href={siteOrigin + link.href}>{link.label}</a>)}
          </nav>
        </details>
      </div>
    </header>
    <main id="yr-main">
      <section className="yr-hero" aria-labelledby="yr-heading">
        <div className="yr-shell yr-hero-grid">
        <div className="yr-intro">
          <p className="yr-kicker">FREE YEAR IN REVIEW</p>
          <h1 id="yr-heading">Your miles.<br /><span>Your story.</span></h1>
          <p className="yr-lead">See the months you found your rhythm, the runs that pushed you farther, and how it all added up. Then take your year with you in a poster worth sharing.</p>
          <div className="yr-hero-actions">
            <a className="yr-button" href={signInHref}>Get my recap <ArrowRight size={18} aria-hidden="true"/></a>
            <a className="yr-sample-link" href="#example">See the sample <ChevronDown size={17} aria-hidden="true"/></a>
          </div>
          <p className="yr-no-charge">Free with your account. No card or trial needed.</p>
        </div>
        <figure className="yr-example" id="example">
          <figcaption><strong>THE RUNNING EDITION</strong><span>SAMPLE DATA</span></figcaption>
          <img src={yearReviewSamplePoster} width="800" height="1000"
            alt="Sample orange-and-cream running recap poster with an oval track, total distance, a weekly streak, total runs and time on feet." />
        </figure>
        </div>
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
