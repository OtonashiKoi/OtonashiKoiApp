"use strict";

// Fix malformed 2026-10-10 compensation chests. Restore one usable chest when the
// malformed chest was consumed. Safe to rerun; replacement uses a durable receipt.
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { MongoClient } = require("mongodb");
const { serialize, deserialize } = require("bson");
const { createServiceContext } = require("../src/services/createServiceContext");

const output = process.argv.find(arg => arg.startsWith("--output="))?.slice(9);
const apply = process.argv.includes("--apply");
assert.ok(output, "--output is required");
const dir = path.resolve(output);
assert.ok(!dir.startsWith(path.resolve(__dirname, "..") + path.sep), "backup must be outside repository");
const originalId = "steel-crown-cd-participation-compensation-20261010-v1";
const repairId = "steel-crown-cd-compensation-chest-repair-20261010-v1";
const chestId = "chest-steel-crown";
const saveBson = (file, doc) => {
  if (fs.existsSync(file)) return;
  fs.writeFileSync(file, serialize(doc), { flag: "wx", mode: 0o600 });
  assert.deepEqual(deserialize(fs.readFileSync(file)), doc);
};

(async () => {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const db = client.db(process.env.MONGODB_DB_NAME || "equipment_game");
    const progress = db.collection("progress");
    const receipts = db.collection("normalLiveRewardReceipts");
    const chest = await db.collection("items").findOne({ id: chestId });
    assert.equal(chest?.effect?.type, "open_world_boss_chest");
    assert.equal(chest?.effect?.monsterId, "metal-steel-crown");
    const original = await receipts.find({ id: originalId }).toArray();
    assert.equal(original.length, 5, "unexpected compensation population");
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const plan = [];
    for (const receipt of original) {
      assert.equal(receipt.entries?.length, 1);
      assert.equal(receipt.entries[0].itemId, chestId);
      assert.equal(receipt.entries[0].itemEffect, undefined, "original chest was already valid");
      const doc = await progress.findOne({ playerId: receipt.playerId, seasonKey: receipt.seasonKey });
      assert.ok(doc);
      const tag = crypto.createHash("sha256").update(receipt.playerId).digest("hex").slice(0, 16);
      saveBson(path.join(dir, `${tag}-progress-before.bson`), doc);
      const inBag = (doc.inventory || []).find(e => e.uuid === receipt.entries[0].uuid);
      const existingRepair = await receipts.findOne({ playerId: receipt.playerId, seasonKey: receipt.seasonKey, id: repairId });
      assert.ok(!existingRepair || existingRepair.entries?.length === 1 && existingRepair.entries[0].itemEffect?.type === "open_world_boss_chest");
      plan.push({ playerId: receipt.playerId, seasonKey: receipt.seasonKey, originalUuid: receipt.entries[0].uuid,
        state: inBag ? "in_inventory" : "consumed", alreadyRestored: !!existingRepair });
    }
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify({ at: new Date().toISOString(), apply, plan }, null, 2), { mode: 0o600 });
    const result = { affected: plan.length, fixedInPlace: 0, restoredChests: 0, alreadyRestored: 0 };
    if (apply) {
      const repo = createServiceContext().progressRepository;
      for (const p of plan) {
        for (let attempt = 0; attempt < 10; attempt++) {
          const doc = await progress.findOne({ playerId: p.playerId, seasonKey: p.seasonKey });
          assert.ok(doc);
          const inBag = (doc.inventory || []).find(e => e.uuid === p.originalUuid);
          if (inBag) {
            if (inBag.itemEffect?.type === "open_world_boss_chest") { result.fixedInPlace++; break; }
            assert.ok(!inBag.itemEffect || inBag.itemEffect.type === "none", "unexpected chest effect");
            const now = new Date(Math.max(Date.now(), Date.parse(doc.updatedAt || 0) + 1)).toISOString();
            const saved = await progress.updateOne({ _id: doc._id, updatedAt: doc.updatedAt,
              "inventory.uuid": p.originalUuid }, { $set: { "inventory.$.itemEffect": chest.effect, updatedAt: now } });
            if (!saved.matchedCount) continue;
            const verified = await progress.findOne({ _id: doc._id, "inventory.uuid": p.originalUuid }, { projection: { inventory: 1 } });
            assert.equal(verified.inventory.find(e => e.uuid === p.originalUuid)?.itemEffect?.type, "open_world_boss_chest");
            result.fixedInPlace++;
            break;
          }
          const entry = { ...chest, uuid: crypto.randomUUID(), itemId: chest.id, itemName: chest.name,
            itemEffect: chest.effect, stackCount: 1, enhanceLevel: 0,
            source: "steel_crown_compensation_chest_repair", sourceRef: "鎧冕王・赫鋼",
            purchasedAt: new Date().toISOString() };
          const receipt = (await repo.grantInventoryRewardsBatch([{
            playerId: p.playerId, seasonKey: p.seasonKey, id: repairId, entries: [entry]
          }]))[p.playerId]?.[repairId];
          assert.equal(receipt?.length, 1);
          assert.equal(receipt[0].itemEffect?.type, "open_world_boss_chest");
          const after = await progress.findOne({ playerId: p.playerId, seasonKey: p.seasonKey });
          assert.ok((after.inventory || []).some(e => e.uuid === receipt[0].uuid && e.itemEffect?.type === "open_world_boss_chest"));
          if (p.alreadyRestored) result.alreadyRestored++;
          else result.restoredChests++;
          break;
        }
      }
    }
    console.log(JSON.stringify({ apply, ...result }));
  } finally { await client.close(); }
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
