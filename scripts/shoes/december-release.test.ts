import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import React from "react";
import type { RunningShoe, ShoeComparison } from "../../shared/schema";
import { canRecommendShoe } from "../../shared/shoeEvidence";
import { shoeEvidence } from "../../shared/shoeEditorial";
import { type ShoeStore } from "../../server/shoeCatalogPresentation";
import { shoeSeriesHistory } from "../../server/shoeSeries";
import { catalogSql, type Catalog, validateCatalog } from "./catalog";

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const manifest = JSON.parse(readFileSync("data/shoes/2026-12-01-releases.json", "utf8")) as Catalog;
const pairs = manifest.comparisons.map(row => Array.isArray(row) ? row : row.pair);
const predecessors = [
  ["adidas-adizero-evo-sl", "Adidas", "Adizero Evo SL", "Adizero Evo SL", null],
  ["nike-alphafly-4", "Nike", "Alphafly 4", "Alphafly", 4],
  ["nike-pegasus-plus-2", "Nike", "Pegasus Plus 2", "Pegasus Plus", 2],
  ["nike-vaporfly-4", "Nike", "Vaporfly 4", "Vaporfly", 4],
  ["asics-gel-nimbus-28", "ASICS", "Gel Nimbus 28", "Gel Nimbus", 28],
  ["asics-trabuco-max-3", "Asics", "Trabuco Max 3", "Trabuco Max", 3],
  ["brooks-glycerin-max", "Brooks", "Glycerin Max", "Glycerin Max", null],
  ["asics-novablast-6", "ASICS", "NOVABLAST 6", "Novablast", 6],
  ["saucony-endorphin-speed-6", "Saucony", "Endorphin Speed 6", "Endorphin Speed", 6],
] as const;
const template = '<!doctype html><html><head></head><body><div id="root"></div></body></html>';
const rowsAs = <T,>(rows: Record<string, unknown>[]) => rows.map(row => Object.fromEntries(
  Object.entries(row).map(([key, value]) => [
    key.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase()),
    key === "best_for" && typeof value === "string" ? JSON.parse(value) : value,
  ]),
) as T);

test("December SQL updates no legacy rows and is idempotent, then every new route renders and interlinks", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(readFileSync("apps/d1-migration/migrations/0001_application.sql", "utf8"));
    db.exec("BEGIN");
    db.exec(readFileSync("migrations/20260926_shoe_evidence.sql", "utf8"));
    db.exec("COMMIT");
    const seed = db.prepare("INSERT INTO running_shoes(slug,brand,model,series_name,version_number,category,heel_to_toe_drop,price,cushioning_level,stability,best_for,release_year) VALUES(?,?,?,?,?,'daily_trainer',8,150,'soft','neutral','[\"easy_runs\"]',2025)");
    for (const prev of predecessors) seed.run(...prev);
    const before = db.prepare("SELECT * FROM running_shoes").all();
    const sql = readFileSync("data/shoes/2026-12-01-releases.import.sql", "utf8");
    assert.equal(sql.replaceAll("\r\n", "\n"), catalogSql(manifest));
    for (let run = 0; run < 2; run++) db.exec(`BEGIN; ${sql} COMMIT;`);
    assert.deepEqual(db.prepare("SELECT * FROM running_shoes ORDER BY id LIMIT ?").all(before.length), before);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    const shoes = rowsAs<RunningShoe>(db.prepare("SELECT * FROM running_shoes").all());
    const comparisons = rowsAs<ShoeComparison>(db.prepare("SELECT * FROM shoe_comparisons").all());
    assert.equal(shoes.length, before.length + manifest.shoes.length);
    assert.equal(comparisons.length, pairs.length);
    const find = (slug: string) => shoes.find(s => s.slug === slug)!;
    const store: ShoeStore = {
      getShoes: async () => shoes,
      getShoeBySlug: async slug => find(slug),
      getShoeById: async id => shoes.find(s => s.id === id),
      getShoeComparisons: async () => comparisons,
      getShoeComparisonBySlug: async slug => comparisons.find(c => c.slug === slug),
      getShoeComparisonsByShoeId: async id => comparisons.filter(c => c.shoe1Id === id || c.shoe2Id === id),
    };
    const { renderShoeDocument } = await import("../../server/ssr/shoePages");
    const shoePath = (slug: string) => `/tools/shoes/${slug}`;
    const comparisonPath = (slug: string) => `/tools/shoes/compare/${slug}`;
    async function htmlFor(path: string) {
      const page = await renderShoeDocument(path, store, template);
      assert.equal(page.status, 200, path);
      const html = page.html!;
      assert.ok(html.includes(`rel="canonical" href="https://aitracker.run${path}"`), path);
      assert.doesNotMatch(html, /name="robots"[^>]*noindex/);
      assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1, path);
      return html;
    }
    const familyMembers = [
      ["adidas-adizero-evo-sl", "adidas-adizero-evo-sl-2"],
      ["asics-gel-nimbus-28", "asics-gel-nimbus-29"],
      ["asics-gel-cumulus-28", "asics-gel-cumulus-29"],
      ["asics-trabuco-max-3", "asics-trabuco-max-4", "asics-trabuco-max-5", "asics-trabuco-max-6"],
      ["asics-trabuco-14", "asics-trabuco-15"],
      ["brooks-glycerin-max", "brooks-glycerin-max-2", "brooks-glycerin-max-3"],
    ];
    for (const family of familyMembers) for (const slug of family) {
      assert.deepEqual(shoeSeriesHistory(find(slug), shoes).map(s => s.slug), family, slug);
    }
    for (const slug of ["nike-apex", "nike-swooshfly"]) {
      assert.deepEqual(shoeSeriesHistory(find(slug), shoes).map(s => s.slug), [slug]);
      assert.equal(canRecommendShoe(find(slug)), false);
      assert.equal(find(slug).availableFrom, null);
    }
    assert.equal(find("nike-apex").heelToToeDrop, 0);
    assert.equal(find("asics-gel-cumulus-29").heelStackHeight, null);
    const hub = await htmlFor("/tools/shoes/compare");
    const profiles = new Map<string, string>();
    for (const slug of new Set(pairs.flat())) profiles.set(slug, await htmlFor(shoePath(slug)));
    for (const family of familyMembers) for (const slug of family) {
      assert.ok(profiles.get(slug)?.includes('id="shoe-history"'), slug);
    }
    for (const [a, b] of pairs) {
      const path = comparisonPath(`${a}-vs-${b}`);
      const html = await htmlFor(path);
      for (const slug of [a, b]) {
        assert.ok(html.includes(`href="${shoePath(slug)}"`));
        assert.ok(profiles.get(slug)?.includes(`href="${path}"`), path);
      }
      assert.ok(hub.includes(`href="${path}"`));
    }
    const apex = await htmlFor(comparisonPath("nike-apex-vs-nike-alphafly-4"));
    assert.match(apex, /At least one model is upcoming/);
    assert.match(apex, /stacked forefoot Air Zoom/);
    for (const { slug } of manifest.shoes) assert.equal(shoeEvidence(find(slug)).status, "source_checked", slug);
    db.exec("UPDATE shoe_comparisons SET slug='reversed-old-slug' WHERE slug='nike-apex-vs-nike-alphafly-4'");
    db.exec("BEGIN");
    assert.throws(() => db.exec(sql), /CHECK/);
    db.exec("ROLLBACK");
    assert.equal(db.prepare("SELECT count(*) n FROM shoe_comparisons").get()?.n, pairs.length);
  } finally { db.close(); }
});

test("manufacturer evidence is accepted only for the matching brand and exact domain", () => {
  const bad = structuredClone(manifest);
  bad.shoes.find(s => s.slug === "nike-apex")!.sourceUrl = "https://www.nike.com.example.org/apex";
  assert.throws(() => validateCatalog(bad), /primary/);
  bad.shoes.find(s => s.slug === "nike-apex")!.sourceUrl = "https://www.adidas.com/apex";
  assert.throws(() => validateCatalog(bad), /primary/);
});
