import { EditorialContext, type PublicEdition } from "./lib/editorialContext";
import {comparisonPaths,guidePaths} from "@shared/runnerGuides";
import { recipes } from "@shared/seoTools";
import { paceGuides } from "@shared/acquisition";
import React, { type ComponentType } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import { Router, Route, Switch } from "wouter";
import { useBrowserLocation } from "wouter/use-browser-location";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { ExternalLinkPolicy } from "@/components/ExternalLinkPolicy";
import { ToolJourneyTracker } from "@/components/ToolJourneyTracker";

type ToolModule = { default: ComponentType };

const exactToolRoutes: Record<string, () => Promise<ToolModule>> = {
  ...Object.fromEntries(recipes.map(r=>[r.path,()=>import("@/pages/race-lab")])),
  ...Object.fromEntries(paceGuides.map(g=>[g.path,()=>import("@/pages/pace-guides")])),
  ...Object.fromEntries([...comparisonPaths,...guidePaths].map(path=>[path,()=>import("@/pages/runner-guides")])),
  "/about": () => import("@/pages/about"),
  "/ai-running-coaching-guide": () => import("@/pages/ai-coaching-guide"),
  "/developers": () => import("@/pages/developers"),
  "/developers/api": () => import("@/pages/developers/api-docs"),
  "/mcp-server": () => import("@/pages/mcp-server"),
  "/developers/mcp": () => import("@/pages/developers/mcp-docs"),
  "/contact": () => import("@/pages/contact"),
  "/privacy": () => import("@/pages/privacy"),
  "/terms": () => import("@/pages/terms"),
  "/blog/ai-agent-coach-proactive-coaching": () => import("@/pages/blog/ai-agent-coach-proactive-coaching"),
  "/blog/how-to-pick-a-training-plan": () => import("@/pages/blog/how-to-pick-a-training-plan"),
  "/blog/ai-running-coach-complete-guide-2026": () => import("@/pages/blog/ai-running-coach-complete-guide-2026"),
  "/blog":()=>import("@/pages/blog/index"),
  "/blog/best-strava-analytics-tools-2026":()=>import("@/pages/runner-guides"),
  "/blog/how-to-improve-running-pace":()=>import("@/pages/blog/how-to-improve-running-pace"),
  "/training-recap": () => import("@/pages/training-recap"),
  "/sample-run-analysis": () => import("@/pages/sample-run-analysis"),
  "/running-pace-calculator": () => import("@/pages/running-pace-calculator"),
  "/pricing": () => import("@/pages/pricing"),
  "/faq": () => import("@/pages/faq"),
  "/features": () => import("@/pages/features"),
  "/chrome-extension": () => import("@/pages/chrome-extension"),
  "/proactive-running-coach": () => import("@/pages/proactive-running-coach"),
  "/ai-agent-coach": () => import("@/pages/ai-agent-coach"),
  "/": () => import("@/pages/landing"),
  "/integrations": () => import("@/pages/integrations"),
  "/garmin": () => import("@/pages/integrations").then(m => ({default:m.GarminLandingPage})),
  "/garmin/recovery": () => import("@/pages/garmin-guides").then(m => ({default:m.GarminRecoveryPage})),
  "/garmin/setup": () => import("@/pages/garmin-guides").then(m => ({default:m.GarminSetupPage})),
  "/strava": () => import("@/pages/integrations").then(m => ({default:m.StravaLandingPage})),
  "/tools": () => import("@/pages/tools"),
  "/ai-running-coach": () => import("@/pages/ai-running-coach"),
  "/tools/aerobic-decoupling-calculator": () => import("@/pages/tools/aerobic-decoupling-calculator"),
  "/tools/training-split-analyzer": () => import("@/pages/tools/training-split-analyzer"),
  "/tools/marathon-fueling": () => import("@/pages/tools/marathon-fueling"),
  "/tools/race-predictor": () => import("@/pages/tools/race-predictor"),
  "/tools/cadence-analyzer": () => import("@/pages/tools/cadence-analyzer"),
  "/tools/training-pace-calculator": () => import("@/pages/tools/training-pace-calculator"),
  "/tools/race-split-calculator": () => import("@/pages/tools/race-split-calculator"),
  "/tools/heatmap": () => import("@/pages/tools/heatmap"),
  "/tools/shoes": () => import("@/pages/tools/shoes"),
  "/tools/shoes/compare": () => import("@/pages/tools/shoe-comparison-list"),
  "/tools/shoe-compare": () => import("@/pages/tools/shoe-compare"),
  "/tools/shoe-finder": () => import("@/pages/tools/shoe-finder"),
  "/tools/rotation-planner": () => import("@/pages/tools/rotation-planner"),
};

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

export async function loadPublicToolComponent(pathname: string, edition?: PublicEdition): Promise<ComponentType | null> {
  const normalizedPath = normalizePathname(pathname);
  if (edition?.guide && normalizedPath === "/blog/"+edition.guide.slug)
    return (await import("@/pages/runner-guides")).default;
  if (/^\/tools\/shoes\/by-use\/[a-z-]+$/.test(normalizedPath)) return (await import("@/pages/tools/shoe-group")).default;
  const exactLoader = exactToolRoutes[normalizedPath];
  if (exactLoader) return (await exactLoader()).default;

  if (/^\/blog\/[a-z0-9-]+$/.test(normalizedPath)) {
    const { getEditorialPost } = await import("@shared/editorialPosts");
    if (getEditorialPost(normalizedPath.slice(6))) return (await import("@/pages/blog/editorial-article")).default;
  }
  if (/^\/tools\/shoes\/compare\/[^/]+$/.test(normalizedPath)) {
    return (await import("@/pages/tools/shoe-comparison-detail")).default;
  }
  if (/^\/tools\/shoes\/[^/]+$/.test(normalizedPath)) {
    return (await import("@/pages/tools/shoe-detail")).default;
  }

  return null;
}

export function isPublicToolPath(pathname: string): boolean {
  const normalizedPath = normalizePathname(pathname);
  return Boolean(exactToolRoutes[normalizedPath])
    || /^\/tools\/shoes\/by-use\/[a-z-]+$/.test(normalizedPath)
    || /^\/tools\/shoes\/compare\/[^/]+$/.test(normalizedPath)
    || /^\/tools\/shoes\/[^/]+$/.test(normalizedPath);
}

interface PublicToolAppProps {
  Component: ComponentType;
  queryClient: QueryClient;
  ssrPath?: string;
  edition?: PublicEdition;
}

// This lightweight entry loads one tool, not the entire SPA. A new route must
// load its own document/component instead of retaining the previous tool.
const useToolLocation: typeof useBrowserLocation = (options) => {
  const [location] = useBrowserLocation(options);
  return [parsePath(location).plain, (to, navigation) => {
    if (navigation?.replace) window.location.replace(to);
    else window.location.assign(to);
  }];
};

export function PublicToolApp({ Component, queryClient, ssrPath, edition }: PublicToolAppProps) {
  return (
    <EditorialContext.Provider value={edition ?? {}}>
    <Router ssrPath={ssrPath} hook={useToolLocation}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ExternalLinkPolicy />
          <Toaster />
          <ToolJourneyTracker />
          <Switch>
            <Route path="/tools/shoes/compare/:slug"><Component /></Route>
            <Route path="/tools/shoes/:slug"><Component /></Route>
            <Route path="/blog/:slug"><Component /></Route>
            <Route><Component /></Route>
          </Switch>
        </TooltipProvider>
      </QueryClientProvider>
    </Router>
    </EditorialContext.Provider>
  );
}
import {parsePath} from "@shared/webLocale";
