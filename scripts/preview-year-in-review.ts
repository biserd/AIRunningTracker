// Local-only visual QA harness. Never sends user data, messages, or billing requests.
import express from "express";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { summarizeYear, yearInReviewPagePath, yearInReviewPath } from "../shared/yearInReview";
import type { RunSource } from "../shared/runningFeed";
import { yearReviewEditorialPath } from "../shared/yearReviewNarrative";

const app = express();
const now = new Date();
const year = now.getUTCFullYear();
const mode = process.env.YEAR_REVIEW_FIXTURE ?? "populated";
const sampleAccount = { id: 1, firstName: "Sample runner", subscriptionPlan: "free", subscriptionStatus: "inactive", unitPreference: "miles" };
const rows = [year - 1, year].flatMap((value, era) =>
  Array.from({ length: 12 }, (_, month) => Array.from({ length: 4 + (month * 3 + era) % 9 }, (_, index) => {
    const distance = index===1 ? 5000 : index===3 ? 10000 : index === 6 && month % 3 === 0 ? 22_000 : 3_200 + ((index + month * 2 + era * 7) % 9) * 1_100;
    const source: RunSource = mode !== "imported" && index % 3 !== 0 ? "phone" : "strava";
    return { startDate: new Date(Date.UTC(value, month, index * 2 + 1, 11)).toISOString(),
      reviewHighestPoint: 120 + index * 20, reviewRecorded5k: index===1 ? 1458+month : undefined,
      source, sources: [source], distance, movingTime: distance * (0.31 + (index % 5) / 80),
      totalElevationGain: index % 4 === 0 ? null : 70 + index * 75,
      reviewEffort: source === "phone" ? { steps: index % 2 === 0 ? Math.round(distance) : undefined, cadenceSpm: 173, activeKilocalories: distance * .072 } : undefined };
  })).flat());
const port = Number(process.env.YEAR_REVIEW_PREVIEW_PORT) || 4192;
const root = resolve(process.argv[2] ?? "dist/public");
const template = readFileSync(resolve(root,"index.html"), "utf8")
  .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (markup, body: string) => body.includes("ra_ga_pending_v1") ? "" : markup)
  .replace("<body>", '<body><div style="padding:6px 12px;background:#172536;color:white;text-align:center;font:600 13px system-ui">Interactive preview · sample data only</div><script>localStorage.setItem("auth_token","local-year-review-fixture")</script>');
app.disable("x-powered-by");
app.get("/api/auth/user", (_req, res) => res.json(sampleAccount));
app.get(yearReviewEditorialPath, (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (req.get("authorization") !== "Bearer local-year-review-fixture") return res.sendStatus(401);
  return res.json({ tone: "forward" });
});
app.get(yearInReviewPath, (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (req.get("authorization") !== "Bearer local-year-review-fixture") return res.sendStatus(401);
  if (mode === "error") return res.sendStatus(503);
  const requested = Number(req.query.year) || year;
  const summary = summarizeYear(mode === "empty" ? [] : rows, requested, "miles", now);
  res.json(summary);
});
app.use(express.static(root, { index: false }));
app.get(["/", yearInReviewPagePath, "/running-year-in-review"], (_req, res) => res.set("X-Robots-Tag", "noindex, nofollow").type("html").send(template));
app.listen(port, "127.0.0.1", () => console.log(`Year in Review fixture: http://127.0.0.1:${port}/year-in-review`));
