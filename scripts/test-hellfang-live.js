"use strict";
const assert = require("node:assert/strict");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const wolf = require("../src/services/realtime/hellfangLiveCombat");
const rules = require("../src/services/battle/bossMechanics");

Math.random = () => 0.5;
const zone = wolf.ZONE;
let now = 1000;
let state = { activeMonsterSeq: 1, normalLiveSpawnAt: now, currentHp: 4000000,
  damageMap: {}, participants: [] };
const progress = new Map(), gold = new Map(), receipts = new Map();
const playerStats = { atk: 60000, maxHp: 10000, str: 50, agi: 20, vit: 30, int: 10,
  dex: 100, luk: 20, level: 65, hit: 100, dodge: 0, crit: 0, combo: 0,
  def: 0, flatDef: 0, dmgMin: 1, dmgMax: 1, weaponType: "sword" };
const monster = { id: "hellfang", seq: 1, name: "地獄狼牙王", zone, isBoss: true,
  entryFee: 15000, calc: { ...playerStats, atk: 50, maxHp: 4000000 } };
const bossService = {
  getConfig: async () => ({ enabled: true, phaseConfig: [] }),
  getConfigWithStatus: async () => ({ status: { canChallenge: true } }),
  resolvePhase: () => ({ phase: 1, atkMultiplier: 1, defMultiplier: 1 }),
  startBossBattleIfNeeded: async () => ({ justStarted: true }),
  markBossWiped: async () => ({}),
};
const sc = {
  worldBossServiceFor: () => bossService,
  progressRepository: {
    findByPlayerId: async id => structuredClone(progress.get(id)),
    updateFields: async (id, fields) => Object.assign(progress.get(id), structuredClone(fields)),
  },
  monsterService: {
    getState: async () => structuredClone(state),
    listMonsters: async () => [monster],
    saveStateIfActiveMonster: async (next, key, seq, hp) => {
      if (key !== zone || seq !== state.activeMonsterSeq || hp !== state.currentHp) return false;
      state = structuredClone(next); return true;
    },
  },
  rewardService: { grantCurrency: async input => {
    if (receipts.has(input.sourceRef)) return receipts.get(input.sourceRef);
    const next = (gold.get(input.discordId) || 0) + input.amount;
    if (next < 0) throw Object.assign(new Error("insufficient"), { code: "INSUFFICIENT_BALANCE" });
    gold.set(input.discordId, next); receipts.set(input.sourceRef, input); return input;
  } },
};
const scene = new ZoneCombatScene({ now: () => now, emit: () => {} });
const engine = new NormalLiveCombat({ now: () => now, scene, emit: () => {}, auto: false, starterNpcs: false });

async function join(id, part) {
  progress.set(id, { playerId: id, activeCharacterSlot: 1, seasonKey: "test", inventory: [] });
  gold.set(id, 100000);
  const promise = engine.join({ sc, zone, monster, actorId: id, actorName: id,
    stats: playerStats, monsterStats: monster.calc,
    options: { playerName: id, playerLevel: 65, monsterIsBoss: true, zone,
      equipped: {}, part } });
  promise.catch(() => {});
  await engine.queues.get(zone);
  return { promise };
}

(async () => {
  const template = wolf.ensureParts({ currentHp: 4000000 }, 4000000);
  assert.deepEqual(template.worldBossPartsHp,
    { head: 800000, upper_body: 800000, lower_body: 800000, tail: 600000, legs: 1000000 });
  const adaptation = structuredClone(template);
  const originalWeak = rules.getWorldBossPartWeakness(zone, "head", adaptation, now);
  const changed = rules.hellfangPartAccrue(adaptation, "head", 800000, "physical", 300000, now);
  assert.equal(changed.newWeak, "magic");
  assert.equal(rules.getWorldBossPartWeakness(zone, "head", adaptation, now), "magic");
  assert.equal(rules.getWorldBossPartWeakness(zone, "tail", adaptation, now),
    rules.getWorldBossPartWeakness(zone, "tail", template, now), "other parts keep their weakness");
  assert.equal(rules.getWorldBossPartWeakness(zone, "head", adaptation, now + 600001), originalWeak);
  const a = await join("A", "head"), b = await join("B", "upper_body");
  assert.equal(gold.get("A"), 85000);
  assert.equal(gold.get("B"), 85000);
  assert.equal(progress.get("A").hellfangEntryPending, null);
  assert.equal(state.normalLive.actors.A.part, "head");
  assert.equal(state.currentHp, 4000000);
  assert.equal(scene.publicSnapshot(scene.scenes.get(zone)).hellfangParts.length, 5);
  await assert.rejects(engine.selectHellfangPart("A", state.normalLive.actors.A.id, "invalid"), /部位/);
  await engine.selectHellfangPart("A", state.normalLive.actors.A.id, "tail");
  assert.equal(state.normalLive.actors.A.part, "tail");
  const room = engine.zones.get(zone);
  const swordCommand = { monsterEquipped: {} };
  const wrongSchool = wolf.combatOptions(room, room.members.get("A"), state, now,
    playerStats, monster.calc, swordCommand);
  assert.equal(wrongSchool.part, "tail");
  assert.equal(swordCommand.bossVulnMult, 1, "physical damage has no school resistance on any live part");
  const stale = { ...state, hellfangFlipWeak: { tail: "physical" }, hellfangFlipUntil: { tail: new Date(now + 600000).toISOString() } };
  const magicCommand = { monsterEquipped: {} };
  wolf.combatOptions(room, { ...room.members.get("A"), stats: { ...playerStats, weaponType: "staff" } }, stale, now,
    { ...playerStats, weaponType: "staff" }, monster.calc, magicCommand);
  assert.equal(magicCommand.bossVulnMult, 1, "magic and physical ignore stale school flips");
  assert.ok(wolf.view(stale, now).every(part => part.weak === null && part.flipRemainMs === 0));
  const matchingCommand = { monsterEquipped: {} };
  const matching = wolf.combatOptions(room, room.members.get("A"),
    { ...state, normalLive: { ...state.normalLive, actors: { ...state.normalLive.actors,
      A: { ...state.normalLive.actors.A, part: "head" } } } }, now,
    playerStats, monster.calc, matchingCommand);
  assert.equal(matching.part, "head");
  assert.equal(matchingCommand.bossVulnMult, 1);
  room.enemyAt = Number.MAX_SAFE_INTEGER;
  room.members.get("B").attackAt = Number.MAX_SAFE_INTEGER;
  room.members.get("A").attackAt = now = 1500;
  await engine.advance(zone);
  assert.ok(state.worldBossPartsHp.tail < 600000);
  assert.equal(state.currentHp, rules.sumWorldBossPartHp(state.worldBossPartsHp));
  assert.ok(state.damageMap.A.damage > 0);
  assert.equal(state.worldBossPartsHp.head, 800000);
  const before = state.currentHp;
  const result = { totalDamage: 9999999, combatStats: {}, roundLogs: [] };
  const direct = wolf.applyDamage(state, room.members.get("A"), result, now);
  assert.equal(direct.directDamage, before - rules.sumWorldBossPartHp(state.worldBossPartsHp));
  assert.equal(state.worldBossPartsHp.tail, 0);
  assert.notEqual(state.normalLive.actors.A.part, "tail", "broken target moves to a live part");
  assert.equal(state.currentHp, rules.sumWorldBossPartHp(state.worldBossPartsHp));
  // The second player may select the same part; all damage shares one server HP pool.
  await engine.selectHellfangPart("B", state.normalLive.actors.B.id, "head");
  await engine.selectHellfangPart("A", state.normalLive.actors.A.id, "head");
  const hit = { totalDamage: 200000, combatStats: {}, roundLogs: [] };
  assert.equal(wolf.applyDamage(state, room.members.get("A"), hit, now).event, null);
  wolf.applyDamage(state, room.members.get("B"), hit, now);
  assert.equal(state.worldBossPartsHp.head, 400000);
  assert.equal(state.currentHp, rules.sumWorldBossPartHp(state.worldBossPartsHp));
  assert.equal(state.hellfangFlipped?.head, undefined, "live hits no longer create school flips");
  for (const part of wolf.aliveParts(state)) {
    await engine.selectHellfangPart("A", state.normalLive.actors.A.id, part);
    wolf.applyDamage(state, room.members.get("A"), { totalDamage: 9999999, combatStats: {}, roundLogs: [] }, now);
  }
  assert.equal(state.currentHp, 0);
  assert.deepEqual(wolf.aliveParts(state), []);
  engine.failRoom(room, new Error("fixture complete"));
  await Promise.allSettled([a.promise, b.promise]);
  console.log("PASS: live wolf admission, fee receipts, shared HP, five part selection, CAS action, auto retarget and full defeat");
})().catch(error => { console.error(error); process.exitCode = 1; });
