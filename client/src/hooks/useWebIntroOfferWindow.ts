import { useEffect, useState } from 'react';
import { webIntroCutoff, webIntroOpen, webIntroStart } from '@shared/webIntroDeadline';

export function useWebIntroOfferWindow() {
  const [open, setOpen] = useState(() => webIntroOpen());
  useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      clearTimeout(timer);
      const now = Date.now();
      setOpen(webIntroOpen(now));
      const next = now < webIntroStart ? webIntroStart : webIntroCutoff;
      if (next > now) timer = window.setTimeout(check, Math.min(next - now, 86_400_000));
    };
    check();
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => { clearTimeout(timer); window.removeEventListener('pageshow', check); document.removeEventListener('visibilitychange', check); };
  }, []);
  return open;
}
