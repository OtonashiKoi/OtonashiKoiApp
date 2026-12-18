"use strict";

const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { MongoMemoryServer } = require("mongodb-memory-server");

async function waitForReset(getRun, queued) {
  let run = queued;
  for (let i = 0; i < 45 && !["completed", "failed", "blocked"].includes(run.status); i++) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    run = await getRun(queued._id);
  }
  return run;
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "otonashi-season-reset-"));
  process.env.MONGODB_URI = mongod.getUri();
  process.env.MONGODB_DB_NAME = "season_reset_integration";

  const { getMongoDb, closeMongoClient } = require("../src/adapters/mongo/createMongoClient");
  const { createGameProgress } = require("../src/domain/progress/createGameProgress");
  const seasonState = require("../src/services/access/seasonStateStore");
  const {
    seasonResetAllPlayers,
    writeFullSeasonBackup,
  } = require("../src/services/admin/seasonResetService");
  const { createSeasonResetBackupWriter } = require("../src/services/admin/seasonResetBackupWriter");
  const { validateSeasonReset } = require("../src/services/admin/seasonResetValidationService");
  const { acquireLock, preflight, createRun, getRun, resumeRun } = require("../src/services/admin/seasonResetCoordinator");
  const { createMongoRepositories } = require("../src/adapters/mongo/createMongoRepositories");

  try {
    const db = await getMongoDb();
    const playerId = "integration-player";
    const progress = createGameProgress(playerId);
    const {createCompanion,freshState}=require('../src/shared/ownedCompanions');
    const roster=['egret','otonashi-wisteria-healer'].map(key=>({
      ...createCompanion(key),level:44,statusPoints:10,exp:15,advanceStage:3,
      equipment:{weapon:{uuid:'old-weapon'}},inventory:[{uuid:'old-gear'}],
    }));
    Object.assign(progress, {
      ownedCompanions:{...freshState(),roster,revision:2,deployed:[roster[0].id]},
      companionShards:{egret:5, 'otonashi-wisteria-healer':2},
      summonCounters:{gold_companions:59,diamond_companions:42,diamond_pets:7},
      seasonKey: "legacy",
      playerTier: "C",
      fiveDayGifts: { count: 2, date: "2026-10-03" },
      cardDexClaims: { "ms:m10": "2026-10-03" },
      activeCharacterSlot: 1,
      accountSoloBoss: { kills: 9 },
      characterSlots: {
        1: { level: 50, job: "Knight", equipment: { weapon: { itemId: "old-active" } } },
        2: { level: 49, job: "Knight", jobExp: 999, equipment: { title_eq: { uuid: "alt-title", itemId: "title", itemType: "title", equipSlot: "title_eq" }, weapon: { itemId: "old-alt" } }, equipPresets: { A: { weapon: { itemId: "old-alt" } } } },
        3: { level: 45, job: "Mage", jobExp: 888, equipment: {} },
      },
      level: 48,
      exp: 999,
      job: "Knight",
      inventory: [
        { uuid: "keep", itemId: "keepsake", itemType: "equipment", equipSlot: "anchor" },
        { uuid: "old-card", itemId: "cutover-card", itemType: "equipment" },
        { uuid: "drop", itemId: "iron-sword", itemType: "equipment", equipSlot: "weapon" },
      ],
      petDex: { fox: { D: ["white"] } },
      pets: [{ uuid: "pet-1" }],
      activePetUuid: "pet-1",
    });
    await Promise.all([
      db.collection("progress").insertOne(progress),
      db.collection("streamAccountBindings").insertOne({ discordId: playerId, platform: "youtube", platformUserId: "bound-before-reset" }),
      db.collection("wallets").insertOne({ playerId, gold: 1234, diamond: 77, bonusBackpackSlots: 5, seasonBackpackSlots: 9 }),
      db.collection("items").insertOne({ id: "cutover-card", monsterCardOf: "m1", name: "舊季卡" }),
      db.collection("items").insertOne({ id: "keepsake", name: "跨季紀念物", itemType: "equipment", seasonPersistent: true }),
      db.collection("weeklyQuestProgress").insertOne({ discordId: playerId, cadence: "weekly", periodKey: "old", claimed: true }),
      db.collection("checkins").insertOne({ discordId: playerId, occurredAt: "2026-08-01T00:00:00.000Z" }),
      db.collection("auctions").insertOne({ id: "auction-1", sellerId: playerId, status: "active", item: { itemId: "iron-sword" } }),
      db.collection("transactions").insertOne({ playerId, source: "integration", amount: 10, createdAt: "2026-08-01T00:00:00.000Z" }),
      db.collection("passState").insertOne({ _id: playerId, seasonKey: "old", points: 99, unlocked: true, claimedPaid: [1], claimedFree: [1], unlockOperation: "old-pass-charge", pointReceipts: ["old-point"] }),
      db.collection("serverEventConfig").insertOne({ _id: "default", passSeasonKey: "old" }),
      db.collection("serverBuffs").insertOne({ id: "short", seasonPermanent: false, endsAt: "2099-01-01T00:00:00.000Z" }),
      db.collection("monsters").insertMany([
        { id: "m1", zone: "A", seq: 1, enabled: true, maxHp: 100 },
        { id: "m2", zone: "A", seq: 2, enabled: true, maxHp: 200 },
      ]),
      db.collection("monsterState").insertOne({ _id: "A", value: { activeMonsterSeq: 2, currentHp: 1, killCount: { x: 3 } } }),
    ]);

    const runId = "integration-run";
    const seasonKey = require("../src/shared/firstSnowQuests").SEASON_KEY;
    const writer = createSeasonResetBackupWriter({ backupDir: tempDir, runId, seasonKey });
    const backup = await writeFullSeasonBackup(writer, [playerId]);
    const lines = fs.readFileSync(backup.path, "utf8").trim().split("\n").map(JSON.parse);
    assert.equal(lines.at(-1).kind, "manifest");
    assert.equal(lines.at(-1).complete, true);
    assert.ok(lines.some((line) => line.kind === "transaction" && line.playerId === playerId));

    await seasonState.activate(seasonKey, { runId });
    const summary = await seasonResetAllPlayers({ dryRun: false, seasonKey, runId });
    assert.equal(summary.completed, true);

    const [after, wallet, auction, questHistory, checkinHistory, transaction] = await Promise.all([
      db.collection("progress").findOne({ playerId }),
      db.collection("wallets").findOne({ playerId }),
      db.collection("auctions").findOne({ id: "auction-1" }),
      db.collection("weeklyQuestProgressHistory").findOne({ runId }),
      db.collection("checkinHistory").findOne({ runId }),
      db.collection("transactions").findOne({ playerId }),
    ]);
    const [four,five]=after.ownedCompanions.roster;
    assert.deepEqual(after.ownedCompanions.deployed,[four.id]);
    assert.equal(after.characterSlots[1].ownedCompanions,undefined);
    assert.deepEqual(after.companionShards,{'otonashi-wisteria-healer':2});
    assert.deepEqual(after.summonCounters,progress.summonCounters);
    for(const [i,c] of [four,five].entries()){
      assert.equal(c.id,roster[i].id);
      assert.equal(c.level,1);assert.equal(c.statusPoints,0);assert.equal(c.exp,0);
      assert.deepEqual(c.equipment,{});assert.deepEqual(c.inventory,[]);
      assert.deepEqual(c.attributes,createCompanion(c.key).attributes);
      assert.equal(c.appearanceStage,3);
    }
    assert.equal(four.advanceStage,0);assert.equal(five.advanceStage,3);
    const {advance,advancement}=require('../src/shared/companionAdvancement');
    advance(four,{companionShards:{egret:2}},1);
    assert.equal(advancement(four).appearanceStage,3);
    assert.deepEqual(after.petDex, progress.petDex);
    assert.deepEqual(after.pets, []);
    assert.equal(after.activePetUuid, null);
    const pass = await db.collection("passState").findOne({ _id: playerId });
    assert.deepEqual([pass.points, pass.unlocked, pass.claimedFree, pass.claimedPaid, pass.pointReceipts, pass.unlockOperation], [0, false, [], [], [], null]);
    assert.equal(after.seasonKey, seasonKey);
    assert(after.cardDex["cutover-card"]);
    assert.equal(after.fiveDayGifts, undefined);
    assert.deepEqual(after.onboardingRewardCutover, { welcome: "expired", bindingSettled: true });
    assert.equal(after.cardDexClaims["ms:m10"], "2026-10-03");
    assert.equal(after.cardDexClaims["zone:A"].runId, runId);
    const dex = require("../src/shared/cardDex");
    const registry = await dex.getCardRegistry(db);
    const expired = dex.computeCardDexState(after.cardDex, after.cardDexClaims, registry).zones[0];
    assert(expired.expired && !expired.claimed && !expired.claimable);
    assert.equal(dex.resolveClaim(after.cardDex, after.cardDexClaims, registry, expired.claimKey).ok, false);
    assert.equal(after.level, 1);
    assert.deepEqual(after.inventory.map((item) => item.itemId), ["keepsake"]);
    assert.equal(wallet.gold, 0);
    assert.equal(wallet.diamond, 77);
    assert.equal(auction.status, "season_cancelled");
    assert.ok(questHistory?.snapshot);
    assert.ok(checkinHistory?.snapshot);
    assert.ok(transaction);

    const { encounterKey, rewardId } = require("../src/services/realtime/normalLiveJournal");
    const resetZone = (await db.collection("monsterState").findOne({ _id: "A" })).value;
    const legacyKey = encounterKey("A", 1, { killCount: {} });
    const freshKey = encounterKey("A", 1, resetZone);
    assert.equal(legacyKey, "A:1:0");
    assert.notEqual(freshKey, legacyKey);
    assert.notEqual(rewardId({ normalLive: { encounterKey: freshKey } }, playerId, "exp"), rewardId({ normalLive: { encounterKey: legacyKey } }, playerId, "exp"));
    const validation = await validateSeasonReset({ seasonKey });
    assert.equal(validation.ok, true, JSON.stringify(validation.failures));
    const { CharacterService } = require("../src/services/character/characterService");
    const characterRepos = createMongoRepositories();
    const characters = new CharacterService({ progressRepository: characterRepos.progressRepository });
    characters._clearBattleAuras = async () => {};
    for (const slot of [2, 3, 1]) {
      await characters.switchCharacter(playerId, slot);
      const switched = await db.collection("progress").findOne({ playerId });
      assert.equal(switched.level, 1);
      assert.equal(switched.job, "Novice");
      assert.equal(switched.jobExp, 0);
      assert.equal(switched.equipment.weapon.itemName, "木劍");
      assert.equal(switched.accountSoloBoss, undefined);
      if (slot === 2) assert.equal(switched.equipment.title_eq.uuid, "alt-title");
    }
    const counts = await preflight();
    assert.equal(counts.players, 1);
    assert.equal(counts.onlinePlayers, 0);
    const repos = createMongoRepositories();
    const stale = await repos.progressRepository.findByPlayerId(playerId);
    await seasonState.activate("s-next", { runId: "stale-write-test" });
    await db.collection("progress").updateOne({ playerId }, { $set: { seasonKey: "s-next", level: 1 } });
    stale.level = 99;
    await assert.rejects(() => repos.progressRepository.save(stale), (error) => error?.code === "STALE_SEASON_WRITE");
    assert.equal((await db.collection("progress").findOne({ playerId })).level, 1);

    const maintenance = require("../src/services/access/maintenanceStore");
    await maintenance.setState({ enabled: true, strict: false, whitelist: ["operator"] });
    await Promise.all([
      db.collection("summonOrders").insertOne({ _id: "qa", pending: true }),
      db.collection("normalLiveSettlements").insertOne({ _id: "qa", status: "pending" }),
      db.collection("currencyOperations").insertOne({ _id: "qa", status: "pending" }),
      db.collection("craftingOperations").insertOne({ id: "qa", status: "gold_debited" }),
      db.collection("auctions").insertOne({ id: "qa", status: "settling" }),
      db.collection("passState").updateOne({ _id: playerId }, { $set: { unlocked: false, unlockOperation: "qa" } }),
    ]);
    const queued = await createRun({ seasonKey: "s-coordinator", backupDir: tempDir });
    const failed = await waitForReset(getRun, queued);
    assert.equal(failed.status, "failed");
    assert.deepEqual(failed.preflight.pending, { summons: 1, currency: 1, auctions: 1, crafting: 1, passUnlocks: 1, passClaims: 0, liveSettlements: 1, cardDexClaims: 0 });
    assert.match(failed.error, /未完成交易/);
    assert.equal(seasonState.getActiveKey(), "s-next");
    assert.deepEqual(maintenance.getRawState().whitelist, ["operator"]);
    await Promise.all([
      db.collection("normalLiveSettlements").updateOne({ _id: "qa" }, { $set: { status: "complete" } }),
      db.collection("summonOrders").updateOne({ _id: "qa" }, { $set: { pending: false } }),
      db.collection("currencyOperations").updateOne({ _id: "qa" }, { $set: { status: "committed" } }),
      db.collection("craftingOperations").updateOne({ id: "qa" }, { $set: { status: "completed" } }),
      db.collection("auctions").updateOne({ id: "qa" }, { $set: { status: "sold" } }),
      db.collection("passState").updateOne({ _id: playerId }, { $set: { unlocked: true } }),
    ]);
    const run = await waitForReset(getRun, await resumeRun(queued._id));
    assert.equal(run.status, "completed", run.error);
    assert.equal(run.validation?.ok, true);
    assert.deepEqual(maintenance.getRawState().whitelist, ["operator"]);
    const duplicate = await waitForReset(getRun, await createRun({ seasonKey: "s-coordinator", backupDir: tempDir }));
    assert.equal(duplicate.status, "failed");
    assert.match(duplicate.error, /賽季已生效/);
    assert.equal(maintenance.getRawState().strict, false);
    const interruptedId = "interrupted-coordinator";
    const staleTime = new Date(Date.now() - 11 * 60_000);
    await db.collection("seasonResetRuns").insertOne({
      _id: interruptedId, status: "preflight", sourceSeasonKey: "s-coordinator", seasonKey: "s-recovered",
      backupDir: tempDir, updatedAt: staleTime.toISOString(), createdAt: staleTime.toISOString(),
    });
    await db.collection("seasonResetLocks").updateOne({ _id: "global" }, { $set: {
      runId: interruptedId, status: "running", leaseUntil: new Date(Date.now() + 60_000),
    } });
    await assert.rejects(() => resumeRun(interruptedId), /租約/);
    await db.collection("seasonResetLocks").updateOne({ _id: "global" }, { $set: { leaseUntil: staleTime } });
    const resumed = await waitForReset(getRun, await resumeRun(interruptedId));
    assert.equal(resumed.status, "completed", resumed.error);
    assert.equal(resumed.validation.ok, true);
    assert.equal(await acquireLock("lock-owner-a"), true);
    assert.equal(await acquireLock("lock-owner-b"), false);
    assert.equal(await acquireLock("lock-owner-a"), false);
    const blocked = await waitForReset(getRun, await createRun({ seasonKey: "s-after-lock", backupDir: tempDir }));
    assert.equal(blocked.status, "blocked");
    await db.collection("seasonResetLocks").updateOne({ _id: "global", runId: "lock-owner-a" }, { $set: { status: "completed" } });
    const unblocked = await waitForReset(getRun, await resumeRun(blocked._id));
    assert.equal(unblocked.status, "completed", unblocked.error);
    console.log("[SeasonResetIntegration] pass");
  } finally {
    await closeMongoClient().catch(() => {});
    await mongod.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
