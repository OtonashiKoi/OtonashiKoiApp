"use strict";
const assert = require("node:assert/strict");
const stages = require("../src/services/realtime/hellfangStages");
const wolf = require("../src/services/realtime/hellfangLiveCombat");
const rules = require("../src/services/battle/bossMechanics");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const originalRandom = Math.random; Math.random = () => .5;
let now = 1000;
let state = { activeMonsterSeq: 1, normalLiveSpawnAt: now, currentHp: 4000000, damageMap: {}, participants: [] };
const player = { atk: 400000, maxHp: 100000, str: 50, agi: 40, vit: 1, int: 1, dex: 100,
  luk: 0, level: 65, hit: 100, dodge: 95, crit: 0, combo: 0, def: 0, flatDef: 0,
  dmgMin: 1, dmgMax: 1, weaponType: "sword" };
const monster = { id: "wolf", seq: 1, zone: wolf.ZONE, isBoss: true, entryFee: 0, name: "TEST_WOLF", element:"fire", elementLevel:4,
  calc: { ...player, atk: 100, agi: 55, maxHp: 4000000, dodge: 0, critRate: 0 },
  equipment: { special_1: { monsterCardSkill: { key: "hellfang_combo", chance: 100 } } } };
const service = { getConfig: async () => ({ enabled: true }), getConfigWithStatus: async () => ({ status: { canChallenge: true } }),
  resolvePhase: () => ({ phase: 2, atkMultiplier: 1.35, defMultiplier: 1 }), startBossBattleIfNeeded: async () => ({}) };
const sc = { worldBossServiceFor: () => service,
  progressRepository: { findByPlayerId: async () => ({ inventory: [], activeCharacterSlot: 1 }), updateFields: async () => {} },
  monsterService: { getState: async () => structuredClone(state), saveStateIfActiveMonster: async next => { state = structuredClone(next); return true; } } };
const engine = new NormalLiveCombat({ now: () => now, auto: false, starterNpcs: false,
  scene: new ZoneCombatScene({ now: () => now, emit: () => {} }), emit: () => {} });
const pending = [];
(async () => {
  for (const [id, part, weaponType] of [["A", "head", "sword"], ["B", "tail", "staff"]]) {
    const promise = engine.join({ sc, zone: wolf.ZONE, monster, actorId: id, actorName: id,
      stats: { ...player, weaponType }, monsterStats: monster.calc,
      options: { zone:wolf.ZONE, part, equipped: {weapon:{elements:{water:3}},armor:{elements:{fire:3}}}, monsterEquipped: monster.equipment, playerLevel: 65, monsterLevel: 65, monsterIsBoss: true } });
    promise.catch(() => {}); pending.push(promise); await engine.queues.get(wolf.ZONE);
  }
  const room = engine.zones.get(wolf.ZONE);
  for (const [id, expected] of [["A", 1], ["B", 1]]) {
    const actor = room.members.get(id), command = { monsterEquipped: monster.equipment };
    wolf.combatOptions(room, actor, state, now, actor.stats, actor.monsterStats, command);
    assert.equal(command.bossVulnMult, expected);
  }
  for (let i = 0; i < 15 && !state.normalLive?.hellfangStages?.cast; i++) { now += 500; await engine.advance(wolf.ZONE); }
  const cast = state.normalLive.hellfangStages.cast;
  assert.equal(cast.status, "charging"); assert.ok(state.currentHp <= 2800000);
  const before = structuredClone(state);
  now = cast.endsAt - 1; await engine.advance(wolf.ZONE);
  assert.deepEqual(state, before, "charging freezes actions until the server deadline");
  now = cast.endsAt; await engine.advance(wolf.ZONE);
  assert.equal(state.normalLive.hellfangStages.cast.status, "resolved");
  assert.equal(state.normalLive.hellfangStages.element, "earth");
  assert.deepEqual(state.normalLive.hellfangStages.elementDamage, {});
  assert.equal(engine.status("A").sharedScene.monster.element, "earth");
  assert.equal(engine.status("A").monsterElement,"earth");
  assert.equal(monster.element, "fire", "template untouched");
  for (const [id, expected] of [["A", 1], ["B", 1]]) {
    const actor = room.members.get(id), command = { monsterEquipped: monster.equipment };
    const packet = actor.logPackets.at(-1).logs.join("\n");
    assert.ok(packet.includes("獄牙三連"));
    assert.equal((packet.match(/TEST_WOLF[^\n]*造成/g) || []).length, 3, "all three segments hit despite 95% dodge");
    assert.equal(before.normalLive.actors[id].hp - state.normalLive.actors[id].hp, 3 * Math.round(101 * 1.3), "three 75% ATK hits use the global monster multiplier once, without a part boost");
    wolf.combatOptions(room, actor, state, now, actor.stats, actor.monsterStats, command);
    assert.equal(command.bossVulnMult, expected);
  }
  const resolved = state.normalLive.hellfangStages.cast.resolvedAt;
  now += 1000; await engine.advance(wolf.ZONE);
  assert.equal(state.normalLive.hellfangStages.cast.resolvedAt, resolved, "ultimate does not repeat");
  state.worldBossPartsHp = { head: 600000, upper_body: 0, lower_body: 0, tail: 600001, legs: 0 };
  state.currentHp = rules.sumWorldBossPartHp(state.worldBossPartsHp);
  state.normalLive.hellfangStages.elementDamage = { wood: 600000 };
  room.members.get("A").options.equipped.weapon.elements = {wood:3};
  state.normalLive.actors.A.part = "head";
  room.enemyAt = Number.MAX_SAFE_INTEGER; room.members.get("B").attackAt = Number.MAX_SAFE_INTEGER;
  now += 500; room.members.get("A").attackAt = now; await engine.advance(wolf.ZONE);
  assert.equal(state.normalLive.hellfangStages.phase, 3);
  assert.equal(state.normalLive.hellfangStages.element, "metal", "only phase two damage counts");
  assert.deepEqual(state.normalLive.hellfangStages.elementDamage, {});
  assert.equal(engine.status("B").sharedScene.monster.element, "metal");
  const restored = JSON.parse(JSON.stringify(state));
  stages.recordDamage(restored, {combatStats:{battleElement:{playerElement:"sun",playerElementLevel:4}}}, 99999, 0, now, 4000000);
  assert.equal(stages.view(restored,now,monster).element,"metal");
  const wipe=engine.wipeState(room,restored,now);
  assert.equal(stages.current(wipe,monster),"fire");
  assert.deepEqual(stages.ensure(wipe).elementDamage,{});
  assert.equal(wipe.normalLive.hellfangStages.cast,null);
  console.log("PASS two players, fire to earth to metal, one ultimate, shared scene, restart and wipe");
  engine.failRoom(room, Error("fixture complete")); await Promise.allSettled(pending);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { Math.random = originalRandom; });
