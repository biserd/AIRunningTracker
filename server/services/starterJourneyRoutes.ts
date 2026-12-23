import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { STARTER_ACTIONS, starterWeekSchema } from "@shared/starterJourney";
import type { AtomicSqlDatabase } from "../d1/jobStore";
import { recordFunnelEvent } from "./funnelAnalytics";
import { starterJourneyReportSql } from "./starterJourneyReport";
import { devices, providers, filtersSchema } from "@shared/dashboardConversion";
import { dashboardConversion } from "./dashboardConversion";
import { appleConversion, appleEvent, appleWindow } from "./appleConversion";
import { postRunEvent, postRunReport } from "./postRunReport";

export function registerStarterJourneyRoutes(app: Express, options: {
  authenticate: RequestHandler; admin: RequestHandler; database: () => Promise<AtomicSqlDatabase>;
  record?: typeof recordFunnelEvent;
}) {
  const route = "/api/onboarding/starter-week";
  const noStore = { "Cache-Control": "private, no-store" };
  app.post("/api/post-run/events",options.authenticate,async(req:any,res)=>{
    res.set(noStore);
    const entry=z.object({activity:z.number().int().positive(),recap:z.string().uuid(),
      platform:z.enum(["ios","web"]),event:z.enum(["opened","viewed","advanced"])}).strict().safeParse(req.body);
    if(!entry.success) return res.sendStatus(400);
    try {
      await postRunEvent(await options.database(),req.user.id,entry.data);
      return res.json({ok:true});
    } catch {return res.sendStatus(503);}
  });
  app.get("/api/admin/post-run",options.admin,async(_req,res)=>{
    res.set(noStore);
    try {return res.json(await postRunReport(await options.database()));}
    catch {return res.sendStatus(503);}
  });
  app.get(route, options.authenticate, async (req: any, res) => {
    res.set(noStore);
    try {
      const row = await (await options.database()).prepare("SELECT settings_json,saved_at FROM starter_weeks WHERE user_id=?")
        .bind(req.user.id).first<{ settings_json: string; saved_at: string }>();
      if (!row) return res.json({ week: null });
      return res.json({ week: { ...starterWeekSchema.parse(JSON.parse(row.settings_json)), savedAt: row.saved_at } });
    } catch {
      return res.status(503).json({ message: "Your saved week is temporarily unavailable." });
    }
  });
  app.put(route, options.authenticate, async (req: any, res) => {
    res.set(noStore);
    const week = starterWeekSchema.safeParse(req.body);
    if (!week.success) return res.status(400).json({ message: "Choose a valid goal and at least two distinct running days." });
    const savedAt = new Date().toISOString();
    try {
      await (await options.database()).prepare(`
        INSERT INTO starter_weeks(user_id,settings_json,saved_at) VALUES(?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET settings_json=excluded.settings_json,saved_at=excluded.saved_at
      `).bind(req.user.id, JSON.stringify(week.data), savedAt).run();
      return res.json({ week: { ...week.data, savedAt } });
    } catch {
      return res.status(503).json({ message: "Could not save your week. Please try again." });
    }
  });
  app.post("/api/onboarding/event", options.authenticate, async (req: any, res) => {
    res.set(noStore);
    const parsed = z.object({ action: z.enum(STARTER_ACTIONS), session: z.string().uuid(),
      device: z.enum(devices).optional(), provider: z.enum(providers).optional(),
      offer: z.enum(["trial","monthly"]).optional(),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid onboarding event" });
    const { action, session } = parsed.data;
    const event = await (options.record || recordFunnelEvent)({
      event: "starter_journey", userId: req.user.id, props: parsed.data,
      dedupeKey: `starter-journey:${req.user.id}:${session}:${action}`,
    });
    return res.sendStatus(event.recorded || event.deduped ? 204 : 503);
  });
  app.post("/api/native/conversion", options.authenticate, async (req: any, res) => {
    res.set(noStore);
    const parsed = appleEvent.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({message:"Invalid app action."});
    const {event, source, plan} = parsed.data;
    const saved = await (options.record || recordFunnelEvent)({
      event:"native_apple_journey", userId:req.user.id,
      props:{action:event, source, billingPeriod:plan},
      dedupeKey:["ios13",req.user.id,source,event,plan ?? "-",Math.floor(Date.now()/3600000)].join(":"),
    });
    return res.status(saved.recorded || saved.deduped ? 200 : 503).json({ok:!!(saved.recorded || saved.deduped)});
  });
  app.get("/api/admin/apple-conversion", options.admin, async (req, res) => {
    res.set(noStore);
    const parsed = appleWindow.safeParse(req.query);
    if (!parsed.success) return res.sendStatus(400);
    try {
      return res.json(await appleConversion(await options.database(), Number(parsed.data.days)));
    } catch {
      return res.status(503).json({message:"Apple reporting is unavailable."});
    }
  });
  app.get("/api/admin/dashboard-conversion", options.admin, async (req, res) => {
    res.set(noStore);
    const filters = filtersSchema.safeParse(req.query);
    if (!filters.success) return res.status(400).json({ message: "Invalid conversion filters." });
    try {
      return res.json(await dashboardConversion(await options.database(), filters.data));
    } catch {
      return res.status(503).json({ message: "Dashboard conversion reporting is unavailable." });
    }
  });
  app.get("/api/admin/starter-journey", options.admin, async (_req, res) => {
    res.set(noStore);
    try {
      const now = new Date().toISOString();
      const counts = await (await options.database()).prepare(starterJourneyReportSql).bind(now,now,now).first();
      return res.json({ counts });
    } catch {
      return res.status(503).json({ message: "Starter journey reporting is unavailable." });
    }
  });
}
