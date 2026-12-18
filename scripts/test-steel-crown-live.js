"use strict";
const assert = require("node:assert/strict");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const zone = "metal_throne";
Math.random = () => 0.5;
let now = 1000, state = { activeMonsterSeq: 1, normalLiveSpawnAt: 1000,
  currentHp: 6000000, damageMap: {}, participants: [] }, rejectCas = false;
const progress = new Map(), gold = new Map(), receipts = new Map();
const playerStats = { atk: 100, maxHp: 10000, str: 0, agi: 1, vit: 0, int: 0,
  dex: 100, luk: 0, level: 65, hit: 100, dodge: 0, crit: 0, combo: 0,
  def: 0, flatDef: 0, dmgMin: 1, dmgMax: 1 };
const monster = { id: "metal-steel-crown", seq: 1, name: "赫鋼", zone, isBoss: true,
  calc: { ...playerStats, atk: 50, maxHp: 6000000 } };
const sc = {
  progressRepository: {
    findByPlayerId: async id => structuredClone(progress.get(id)),
    updateFields: async (id, fields) => Object.assign(progress.get(id), structuredClone(fields)),
  },
  monsterService: {
    getState: async () => structuredClone(state),
    listMonsters: async () => [monster],
    saveStateIfActiveMonster: async (next, z, seq, hp) => {
      if (rejectCas || z !== zone || seq !== state.activeMonsterSeq || hp !== state.currentHp) return false;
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
async function join(id) {
  progress.set(id, { playerId: id, activeCharacterSlot: 1, seasonKey: "test", combatPotionPlan: {}, inventory: [] });
  gold.set(id, 200000);
  const promise = engine.join({ sc, zone, monster, actorId: id, actorName: id,
    stats: playerStats, monsterStats: monster.calc,
    options: { playerName: id, playerLevel: 65, monsterIsBoss: true, zone, equipped: {} } });
  promise.catch(() => {});
  await engine.queues.get(zone);
  assert.equal(gold.get(id), 100000);
  return { promise };
}
(async () => {
  const a = await join("A"), b = await join("B"), c = await join("C");
  const d = await join("D"), e = await join("E"), f = await join("F");
  const room = engine.zones.get(zone);
  for (const actor of room.members.values()) actor.attackAt = Number.MAX_SAFE_INTEGER;
  state.currentHp = 4199999;
  state.damageMap = { A: { damage: 300000 }, B: { damage: 200000 }, C: { damage: 100000 },
    D: { damage: 90000 }, E: { damage: 80000 }, F: { damage: 70000 } };
  room.enemyAt = now = 4000;
  await engine.advance(zone);
  assert.deepEqual(state.normalLive.steelCrownSeal.snapshots[2], ["A", "B", "C", "D", "E", "F"]);
  assert.equal(state.normalLive.steelCrownActions, 1, "one shared boss action is counted across the party");
  room.enemyAt = now = 7000;
  const beforeLockHp = state.normalLive.actors.A.hp;
  const beforeHelperHp = state.normalLive.actors.C.hp;
  await engine.advance(zone);
  const second = state.normalLive.steelCrownSeal.casts[2];
  assert.equal(state.normalLive.steelCrownActions, 2);
  assert.equal(second.targetId, "A");
  assert.deepEqual(second.targetIds, ["A", "B"], "six damage dealers lock the leading two players");
  assert.equal(second.endsAt, 37000);
  assert.equal(state.normalLive.actors.A.hp, beforeLockHp, "immunity starts on the cast's first pulse");
  assert.ok(state.normalLive.actors.C.hp < beforeHelperHp, "unlocked teammates still take damage");
  assert.equal(scene.publicSnapshot(scene.scenes.get(zone)).steelCrownSeal.cast.targetId, "A");
  assert.equal(scene.publicSnapshot(scene.scenes.get(zone)).events.filter(e => e.fx === "steel-crown-lock").length, 1);
  room.enemyAt = Number.MAX_SAFE_INTEGER;
  room.members.get("A").attackAt = now = 7200;
  const sealedHp = state.currentHp;
  await engine.advance(zone);
  assert.equal(state.currentHp, sealedHp, "sealed target cannot attack");
  await assert.rejects(engine.clickSteelSeal("A", second.id, "target-click-1"), /隊友/);
  await assert.rejects(engine.clickSteelSeal("B", second.id, "target-click-2"), /隊友/);
  rejectCas = true;
  await assert.rejects(engine.clickSteelSeal("C", second.id, "failed-cas-1"), /更新中/);
  assert.equal(state.normalLive.steelCrownSeal.casts[2].clicks, 0);
  rejectCas = false;
  for (let n = 0; n < 15; n++) {
    now += 200;
    await engine.clickSteelSeal(n % 2 ? "C" : "D", second.id, `phase2-click-${n}`);
  }
  assert.equal(state.normalLive.steelCrownSeal.casts[2].status, "released");
  assert.equal(state.normalLive.steelCrownSeal.casts[2].clicks, 15);
  room.members.get("A").attackAt = now + 1;
  now += 1;
  const attacksBeforeRelease = room.members.get("A").attacks;
  await engine.advance(zone);
  assert.equal(room.members.get("A").attacks, attacksBeforeRelease + 1, "released target takes its next attack turn");
  assert.ok(state.currentHp <= sealedHp, "release cannot heal the boss");
  const releasedHp = state.normalLive.actors.A.hp;
  room.enemyAt = now = 10400;
  await engine.advance(zone);
  assert.ok(state.normalLive.actors.A.hp < releasedHp, "release immediately ends immunity in the resumed session");
  assert.equal(gold.get("B"), 100000);
  state.currentHp = 1799999;
  state.damageMap.B.damage = 600000;
  room.enemyAt = now = 11000;
  await engine.advance(zone);
  assert.deepEqual(state.normalLive.steelCrownSeal.snapshots[3], ["B", "A", "C", "D", "E", "F"]);
  room.enemyAt = now = 14000;
  await engine.advance(zone);
  assert.equal(state.normalLive.steelCrownSeal.casts[3].targetId, "B");
  assert.deepEqual(state.normalLive.steelCrownSeal.casts[3].targetIds, ["B", "A"]);
  assert.equal(scene.publicSnapshot(scene.scenes.get(zone)).steelCrownSeal.targetBasis, "第一、二階段累積傷害排名前 1/3");
  for (const actor of room.members.values()) actor.attackAt = Number.MAX_SAFE_INTEGER;
  for (const id of ["A", "B"]) { state.normalLive.actors[id].hp = 1; room.members.get(id).hp = 1; }
  room.enemyAt = now = state.normalLive.steelCrownSeal.casts[3].endsAt - 1;
  await engine.advance(zone);
  assert.equal(state.normalLive.actors.A.hp, 1, "even 1 HP survives the final pre-deadline enemy pulse");
  assert.equal(state.normalLive.actors.B.hp, 1, "all locked targets are immune");
  room.enemyAt = Number.MAX_SAFE_INTEGER;
  now = state.normalLive.steelCrownSeal.casts[3].endsAt;
  await engine.advance(zone);
  assert.equal(state.normalLive.steelCrownSeal.casts[3].status, "failed");
  assert.equal(state.normalLive.actors.B.hp, 0, "a failed seal kills the target in persisted battle state");
  assert.equal(state.normalLive.actors.A.hp, 0, "the same failed seal also kills the second target");
  assert.equal(state.normalLiveDeath.B.kind, "steel_seal_failed");
  assert.equal(room.members.get("B").hp, 0, "runtime actor follows the committed death");
  assert.equal(scene.publicSnapshot(scene.scenes.get(zone)).actors.find(a => a.actorId === "B").baseHp, 0);
  await assert.rejects(engine.clickSteelSeal("A", state.normalLive.steelCrownSeal.casts[3].id, "late-click-1"), /已結束/);
  engine.failRoom(room, new Error("fixture complete"));
  await Promise.allSettled([a.promise, b.promise, c.promise, d.promise, e.promise, f.promise]);
  console.log("PASS: durable steel co-op admission, top-third multi-lock, shared casts, CAS clicks, 15-click release and lethal timeout");
})().catch(error => { console.error(error); process.exitCode = 1; });
