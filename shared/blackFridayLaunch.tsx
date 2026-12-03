import React from 'react';
import { APP_STORE_LINK_REL, APP_STORE_URL } from './iosAppContent';
import { WEB_INTRO_DEADLINE_LABEL, WEB_INTRO_OFFER_ENDS_AT, WEB_INTRO_OFFER_STARTS_AT } from './webIntroDeadline';

export const launchCutoff = Date.parse(WEB_INTRO_OFFER_ENDS_AT);
export const launchStart = Date.parse(WEB_INTRO_OFFER_STARTS_AT);
export const launchOpen = (now = Date.now()) => now >= launchStart && now < launchCutoff;
const publicPath = /^\/(?:$|(?:about|features|pricing|ios-app|integrations|strava|chrome-extension|faq|contact|ai-running-coach|ai-running-coaching-guide|ai-agent-coach|proactive-running-coach|mcp-server)\/?$|(?:garmin|blog|tools|developers)(?:\/[a-z0-9-]+)*\/?$)/;
export const hasLaunchBanner = (path: string) => publicPath.test(path);

export function LaunchStrip({ firstMonth, renewalMonth }: { firstMonth: string; renewalMonth: string }) {
  const link = { color: '#fff', textDecoration: 'underline', textUnderlineOffset: '3px', fontWeight: 700 };
  return <aside aria-label="December web offer" data-launch-first-month={firstMonth} data-launch-renewal-month={renewalMonth}
    style={{background:'#172536',color:'#fff',textAlign:'center',padding:'9px 16px',font:'500 14px/1.5 system-ui,sans-serif',display:'flex',justifyContent:'center',alignItems:'baseline',flexWrap:'wrap',columnGap:'1.25rem',rowGap:'2px'}}>
    <span>New on iPhone and iPad: <a href={APP_STORE_URL} rel={APP_STORE_LINK_REL} style={link}>Download free</a></span>
    <span><strong style={{color:'#ffd2a8'}}>December web exclusive</strong>{' · '}
      <a href="/pricing#web-offer" style={link}>{firstMonth} for your first paid month</a>
      {`, then ${renewalMonth}/mo. New subscribers only. Ends ${WEB_INTRO_DEADLINE_LABEL}.`}</span>
  </aside>;
}
