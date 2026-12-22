import {pricing,plans,integrations,sample} from "./publicFacts";
import {predictRaceTime} from "../../shared/racePrediction";
import {calculateFeedingEvents,calculateFuelingPlan} from "../../client/src/lib/fuelingCalculator";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { MCP_SERVER_NAME, MCP_SERVER_VERSION, type McpScope } from "./contract";
import type { McpPrincipal } from "./oauthService";
import { recordMcpAudit } from "./oauthService";
import {
  McpToolError,
  listPublicTools,
  listRunnerActivities,
  listRunnerGoals,
  listRunnerTrainingPlans,
  readDashboardTrends,
  readFitnessMetrics,
  comparePublicShoes,
  listPublicShoeFacets,
  readPublicShoe,
  readRecoveryStatus,
  readRunnerActivity,
  readRunnerProfile,
  readRunnerScore,
  readRunnerCoachSnapshot,
  readPostRunBrief,
  readRunnerTrainingPlan,
  searchPublicShoes,
} from "./adapters";

const READ_ONLY_ANNOTATIONS = Object.freeze({
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
});

const TOOL_TIMEOUT_MS = 8_000;

// MCP structured output must always have a JSON object at the top level.
// A top-level z.record() is not accepted by the SDK's object-schema normalizer.
const recoveryStatusOutputSchema = z.object({
  generatedAt: z.string(),
  lastRun: z.record(z.unknown()).nullable(),
  daysSinceLastRun: z.number().nullable(),
  acuteLoadKm: z.number(),
  chronicWeeklyLoadKm: z.number(),
  acuteChronicRatio: z.number().nullable(),
  riskLevel: z.string(),
  limitation: z.string(),
});

const trainingPlanOutputSchema = z.object({
  planId: z.number(),
  weeks: z.array(z.record(z.unknown())),
  goals: z.array(z.record(z.unknown())),
  weeksTruncated: z.boolean(),
}).passthrough();

const coachSnapshotOutputSchema = z.object({
  generatedAt: z.string(),
  periodDays: z.number(),
  profile: z.record(z.unknown()),
  recentActivities: z.array(z.record(z.unknown())),
  recentActivitiesTruncatedByPlan: z.boolean(),
  trends: z.record(z.unknown()),
  recovery: recoveryStatusOutputSchema,
  runnerScore: z.record(z.unknown()),
  activeGoals: z.array(z.record(z.unknown())),
  activePlan: z.record(z.unknown()).nullable(),
  limitations: z.array(z.string()),
});

const postRunBriefOutputSchema = z.object({
  generatedAt: z.string(),
  activity: z.record(z.unknown()),
  runner: z.record(z.unknown()),
  recovery: recoveryStatusOutputSchema,
  recentTrend: z.record(z.unknown()),
  activePlan: z.record(z.unknown()).nullable(),
  confidence: z.enum(["high", "medium", "low"]),
  missingSignals: z.array(z.string()),
  limitation: z.string(),
});

export interface McpToolDescriptor {
  name: string;
  visibility: "private" | "public";
  scope?: McpScope;
  scopes?: readonly McpScope[];
  readOnly: true;
}

export const MCP_TOOL_DESCRIPTORS: readonly McpToolDescriptor[] = Object.freeze([
  { name: "get_runner_profile", visibility: "private", scope: "mcp:profile.read", readOnly: true },
  { name: "list_activities", visibility: "private", scope: "mcp:activities.read", readOnly: true },
  { name: "get_activity", visibility: "private", scope: "mcp:activities.read", readOnly: true },
  { name: "get_dashboard_trends", visibility: "private", scope: "mcp:analytics.read", readOnly: true },
  { name: "get_fitness_metrics", visibility: "private", scope: "mcp:analytics.read", readOnly: true },
  { name: "get_recovery_status", visibility: "private", scope: "mcp:analytics.read", readOnly: true },
  { name: "get_runner_score", visibility: "private", scope: "mcp:analytics.read", readOnly: true },
  { name: "get_runner_coach_snapshot", visibility: "private", scopes: ["mcp:profile.read", "mcp:activities.read", "mcp:analytics.read", "mcp:goals.read", "mcp:plans.read"], readOnly: true },
  { name: "get_post_run_brief", visibility: "private", scopes: ["mcp:profile.read", "mcp:activities.read", "mcp:analytics.read", "mcp:plans.read"], readOnly: true },
  { name: "list_goals", visibility: "private", scope: "mcp:goals.read", readOnly: true },
  { name: "list_training_plans", visibility: "private", scope: "mcp:plans.read", readOnly: true },
  { name: "get_training_plan", visibility: "private", scope: "mcp:plans.read", readOnly: true },
  { name: "search_running_shoes", visibility: "public", readOnly: true },
  { name: "get_running_shoe", visibility: "public", readOnly: true },
  { name: "list_running_shoe_filters", visibility: "public", readOnly: true },
  { name: "compare_running_shoes", visibility: "public", readOnly: true },
  { name: "get_pricing", visibility: "public", readOnly: true },
  { name: "compare_plans", visibility: "public", readOnly: true },
  { name: "get_integrations", visibility: "public", readOnly: true },
  { name: "get_sample_run_analysis", visibility: "public", readOnly: true },
  { name: "predict_race_time", visibility: "public", readOnly: true },
  { name: "calculate_running_pace", visibility: "public", readOnly: true },
  { name: "calculate_marathon_fueling", visibility: "public", readOnly: true },
  { name: "list_runanalytics_tools", visibility: "public", readOnly: true },
]);

function withTimeout<T>(operation: Promise<T>, timeoutMs = TOOL_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new McpToolError("timeout", "The read operation exceeded its time limit")), timeoutMs);
    operation.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

function successResult(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function errorResult(error: unknown) {
  const known = error instanceof McpToolError;
  const payload = {
    error: known ? error.code : "internal_error",
    message: known ? error.message : "The RunAnalytics read request could not be completed",
  };
  return {
    isError: true,
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    structuredContent: payload,
  };
}

function privateHandler<TArgs, TResult extends Record<string, unknown>>(
  principal: McpPrincipal,
  toolName: string,
  requiredScope: McpScope | readonly McpScope[],
  handler: (args: TArgs) => Promise<TResult>,
) {
  return async (args: TArgs) => {
    const started = Date.now();
    const requiredScopes = Array.isArray(requiredScope) ? requiredScope : [requiredScope];
    const missingScopes = requiredScopes.filter((scope) => !principal.scopes.includes(scope));
    if (missingScopes.length > 0) {
      await recordMcpAudit({ eventType: "tool_called", userId: principal.userId, clientId: principal.clientId, toolName, success: false, errorCode: "insufficient_scope", durationMs: 0 });
      return errorResult(new McpToolError("insufficient_scope", `Tool requires ${missingScopes.join(", ")}`));
    }
    try {
      const result = await withTimeout(handler(args));
      await recordMcpAudit({ eventType: "tool_called", userId: principal.userId, clientId: principal.clientId, toolName, success: true, durationMs: Date.now() - started });
      return successResult(result);
    } catch (error) {
      const code = error instanceof McpToolError ? error.code : "internal_error";
      await recordMcpAudit({ eventType: "tool_called", userId: principal.userId, clientId: principal.clientId, toolName, success: false, errorCode: code, durationMs: Date.now() - started });
      return errorResult(error);
    }
  };
}

function publicHandler<TArgs, TResult extends Record<string, unknown>>(
  toolName: string,
  handler: (args: TArgs) => Promise<TResult> | TResult,
) {
  return async (args: TArgs) => {
    const started = Date.now();
    try {
      const result = await withTimeout(Promise.resolve(handler(args)));
      await recordMcpAudit({ eventType: "public_tool_called", toolName, success: true, durationMs: Date.now() - started });
      return successResult(result);
    } catch (error) {
      const code = error instanceof McpToolError ? error.code : "internal_error";
      await recordMcpAudit({ eventType: "public_tool_called", toolName, success: false, errorCode: code, durationMs: Date.now() - started });
      return errorResult(error);
    }
  };
}

export function createPrivateMcpServer(principal: McpPrincipal): McpServer {
  const server = new McpServer({ name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION });
  const has = (scope: McpScope) => principal.scopes.includes(scope);

  if (has("mcp:profile.read")) server.registerTool("get_runner_profile", {
    title: "Get runner profile",
    description: "Read the authorized runner's safe profile, preferences, and last computed running profile. Never recomputes or updates it.",
    inputSchema: z.object({}).strict(),
    outputSchema: z.object({ profile: z.record(z.unknown()), preferences: z.record(z.unknown()), computedRunningProfile: z.record(z.unknown()).nullable() }),
    annotations: READ_ONLY_ANNOTATIONS,
  }, privateHandler(principal, "get_runner_profile", "mcp:profile.read", async () => readRunnerProfile(principal.userId)));

  if (has("mcp:activities.read")) {
    server.registerTool("list_activities", {
      title: "List activities",
      description: "List only the authorized runner's visible running activities. Date ranges are limited to 365 days and pages to 100 records.",
      inputSchema: z.object({
        page: z.number().int().min(1).max(10000).optional(),
        pageSize: z.number().int().min(1).max(100).optional(),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        minDistanceMeters: z.number().nonnegative().max(1_000_000).optional(),
        maxDistanceMeters: z.number().nonnegative().max(1_000_000).optional(),
      }).strict(),
      outputSchema: z.object({ activities: z.array(z.record(z.unknown())), page: z.number(), pageSize: z.number(), total: z.number(), totalPages: z.number(), range: z.record(z.unknown()), truncatedByPlan: z.boolean() }),
      annotations: READ_ONLY_ANNOTATIONS,
    }, privateHandler(principal, "list_activities", "mcp:activities.read", (args) => listRunnerActivities(principal.userId, args)));

    server.registerTool("get_activity", {
      title: "Get activity",
      description: "Read one bounded activity owned by the authorized runner. Raw GPS polylines, full streams, Strava IDs, and internal fields are omitted.",
      inputSchema: z.object({ activityId: z.number().int().positive(), includeLaps: z.boolean().optional() }).strict(),
      outputSchema: z.object({ activity: z.record(z.unknown()) }),
      annotations: READ_ONLY_ANNOTATIONS,
    }, privateHandler(principal, "get_activity", "mcp:activities.read", (args) => readRunnerActivity(principal.userId, args.activityId, args.includeLaps)));
  }

  if (has("mcp:analytics.read")) {
    server.registerTool("get_dashboard_trends", {
      title: "Get dashboard trends",
      description: "Compare bounded current and prior running periods for the authorized runner.",
      inputSchema: z.object({ days: z.number().int().min(7).max(180).optional() }).strict(),
      outputSchema: z.object({ periodDays: z.number(), current: z.record(z.unknown()), previous: z.record(z.unknown()), change: z.record(z.unknown()), generatedAt: z.string() }),
      annotations: READ_ONLY_ANNOTATIONS,
    }, privateHandler(principal, "get_dashboard_trends", "mcp:analytics.read", (args) => readDashboardTrends(principal.userId, args.days)));

    server.registerTool("get_fitness_metrics", {
      title: "Get fitness metrics",
      description: "Read bounded CTL, ATL, and TSB fitness metrics without triggering processing or cache writes.",
      inputSchema: z.object({ days: z.number().int().min(30).max(180).optional() }).strict(),
      outputSchema: z.object({ periodDays: z.number(), current: z.record(z.unknown()).nullable(), interpretation: z.record(z.unknown()).nullable(), daily: z.array(z.record(z.unknown())) }),
      annotations: READ_ONLY_ANNOTATIONS,
    }, privateHandler(principal, "get_fitness_metrics", "mcp:analytics.read", (args) => readFitnessMetrics(principal.userId, args.days)));

    server.registerTool("get_recovery_status", {
      title: "Get recovery status",
      description: "Read a request-scoped training-load and recovery snapshot. Does not update the runner's recovery cache.",
      inputSchema: z.object({}).strict(),
      outputSchema: recoveryStatusOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    }, privateHandler(principal, "get_recovery_status", "mcp:analytics.read", async () => readRecoveryStatus(principal.userId)));

    server.registerTool("get_runner_score", {
      title: "Get runner score",
      description: "Read the current runner score for the authorized runner.",
      inputSchema: z.object({}).strict(),
      outputSchema: z.object({ score: z.record(z.unknown()) }),
      annotations: READ_ONLY_ANNOTATIONS,
    }, privateHandler(principal, "get_runner_score", "mcp:analytics.read", async () => readRunnerScore(principal.userId)));
  }

  const coachSnapshotScopes: readonly McpScope[] = ["mcp:profile.read", "mcp:activities.read", "mcp:analytics.read", "mcp:goals.read", "mcp:plans.read"];
  if (coachSnapshotScopes.every(has)) server.registerTool("get_runner_coach_snapshot", {
    title: "Get runner coach snapshot",
    description: "Read one bounded, analysis-ready snapshot of the authorized runner's profile, recent runs, trends, recovery, score, active goals, and current plan week.",
    inputSchema: z.object({ days: z.number().int().min(7).max(90).optional() }).strict(),
    outputSchema: coachSnapshotOutputSchema,
    annotations: READ_ONLY_ANNOTATIONS,
  }, privateHandler(principal, "get_runner_coach_snapshot", coachSnapshotScopes, (args) => readRunnerCoachSnapshot(principal.userId, args.days)));

  const postRunScopes: readonly McpScope[] = ["mcp:profile.read", "mcp:activities.read", "mcp:analytics.read", "mcp:plans.read"];
  if (postRunScopes.every(has)) server.registerTool("get_post_run_brief", {
    title: "Get post-run brief",
    description: "Read a bounded activity analysis package with the authorized runner's recovery, 28-day trend, active plan summary, and explicit confidence gaps.",
    inputSchema: z.object({ activityId: z.number().int().positive() }).strict(),
    outputSchema: postRunBriefOutputSchema,
    annotations: READ_ONLY_ANNOTATIONS,
  }, privateHandler(principal, "get_post_run_brief", postRunScopes, (args) => readPostRunBrief(principal.userId, args.activityId)));

  if (has("mcp:goals.read")) server.registerTool("list_goals", {
    title: "List goals",
    description: "List goals owned by the authorized runner.",
    inputSchema: z.object({ status: z.enum(["active", "completed"]).optional() }).strict(),
    outputSchema: z.object({ goals: z.array(z.record(z.unknown())), truncated: z.boolean() }),
    annotations: READ_ONLY_ANNOTATIONS,
  }, privateHandler(principal, "list_goals", "mcp:goals.read", (args) => listRunnerGoals(principal.userId, args.status)));

  if (has("mcp:plans.read")) {
    server.registerTool("list_training_plans", {
      title: "List training plans",
      description: "List bounded training-plan summaries owned by the authorized runner.",
      inputSchema: z.object({}).strict(),
      outputSchema: z.object({ plans: z.array(z.record(z.unknown())), truncated: z.boolean() }),
      annotations: READ_ONLY_ANNOTATIONS,
    }, privateHandler(principal, "list_training_plans", "mcp:plans.read", async () => listRunnerTrainingPlans(principal.userId)));

    server.registerTool("get_training_plan", {
      title: "Get training plan",
      description: "Read one training plan owned by the authorized runner, capped at 32 weeks and seven days per week.",
      inputSchema: z.object({ planId: z.number().int().positive() }).strict(),
      outputSchema: trainingPlanOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    }, privateHandler(principal, "get_training_plan", "mcp:plans.read", (args) => readRunnerTrainingPlan(principal.userId, args.planId)));
  }

  return server;
}

export function createPublicMcpServer(): McpServer {
  const server = new McpServer({ name: `${MCP_SERVER_NAME}-public`, version: MCP_SERVER_VERSION });
  server.registerTool("search_running_shoes", {
    title: "Search running shoes",
    description: "Search up to 50 public running-shoe records with source URLs, verification dates, units and evidence status. Historical records are not newly verified. Null ratings are not zero scores. No live stock or hands-on testing is implied.",
    inputSchema: z.object({
      query: z.string().max(120).optional(),
      brand: z.string().max(80).optional(),
      category: z.string().max(80).optional(),
      minPrice: z.number().nonnegative().max(2000).optional(),
      maxPrice: z.number().nonnegative().max(2000).optional(),
      hasCarbonPlate: z.boolean().optional(),
      stability: z.string().max(80).optional(),
      limit: z.number().int().min(1).max(50).optional(),
    }).strict(),
    outputSchema: z.object({ shoes: z.array(z.record(z.unknown())), returned: z.number(), totalMatches: z.number(), truncated: z.boolean() }),
    annotations: READ_ONLY_ANNOTATIONS,
  }, publicHandler("search_running_shoes", searchPublicShoes));

  server.registerTool("get_running_shoe", {
    title: "Get running shoe",
    description: "Read one public shoe with the same source-backed buying guide, caveats, FAQs and methodology shown on its web page. Preserve evidence status and cite its source URL and recorded check date. This is not a hands-on review.",
    inputSchema: z.object({ slug: z.string().min(1).max(120) }).strict(),
    outputSchema: z.object({ shoe: z.record(z.unknown()) }),
    annotations: READ_ONLY_ANNOTATIONS,
  }, publicHandler("get_running_shoe", (args) => readPublicShoe(args.slug)));

  server.registerTool("list_running_shoe_filters", {
    title: "List running-shoe catalog filters",
    description: "Read bounded public catalog facets including brands, categories, cushioning, stability, price range, and catalog freshness.",
    inputSchema: z.object({}).strict(),
    outputSchema: z.object({
      totalShoes: z.number(),
      brands: z.array(z.object({ value: z.string(), count: z.number() })),
      categories: z.array(z.object({ value: z.string(), count: z.number() })),
      cushioningLevels: z.array(z.object({ value: z.string(), count: z.number() })),
      stabilityTypes: z.array(z.object({ value: z.string(), count: z.number() })),
      priceRangeUsd: z.object({ min: z.number(), max: z.number() }).nullable(),
      latestVerificationDate: z.string().nullable(),
    }),
    annotations: READ_ONLY_ANNOTATIONS,
  }, publicHandler("list_running_shoe_filters", async () => listPublicShoeFacets()));

  server.registerTool("compare_running_shoes", {
    title: "Compare running shoes",
    description: "Compare two to four public shoes with evidence status, source dates, measurements and buying guides comparing the first shoe to each other shoe. Do not infer a performance winner from unverified records or unpublished values. Read-only.",
    inputSchema: z.object({ slugs: z.array(z.string().min(1).max(120)).min(2).max(4) }).strict(),
    outputSchema: z.object({
      shoes: z.array(z.record(z.unknown())),
      comparison: z.array(z.record(z.unknown())),
      guides: z.array(z.record(z.unknown())),
      limitation: z.string(),
    }),
    annotations: READ_ONLY_ANNOTATIONS,
  }, publicHandler("compare_running_shoes", (args) => comparePublicShoes(args.slugs)));

  for(const [name,description,read] of [
    ["get_pricing","Standard web subscription prices and trial terms",pricing],
    ["compare_plans","Compare free and Premium features",()=>plans],
    ["get_integrations","Supported connections and restrictions",()=>integrations],
    ["get_sample_run_analysis","See a fictional worked run analysis",()=>sample]
  ] as const){
    server.registerTool(name,{description,inputSchema:z.object({}).strict(),annotations:READ_ONLY_ANNOTATIONS},
      publicHandler(name,async()=>({...await read()})));
  }
  const effort={distanceMeters:z.number().min(100).max(200000),timeSeconds:z.number().min(10).max(172800)};
  server.registerTool("predict_race_time",{description:"Riegel estimate from a manual effort. Not a guarantee.",annotations:READ_ONLY_ANNOTATIONS,
    inputSchema:z.object({...effort,targetMeters:z.number().min(800).max(100000)}).strict()},
    publicHandler("predict_race_time",({distanceMeters,timeSeconds,targetMeters}:{distanceMeters:number;timeSeconds:number;targetMeters:number})=>{
      const r=predictRaceTime({baseEffort:{distance:distanceMeters,time:timeSeconds},targetDistance:targetMeters});
      return {estimatedSeconds:r.predictedTime,secondsPerKm:r.predictedPace,lowerSeconds:r.confidenceLower,upperSeconds:r.confidenceUpper};
    }));
  server.registerTool("calculate_running_pace",{description:"Average pace from distance and elapsed time",annotations:READ_ONLY_ANNOTATIONS,inputSchema:z.object(effort).strict()},
    publicHandler("calculate_running_pace",({distanceMeters,timeSeconds}:{distanceMeters:number;timeSeconds:number})=>({
      secondsPerKm:timeSeconds*1000/distanceMeters,secondsPerMile:timeSeconds*1609.344/distanceMeters
    })));
  server.registerTool("calculate_marathon_fueling",{description:"Illustrative carbohydrate schedule: 30g gels, water only, no pre-start gel, last 15 min excluded. Not individualized advice.",annotations:READ_ONLY_ANNOTATIONS,
    inputSchema:z.object({finishMinutes:z.number().int().min(120).max(480),intervalMinutes:z.number().int().min(20).max(60)}).strict()},
    publicHandler("calculate_marathon_fueling",({finishMinutes,intervalMinutes}:{finishMinutes:number;intervalMinutes:number})=>{
      const inputs={finishTimeMinutes:finishMinutes,feedingIntervalMinutes:intervalMinutes,firstGelMinutes:intervalMinutes,lastGelCutoffMinutes:15,preStartGel:false,carbTargetPerHour:60,sodiumTargetPerHour:500,drinkVolumePerHour:0,drinkSodiumPerLiter:0,drinkCarbsPerLiter:0};
      const events=calculateFeedingEvents(inputs).map(e=>({...e,gelId:"precision-fuel-30"}));
      const plan=calculateFuelingPlan(inputs,events);
      return {minutes:events.map(e=>e.timeMinutes),carbsPerGelGrams:30,totalCarbsGrams:plan.totalCarbs,gramsPerHour:plan.carbsPerHour,url:"https://aitracker.run/tools/marathon-fueling"};
    }));

  server.registerTool("list_runanalytics_tools", {
    title: "List RunAnalytics tools",
    description: "Search the approved public calculator and tool catalog without private runner access.",
    inputSchema: z.object({ query: z.string().max(120).optional(), limit: z.number().int().min(1).max(50).optional() }).strict(),
    outputSchema: z.object({ tools: z.array(z.record(z.unknown())), returned: z.number(), totalMatches: z.number(), truncated: z.boolean() }),
    annotations: READ_ONLY_ANNOTATIONS,
  }, publicHandler("list_runanalytics_tools", listPublicTools));
  return server;
}
