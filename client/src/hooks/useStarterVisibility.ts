import { useEffect, useState } from "react";
import type { StarterAction } from "@shared/starterJourney";
import { trackStarterAction } from "@/lib/starterJourney";

// Measure exposure, not merely a successful request or mounting under a dialog.
// Attach this to a short, meaningful block, never to the entire scrollable page.
export function useStarterVisibility(userId: number | undefined, action: StarterAction, offer?: "trial" | "monthly") {
  const [node, setNode] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!node || !userId || typeof IntersectionObserver === "undefined") return;
    let timer: number | undefined;
    let inView = false;
    let sent = false;
    function check() {
      window.clearTimeout(timer);
      if (sent || !inView || document.visibilityState !== "visible" ||
          node?.closest('[aria-hidden="true"],[inert]') || document.querySelector('[role="dialog"][data-state="open"]')) return;
      timer = window.setTimeout(() => {
        if (!node?.isConnected || document.visibilityState !== "visible" || !inView ||
            node.closest('[aria-hidden="true"],[inert]') || document.querySelector('[role="dialog"][data-state="open"]')) return;
        trackStarterAction(userId, action, offer ? {offer} : {});
        sent = true;
      }, 1000);
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      check();
    }, {threshold: [0, 0.5]});
    observer.observe(node);
    const dialogs = new MutationObserver(check);
    dialogs.observe(document.body, {childList: true, attributes: true, attributeFilter: ["aria-hidden","inert"]});
    document.addEventListener("visibilitychange", check);
    return () => {
      observer.disconnect();
      dialogs.disconnect();
      document.removeEventListener("visibilitychange", check);
      window.clearTimeout(timer);
    };
  }, [node, userId, action, offer]);
  return setNode;
}
