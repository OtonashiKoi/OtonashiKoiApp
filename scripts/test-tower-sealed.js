"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const express = require("express"), { MongoClient } = require("mongodb"), { MongoMemoryServer } = require("mongodb-memory-server");
async function main() {
  const feature = require("../src/shared/towerFeature"), access = require("../src/shared/towerAccess");
  assert(feature.TOWER_SEALED); assert.equal(access.isTowerTester(access.TOWER_OWNER_TESTER_ID), false);
  process.env.TOWER_TESTER_IDS = "test-owner"; assert.equal(access.isTowerTester("test-owner"), false);
  const app = express(); app.use("/api/tower", feature.rejectSealedTower);
  app.use((req, res) => res.status(200).end());
  const http = app.listen(0, "127.0.0.1"); await new Promise(r => http.once("listening", r));
  try {
    for (const endpoint of ["state", "start", "fight", "leaderboard", "party/state", "party/create", "party/join", "party/start", "party/use-item"]) {
      const r = await fetch(`http://127.0.0.1:${http.address().port}/api/tower/${endpoint}`, { method: endpoint.endsWith("state") || endpoint === "leaderboard" ? "GET" : "POST" });
      assert.equal(r.status, 403); assert.equal((await r.json()).code, "FEATURE_DISABLED");
    }
  } finally { await new Promise(r => http.close(r)); }
  const server = await MongoMemoryServer.create(), client = await MongoClient.connect(server.getUri());
  const db = client.db("seal_tower_isolated"), migration = require("./seal-tower-season");
  const titles = require("./migrate-autumn-titles"), rules = require("../src/shared/autumnTitleRules");
  const weekly = require("../src/shared/partyWeeklyReward"), rewards = require("../src/shared/partyTowerRewardRules");
  const backup = fs.mkdtempSync(path.join(os.tmpdir(), "tower-sealed-test-"));
  try {
    const items = [...titles.titleItems(), weekly.titleItem].map(i => ({ ...i }));
    items.find(i => i.id.endsWith("companions")).name = "共登秋塔";
    await db.collection("items").insertMany(items);
    const quests = [...rules.TITLES.map(t => titles.questPatch(t)), { id: weekly.QUEST_ID, cadence: "weekly", enabled: true, ...weekly.questPatch }, ...rewards.quests()];
    for (const q of quests) {
      if (q.id === weekly.QUEST_ID) Object.assign(q, { title: "組隊探索", type: "party_floor_clear", target: 20, unlockLevel: 30 });
      if (q.autumnTitleKey === "companions") Object.assign(q, { title: "共登秋塔", type: "party_floor_clear", target: 100 });
      if (q.autumnTitleKey === "summit") Object.assign(q, { title: "高塔摘楓", type: "autumn_challenge_clear", target: 1 });
      if (/party_tower/.test(q.type)) q.enabled = true;
    }
    await db.collection("weeklyQuests").insertMany(quests);
    const progress = { playerId: "p", seasonKey: rules.SEASON_KEY, autumnTitleProgress: { seasonKey: rules.SEASON_KEY, slots: { 1: { claimed: { summit: { receipt: "old" } }, wins: 10 } } } };
    await db.collection("progress").insertOne(progress);
    const before = await db.collection("progress").findOne({ playerId: "p" });
    await migration.migrate(db, { apply: true, backup });
    await migration.migrate(db, { apply: true, backup }); // Interrupted/repeated deployments retain original backup.
    assert.deepEqual(await db.collection("progress").findOne({ playerId: "p" }), before);
    const service = new (require("../src/services/weeklyQuest/autumnTitleService").AutumnTitleService)({
      progressRepository: { findByPlayerId: async () => before }, isOpen: () => true });
    const summit = await db.collection("weeklyQuests").findOne({ autumnTitleKey: "summit" });
    assert.equal(service.view(summit, before).claimed, true);
    await assert.rejects(() => service.claim("p", summit), /已領取/);
    const active = await db.collection("weeklyQuests").find({ enabled: true }).toArray();
    assert.equal((await db.collection("weeklyQuests").findOne({id:weekly.QUEST_ID})).enabled, false);
    assert.equal((await db.collection("items").findOne({id:weekly.TITLE_ID})).name, "同心登塔");
    assert(!active.some(q => /塔/.test(q.title + q.description) || /tower|party_floor|autumn_challenge/.test(q.type)));
    const old = migration.readBson(path.join(backup, "items.bson")); assert.equal(old.find(i => i.id.endsWith("companions")).name, "共登秋塔");
    console.log("PASS tower API/owner/env tester sealed; 3 titles + 5 quests migrated/read back; original BSON retained on retry; old claims/progress preserved; no active tower requirement");
  } finally { await client.close(); await server.stop(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
