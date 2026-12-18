"use strict";
const assert = require("node:assert/strict");
const rabbit = require("../src/shared/rabbitLiveEvent");
const { runCombatLoop } = require("../src/shared/combatLoop");
const { action } = require("../src/services/realtime/normalLiveAction");

const now = 100000;
const state = { currentHp: 1800000, normalLive: { encounterKey: "rabbit-recovery-test", actors: {
  one: { id: "battle-one", hp: 1000, maxHp: 1000, active: true },
  two: { id: "battle-two", hp: 500, maxHp: 1000, active: true },
  down: { id: "battle-down", hp: 0, maxHp: 1000, active: false },
} } };
rabbit.startCast(state, 40, now - rabbit.DECLARE_MS - rabbit.POKE_MS);
assert.equal(rabbit.expire(state, now), true);
assert.equal(state.normalLive.actors.one.hp, 10);
assert.equal(state.normalLive.actors.two.hp, 10);
assert.equal(state.normalLive.actors.down.hp, 0);
assert.equal(rabbit.selfHealBlockedUntil(state, "one"), now + 30000);
assert.equal(rabbit.selfHealBlockedUntil(state, "down"), 0);
assert.equal(rabbit.isQuiet(state, now + 9999), true);
assert.equal(rabbit.isQuiet(state, now + 10000), false);
assert.equal(rabbit.view(state, now + 9999).quietRemainingMs, 1);
assert.equal(rabbit.view(state, now + 10000).quietRemainingMs, 0);

const player = { maxHp: 1000, atk: 200, def: 0, flatDef: 0, str: 20, agi: 1, vit: 10,
  int: 10, dex: 100, luk: 1, hit: 1000, dodge: 0, critRate: 0, combo: 0,
  dmgMin: 1, dmgMax: 1, weaponType: "sword_1h" };
const monster = { maxHp: 10000, atk: 300, def: 0, flatDef: 0, str: 1, agi: 1,
  vit: 1, int: 1, dex: 100, luk: 1, hit: 1000, dodge: 0, critRate: 0 };
const originalRandom = Math.random;
Math.random = () => .5;
try {
  const fight = options => runCombatLoop(player, monster, "爆走饅頭兔", monster.maxHp, 1,
    { equipped: {}, inventory: [], startPlayerHp: 500, skipMonsterAttack: true, ...options });
  const lifesteal = [{ key: "lifesteal", params: { value: 20 } }];
  assert.ok(fight({ playerActiveEffects: lifesteal }).lifestealDone > 0);
  const blocked = fight({ rabbitSelfHealBlocked: true, playerActiveEffects: lifesteal });
  assert.equal(blocked.finalPlayerHp, 500);
  assert.equal(blocked.lifestealDone, 0);
  const selfAura = { key: "party_heal", params: { mode: "flat", value: 250 }, sourceName: "自己", isSelfAura: true };
  const allyAura = { ...selfAura, sourceName: "隊友", isSelfAura: false, sourceDiscordId: "two" };
  assert.equal(fight({ rabbitSelfHealBlocked: true, partyEffects: [selfAura] }).finalPlayerHp, 500);
  assert.equal(fight({ rabbitSelfHealBlocked: true, partyEffects: [allyAura] }).finalPlayerHp, 750);
  assert.equal(fight({ partyEffects: [selfAura] }).finalPlayerHp, 750);

  const actor = { actorId: "one", actorName: "one", stats: player, monsterStats: monster,
    hp: 1000, maxHp: 1000, enemyTurns: 1, options: { playerLevel: 50, equipped: {} }, session: {} };
  const room = { zone: rabbit.ZONE, monster: { name: "爆走饅頭兔", calc: monster },
    members: new Map([["one", actor]]), riichiPulses: new Map(), companions: [] };
  const engine = { now: () => now + 9999, partyEffects: () => [] };
  state.normalLive.actors.one.hp = 1000;
  const quiet = action(engine, room, actor, state, true, { enemy: true, cooldowns: {}, triggerCounts: {} });
  assert.equal(quiet.damageTaken, 0);
  engine.now = () => now + 10000;
  const resumed = action(engine, room, actor, state, true, { enemy: true, cooldowns: {}, triggerCounts: {} });
  assert.ok(resumed.damageTaken > 0);
} finally { Math.random = originalRandom; }
console.log("PASS rabbit explosion: self healing blocked 30s, ally healing allowed, boss quiet 10s");
