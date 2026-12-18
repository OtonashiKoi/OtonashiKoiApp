"use strict";
const assert = require("node:assert/strict");
const rabbit = require("../src/shared/rabbitLiveEvent");
const { recoverNormalLive } = require("../src/services/realtime/normalLiveRecovery");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");

async function check(mark, elapsed, completedReceipt = false) {
  const now = 100000, zone = rabbit.ZONE;
  let state = { activeMonsterSeq: 1, currentHp: 4500000 * mark / 100,
    damageMap: { A: { damage: 12345 } }, participants: ["A"],
    normalLive: { encounterKey: "restart-test", actors: {
      A: { id: "battle-A", name: "A", hp: 800, maxHp: 1000, active: !completedReceipt, recovery: {},
        ...(completedReceipt ? { interruptedAt: now - 100 } : {}) },
    } } };
  if (mark === 40) rabbit.ensure(state).marks.push(70);
  const cast = rabbit.startCast(state, mark, now - elapsed);
  cast.pokes.A = 2;
  let progress = { inventory: [], normalLiveSessionReceipts: completedReceipt ? ["battle-A"] : [] };
  let saves = 0, progressWrites = 0;
  const sc = { monsterService: {
    getState: async () => structuredClone(state),
    saveStateIfActiveMonster: async next => { state = structuredClone(next); saves++; return true; },
  }, progressRepository: {
    findByPlayerId: async () => structuredClone(progress),
    updateFields: async (_, fields) => { Object.assign(progress, fields); progressWrites++; },
  } };
  const engine = new NormalLiveCombat({ now: () => now, auto: false, starterNpcs: false,
    scene: new ZoneCombatScene({ now: () => now, emit: () => {} }), emit: () => {} });
  const before = structuredClone(state);
  await recoverNormalLive(sc, engine, [zone], true);
  assert.equal(state.normalLive.rabbit.cast, null, "restart must persist cancellation without a room or a new join");
  assert.equal(rabbit.view(state, now).phase, "small");
  assert.equal(state.currentHp, before.currentHp);
  assert.deepEqual(state.damageMap, before.damageMap);
  assert.deepEqual(state.participants, before.participants);
  assert.equal(state.normalLive.actors.A.hp, 800, "restart must not apply an explosion to stopped players");
  assert.equal(state.normalLive.actors.A.active, false);
  assert.deepEqual(state.normalLive.rabbit.marks, mark === 40 ? [70, 40] : [70]);
  assert.equal(rabbit.nextThreshold(state, 4500000)?.mark ?? null, mark === 70 ? 40 : null);
  assert.deepEqual(state.normalLive.rabbit.lastCast, { id: cast.id, pokes: { A: 2 }, kind: "interrupted", at: now });
  assert.equal(rabbit.poke(state, "A", cast.id, now, 3).ok, false);
  assert.equal(rabbit.expire(state, now + 60000), false);
  const writes = { saves, progressWrites };
  await recoverNormalLive(sc, engine, [zone], true);
  assert.deepEqual({ saves, progressWrites }, writes, "repeated recovery must not repeat state or resource writes");
}
(async () => {
  for (const mark of [70, 40]) for (const elapsed of [1000, 5000, 60000]) await check(mark, elapsed);
  await check(40, 60000, true);
  console.log("PASS rabbit restart recovery: declaration, casting, expired, both thresholds, already interrupted, HP/damage/resources preserved, idempotent");
})().catch(error => { console.error(error); process.exitCode = 1; });
