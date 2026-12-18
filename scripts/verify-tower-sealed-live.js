"use strict";
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict"), fs = require("node:fs"), crypto = require("node:crypto"), jwt = require("jsonwebtoken");
const { MongoClient } = require("mongodb");
const OUT = "/Users/riuchen/Documents/game-backups/tower-weekly-disabled-20261019";
async function main() {
  const client = await MongoClient.connect(process.env.MONGODB_URI), report = { at: new Date().toISOString(), endpoints: [], assets: [] };
  try {
    const db = client.db(process.env.MONGODB_DB_NAME || "equipment_game");
    const owner = require("../src/shared/towerAccess").TOWER_OWNER_TESTER_ID;
    const ordinary = await db.collection("progress").findOne({ seasonKey: "s20261001", playerId: { $ne: owner }, level: { $gte: 1 } });
    assert(ordinary);
    const headers = id => ({ Authorization: `Bearer ${jwt.sign({ discordId: id }, process.env.JWT_SECRET, { expiresIn: "5m" })}` });
    const disabled = await db.collection("weeklyQuests").findOne({ id: require("../src/shared/partyWeeklyReward").QUEST_ID });
    assert.equal(disabled.enabled, false);
    assert.equal((await db.collection("items").findOne({ id: require("../src/shared/partyWeeklyReward").TITLE_ID })).name, "同心登塔");
    for (const origin of ["http://127.0.0.1:5566", "https://otonashikoi.org"]) {
      assert.equal((await fetch(origin + "/health")).status, 200);
      for (const id of [owner, ordinary.playerId]) for (const [method, endpoint] of [["GET", "state"], ["GET", "party/state"], ["GET", "leaderboard"], ["POST", "party/create"], ["POST", "party/start"]]) {
        const r = await fetch(`${origin}/api/tower/${endpoint}`, { method, headers: headers(id) });
        assert.equal(r.status, 403); assert.equal((await r.json()).code, "FEATURE_DISABLED");
        report.endpoints.push({ origin, account: id === owner ? "owner" : "ordinary", method, endpoint, status: r.status });
      }
      const disabledClaim = await fetch(`${origin}/api/quests/${disabled.id}/claim`, {method:"POST", headers:headers(owner)});
      assert.equal(disabledClaim.status,400);
      assert.match((await disabledClaim.json()).message,/任務不存在|未啟用/);
      report.endpoints.push({origin,disabledWeeklyClaim:400});
      for (const cadence of ["season", "weekly"]) {
        const r = await fetch(`${origin}/api/quests?cadence=${cadence}`, { headers: headers(owner) });
        assert.equal(r.status, 200); const rows = (await r.json()).data; assert(Array.isArray(rows));
        assert(!rows.some(row => /塔/.test(row.quest.title + row.quest.description) || /party_floor|party_tower|autumn_challenge/.test(row.quest.type)));
        if (cadence === "season") {
          for (const t of require("../src/shared/autumnTitleRules").TITLES) {
            const row = rows.find(row => row.quest.id === t.questId); assert(row, t.name);
            assert.equal(row.quest.title, t.name); assert.equal(row.target, t.target);
            assert(row.quest.rewards.items.some(i => i.itemName === t.name));
          }
        } else {
          const row = rows.find(row => row.quest.id === require("../src/shared/partyWeeklyReward").QUEST_ID);
          assert.equal(row, undefined, "disabled weekly tower quest must be absent");
        }
        report.endpoints.push({ origin, cadence, quests: rows.length, noTowerRequirements: true });
      }
    }
    const index = fs.readFileSync("src/web/public/.app-current/index.html", "utf8");
    const publicIndex = await (await fetch("https://otonashikoi.org/app/")).text();
    for (const asset of [...index.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))"/g)].map(m => m[1]).filter(p => p.includes("assets/"))) {
      assert(publicIndex.includes(asset));
      const local = fs.readFileSync("src/web/public/.app-current/" + asset.replace(/^\.?\//, ""));
      const remote = await fetch(new URL(asset, "https://otonashikoi.org/app/")); assert.equal(remote.status, 200);
      const hash = b => crypto.createHash("sha256").update(b).digest("hex");
      assert.equal(hash(local), hash(Buffer.from(await remote.arrayBuffer()))); report.assets.push({ asset, sha256: hash(local) });
    }
    fs.writeFileSync(OUT + "/live-readback.json", JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await client.close(); }
}
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
module.exports = { main };
