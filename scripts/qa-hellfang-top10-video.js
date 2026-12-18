"use strict";
// Read-only production snapshots feed the real live combat engine. All writes stay in memory.
require("dotenv").config({ quiet: true });
const { MongoClient } = require("mongodb");
const express = require("express");
const config = require("../src/config");
const { summarizeCharacterLevels, reachedMs, snapshotForSlot } = require("../src/shared/characterLevelSummary");
const { isLeaderboardExcluded } = require("../src/shared/leaderboardEligibility");
const { mergeEquippedFromLibrary } = require("../src/shared/effectEngine");
const { calcPlayerStats } = require("../src/shared/combatStats");
const { effectiveCalc } = require("../src/services/monster/monsterService");
const zone = "hellfire_depths";
const port = Number(process.env.HELLFANG_QA_PORT) || 5197;

function prettyName(name, id) {
  const text = String(name || "").trim();
  return !text || text === id || /^\d{15,}$/.test(text) ? `玩家#${String(id).slice(-4)}` : text;
}
async function snapshot() {
  const client = new MongoClient(config.storage.mongoUri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  try {
    const db = client.db(config.storage.mongoDbName);
    const [players, summaries, rawMonster, configDoc] = await Promise.all([
      db.collection("players").find({ status: { $ne: "disabled" } },
        { projection: { _id: 0, discordId: 1, displayName: 1 } }).toArray(),
      db.collection("progress").find({}, { projection: {
        _id: 0, playerId: 1, level: 1, exp: 1, levelReachedAt: 1,
        activeCharacterSlot: 1, characterSlots: 1, equipment: 1,
        excludeFromLeaderboards: 1, isTestAccount: 1
      } }).toArray(),
      db.collection("monsters").findOne({ zone, isBoss: true }),
      db.collection("worldBossConfig").findOne({ _id: "hellfang_king" })
    ]);
    if (!rawMonster || !configDoc) throw new Error("Wolf monster/config missing");
    const map = new Map(summaries.map(row => [row.playerId, row]));
    const top = players.map(player => {
      const progress = map.get(player.discordId) || {};
      return { player, progress, levels: summarizeCharacterLevels(progress, { earnedOnly: true }) };
    }).filter(row => !isLeaderboardExcluded(row.progress) && row.levels.characterCount > 0)
      .sort((a, b) => b.levels.highestLevel - a.levels.highestLevel
        || reachedMs(a.levels.highestLevelReachedAt) - reachedMs(b.levels.highestLevelReachedAt)
        || b.levels.highestExp - a.levels.highestExp).slice(0, 10);
    if (top.length !== 10) throw new Error("Fewer than ten eligible leaderboard players");
    const ids = top.map(row => row.player.discordId);
    const full = await db.collection("progress").find({ playerId: { $in: ids } }).toArray();
    const fullMap = new Map(full.map(row => [row.playerId, row]));
    const selected = top.map((row, index) => {
      const current = fullMap.get(row.player.discordId);
      const character = snapshotForSlot(current, row.levels.highestSlot);
      if (!character) throw new Error(`Missing ranked character ${index + 1}`);
      return { rank: index + 1, id: `qa_top_${String(index + 1).padStart(2, "0")}`,
        name: prettyName(row.player.displayName, row.player.discordId),
        level: row.levels.highestLevel, job: row.levels.highestJobName,
        character };
    });
    const itemIds = [...new Set(selected.flatMap(row =>
      Object.values(row.character.equipment || {}).map(item => item?.itemId).filter(Boolean)))];
    const items = await db.collection("items").find({ id: { $in: itemIds } }).toArray();
    const itemMap = new Map(items.map(item => [item.id, item]));
    for (const row of selected) {
      row.equipped = await mergeEquippedFromLibrary(row.character.equipment || {},
        { findByIds: async ids => ids.map(id => itemMap.get(id)).filter(Boolean) });
      row.stats = calcPlayerStats(row.character.attributes || {}, row.equipped,
        row.character.activeEffects || [], row.character.inventory || [],
        { pkRating: row.character.pkRating, zone,
          petStat: require("../src/shared/petDex").statBonusOf(row.character.petDex) });
      row.inventory = row.character.inventory || [];
      delete row.character;
    }
    return { players: selected, monster: { ...rawMonster, _id: undefined, calc: effectiveCalc(rawMonster) },
      bossConfig: { ...configDoc.value, enabled: true } };
  } finally { await client.close(); }
}

async function main() {
  const source = await snapshot();
  if (process.env.HELLFANG_QA_OUTPUT) {
    const fs = require("node:fs"), path = require("node:path");
    fs.mkdirSync(process.env.HELLFANG_QA_OUTPUT, { recursive: true });
    fs.writeFileSync(path.join(process.env.HELLFANG_QA_OUTPUT, "loadout-snapshot.json"), JSON.stringify(source, null, 2));
  }
  // Some runtime modules initialize Mongo helpers on import. Point every later
  // import at a fresh QA database, after the read-only production client closes.
  const qaDbName = `qa_hellfang_video_${Date.now()}`;
  process.env.MONGODB_DB_NAME = qaDbName;
  process.env.DISABLE_AUTO_ROTATE = "1";
  config.storage.mongoDbName = qaDbName;
  const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
  const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
  const { players, monster, bossConfig } = source;
  const camera = players[2];
  let clock = Date.now();
  const startedClock = clock;
  let state = { activeMonsterSeq: monster.seq, normalLiveSpawnAt: clock,
    currentHp: monster.calc.maxHp, damageMap: {}, participants: [] };
  const progress = new Map(players.map(p => [p.id, { playerId: p.id,
    activeCharacterSlot: 1, seasonKey: "qa", inventory: [], combatPotionPlan: {} }]));
  const gold = new Map(players.map(p => [p.id, 1000000]));
  const receipts = new Map();
  const bossService = {
    getConfig: async () => bossConfig,
    getConfigWithStatus: async () => ({ status: { canChallenge: true } }),
    resolvePhase: (_, pct) => {
      const { WorldBossService } = require("../src/services/worldBoss/worldBossService");
      return WorldBossService.prototype.resolvePhase.call({ bossKey: "hellfang_king" }, bossConfig, pct);
    },
    startBossBattleIfNeeded: async () => ({ state: { battleStartedAt: new Date(clock).toISOString() } }),
    markBossWiped: async () => ({}),
    markBossFailedTimeout: async () => ({})
  };
  const sc = {
    worldBossServiceFor: () => bossService,
    progressRepository: {
      findByPlayerId: async id => structuredClone(progress.get(id)),
      updateFields: async (id, fields) => Object.assign(progress.get(id), structuredClone(fields))
    },
    monsterService: {
      getState: async () => structuredClone(state),
      listMonsters: async () => [monster],
      saveStateIfActiveMonster: async (next, key, seq, hp) => {
        if (key !== zone || Number(seq) !== Number(state.activeMonsterSeq)
          || Number(hp) !== Number(state.currentHp)) return false;
        state = structuredClone(next); return true;
      }
    },
    rewardService: {
      grantCurrency: async input => {
        if (receipts.has(input.sourceRef)) return receipts.get(input.sourceRef);
        const next = (gold.get(input.discordId) || 0) + Number(input.amount);
        if (next < 0) throw Object.assign(new Error("QA funds exhausted"), { code: "INSUFFICIENT_BALANCE" });
        gold.set(input.discordId, next); receipts.set(input.sourceRef, input); return input;
      }
    }
  };
  const scene = new ZoneCombatScene({ now: () => clock, emit: () => {} });
  const engine = new NormalLiveCombat({ now: () => clock, scene, emit: () => {}, auto: false, starterNpcs: false });
  engine.settleKill = async (room, committed) => {
    room.deathAt = clock;
    for (const actor of room.members.values()) actor.rewards = ["隔離測試：狼王血量歸零；正式獎勵未發放"];
    engine.finishRoom(room, committed, "win");
  };
  const allocation = ["head", "upper_body", "lower_body", "tail", "legs"];
  for (const player of players) {
    const part = allocation[(player.rank - 1) % allocation.length];
    const pending = engine.join({ sc, zone, monster, actorId: player.id, actorName: player.name,
      stats: player.stats, monsterStats: monster.calc,
      options: { playerName: player.name, playerLevel: player.level, equipped: player.equipped,
        inventory: player.inventory, monsterEquipped: monster.equipment || {},
        monsterIsBoss: true, isWorldBoss: true, zone, part } });
    pending.catch(() => {});
    await engine.queues.get(zone);
  }
  const initial = engine.players.get(camera.id)?.initial;
  if (!initial || engine.zones.get(zone)?.members.size !== 10) throw new Error("Ten-player QA room did not form");
  let running = false, ticking = false, ticks = 0, outcome = "fighting", error = null;
  let peakDamage = 0, lowestHp = monster.calc.maxHp, bestDamage = {}, lowestParts = {};
  const tick = async () => {
    if (!running || ticking || outcome !== "fighting") return;
    ticking = true;
    clock += 250;
    try {
      await engine.advance(zone);
      ticks++;
      if (state.currentHp < lowestHp) {
        lowestHp = state.currentHp;
        lowestParts = { ...state.worldBossPartsHp };
      }
      const currentDamage = Object.values(state.damageMap || {}).reduce((sum, row) => sum + Number(row.damage || 0), 0);
      if (currentDamage > peakDamage) {
        peakDamage = currentDamage;
        bestDamage = structuredClone(state.damageMap);
      }
      if (engine.zones.get(zone)?.closed) outcome = state.currentHp <= 0 ? "win" : "lose";
    } catch (cause) { error = String(cause?.stack || cause); outcome = "error"; running = false; }
    finally { ticking = false; }
  };
  const app = express(); app.use(express.json());
  app.use("/uploads", express.static(require("node:path").resolve(__dirname, "../src/web/public/uploads")));
  app.use("/static", express.static(require("node:path").resolve(__dirname, "../src/web/public")));
  app.get("/api/me/profile", (req, res) => res.json({ status: "ok", data: {
    player: { discordId: camera.id, displayName: camera.name },
    progress: { level: camera.level, equipment: camera.equipped,
      attributes: {}, inventory: [], bodyEffects: [] }
  } }));
  app.get("/api/combat/zones", (req, res) => res.json({ status: "ok", data: [
    { key: zone, name: "焰獄深處", monsterName: monster.name, monsterImageUrl: monster.imageUrl,
      maxHp: monster.calc.maxHp, currentHp: state.currentHp, encounterCount: 1 }
  ] }));
  app.get("/api/worldboss/status", (req, res) => res.json({ status: "ok", data: { bosses: [] } }));
  app.get("/api/qa/info", (req, res) => res.json({
    source: "read-only production leaderboard and character snapshot",
    testing: true, accelerated: 3.125, bossEnabledInProduction: false,
    cameraActorId: camera.id,
    players: players.map(({ rank, id, name, level, job, stats }) =>
      ({ rank, id, name, level, job, school: require("../src/services/battle/bossMechanics").hellfangPlayerSchool(stats.weaponType) })),
    initial
  }));
  app.get("/api/qa/status", (req, res) => res.json({
    outcome, ticks, elapsedGameSeconds: Math.floor((clock - startedClock) / 1000),
    hp: state.currentHp, maxHp: monster.calc.maxHp, parts: state.worldBossPartsHp,
    damage: state.damageMap, peakDamage, lowestHp, bestDamage, lowestParts, hellfangStages: state.normalLive?.hellfangStages,
    actors: [...engine.zones.get(zone).members.values()].map(a => ({
      id: a.actorId, attacks: a.attacks, hp: a.hp,
      logs: a.logs.slice(-3) })), error
  }));
  app.post("/api/qa/start", (req, res) => { if (!running && outcome === "fighting") {
    running = true; setInterval(() => { void tick(); }, 80);
  } res.json({ running, outcome }); });
  app.get("/api/combat/scene", (req, res) => res.json({ status: "ok",
    data: scene.publicSnapshot(scene.scenes.get(zone)) }));
  app.get("/api/combat/live-session", (req, res) => res.json({ status: "ok",
    data: engine.status(camera.id) || initial }));
  app.post("/api/combat/hellfang/part", async (req, res) => {
    try { const result = await engine.selectHellfangPart(camera.id,
      initial.liveBattleId, req.body.part); res.json({ status: "ok", data: result }); }
    catch (cause) { res.status(cause.status || 500).json({ message: cause.message }); }
  });
  app.listen(port, "127.0.0.1", () => console.log(`QA wolf video server http://127.0.0.1:${port}; 10 real-ranked loadouts, no production writes`));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
