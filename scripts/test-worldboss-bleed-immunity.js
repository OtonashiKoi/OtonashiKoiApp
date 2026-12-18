"use strict";
const assert = require("node:assert/strict");
const { runCombatLoop } = require("../src/shared/combatLoop");
const { action } = require("../src/services/realtime/normalLiveAction");

const player = { maxHp: 10000, atk: 100, def: 0, flatDef: 0, str: 0, agi: 40,
  vit: 0, dex: 100, int: 0, luk: 0, hit: 100, dodge: 0, crit: 0, combo: 0,
  dmgMin: 1, dmgMax: 1, level: 65, weaponType: "sword_1h" };
const boss = { ...player, maxHp: 6000000, atk: 0, agi: 1, dodge: 0, level: 65 };
const bleed = { key: "bleed", appliedAt: 1, params: {
  value: 0.5, mode: "target_max_hp_pct", duration: { mode: "turns", value: 2 } } };
const card = { id: "fang-wolf-card", itemId: "fang-wolf-card", name: "牙牙狼卡",
  monsterCardSkill: { key: "fang_wolf_bleed", name: "牙裂流血", trigger: "on_hit",
    chance: 100, cooldownTurns: 0, procEffects: [{ ...bleed, target: "enemy", chance: 100 }] } };
const random = Math.random;
Math.random = () => 0.5;
try {
  function run(zone, extra = {}) {
    return runCombatLoop({ ...player }, { ...boss }, "驗收目標", boss.maxHp, 3, {
      zone, playerLevel: 65, monsterIsBoss: true, skipMonsterAttack: true,
      equipped: { special_1: card }, ...extra });
  }
  const bare = run("metal_throne", { equipped: {} });
  for (const zone of ["metal_throne", "event_boss_hutao_preview", "elite", "dragon_king_lair"]) {
    const result = run(zone, { monsterActiveEffects: [bleed] });
    assert.equal(result.totalDamage, bare.totalDamage, `${zone}: bleed must cause no damage`);
    assert.equal(result.monsterActiveEffects.some(effect => effect.key === "bleed"), false, `${zone}: no bleed state`);
    assert.match(result.roundLogs.join("\n"), /免疫流血/, `${zone}: immunity is explained`);
  }
  const regional = run("metal_mine", { monsterActiveEffects: [bleed] });
  assert.ok(regional.totalDamage > bare.totalDamage, "regional boss retains bleed");
  const oneTurn = { ...card, monsterCardSkill: { ...card.monsterCardSkill,
    procEffects: [{ ...bleed, params: { ...bleed.params, duration: { mode: "turns", value: 1 } } }] } };
  assert.equal(run("metal_throne", { equipped: { special_1: oneTurn } }).totalDamage,
    bare.totalDamage, "one-turn immediate bleed is also immune");
  const poison = { ...bleed, key: "poison" };
  assert.ok(run("metal_throne", { equipped: {}, monsterActiveEffects: [poison] }).totalDamage > bare.totalDamage,
    "other damage over time still works");
  const actor = { actorId: "bleed-test", actorName: "QA", stats: player, monsterStats: boss,
    hp: player.maxHp, enemyTurns: 0, options: { playerLevel: 65, monsterIsBoss: true,
      zone: "metal_throne", equipped: { special_1: card } }, session: {} };
  const state = { currentHp: boss.maxHp, normalLive: { actors: { "bleed-test": { hp: player.maxHp } } } };
  const room = { zone: "metal_throne", monster: { name: "赫鋼", calc: boss },
    members: new Map([[actor.actorId, actor]]), riichiPulses: new Map(), companions: [] };
  const engine = { now: () => Date.now(), partyEffects: () => [] };
  const clock = { enemy: false, cooldowns: {}, triggerCounts: {} };
  for (let hit = 0; hit < 2; hit++) {
    const result = action(engine, room, actor, state, false, clock);
    assert.equal(result.monsterActiveEffects.some(effect => effect.key === "bleed"), false,
      `live hit ${hit + 1}: no bleed state`);
    assert.match(result.roundLogs.join("\n"), /免疫流血/, `live hit ${hit + 1}: immunity is explained`);
    actor.result = result;
    state.currentHp = result.finalMonsterHp;
  }
  console.log("world boss bleed immunity: PASS");
} finally { Math.random = random; }
