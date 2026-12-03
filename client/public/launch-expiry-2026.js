// Standalone documents (including the app page) do not mount the SPA.
(() => {
  const cutoff = Number(document.currentScript.dataset.ends);
  const strip = document.querySelector('body > aside[data-launch-first-month]');
  if (!strip || !Number.isFinite(cutoff)) return;
  let timer;
  function expire() {
    window.clearTimeout(timer);
    const remaining = cutoff - Date.now();
    if (remaining <= 0) strip.remove();
    else timer = window.setTimeout(expire, Math.min(remaining, 86400000));
  }
  expire();
  window.addEventListener('pageshow', expire);
  document.addEventListener('visibilitychange', expire);
})();
