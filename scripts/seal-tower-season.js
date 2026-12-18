"use strict";
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict"), crypto = require("node:crypto");
const { BSON } = require("mongodb");
const titles = require("./migrate-autumn-titles");
const rules = require("../src/shared/autumnTitleRules");
const weekly = require("../src/shared/partyWeeklyReward");
function changes() {
  const keys = ["companions", "summit"];
  return {
    items: [...titles.titleItems().filter(i => keys.some(k => i.id === `title-autumn-202610-${k}`)).map(i => ({ id: i.id, name: i.name, description: i.description })),
      { id: weekly.TITLE_ID, name: weekly.titleItem.name, description: weekly.titleItem.description }],
    weeklyQuests: [...rules.TITLES.filter(t => keys.includes(t.key)).map(t => ({ id: t.questId, title: t.name,
      description: titles.titleItems().find(i => i.id === t.itemId).description, type: t.type, target: t.target, unlockLevel: 0 })),
      { id: weekly.QUEST_ID, ...weekly.questPatch },
      ...require("../src/shared/partyTowerRewardRules").quests().map(q => ({ id: q.id, enabled: false, disabledReason: "tower_sealed" }))],
  };
}
function readBson(file) {
  const bytes = fs.readFileSync(file), rows = [];
  for (let offset = 0; offset < bytes.length;) {
    const length = bytes.readInt32LE(offset); assert(length >= 5 && offset + length <= bytes.length);
    rows.push(BSON.deserialize(bytes.subarray(offset, offset + length))); offset += length;
  }
  return rows;
}
async function migrate(db, { apply = false, backup } = {}) {
  const patch = changes(), originals = {};
  for (const [name, rows] of Object.entries(patch)) {
    originals[name] = await db.collection(name).find({ id: { $in: rows.map(r => r.id) } }).toArray();
    assert.equal(originals[name].length, rows.length, `${name}: expected existing definitions`);
  }
  if (!apply) return patch;
  assert(backup && path.isAbsolute(backup), "external absolute backup directory required");
  assert(!path.resolve(backup).startsWith(path.resolve(__dirname, "..") + path.sep), "backup must stay outside repository");
  assert.equal(await db.collection("partyTowerRooms").countDocuments({ active: true }), 0, "finish active rooms before sealing");
  assert.equal(await db.collection("towerSessions").countDocuments({}), 0, "finish solo sessions before sealing");
  // Existing weekly floor evidence remains historical. Do not reinterpret current floor counts as wins.
  const period = require("../src/services/weeklyQuest/weeklyQuestService").currentWeekLabel();
  if (weekly.questPatch.enabled !== false) assert.equal(await db.collection("weeklyQuestProgress").countDocuments({ cadence: "weekly", periodKey: period,
    [`progress.${weekly.QUEST_ID}.current`]: { $gt: 0 }, [`progress.${weekly.QUEST_ID}.claimed`]: { $ne: true } }), 0,
  "current-week tower progress needs explicit conversion before applying");
  fs.mkdirSync(backup, { recursive: true });
  const manifest = [];
  for (const [name, rows] of Object.entries(originals)) {
    const file = path.join(backup, name + ".bson");
    // An interrupted migration can be resumed against the original snapshot.
    if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.concat(rows.map(r => BSON.serialize(r))), { flag: "wx", mode: 0o600 });
    const parsed = readBson(file); assert.equal(parsed.length, rows.length);
    for (const r of rows) {
      const old = parsed.find(o => o.id === r.id); assert(old);
      const fields = patch[name].find(p => p.id === r.id);
      for (const key of Object.keys(old)) if (key !== "_id" && key !== "updatedAt") {
        assert.deepEqual(r[key], Object.hasOwn(fields, key) && r[key] === fields[key] ? fields[key] : old[key], "unexpected definition drift");
      }
    }
    manifest.push({ name, count: parsed.length, sha256: crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex") });
  }
  fs.writeFileSync(path.join(backup, "manifest.json"), JSON.stringify(manifest, null, 2), { mode: 0o600 });
  for (const [name, rows] of Object.entries(patch)) for (const fields of rows) {
    const original = originals[name].find(r => r.id === fields.id);
    const filter = { _id: original._id, updatedAt: original.updatedAt ?? { $exists: false } };
    const result = await db.collection(name).updateOne(filter, { $set: { ...fields, updatedAt: new Date().toISOString() } });
    assert.equal(result.matchedCount, 1, "definition CAS conflict");
    const saved = await db.collection(name).findOne({ id: fields.id });
    for (const [key, value] of Object.entries(fields)) assert.deepEqual(saved[key], value);
  }
  return { verifiedItems: patch.items.length, verifiedQuests: patch.weeklyQuests.length, backup,
    playerProgressUntouched: true, rewardsAndReceiptsRetained: true };
}
if (require.main === module) {
  require("dotenv").config({ quiet: true });
  const { MongoClient } = require("mongodb");
  (async () => { const client = await MongoClient.connect(process.env.MONGODB_URI);
    try { console.log(JSON.stringify(await migrate(client.db(process.env.MONGODB_DB_NAME || "equipment_game"), {
      apply: process.argv.includes("--apply"), backup: process.argv.find(a => a.startsWith("--backup="))?.slice(9) }), null, 2)); }
    finally { await client.close(); }
  })().catch(e => { console.error(e); process.exitCode = 1; });
}
module.exports = { changes, migrate, readBson };
