"use strict";

const assert = require("node:assert/strict");
const { cast, remaining, shieldAmount } = require("../src/services/realtime/liveBarrierMage");
const { runCombatLoop } = require("../src/shared/combatLoop");
const { getBattleActions } = require("../src/shared/jobAdvancement");

async function main() {
  const now = 1_000_000, id = "healer-1", other = "fighter-2", battleId = "battle-123";
  const state = { activeMonsterSeq: 7, currentHp: 5000, normalLive: { actors: {
    [id]: { id: battleId, hp: 1000, active: true, seasonKey: "s", slot: 1 },
    [other]: { id: "battle-other", hp: 1000, active: true },
  } } };
  const members = new Map([
    [id, { id: battleId, actorId: id, actorName: "結界師", hp: 1000, stats: { int: 12 }, options: { equipped: { job_eq: { itemId: "job_barrier_mage_v1" } } } }],
    [other, { id: "battle-other", actorId: other, actorName: "隊友", hp: 1000 }],
  ]);
  const room = { zone: "normal", seq: 7, closed: false, members, sc: {
    monsterService: { getState: async () => structuredClone(state), saveStateIfActiveMonster: async candidate => { Object.assign(state, structuredClone(candidate)); return true; } },
    progressRepository: { findByPlayerId: async () => ({ seasonKey: "s", activeCharacterSlot: 1 }) },
  } };
  const engine = { now: () => now, players: new Map([[id, { ...members.get(id), initial: { zone: "normal" } }]]), zones: new Map([["normal", room]]), serial: async (_zone, work) => work(), updateScene: () => {} };
  assert.equal(shieldAmount({ int: 12 }), 300);
  assert.ok(getBattleActions({ itemId: "job_barrier_mage_v1" }).some(action => action.kind === "live_barrier"));
  assert.ok(getBattleActions({ itemId: "job_sanctum_t2_v1" }).some(action => action.kind === "live_barrier"));
  const first = await cast(engine, id, battleId, "operation-001");
  assert.equal(first.amount, 300);
  assert.deepEqual(first.targets.map(target => target.actorId), [id, other]);
  assert.equal(state.normalLive.actors[id].barrierMageShield, 300);
  assert.equal(state.normalLive.actors[other].barrierMageShield, 300);
  assert.deepEqual(await cast(engine, id, battleId, "operation-001"), first);
  await assert.rejects(cast(engine, id, battleId, "operation-002"), /冷卻/);
  members.get(other).hp = 0;
  state.normalLive.actors[other].hp = 0;
  const later = { ...engine, now: () => now + 25_000 };
  const second = await cast(later, id, battleId, "operation-003");
  assert.deepEqual(second.targets.map(target => target.actorId), [id]);

  const p = { maxHp: 1000, hp: 1000, atk: 1, def: 0, mdef: 0, agi: 1, int: 12, dex: 1, luk: 1, vit: 1, str: 1, hit: 100, dodge: 0, crit: 0, combo: 0, block: 0, weaponType: "staff_1h" };
  const m = { maxHp: 100000, hp: 100000, atk: 500, def: 0, mdef: 0, agi: 50, hit: 1000, dodge: 0, crit: 0, combo: 0, block: 0 };
  let absorbed = false;
  for (let attempt = 0; attempt < 20 && !absorbed; attempt++) {
    const options = { actionSession: {}, liveNormalCombat: true, equipped: { job_eq: { itemId: "job_barrier_mage_v1" } },
      partyEffects: [], playerActiveEffects: [], startPlayerHp: 1000, startMonsterHp: 100000,
      skipPlayerAttack: true, skipMonsterAttack: false, liveBarrierMageShield: first.amount, monsterActionRound: 1 };
    const result = runCombatLoop(p, m, "測試怪物", 100000, 15, options);
    absorbed = remaining(result.playerActiveEffects) < first.amount;
  }
  assert.ok(absorbed, "共鬥後續攻擊必須消耗結界展開護盾");
  console.log("PASS live barrier: targets, authority, cooldown, replay, absorption");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
