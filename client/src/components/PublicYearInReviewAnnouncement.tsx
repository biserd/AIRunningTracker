import { useLayoutEffect } from 'react';
import { useLocation } from 'wouter';
import { hasYearInReviewBanner, YearInReviewStrip } from '@shared/yearInReviewAnnouncement';

// The full SPA takes over the server strip to follow client-side navigation;
// public tool documents navigate with full page loads and keep the server strip.
export function PublicYearInReviewAnnouncement() {
  const [path] = useLocation();
  useLayoutEffect(() => {
    document.querySelector('body > aside[data-year-in-review-banner], body > aside[data-launch-first-month]')?.remove();
  }, []);
  return hasYearInReviewBanner(path) ? <YearInReviewStrip/> : null;
}
