import { Brain, CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrackedUpgradeLink } from "@/components/TrackedUpgradeLink";
import { useSubscription } from "@/hooks/useSubscription";
import { buildUpgradeUrl } from "@shared/upgradeIntent";
import { useEffect, useRef, useState } from "react";
import { trackFunnelEvent } from "@/lib/analytics";
import { useAuth } from "@/hooks/useAuth";
import { keepForLogin, saveToolResult, TOOL_OFFER_KEY } from "@/lib/toolJourney";
import { publicCoachHref } from "@shared/publicCoach";

export function useResultReturn(source:string, title?:string, summary?:string) {
  const {isAuthenticated}=useAuth();
  useEffect(() => {
    if (!summary || !title || isAuthenticated) return;
    // Also handle the public header sign-in, not just this tool's CTA.
    const copy = {source,title,summary,path:location.pathname};
    function handoff(event: MouseEvent) {
      const a = event.target instanceof Element && event.target.closest("a");
      if (a && a.origin===location.origin && a.pathname==="/auth")
        keepForLogin(copy);
    }
    document.addEventListener("click",handoff,true);
    return () => document.removeEventListener("click",handoff,true);
  }, [summary,title,isAuthenticated,source]);
}

export function ToolResultActions({ source, capability = "public_tool", title, summary, nextStep = "training_history" }: { source: string; capability?: string; title?: string; summary?: string; nextStep?: "training_history" | "ai_coach" }) {
  const { hasActiveSubscription } = useSubscription();
  const { isAuthenticated } = useAuth();
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const panel=useRef<HTMLElement>(null);
  useEffect(() => {
    const guide=source==="shoe_guide_result";
    const dedupeParts=[source,capability];
    trackFunnelEvent(guide?"tool_viewed":"tool_completed",{source,capability},{oncePerSession:true,dedupeParts});
    const node=panel.current;
    if(!node || !summary || !title || typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting && entry.intersectionRatio>=0.25))return;
      trackFunnelEvent("tool_action",{source,capability,action:"result_visible"},{oncePerSession:true,dedupeParts:[...dedupeParts,"visible"]});
      trackFunnelEvent("offer_viewed",{source,capability:nextStep,experimentVariant:"contextual_v1"},{oncePerSession:true,dedupeParts:[source,nextStep]});
      observer.disconnect();
    },{threshold:0.25});
    observer.observe(node);
    return ()=>observer.disconnect();
  }, [source, capability, title, summary, nextStep]);
  useResultReturn(source,title,summary);
  if (summary && title) return <section ref={panel} className="mt-6 rounded-xl border border-orange-200 bg-orange-50/70 p-5" aria-label="Save and use this result">
    <h3 className="font-semibold text-charcoal">{nextStep === "ai_coach" ? "What would it take to beat this time?" : "Keep this result for your next run"}</h3>
    <p className="text-sm text-slate-700 mt-2 mb-4">{nextStep === "ai_coach" ? "Use your estimate to ask which pace to practice next. Try the coach for free, or save your result on this device without signing in." : "Save a copy on this device, then compare your plan with your actual training. A free account lets you connect Strava; personalized Premium coaching is optional."}</p>
    <div className="flex flex-wrap gap-3">
      <Button variant="outline" onClick={() => {
        const okay = saveToolResult({ source, title, summary, path: window.location.pathname });
        setSaved(okay); setSaveError(!okay);
      }}>{saved ? "Saved on this device" : "Save this result on this device"}</Button>
      <a href={nextStep === "ai_coach" ? publicCoachHref(isAuthenticated, source) : isAuthenticated ? "/dashboard" : `/auth?mode=signup&redirect=${encodeURIComponent(`/dashboard?fromTool=${source}`)}`} className="inline-flex items-center rounded-md bg-orange-700 px-4 py-2 font-semibold text-white" onClick={() => {
        if ((!isAuthenticated || source==="race_predictor_result") && !keepForLogin({source,title,summary,path:location.pathname})) setSaveError(true);
        try { localStorage.setItem(TOOL_OFFER_KEY, JSON.stringify({ source, capability: nextStep, at: Date.now() })); } catch { /* Optional attribution. */ }
        trackFunnelEvent("offer_clicked", { source, capability: nextStep, experimentVariant: "contextual_v1" }, { dedupeParts: [source, nextStep] });
      }}>{nextStep === "ai_coach" ? (isAuthenticated ? "Ask the free coach" : "Sign in to ask the free coach") : isAuthenticated ? "Use my training history" : "Create a free account & connect Strava"} →</a>
    </div>
    <a href="/sample-run-analysis" className="inline-block min-h-11 py-3 text-sm font-medium text-teal-800 underline">Explore a sample run analysis</a>
    {!isAuthenticated && <p className="text-sm text-slate-600">Signing in keeps this result in this browser for 30 minutes.</p>}
    {saved && <p role="status" className="mt-3 text-sm">Your saved copy will appear when you return in this browser.</p>}
    {saveError && <p role="alert" className="mt-3 text-sm">Browser storage is unavailable. Copy or print your result before leaving.</p>}
  </section>;
  const coachHref = publicCoachHref(isAuthenticated);
  const planHref = hasActiveSubscription
    ? "/training-plans"
    : buildUpgradeUrl({ source, capability: "training_plans", benefitKey: "training_plan", returnTo: "/training-plans" });

  return (
    <section className="mt-6 rounded-xl border border-orange-200 bg-orange-50/70 p-5" aria-label="Continue with this result">
      <h3 className="font-semibold text-charcoal mb-1">Put this result to work</h3>
      <p className="text-sm text-gray-600 mb-4">Try AI Coach chat for free or use Premium to build a training plan.</p>
      <div className="flex flex-col sm:flex-row gap-3">
        <TrackedUpgradeLink href={coachHref} source={source} capability="ai_coach">
          <Button className="bg-strava-orange text-white hover:bg-strava-orange/90"><Brain className="h-4 w-4 mr-2" />Ask AI Coach about this</Button>
        </TrackedUpgradeLink>
        <TrackedUpgradeLink href={planHref} source={source} capability="training_plans">
          <Button variant="outline"><CalendarPlus className="h-4 w-4 mr-2" />Build a training plan</Button>
        </TrackedUpgradeLink>
      </div>
    </section>
  );
}
