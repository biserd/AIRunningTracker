import React from 'react';
import { yearInReviewLandingPath } from './yearInReview';

const publicPath = /^\/(?:$|(?:about|features|pricing|ios-app|integrations|strava|chrome-extension|faq|contact|ai-running-coach|ai-running-coaching-guide|ai-agent-coach|proactive-running-coach|mcp-server)\/?$|(?:garmin|blog|tools|developers)(?:\/[a-z0-9-]+)*\/?$)/;
export const hasYearInReviewBanner = (path: string) => publicPath.test(path);

// Annual editorial window: Nov 15–Jan 31, New York calendar dates.
export function recapSeason(now=Date.now(),start=1115,end=201) {
  const parts=new Intl.DateTimeFormat("en-US",{month:"numeric",day:"numeric",timeZone:"America/New_York"}).formatToParts(now);
  const key=Number(parts.find(p=>p.type==="month")?.value)*100+Number(parts.find(p=>p.type==="day")?.value);
  return start>end ? key>=start || key<end : key>=start && key<end;
}
export function YearInReviewStrip() {
  if(!recapSeason())return <aside data-year-in-review-banner="" className="bg-slate-900 p-3 text-center text-white"><a href="/running-pace-calculator" className="underline">Plan your next goal with the free running pace calculator</a></aside>;
  return <aside aria-label="Free Year in Review" data-year-in-review-banner=""
    style={{background:'#172536',color:'#fff',textAlign:'center',padding:'0 16px',font:'500 14px/1.5 system-ui,sans-serif',display:'flex',justifyContent:'center'}}>
    <a href={yearInReviewLandingPath} style={{color:'inherit',minHeight:44,padding:'6px 0',display:'inline-flex',justifyContent:'center',alignItems:'baseline',alignContent:'center',flexWrap:'wrap',columnGap:8,rowGap:0,textDecoration:'none'}}>
      <span>Your year on the run, all in one place.</span>
      <strong style={{textDecoration:'underline',textUnderlineOffset:3}}>See your Year in Review</strong>
      <span style={{color:'#ffd2a8'}}>Free, no trial needed.</span>
    </a>
  </aside>;
}
