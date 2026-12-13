import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { trackFunnelEvent } from "@/lib/analytics";
import { readLoginResult, HANDOFF_KEY, readSavedToolResult, SAVED_TOOL_KEY, TOOL_OFFER_KEY, type SavedToolResult } from "@/lib/toolJourney";

export function ToolJourneyTracker() {
  const [location] = useLocation();
  const { isAuthenticated, user } = useAuth();
  const [recent, setRecent] = useState<SavedToolResult | null>(null);
  useEffect(() => {
    let expiry: number | undefined;
    function refresh() {
      window.clearTimeout(expiry);
      const data = readLoginResult();
      setRecent(data);
      if (data) expiry = window.setTimeout(refresh, Math.max(50, Date.parse(data.savedAt)+1800000-Date.now()));
    }
    refresh();
    window.addEventListener("storage",refresh);
    window.addEventListener("pageshow",refresh);
    return () => {
      window.clearTimeout(expiry);
      window.removeEventListener("storage",refresh);
      window.removeEventListener("pageshow",refresh);
    };
  }, [location, isAuthenticated]);
  const [saved, setSaved] = useState<SavedToolResult | null>(null);
  useEffect(() => {
    const result = readSavedToolResult();
    setSaved(result);
    if (!location.startsWith("/tools/")) return;
    try {
      const key = `ra_tool_visit:${location}`;
      const previous = localStorage.getItem(key);
      if (previous && Date.now() - Date.parse(previous) >= 30 * 60000 && !sessionStorage.getItem(key)) trackFunnelEvent("tool_returned", { source: location, capability: "public_tool", experimentVariant: "contextual_v1" }, { oncePerSession: true, dedupeParts: [location] });
      sessionStorage.setItem(key, "1");
      localStorage.setItem(key, new Date().toISOString());
    } catch { /* Storage is optional. */ }
  }, [location]);
  useEffect(() => {
    if (!isAuthenticated) return;
    try {
      const intent = JSON.parse(localStorage.getItem(TOOL_OFFER_KEY) || "null");
      if (!intent || Date.now() - intent.at > 7 * 86400000) return;
      const capability = intent.capability === "ai_coach" ? "ai_coach" : "training_history";
      trackFunnelEvent("tool_account_continued", { source: intent.source, capability, experimentVariant: "contextual_v1" }, { oncePerSession: true, dedupeParts: [intent.source, intent.at] });
      if (capability === "training_history" && (user as any)?.stravaConnected) trackFunnelEvent("tool_history_connected", { source: intent.source, capability, experimentVariant: "contextual_v1" }, { oncePerSession: true, dedupeParts: [intent.source, intent.at] });
    } catch { /* No valid attribution. */ }
  }, [isAuthenticated, user]);
  if (recent && (location===recent.path || (isAuthenticated && location==="/dashboard"))) {
    return <aside aria-label="Your calculator result" className="mx-auto my-4 max-w-5xl rounded-xl border bg-white p-4 text-slate-800">
      <h2 className="font-semibold">{recent.title}</h2>
      <p className="my-2 max-h-52 overflow-auto whitespace-pre-wrap break-words text-sm">{recent.summary}</p>
      <p className="text-sm">Kept in this browser for 30 minutes.</p>
      {location!==recent.path && <a className="inline-block py-3 mr-5 text-teal-800 underline" href={recent.path}>Return to calculator</a>}
      <button className="min-h-11 underline" onClick={() => {
        try { localStorage.removeItem(HANDOFF_KEY); } catch {}
        setRecent(null);
      }}>Dismiss result</button>
    </aside>;
  }
  if (!saved || location.startsWith("/auth") || location.startsWith("/pricing")) return null;
  return <aside className="mx-auto max-w-6xl m-4 rounded-xl border bg-white p-4 text-slate-800" aria-label="Your saved tool result">
    <details><summary className="font-semibold cursor-pointer">Saved on this device: {saved.title}</summary>
      <p className="text-sm mt-2">Saved {new Date(saved.savedAt).toLocaleDateString()}. This copy stays in this browser.</p>
      <pre className="whitespace-pre-wrap font-sans text-sm my-3 max-h-64 overflow-auto">{saved.summary}</pre>
      <a href={saved.path} className="text-orange-800 underline mr-4">Reopen the tool</a>
      {isAuthenticated && <a href="/dashboard" className="text-orange-800 underline mr-4">Connect Strava and review your training</a>}
      <button onClick={() => { localStorage.removeItem(SAVED_TOOL_KEY); setSaved(null); }} className="underline text-sm">Remove saved copy</button>
    </details>
  </aside>;
}
