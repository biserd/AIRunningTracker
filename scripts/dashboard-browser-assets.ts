import type { Express } from "express";

// Run fixture browsers against public production bundles without exposing any
// session or making authenticated, tracking, checkout, or write requests.
export function usePublishedDashboard(app: Express, source?: string) {
  if (source !== "production" && source !== "stage0" && source !== "stage1") return;
  const prod = source === "production";
  const site = prod ? "https://aitracker.run" : "https://aitracker-api-staging.biser-d.workers.dev";
  const headers: Record<string, string> = prod ? {} : { cookie: "cf_migration_shard=" + source.slice(-1) };
  const cache = new Map<string, {data:Buffer; type:string}>();
  app.use(async (req,res) => {
    if (req.method !== "GET") return void res.sendStatus(405);
    const path = /^\/assets\/[\w.-]+\.(js|css|woff2?|png|svg|webp)$/.test(req.path) ? req.path :
      req.path === "/admin" || req.path === "/auth" ? req.path :
      ["/dashboard","/activity/101","/activity/102"].includes(req.path) ? "/dashboard" : null;
    if (!path) return void res.sendStatus(404);
    try {
      let cached = cache.get(path);
      if (!cached) {
        const result = await fetch(site+path, {headers, redirect:"error", signal:AbortSignal.timeout(45000)});
        if (!result.ok) throw new Error(path+" "+result.status);
        cached = {data:Buffer.from(await result.arrayBuffer()),type:result.headers.get("content-type") || "application/octet-stream"};
        if (path.endsWith(".js") && cached.type.includes("html")) throw new Error("Missing script: "+path);
        cache.set(path,cached);
        if (/\/(index-|dashboard-|admin-|activity-|spa-entry-)/.test(path)) console.log(source,path);
      }
      res.set("Content-Type",cached.type).send(cached.data);
    } catch(err) {
      console.error("Public asset error:",path,String(err));
      res.sendStatus(502);
    }
  });
}
