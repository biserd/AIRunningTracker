import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

test("the exact Pegasus match is idempotent and preserves the separate 39 vs 40 page", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(readFileSync("apps/d1-migration/migrations/0001_application.sql", "utf8"));
    db.exec(`BEGIN; ${readFileSync("migrations/20260926_shoe_evidence.sql", "utf8")} COMMIT;`);
    const add = db.prepare("INSERT INTO running_shoes(slug,brand,model,category,heel_to_toe_drop,price,cushioning_level,stability,best_for,release_year) VALUES(?,'Nike',?,'daily_trainer',10,100,'soft','neutral','[]',2024)");
    for (const version of [39, 40, 41]) add.run(`nike-pegasus-${version}`, `Pegasus ${version}`);
    db.exec("INSERT INTO shoe_comparisons(slug,shoe1_id,shoe2_id,comparison_type,title) VALUES('nike-pegasus-39-vs-nike-pegasus-40',1,2,'evolution','Existing pairing')");
    const sql = readFileSync("data/shoes/2026-12-05-pegasus-matchup.sql","utf8");
    db.exec(sql);
    db.exec(sql);
    const result = db.prepare("SELECT slug,shoe1_id,shoe2_id FROM shoe_comparisons ORDER BY id").all();
    assert.deepEqual(result.map(row => Object.values(row)), [
      ["nike-pegasus-39-vs-nike-pegasus-40",1,2],
      ["nike-pegasus-41-vs-nike-pegasus-39",3,1],
    ]);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally { db.close(); }
});
