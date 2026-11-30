import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { glycerin23Release, novablastMatchupSlug, novablastStackExamples, shoeUpgradeNote } from "../shoeUpgradeNotes";

test("release answers and generation notes keep claims scoped to their sources", () => {
  assert.match(glycerin23Release.summary, /colorways for February 1, 2026/);
  assert.match(glycerin23Release.summary, /not current inventory/);
  assert.match(shoeUpgradeNote("asics-gel-nimbus-27", "asics-gel-nimbus-28")!.verdict, /does not support a like-for-like/);
  assert.match(shoeUpgradeNote("asics-novablast-6", "asics-novablast-5")!.verdict, /Keep a well-fitting Novablast 5/);
  assert.equal(shoeUpgradeNote("asics-novablast-5", "asics-gel-nimbus-28"), undefined);
  assert.deepEqual(novablastStackExamples.map(({heel, forefoot, drop}) => heel - forefoot - drop), [0, 0]);
});

test("Novablast catalogue change is additive and idempotent", () => {
  const sql = readFileSync(new URL("../../data/shoes/2026-11-29-novablast-5-vs-6.sql", import.meta.url), "utf8");
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE running_shoes (id INTEGER PRIMARY KEY, slug TEXT, brand TEXT, model TEXT, series_name TEXT, weight REAL, heel_stack_height REAL, forefoot_stack_height REAL, heel_to_toe_drop REAL, source_url TEXT, data_source TEXT, last_verified TEXT, price REAL, availability TEXT, description TEXT);
    CREATE TABLE shoe_comparisons (slug TEXT UNIQUE, shoe1_id INTEGER, shoe2_id INTEGER, comparison_type TEXT, title TEXT, meta_description TEXT, view_count INTEGER);
    INSERT INTO running_shoes (id, slug, brand, model, series_name, weight)
    VALUES (186, 'asics-novablast-5', 'ASICS', 'Novablast 5', 'Novablast', 7.9),
           (781, 'asics-novablast-6', 'ASICS', 'NOVABLAST 6', 'Novablast', 8.8),
           (99, 'untouched', 'Other', 'Existing shoe', 'Other', 9);
    INSERT INTO shoe_comparisons VALUES ('existing', 99, 781, 'popular', 'Existing comparison', NULL, 34);
  `);
  db.exec(sql);
  db.exec(sql);
  const model = db.prepare("SELECT weight, heel_stack_height, forefoot_stack_height, heel_to_toe_drop, data_source FROM running_shoes WHERE id = 186").get()!;
  assert.deepEqual(Object.values(model), [8.7, 41, 33, 8, "running_warehouse"]);
  const pair = db.prepare("SELECT shoe1_id, shoe2_id, comparison_type FROM shoe_comparisons WHERE slug = ?").get(novablastMatchupSlug)!;
  assert.deepEqual(Object.values(pair), [781, 186, "evolution"]);
  assert.equal(db.prepare("SELECT count(*) AS n FROM shoe_comparisons").get()?.n, 2);
  assert.equal(db.prepare("SELECT view_count FROM shoe_comparisons WHERE slug = 'existing'").get()?.view_count, 34);
  assert.equal(db.prepare("SELECT weight FROM running_shoes WHERE id = 99").get()?.weight, 9);
  db.close();
});
