"use strict";

// Usage: node scripts/fix-steel-crown-gems.js --output=/outside/repo [--apply]
require("dotenv").config({ quiet: true });
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { MongoClient } = require("mongodb");
const { serialize, deserialize } = require("bson");
const { ENHANCE_GEMS } = require("../src/shared/enhanceConfig");

const output = process.argv.find(arg => arg.startsWith("--output="))?.slice(9);
const apply = process.argv.includes("--apply");
assert.ok(output, "--output is required");
const dir = path.resolve(output);
assert.ok(!dir.startsWith(path.resolve(__dirname, "..") + path.sep), "backup must be outside repository");

(async () => {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const db = client.db(process.env.MONGODB_DB_NAME || "equipment_game");
    const monsters = db.collection("monsters");
    const boss = await monsters.findOne({ id: "metal-steel-crown" });
    assert.ok(boss && Array.isArray(boss.drops), "Steel boss drop table missing");
    const gems = await db.collection("items").find({ id: { $in: [ENHANCE_GEMS.A, ENHANCE_GEMS.S] } }).toArray();
    assert.equal(gems.length, 2, "A and S enhancement stones must exist");
    const byId = new Map(gems.map(item => [item.id, item]));
    for (const tier of ["A", "S"]) assert.equal(byId.get(ENHANCE_GEMS[tier])?.tier, tier);
    fs.mkdirSync(dir, { recursive: true });
    const backup = path.join(dir, "steel-monster-before.bson");
    const bytes = serialize(boss);
    fs.writeFileSync(backup, bytes);
    assert.deepEqual(deserialize(fs.readFileSync(backup)), boss);
    const next = structuredClone(boss.drops);
    for (const tier of ["A", "S"]) {
      const item = byId.get(ENHANCE_GEMS[tier]);
      const row = next.find(drop => drop.itemId === item.id);
      if (row) { row.itemName = item.name; row.maxQuantity = 3; }
      else next.push({ itemId: item.id, itemName: item.name, chance: 15, maxQuantity: 3 });
    }
    assert.equal(new Set(next.map(drop => drop.itemId)).size, next.length, "duplicate Steel drop");
    const plan = { at: new Date().toISOString(), applied: apply, boss: boss.id,
      before: boss.drops.filter(drop => [ENHANCE_GEMS.A, ENHANCE_GEMS.S].includes(drop.itemId)),
      after: next.filter(drop => [ENHANCE_GEMS.A, ENHANCE_GEMS.S].includes(drop.itemId)) };
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(plan, null, 2));
    if (apply) {
      const result = await monsters.updateOne({ _id: boss._id, drops: boss.drops }, { $set: { drops: next } });
      assert.equal(result.matchedCount, 1, "Steel drops changed concurrently");
      const saved = await monsters.findOne({ _id: boss._id });
      assert.deepEqual(saved.drops, next);
    }
    console.log(JSON.stringify(plan));
  } finally { await client.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
