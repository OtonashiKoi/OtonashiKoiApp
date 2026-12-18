"use strict";
const assert = require("node:assert/strict");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const wolf = require("../src/services/realtime/hellfangLiveCombat");
const rules = require("../src/services/battle/bossMechanics");
const zone = wolf.ZONE;
const stats = { atk: 1000, maxHp: 100000, str: 50, agi: 40, vit: 30, int: 10,
  dex: 100, luk: 0, level: 65, hit: 100, dodge: 0, crit: 0, combo: 0,
  def: 0, flatDef: 0, dmgMin: 1, dmgMax: 1, weaponType: "sword" };
const monster = { id: "wolf", seq: 1, name: "狼王", zone, isBoss: true, entryFee: 0,
  calc: { ...stats, atk: 315, agi: 20, maxHp: 4000000, flatDef: 30, def: 70 } };
const phases = [{ phase: 1, atkMultiplier: 1, defMultiplier: 1 },
  { phase: 2, atkMultiplier: 1.35, defMultiplier: 1.15 },
  { phase: 3, atkMultiplier: 1.75, defMultiplier: 1.3, agiBonus: 50 }];
const realRandom = Math.random; Math.random = () => .5;
async function fixture(part, phase = phases[0], frenzy = false) {
  let now = 1000;
  let state = { activeMonsterSeq: 1, normalLiveSpawnAt: now, currentHp: 4000000,
    worldBossPartsHp: rules.createWorldBossPartHpTemplate(4000000, zone), damageMap: {}, participants: [] };
  if (frenzy) { state.worldBossPartsHp.head = 0; state.worldBossPartsHp.upper_body = 0;
    state.currentHp = rules.sumWorldBossPartHp(state.worldBossPartsHp); }
  let currentPhase = phase;
  const service = { getConfig: async () => ({ enabled: true }),
    getConfigWithStatus: async () => ({ status: { canChallenge: true } }),
    resolvePhase: () => currentPhase, startBossBattleIfNeeded: async () => ({}) };
  const sc = { worldBossServiceFor: () => service,
    progressRepository: { findByPlayerId: async () => ({ inventory: [], activeCharacterSlot: 1 }), updateFields: async () => {} },
    monsterService: { getState: async () => structuredClone(state),
      saveStateIfActiveMonster: async next => { state = structuredClone(next); return true; } } };
  const preparedMonster = rules.applyWorldBossPhaseModifiers(
    rules.applyWorldBossTargetToMonster(monster.calc, {}, part, zone).monsterStats, phase);
  const mods = rules.hellfangBossPhaseMods(state);
  preparedMonster.dodge += mods.dodgeBonus;
  preparedMonster.finalDamageMultiplier = mods.dmgMult;
  const input = wolf.entryInput(zone, {
    stats: rules.applyWorldBossTargetToPlayerStats(stats, part, zone).stats,
    monsterStats: preparedMonster, options: { part, equipped: {}, playerLevel: 65, monsterEquipped: { special_1: { monsterCardSkill: { chance: 100 } } } }
  }, { stats, monsterStats: monster.calc, monsterEquipped: {} });
  const engine = new NormalLiveCombat({ now: () => now, auto: false, starterNpcs: false,
    scene: new ZoneCombatScene({ now: () => now, emit: () => {} }), emit: () => {} });
  const pending = engine.join({ sc, zone, monster, actorId: "A", actorName: "A", ...input }); pending.catch(() => {});
  await engine.queues.get(zone);
  const room = engine.zones.get(zone), actor = room.members.get("A");
  assert.equal(actor.stats.atk, 1000); assert.equal(actor.monsterStats.atk, 315);
  assert.equal(actor.monsterStats.flatDef, 30); assert.deepEqual(actor.options.monsterEquipped, {});
  return { engine, room, actor, state: () => state, pending, setPhase: next => { currentPhase = next; }, select: async target => {
    await engine.selectHellfangPart("A", actor.id, target);
  }, action: () => engine.action(room, actor, state, false),
  values: () => wolf.combatOptions(room, actor, state, now, actor.stats, actor.monsterStats, { monsterEquipped: {} }) };
}
(async () => {
  const untouched = { stats, monsterStats: monster.calc, options: {} };
  assert.equal(wolf.entryInput("metal_throne", untouched, {}), untouched, "other bosses retain admission behavior");
  for (const phase of phases) {
    const f = await fixture("legs", phase), head = await fixture("head", phase);
    assert.equal(f.values().monsterStats.atk, Math.round(Math.round(315 * 1.3) * phase.atkMultiplier));
    f.action(); await f.select("lower_body");
    assert.equal(f.values().stats.atk, 800); assert.equal(f.values().monsterStats.flatDef, 48);
    f.action(); await f.select("head");
    assert.equal(f.values().stats.atk, 1000); assert.equal(f.values().monsterStats.flatDef, 30);
    assert.equal(f.values().monsterStats.atk, Math.round(315 * phase.atkMultiplier));
    assert.equal(f.action().totalDamage, head.action().totalDamage, "switching restores real attack damage to clean head admission");
    for (const x of [f, head]) { x.engine.failRoom(x.room, Error("fixture complete")); await Promise.allSettled([x.pending]); }
  }
  const transition = await fixture("head");
  transition.action();
  for (const phase of phases.slice(1)) { transition.setPhase(phase); assert.equal(transition.values().monsterStats.atk, Math.round(315 * phase.atkMultiplier)); transition.action(); }
  transition.engine.failRoom(transition.room, Error("fixture complete")); await Promise.allSettled([transition.pending]);
  const f = await fixture("tail", phases[1], true);
  assert.equal(f.values().stats.atk, 800); assert.equal(f.values().monsterStats.flatDef, 48);
  assert.equal(f.values().monsterStats.dodge, monster.calc.dodge + 40);
  assert.equal(f.values().monsterStats.finalDamageMultiplier, .5);
  f.engine.failRoom(f.room, Error("fixture complete")); await Promise.allSettled([f.pending]);
  console.log("PASS: raw live admission, three phases once, real attacks after leg/body/head switching, frenzy once, other bosses unchanged");
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { Math.random = realRandom; });
