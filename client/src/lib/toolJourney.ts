import { trackFunnelEvent } from "./analytics";

export interface SavedToolResult { source: string; title: string; summary: string; path: string; savedAt: string }
export const SAVED_TOOL_KEY = "ra_saved_tool_result_v1";
export const TOOL_OFFER_KEY = "ra_tool_offer_v1";
export function saveToolResult(result: Omit<SavedToolResult, "savedAt">): boolean {
  try {
    localStorage.setItem(SAVED_TOOL_KEY, JSON.stringify({ ...result, summary: result.summary.slice(0, 16000), savedAt: new Date().toISOString() }));
    trackFunnelEvent("tool_result_saved", { source: result.source, capability: "saved_tool", experimentVariant: "contextual_v1" }, { dedupeParts: [result.source, "saved"] });
    return true;
  } catch { return false; }
}
export const HANDOFF_KEY = "ra_calculator_return_v1";
const ttl = 30 * 60_000;
const isTool = (path:unknown):path is string => typeof path==="string" &&
  /^\/(?:running-pace-calculator|tools\/[a-z0-9-]+(?:\/[a-z0-9-]+){0,3})$/.test(path);

// Temporary cross-tab return for an email sign-in. No raw inputs, URL
// parameters, provider activity, or account identifiers are saved here.
export function keepForLogin(result: Omit<SavedToolResult, "savedAt">) {
  if (!isTool(result.path) || !result.summary) return false;
  try {
    localStorage.setItem(HANDOFF_KEY, JSON.stringify({source:result.source, title:result.title,
      path:result.path,summary:result.summary.slice(0,16000),savedAt:new Date().toISOString()}));
    return true;
  } catch { return false; }
}
export function clearLoginResult() {
  try { localStorage.removeItem(HANDOFF_KEY); } catch {}
}
export function readLoginResult(now = Date.now()): SavedToolResult | null {
  try {
    const data = JSON.parse(localStorage.getItem(HANDOFF_KEY) || "null");
    if (!data) return null;
    const age = now - Date.parse(data.savedAt);
    if (age >= 0 && age < ttl && isTool(data.path) && typeof data.title==="string" &&
        typeof data.summary==="string" && data.summary.length <= 16000) return data;
    localStorage.removeItem(HANDOFF_KEY);
  } catch { /* Private browsing or malformed state. */ }
  return null;
}
export function readSavedToolResult(): SavedToolResult | null {
  try {
    const data = JSON.parse(localStorage.getItem(SAVED_TOOL_KEY) || "null");
    return data && typeof data.summary === "string" && typeof data.title === "string" && typeof data.path === "string" && isTool(data.path.split(/[?#]/)[0]) ? {...data,path:data.path.split(/[?#]/)[0]} : null;
  } catch { return null; }
}
