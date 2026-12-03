import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { hasLaunchBanner, launchOpen, launchStart, launchCutoff, LaunchStrip } from '@shared/blackFridayLaunch';

export function useLaunchWindow() {
  const [open, setOpen] = useState(() => launchOpen());
  useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      clearTimeout(timer);
      const now = Date.now();
      setOpen(launchOpen(now));
      const next = now < launchStart ? launchStart : launchCutoff;
      if (next > now) timer = window.setTimeout(check, Math.min(next - now, 86_400_000));
    };
    check();
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => { clearTimeout(timer); window.removeEventListener('pageshow', check); document.removeEventListener('visibilitychange', check); };
  }, []);
  return open;
}

// The full SPA takes over the server strip to follow client-side navigation;
// public tool documents navigate with full page loads and keep the server strip.
export function PublicLaunchAnnouncement() {
  const [path] = useLocation();
  const open = useLaunchWindow(), visible = open && hasLaunchBanner(path);
  const [initial] = useState(() => document.querySelector<HTMLElement>('body > aside[data-launch-first-month]'));
  useLayoutEffect(() => { initial?.remove(); }, [initial]);
  const {data, isError} = useQuery({
    queryKey: ['/api/stripe/web-intro-offer', 'monthly'], enabled: visible, staleTime: 60_000, retry: false,
    queryFn: async () => {
      const response = await fetch('/api/stripe/web-intro-offer?billingPeriod=monthly');
      return response.ok ? await response.json() : {active:false};
    },
  });
  if (!visible || isError) return null;
  const active = data?.active && data.currency === 'usd' && data.billingPeriod === 'monthly' && data.introductoryPayments === 1 &&
      Date.parse(data.offerEndsAt) === launchCutoff && Number.isSafeInteger(data.introductoryUnitAmount) && data.introductoryUnitAmount > 0
      && Number.isSafeInteger(data.regularUnitAmount) && data.regularUnitAmount > data.introductoryUnitAmount;
  const format = (amount: number) => '$' + (amount / 100).toFixed(2);
  const price = data === undefined ? initial?.dataset.launchFirstMonth : active ? format(data.introductoryUnitAmount) : null;
  const renewal = data === undefined ? initial?.dataset.launchRenewalMonth : active ? format(data.regularUnitAmount) : null;
  return price && renewal ? <LaunchStrip firstMonth={price} renewalMonth={renewal}/> : null;
}
