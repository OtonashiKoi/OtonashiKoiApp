"use strict";
const assert = require("node:assert/strict");
const { runCombatLoop } = require("../src/shared/combatLoop");
const { createLiveRoom } = require("../src/services/realtime/starterCompanionRooms");
const wolf = require("../src/services/realtime/hellfangLiveCombat");
const stats = { atk: 1, maxHp: 100000, agi: 55, vit: 1, int: 1, dex: 100,
  luk: 0, hit: 100, dodge: 0, crit: 0, def: 0, flatDef: 0,
  dmgMin: 1, dmgMax: 1, weaponType: "sword" };
const original = { special_1: { monsterCardSkill: { key: "hellfang_combo", chance: 100, trigger: "on_hit" } } };
const random = Math.random;
function hits(equipment, roll) {
  Math.random = () => roll;
  const result = runCombatLoop(stats, { ...stats, atk: 100 }, "TEST_WOLF", 4000000, 1,
    { skipPlayerAttack: true, playerLevel: 65, monsterLevel: 65,
      monsterIsBoss: true, monsterEquipped: equipment, equipped: {} });
  return result.roundLogs.join("\n").match(/TEST_WOLF[^\n]*造成/g)?.length || 0;
}
(async () => {
  const tuned = wolf.tunedEquipment(original);
  for (const roll of [.1, .12, .30, .349999]) assert.equal(hits(tuned, roll), 3);
  for (const roll of [.35, .5, .8]) assert.equal(hits(tuned, roll), 2);
  assert.equal(hits(original, .1), 5, "unmodified monster card retains its original combo");
  assert.equal(original.special_1.monsterCardSkill.extraHitChances, undefined);
  const engine = { now: () => 1000, starterNpcs: false };
  const sc = { worldBossServiceFor: () => ({ getConfig: async () => ({ enabled: false }) }) };
  const monster = { seq: 1, calc: stats }, state = { normalLiveSpawnAt: 1000 };
  const room = await createLiveRoom(engine, sc, wolf.ZONE, monster, state);
  assert.equal(room.enemyTick, 1000); assert.equal(room.enemyAt, 2000);
  const other = await createLiveRoom(engine, sc, "metal_throne", monster, state);
  assert.equal(other.enemyTick, 500); assert.equal(other.enemyAt, 1500);
  console.log("PASS: actual combo hits at 35% boundary, max three, original card unchanged, wolf/other-boss scheduling");
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { Math.random = random; });
