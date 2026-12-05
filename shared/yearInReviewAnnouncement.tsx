import React from 'react';
import { yearInReviewLandingPath } from './yearInReview';

const publicPath = /^\/(?:$|(?:about|features|pricing|ios-app|integrations|strava|chrome-extension|faq|contact|ai-running-coach|ai-running-coaching-guide|ai-agent-coach|proactive-running-coach|mcp-server)\/?$|(?:garmin|blog|tools|developers)(?:\/[a-z0-9-]+)*\/?$)/;
export const hasYearInReviewBanner = (path: string) => publicPath.test(path);

export function YearInReviewStrip() {
  return <aside aria-label="Free Year in Review" data-year-in-review-banner=""
    style={{background:'#172536',color:'#fff',textAlign:'center',padding:'0 16px',font:'500 14px/1.5 system-ui,sans-serif',display:'flex',justifyContent:'center'}}>
    <a href={yearInReviewLandingPath} style={{color:'inherit',minHeight:44,padding:'6px 0',display:'inline-flex',justifyContent:'center',alignItems:'baseline',alignContent:'center',flexWrap:'wrap',columnGap:8,rowGap:0,textDecoration:'none'}}>
      <span>Your year on the run, all in one place.</span>
      <strong style={{textDecoration:'underline',textUnderlineOffset:3}}>See your Year in Review</strong>
      <span style={{color:'#ffd2a8'}}>Free, no trial needed.</span>
    </a>
  </aside>;
}
