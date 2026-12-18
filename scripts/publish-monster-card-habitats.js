"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { MongoClient } = require("mongodb");
const { loadBson } = require("./verify-normal-progression");
const { habitatCardImages } = require("./lib/monster-card-images");

function planImages(snapshot) {
  const directory = path.join(__dirname, "../src/web/public/uploads/monster-card-habitats/v1");
  const sources = new Map(loadBson(path.join(snapshot, "items.bson")).map(item => [item.id, item]));
  const images = new Map(), plan = [];
  function add(collection, row, existing, next, prefix = "", guard = {}) {
    const before = {}, after = {};
    for (const [key, value] of Object.entries(next)) {
      before[prefix + key] = existing[key] ?? null;
      after[prefix + key] = value;
    }
    plan.push({ collection, id: row.id, guard, before, after });
  }
  for (const file of fs.readdirSync(directory).filter(f => f.endsWith(".webp") && !f.endsWith("-thumb.webp"))) {
    const id = path.basename(file, ".webp"), item = sources.get(id);
    assert.ok(item && !item.isNpcCard && (item.monsterCardOf || item.monsterCardSkill || item.equipSlot === "special"), "Unknown monster card " + id);
    assert.ok(fs.statSync(path.join(directory, id + "-thumb.webp")).size > 0);
    const next = habitatCardImages(id);
    images.set(id, next);
    add("items", item, item, next);
  }
  assert.ok(images.size > 0);
  for (const monster of loadBson(path.join(snapshot, "monsters.bson"))) {
    for (const [slot, equipped] of Object.entries(monster.equipment || {})) {
      const id = equipped?.itemId || equipped?.id;
      if (!images.has(id)) continue;
      const prefix = "equipment." + slot + ".";
      add("monsters", monster, equipped, images.get(id), prefix, { [prefix + (equipped.itemId ? "itemId" : "id")]: id });
    }
  }
  return plan;
}

async function publish(db, plan, apply) {
  const pending = [];
  for (const entry of plan) {
    const col = db.collection(entry.collection), guard = { id: entry.id, ...entry.guard };
    const fields = Object.fromEntries(["id", ...Object.keys(entry.after)].map(k => [k, 1]));
    if (await col.findOne({ ...guard, ...entry.after }, { projection: fields })) continue;
    assert.ok(await col.findOne({ ...guard, ...entry.before }, { projection: fields }), "Art changed: " + entry.id);
    pending.push(entry);
  }
  if (apply) {
    for (const entry of pending) {
      const result = await db.collection(entry.collection).updateOne({ id: entry.id, ...entry.guard, ...entry.before }, { $set: entry.after });
      assert.equal(result.matchedCount, 1, "Art changed during release: " + entry.id);
    }
  }
  return { records: plan.length, pending: pending.length, written: apply ? pending.length : 0 };
}

if (require.main === module) (async () => {
  require("dotenv").config({ quiet: true });
  const snapshot = process.argv[2];
  assert.ok(snapshot && !snapshot.startsWith("-"), "Pass the verified pre-release BSON snapshot directory");
  const plan = planImages(snapshot), client = await MongoClient.connect(process.env.MONGODB_URI);
  try { console.log(await publish(client.db(process.env.MONGODB_DB_NAME), plan, process.argv.includes("--apply"))); }
  finally { await client.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { planImages, publish };
