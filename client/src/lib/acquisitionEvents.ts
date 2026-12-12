import { trackFunnelEvent } from "./analytics";

// Stable categories only. Never attach user input, query strings or activity data.
export function signal(source:string,action:"start"|"result"|"sample"|"next"|"download"|"share"|"copy"|"print"|"comparison"|"guide"|"home") {
  const event = action==="result" ? "tool_completed" : "tool_action";
  trackFunnelEvent(event,{source,action,capability:"public_tool",experimentVariant:"runner_value_v1"},
    {oncePerSession:true,dedupeParts:[source,action,"runner_value_v1"]});
}
