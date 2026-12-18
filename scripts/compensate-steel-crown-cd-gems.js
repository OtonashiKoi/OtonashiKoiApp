"use strict";

// One chest for each player whose Steel Crown participation reward was a C/D gem.
// Usage: node scripts/compensate-steel-crown-cd-gems.js --output=/outside/repo [--apply]
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { MongoClient } = require("mongodb");
const { serialize, deserialize } = require("bson");
const { ENHANCE_GEMS } = require("../src/shared/enhanceConfig");
const { createServiceContext } = require("../src/services/createServiceContext");

const output = process.argv.find(arg => arg.startsWith("--output="))?.slice(9);
const apply = process.argv.includes("--apply");
assert.ok(output, "--output is required");
const dir = path.resolve(output);
assert.ok(!dir.startsWith(path.resolve(__dirname, "..") + path.sep), "backup must be outside repository");
const compensationId = "steel-crown-cd-participation-compensation-20261010-v1";
const sourceRef = "鎧冕王・赫鋼";
const chestId = "chest-steel-crown";
const wrongGemIds = [ENHANCE_GEMS.C, ENHANCE_GEMS.D];
const relevant = entry => wrongGemIds.includes(entry.itemId) && entry.source === "monster_participation_gem" && entry.sourceRef === sourceRef;
const chestCount = doc => (doc.inventory || []).filter(entry => entry.itemId === chestId).reduce((sum, entry) => sum + (entry.stackCount || 1), 0);
const saveBson = (file, doc) => {
  const bytes = serialize(doc);
  fs.writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
  assert.deepEqual(deserialize(fs.readFileSync(file)), doc);
};

(async () => {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const db = client.db(process.env.MONGODB_DB_NAME || "equipment_game");
    const receipts = db.collection("normalLiveRewardReceipts");
    const progress = db.collection("progress");
    const affected = await receipts.find({ entries: { $elemMatch: {
      itemId: { $in: wrongGemIds }, source: "monster_participation_gem", sourceRef
    } } }).toArray();
    const byPlayer = new Map();
    for (const receipt of affected) {
      const entries = (receipt.entries || []).filter(relevant);
      if (!entries.length) continue;
      const row = byPlayer.get(receipt.playerId) || { playerId: receipt.playerId, seasonKey: receipt.seasonKey, wrongGems: 0, receiptIds: [] };
      assert.equal(row.seasonKey, receipt.seasonKey, "player receipts span seasons");
      row.wrongGems += entries.length;
      row.receiptIds.push(receipt.id);
      byPlayer.set(receipt.playerId, row);
    }
    const players = [...byPlayer.values()].sort((a, b) => a.playerId.localeCompare(b.playerId));
    const chest = await db.collection("items").findOne({ id: chestId });
    assert.equal(chest?.effect?.monsterId, "metal-steel-crown", "wrong chest definition");
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const plan = { at: new Date().toISOString(), applied: apply, compensationId,
      recipientCount: players.length, wrongGemCount: players.reduce((n, p) => n + p.wrongGems, 0),
      recipients: players.map(p => ({ playerId: p.playerId, seasonKey: p.seasonKey, wrongGems: p.wrongGems, receiptIds: p.receiptIds })) };
    for (const p of players) {
      const doc = await progress.findOne({ playerId: p.playerId, seasonKey: p.seasonKey });
      assert.ok(doc, "recipient progress missing");
      const previous = await receipts.findOne({ playerId: p.playerId, seasonKey: p.seasonKey, id: compensationId });
      const tag = crypto.createHash("sha256").update(p.playerId).digest("hex").slice(0, 16);
      const backupFile = path.join(dir, `${tag}-progress-before.bson`);
      if (!fs.existsSync(backupFile)) saveBson(backupFile, doc);
      p.beforeChestCount = chestCount(doc);
      p.previous = previous;
      assert.ok(!previous || previous.entries?.length === 1 && previous.entries[0].itemId === chestId, "unexpected existing compensation receipt");
    }
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(plan, null, 2), { mode: 0o600 });
    if (apply) {
      const repo = createServiceContext().progressRepository;
      for (const p of players) {
        const entry = { ...chest, itemId: chest.id, itemName: chest.name, itemEffect: chest.effect,
          uuid: crypto.randomUUID(), source: "steel_crown_cd_gem_compensation", sourceRef,
          stackCount: 1, enhanceLevel: 0, purchasedAt: new Date().toISOString() };
        const result = await repo.grantInventoryRewardsBatch([{
          playerId: p.playerId, seasonKey: p.seasonKey, id: compensationId, entries: [entry]
        }]);
        const granted = result[p.playerId]?.[compensationId];
        assert.equal(granted?.length, 1, "compensation receipt missing");
        assert.equal(granted[0].itemId, chestId);
        if (!p.previous) assert.equal(granted[0].itemEffect?.type, "open_world_boss_chest", "granted chest cannot open");
        const after = await progress.findOne({ playerId: p.playerId, seasonKey: p.seasonKey });
        const expected = p.beforeChestCount + (p.previous ? 0 : 1);
        assert.equal(chestCount(after), expected, "chest count did not increase exactly once");
        assert.ok((after.inventory || []).some(item => item.uuid === granted[0].uuid), "granted chest absent from inventory");
        assert.ok((after.normalLiveDropReceipts || []).some(r => r.id === compensationId), "idempotency receipt missing from progress");
        const savedReceipt = await receipts.findOne({ playerId: p.playerId, seasonKey: p.seasonKey, id: compensationId });
        assert.equal(savedReceipt?.entries?.[0]?.uuid, granted[0].uuid, "durable receipt mismatch");
      }
    }
    console.log(JSON.stringify({ ...plan, recipients: undefined, alreadyGranted: players.filter(p => p.previous).length }));
  } finally { await client.close(); }
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
