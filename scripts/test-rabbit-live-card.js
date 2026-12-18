"use strict";
const assert = require("node:assert/strict");
const { loadBson } = require("./verify-normal-progression");
const { runCombatLoop } = require("../src/shared/combatLoop");
const { action } = require("../src/services/realtime/normalLiveAction");
const rabbit = require("../src/shared/rabbitLiveEvent");
const snapshot = process.argv.find(v => v.startsWith("--snapshot="))?.slice(11);
assert.ok(snapshot, "--snapshot is required");
const card = loadBson(`${snapshot}/items.bson`).find(item => item.id === "monster-card-mantou-rabbit");
assert.equal(card?.monsterCardSkill?.chance, 12);
const player = { maxHp: 100000, atk: 100, str: 0, agi: 50, vit: 0, int: 0, dex: 100, luk: 0,
  hit: 100, dodge: 0, crit: 0, combo: 0, def: 0, flatDef: 0, dmgMin: 1, dmgMax: 1, weaponType: "sword_1h" };
const monster = { ...player, maxHp: 4500000, atk: 200 };
function run(options, random = .11, stats = player) {
  const original = Math.random; Math.random = () => random;
  try { return runCombatLoop(stats, monster, "爆走饅頭兔", monster.maxHp, 1,
    { playerLevel: 60, monsterIsBoss: true, ...options }); }
  finally { Math.random = original; }
}
const bare = run({ skipPlayerAttack: true });
const withBossCard = run({ skipPlayerAttack: true, monsterEquipped: { special_1: card } });
assert.equal(withBossCard.damageTaken - bare.damageTaken, 468);
assert.match(withBossCard.roundLogs.join("\n"), /巨饅壓頂.*追擊，造成 \*\*468\*\*/);
assert.equal(run({ skipPlayerAttack: true, monsterEquipped: { special_1: card } }, .12).damageTaken, bare.damageTaken);
assert.equal(run({ skipPlayerAttack: true, monsterEquipped: { special_1: card } }, .99,
  { ...player, dodge: 100, hit: 0 }).damageTaken, 0);
const playerBare = run({ skipMonsterAttack: true });
const playerCard = run({ skipMonsterAttack: true, equipped: { special_1: card } });
assert.equal(playerCard.totalDamage - playerBare.totalDamage, 180);
const now = Date.now(), actor = { actorId: "qa", actorName: "qa", stats: player, monsterStats: monster,
  hp: player.maxHp, maxHp: player.maxHp, enemyTurns: 1, options: { playerLevel: 60, equipped: {}, monsterEquipped: { special_1: card } }, session: {} };
const state = { currentHp: monster.maxHp, normalLive: { encounterKey: "rabbit-card-audit", actors: { qa: { id: "qa-battle", active: true, hp: player.maxHp, maxHp: player.maxHp } } } };
const room = { zone: rabbit.ZONE, monster: { name: "爆走饅頭兔", calc: monster }, members: new Map([["qa", actor]]), riichiPulses: new Map(), companions: [] };
const engine = { now: () => now, partyEffects: () => [] }, clock = { enemy: true, cooldowns: {}, triggerCounts: {} };
const original = Math.random; Math.random = () => .11;
let small, rage;
try {
  small = action(engine, room, actor, state, true, clock);
  rabbit.ensure(state).rageUntil = now + rabbit.RAGE_MS;
  rage = action(engine, room, actor, state, true, clock);
} finally { Math.random = original; }
assert.ok(!small.roundLogs.join("\n").includes("巨饅壓頂"));
assert.match(rage.roundLogs.join("\n"), /巨饅壓頂.*追擊/);
assert.ok(rage.damageTaken > small.damageTaken);
console.log(JSON.stringify({ playerExtra: 180, bossExtra: 468, smallDamage: small.damageTaken,
  rageDamage: rage.damageTaken, result: "PASS" }));
