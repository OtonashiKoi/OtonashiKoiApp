"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { once } = require("node:events");
const { BSON, MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { quests, SEASON_KEY, titleItem, christmasTitle } = require("../src/shared/firstSnowQuests");
const { prepare } = require("./prepare-first-snow-season");

async function main() {
  const file = process.argv.find(a => a.startsWith("--items-snapshot="))?.slice(17);
  assert(file, "提供 --items-snapshot=/path/items.bson 或 items.bson.gz");
  const bytes = file.endsWith(".gz") ? require("node:zlib").gunzipSync(fs.readFileSync(file)) : fs.readFileSync(file);
  const items = [];
  for (let offset = 0; offset < bytes.length;) {
    const size = bytes.readInt32LE(offset);
    assert(size >= 5 && size <= bytes.length - offset);
    items.push(BSON.deserialize(bytes.subarray(offset, offset + size)));
    offset += size;
  }
  const mongo = await MongoMemoryServer.create();
  const client = await MongoClient.connect(mongo.getUri());
  const db = client.db("first_snow_isolated");
  require("../src/adapters/mongo/createMongoClient").getMongoDb = async () => db;
  let server;
  try {
    await db.collection("items").insertMany(items.filter(i => i.id !== titleItem.id));
    const oldKey = "s20261001";
    const oldQuest = { id: "autumn-202610-daily-battle_count", groupKey: "autumn_202610_v1", type: "battle_count", cadence: "daily", target: 30, enabled: true };
    const jobQuest = { id: "job-test", groupKey: "job", cadence: "job", type: "battle_count", target: 1, enabled: true };
    await db.collection("weeklyQuests").insertMany([oldQuest, jobQuest]);
    await db.collection("serverEventConfig").insertOne({ _id: "default", passSeasonKey: oldKey });
    await db.collection("gameSeasonState").insertOne({ _id: "default", activeKey: oldKey });
    await db.collection("passState").insertOne({ _id: "returning", seasonKey: oldKey, points: 765, unlocked: true, claimedFree: [1] });
    await db.collection("weeklyQuestProgress").insertOne({ _id: "old", discordId: "returning", cadence: "daily", periodKey: "old-day", data: { [oldQuest.id]: { current: 25, claimed: false } } });
    const originalSlot = quests.find(q => q.type === "christmas_boss_clear");
    const dailyComplete = quests.find(q => q.type === "daily_score" && q.target === 100);
    const weeklyComplete = quests.find(q => q.type === "weekly_complete_count");
    await db.collection("weeklyQuests").insertOne({ ...dailyComplete, type: "daily_complete_count", target: 3, sortOrder: 40, enabled: false,
      description: "完成上述全部每日任務，領取 C 階強化寶石 1 顆。",
      rewardItems: [{ itemId: require("../src/shared/enhanceConfig").ENHANCE_GEMS.C, qty: 1 }] });
    await db.collection("weeklyQuests").insertOne({ ...originalSlot, type: "battle_win", title: "長夜守望",
      target: 1500, rewardGold: 10000, description: "擊敗 1,500 隻怪物。", rewardItems: [{ itemId: require("../src/shared/enhanceConfig").ENHANCE_GEMS.A, qty: 3 }], enabled: false });
    const snapshot = async () => Promise.all(["passState", "weeklyQuestProgress", "serverEventConfig", "gameSeasonState", "maintenanceState"].map(c => db.collection(c).find().toArray()));
    const old = await snapshot();
    await prepare(db, "stage");
    const stagedRows = await db.collection("weeklyQuests").find().toArray();
    assert.equal((await prepare(db, "stage")).enabled, 0);
    assert.deepEqual(await db.collection("weeklyQuests").find().toArray(), stagedRows);
    assert.deepEqual(await snapshot(), old);
    assert.equal(await db.collection("items").countDocuments({ id: titleItem.id }), 0);
    await assert.rejects(() => prepare(db, "activate"), /必須已切換/);
    assert.deepEqual(await snapshot(), old);

    const seasonState = require("../src/services/access/seasonStateStore");
    const maintenance = require("../src/services/access/maintenanceStore");
    const player = "isolated-player";
    const repos = require("../src/adapters/mongo/createMongoRepositories").createMongoRepositories();
    const { WeeklyQuestService } = require("../src/services/weeklyQuest/weeklyQuestService");
    const questService = new WeeklyQuestService(repos.weeklyQuestRepository, {
      getProfile: async id => ({ progress: await repos.progressRepository.findByPlayerId(id) }),
    }, { craftingRepository: repos.craftingRepository, itemRepository: repos.itemRepository, progressRepository: repos.progressRepository });
    assert.equal((await questService.getPlayerProgress(player, "daily")).length, 1);
    await assert.rejects(() => prepare(db, "connect"), /須關閉入口/);
    await maintenance.setState({ enabled: true, whitelist: [player] });
    const connected = await prepare(db, "connect");
    assert.equal(connected.activeKey, oldKey);
    assert.equal(connected.passKey, oldKey);
    assert.equal(connected.rewardKey, SEASON_KEY);
    assert.equal(connected.enabled, 25);
    assert.equal(connected.previousEnabled, 0);
    assert.deepEqual(await prepare(db, "connect"), connected);
    const { PassService, buildLevels } = require("../src/services/pass/passService");
    const pass = new PassService(repos);
    const page = await pass.getState("returning");
    assert.equal(page.seasonKey, SEASON_KEY);
    assert.equal(page.points, 0);
    assert.equal(page.rewardsOpen, false);
    assert.deepEqual(page.levels.map(l => l.free.items.map(it => it.itemId)),
      buildLevels(SEASON_KEY).map(l => l.free.items.map(it => it.itemId)));
    await assert.rejects(() => pass.claim("returning", "QA", 1, "free", oldKey), /休季/);
    assert.equal((await questService.getPlayerProgress(player, "daily")).length, 10);
    await questService.recordProgressBatch(player, { damage_total: 5000 });
    await assert.rejects(() => questService.claimReward(player, dailyComplete.id), /換季尚未完成/);
    assert.deepEqual((await snapshot()).slice(0, 2), old.slice(0, 2));
    // Exercise the legacy post-reset repair path with a partially installed reward set.
    await db.collection("weeklyQuests").updateMany({ groupKey: quests[0].groupKey }, { $set: { enabled: false } });
    await maintenance.setState({ enabled: false });
    await seasonState.activate(SEASON_KEY, { runId: "isolated-run" });
    await assert.rejects(() => prepare(db, "activate"), /必須已切換/);
    await db.collection("serverEventConfig").updateOne({ _id: "default" }, { $set: { passSeasonKey: SEASON_KEY } });
    await assert.rejects(() => prepare(db, "activate"), /入口關閉/);
    await maintenance.setState({ enabled: true, whitelist: [player] });
    await assert.rejects(() => prepare(db, "activate"), /換季工作/);
    await db.collection("seasonResetRuns").insertOne({ _id: "isolated-run", seasonKey: SEASON_KEY, status: "completed", validation: { ok: true } });
    // Model interruption after old definitions were retired and only one new definition changed.
    await db.collection("weeklyQuests").updateOne({ id: oldQuest.id }, { $set: { enabled: false } });
    await db.collection("weeklyQuests").updateOne({ id: quests[0].id }, { $set: { enabled: true } });
    assert.equal((await prepare(db, "activate")).enabled, 25);
    assert.equal((await prepare(db, "activate")).previousEnabled, 0);
    assert.equal((await prepare(db, "stage")).enabled, 25);
    assert.deepEqual(await db.collection("weeklyQuests").findOne({ id: jobQuest.id }), jobQuest);
    assert.deepEqual((await snapshot()).slice(0, 2), old.slice(0, 2));

    await db.collection("progress").insertOne({ playerId: player, seasonKey: SEASON_KEY, level: 1, inventory: [], equipment: {}, updatedAt: new Date().toISOString() });
    await db.collection("wallets").insertOne({ playerId: player, seasonKey: SEASON_KEY, gold: 0, diamond: 0 });
    const currency = require("../src/adapters/mongo/standaloneCurrencySettlement").createStandaloneCurrencySettlement({ getDb: async () => db });
    const context = { questService, itemRepository: repos.itemRepository, progressRepository: repos.progressRepository,
      rewardService: { grantCurrency: request => currency.grantCurrencyAtomic({ ...request, playerId: request.discordId }) } };
    const app = require("express")();
    app.use(require("../src/api/routes/adminWeeklyQuestRoutes").createAdminWeeklyQuestRoutes(context));
    app.use(require("../src/api/routes/playerAppRoutes").createPlayerAppRoutes({ ...repos, ...context }));
    app.use((error, req, res, next) => res.status(500).json({ message: error.message }));
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    process.env.JWT_SECRET = require("crypto").randomBytes(32).toString("hex");
    const token = require("jsonwebtoken").sign({ discordId: player, displayName: "QA" }, process.env.JWT_SECRET);
    const api = (path, method = "GET") => fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { Authorization: "Bearer " + token } });
    const claim = id => api("quests/" + id + "/claim", "POST");
    for (const [cadence, expected] of [["daily", 10], ["weekly", 6], ["season", 9]]) {
      const result = await (await api("quests?cadence=" + cadence)).json();
      assert.equal(result.data.length, expected);
    }
    assert.equal((await claim(oldQuest.id)).status, 400);
    assert.equal((await claim(dailyComplete.id)).status, 400);
    const scoreRow = async () => (await questService.getPlayerProgress(player, "daily")).find(r => r.quest.id === dailyComplete.id);
    const scoreMilestone = points => quests.find(q => q.type === "daily_score" && q.target === points);
    await questService.recordProgressBatch(player, { battle_count: 30 });
    assert.equal((await scoreRow()).current, 30);
    assert.equal((await claim(scoreMilestone(50).id)).status, 400);
    const firstClaims = await Promise.all([claim(scoreMilestone(30).id), claim(scoreMilestone(30).id)]);
    assert.deepEqual(firstClaims.map(r => r.status).sort(), [200, 400]);
    await questService.recordProgressBatch(player, { damage_total: 3000 });
    assert.equal((await scoreRow()).current, 50);
    assert.equal((await claim(scoreMilestone(80).id)).status, 400);
    await questService.recordProgressBatch(player, { battle_win: 20 });
    assert.equal((await scoreRow()).current, 80);
    assert.equal((await claim(dailyComplete.id)).status, 400);
    await questService.recordProgressBatch(player, { equip_count: 1 });
    assert.equal((await scoreRow()).current, 100);
    assert.equal((await questService.getPlayerProgress(player, "daily")).filter(r => r.quest.dailyPoints && !r.done).length, 2);
    await require("../src/services/battle/battleQuestProgress").recordQuestBattleProgress(context, player, "win", 3000);
    await questService.recordProgressBatch(player, { battle_count: 469, battle_win: 3000, damage_total: 497000, equip_count: 20 });
    assert.equal((await claim(weeklyComplete.id)).status, 400);
    async function verifyTicketClaim(quest, ticketId) {
      const attempts = await Promise.all([claim(quest.id), claim(quest.id)]);
      assert.deepEqual(attempts.map(r => r.status).sort(), [200, 400]);
      const p = await repos.progressRepository.findByPlayerId(player);
      assert.equal(require("../src/shared/summonTickets").ticketBalances(p.inventory)[ticketId], 1);
    }
    await verifyTicketClaim(dailyComplete, "summon-ticket-diamond-companions-five");
    await questService.recordProgressBatch(player, { enhance_count: 25 });
    await verifyTicketClaim(weeklyComplete, "summon-ticket-diamond-companions-ten");
    const christmasQuest = quests.find(q => q.type === "christmas_boss_clear");
    const { grantKillShards } = require("../src/services/battle/bossCompanionDrops");
    const { RIBBON, MIDNIGHT } = require("../src/shared/christmasBosses");
    const kill = (seq, zone) => grantKillShards({
      sc: { ...context, progressRepository: { grantInventoryRewardsBatch: async grants =>
        Object.fromEntries(grants.map(g => [g.playerId, { [g.id]: [] }])) } },
      state: { damageMap: { [player]: { assist: 10 }, spectator: { damage: 0 } }, seasonKey: SEASON_KEY },
      monster: { id: zone === RIBBON ? "christmas-ribbon-maiden" : "christmas-midnight-maiden", isBoss: true, seq },
      zoneKey: zone, progressCache: { [player]: { seasonKey: SEASON_KEY } }, perPidRewards: {}, rewardLines: [],
    });
    for (let seq = 1; seq <= 9; seq++) await kill(seq, RIBBON);
    await Promise.all([kill(9, RIBBON), kill(9, RIBBON)]);
    assert.equal((await claim(christmasQuest.id)).status, 400);
    await kill(10, MIDNIGHT);
    assert.equal((await claim(christmasQuest.id)).status, 400);
    for (let seq = 11; seq <= 19; seq++) await kill(seq, MIDNIGHT);
    await kill(19, MIDNIGHT);
    const battleQuest = quests.find(q => q.id.endsWith("-battles"));
    await questService.recordProgressBatch(player, { battle_count: 500 });
    assert.equal((await claim(battleQuest.id)).status, 400);
    await questService.recordProgressBatch(player, { battle_count: 1 });
    const potionQuest = quests.find(q => q.type === "winter_potion_craft");
    const craft = (id, outputs, seasonKey=SEASON_KEY) => db.collection("craftingTransactions").insertOne({ playerId: player, id, seasonKey, outputs });
    await craft("other-season", [{ itemId: "3eb1d302-3d04-40a5-8335-1f9ed844dc27", quantity: 20 }], oldKey);
    await craft("revive", [
      { itemId: "12bfb110-6489-4784-8537-f3f496759f8f", quantity: 4 }, { itemId: "c4794326-ced1-4efe-983d-17c14ee2f2f8", quantity: 7 },
      { itemId: "3eb1d302-3d04-40a5-8335-1f9ed844dc27", quantity: 9 },
    ]);
    assert.equal((await claim(potionQuest.id)).status, 400);
    const potions = (await (await api("quests?cadence=season")).json()).data.find(row => row.quest.id === potionQuest.id);
    assert.deepEqual(potions.subProgress.map(s => s.current), [10, 9]);
    await craft("last", [{ itemId: "3eb1d302-3d04-40a5-8335-1f9ed844dc27", quantity: 1 }]);
    assert.equal(await db.collection("weeklyQuestProgress").countDocuments({ discordId: "spectator" }), 0);
    const finalQuest = potionQuest;
    const originalSave = repos.weeklyQuestRepository.savePlayerProgress;
    let fail = true;
    repos.weeklyQuestRepository.savePlayerProgress = async (...args) => {
      if (fail) { fail = false; throw new Error("simulated quest marker failure"); }
      return originalSave(...args);
    };
    assert.equal((await claim(finalQuest.id)).status, 500);
    const retries = await Promise.all(Array.from({ length: 8 }, () => claim(finalQuest.id)));
    assert.equal(retries.filter(r => r.ok).length, 1);
    repos.weeklyQuestRepository.savePlayerProgress = originalSave;
    const claimed = new Set([scoreMilestone(30).id, dailyComplete.id, weeklyComplete.id, finalQuest.id]);
    const others = await Promise.all(quests.filter(q => !q.dailyPoints && !claimed.has(q.id)).map(q => claim(q.id)));
    assert.deepEqual(others.map(r => r.status), others.map(() => 200));
    const wallet = await db.collection("wallets").findOne({ playerId: player });
    assert.equal(wallet.gold, 61000);
    assert.equal(wallet.diamond, 0);
    const progress = await repos.progressRepository.findByPlayerId(player);
    assert.equal(progress.inventory.filter(i => i.itemId === titleItem.id).length, 1);
    assert(progress.questOnceItemReceipts.includes(titleItem.id));
    const { filterKeptInventory } = require("../src/services/admin/seasonResetPolicy");
    const persistent = await require("../src/services/admin/seasonResetService").loadPersistentItemIds(db);
    const vouchers = require("../src/shared/summonTickets").SUMMON_TICKETS.filter(t => t.currency === "diamond");
    assert(vouchers.every(t => persistent.has(t.id)));
    assert.deepEqual([...new Set(filterKeptInventory(progress.inventory, persistent).map(i => i.itemId))].sort(),
      [christmasTitle.id, titleItem.id, ...vouchers.map(t => t.id)].sort());
    const frames = require("../src/services/chat/christmasChatFrame").createChristmasChatFrames({ chatFrameRepository: repos.chatFrameRepository });
    const echoed = { id: "stamp-test", author: { bot: true }, webhookId: "game" };
    let started, finish;
    const sending = new Promise(resolve => { started = resolve; });
    const acknowledged = new Promise(resolve => { finish = resolve; });
    const send = frames.send(player, async () => { started(); await acknowledged; return echoed; });
    await sending;
    const early = frames.forMessages([echoed]);
    finish();
    await send;
    assert.equal((await early).get(echoed.id).chatFrame, "christmas-letter");
    const messages = [echoed, { id:"native", author:{id:player} }, { id:"ordinary", author:{id:"other"} }];
    const history = await frames.forMessages(messages);
    assert.deepEqual([...history.keys()].sort(), ["native","stamp-test"]);
    assert.equal(history.get(echoed.id).authorId, player);
    assert.deepEqual(await repos.chatFrameRepository.findTitleHolders([player], christmasTitle.id), [player]);
    const titleEntry = progress.inventory.find(item => item.itemId === christmasTitle.id);
    await db.collection("progress").updateOne({ playerId: "switch" }, { $set: {
      inventory: [], equipment: {}, characterSlots: { "2": { equipment: { title_eq: titleEntry } } },
    } }, { upsert: true });
    assert.deepEqual(await repos.chatFrameRepository.findTitleHolders(["switch"], christmasTitle.id), ["switch"]);
    await db.collection("players").insertMany([
      { discordId: player, externalIds: { youtube: "UC-bells" } },
      { discordId: "switch", externalIds: { twitch: "12345" } },
    ]);
    for (const [platform, uid, expected] of [
      ["youtube", "yt-UC-bells", "christmas-letter"], ["twitch", "tw-12345", "christmas-letter"],
      ["youtube", "unknown", null], ["invalid", "12345", null],
    ]) {
      const query = new URLSearchParams({ platform, userId: uid });
      for (const endpoint of ["viewer-frame", "viewer-profile"]) {
        const response = await (await api("chat/" + endpoint + "?" + query)).json();
        assert.equal(response.chatFrame ?? null, expected, endpoint);
      }
    }
    const want = new Map();
    for (const spec of quests.flatMap(q => q.rewardItems)) want.set(spec.itemId, (want.get(spec.itemId) || 0) + spec.qty);
    for (const [id, count] of want) assert.equal(progress.inventory.filter(i => i.itemId === id).reduce((n, i) => n + (i.stackCount || 1), 0), count);
    console.log("PASS: 25 staged and hidden; 10/6/9 visible; daily milestones at 30/50/80/100 with two tasks skipped; daily and weekly completion award one matching ticket each on concurrent claims; 19 real reward claims, 61,000 gold, zero diamonds, full item quantities and both permanent titles; guarded activation and interrupted settlement recovery.");
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await client.close();
    await mongo.stop();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
