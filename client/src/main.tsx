import { registerSignupEmailLanding } from "./lib/signupEmailAttribution";
import { rememberSearch } from "./lib/searchLanding";
import { language, startLanguage } from "@shared/webLanguage";
import { parsePath } from "@shared/webLocale";
registerSignupEmailLanding();
rememberSearch();

// Development still uses Vite's stylesheet HMR; the production build links
// the appropriate hashed stylesheet directly in the document.
if (import.meta.env.DEV) void import("./index.css");

const root = document.getElementById("root");
const {plain:routePath}=parsePath(window.location.pathname);

async function hydratePublicTool() {
  if (!root) return;
  const [{ hydrateRoot, createRoot }, { loadPublicToolComponent, PublicToolApp }, { queryClient }] = await Promise.all([
    import("react-dom/client"),
    import("./publicToolApp"),
    import("./lib/queryClient"),
  ]);
  const data = document.getElementById("public-edition")?.textContent;
  const edition = data ? JSON.parse(data) : undefined;
  const Component = await loadPublicToolComponent(routePath, edition);
  if (Component) {
    const state = document.getElementById('public-shoe-state');
    if (state?.textContent) {
      const { hydrate } = await import('@tanstack/react-query');
      try { hydrate(queryClient, JSON.parse(state.textContent)); } catch { /* A fresh public query can recover. */ }
    }
    const app=<PublicToolApp edition={edition} Component={Component} queryClient={queryClient} />;
    if(language==="en")hydrateRoot(root, app);
    else createRoot(root).render(app);
    return;
  }

  const { mountSpa } = await import("./spa-entry");
  mountSpa(root);
}

async function bootSpa() {
  if (!root) return;
  const { mountSpa } = await import("./spa-entry");
  mountSpa(root);
}

void startLanguage().then(ready=>{
if(!ready)return;
if (root?.dataset.ssrTool === "true") {
  const interactiveTool = language!=="en" || /(?:pace-|track-split-|shoes\/by-use|sample-run-analysis|pricing|training-recap|race-split-calculator)/.test(routePath) || /^\/tools\/(?:race-predictor|marathon-fueling|shoe-compare|shoe-finder|rotation-planner|shoes\/compare)(?:\/|$)/.test(routePath);
  if (interactiveTool) {
    void hydratePublicTool();
  } else {
  // Let the browser paint the server-rendered tool before downloading and
  // parsing the hydration graph. A short post-load grace period prevents
  // background module parsing from stealing the first paint on slower CPUs.
  const scheduleHydration = () => {
    window.setTimeout(() => void hydratePublicTool(), 1500);
  };
  if (document.readyState === "complete") scheduleHydration();
  else window.addEventListener("load", scheduleHydration, { once: true });
  }
} else {
  void bootSpa();
}
});

// Register PWA service worker (production only: avoids interfering with Vite HMR).
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => {
      console.warn("[SW] registration failed:", err);
    });
  });
}
