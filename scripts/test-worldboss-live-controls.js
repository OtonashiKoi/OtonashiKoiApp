"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs"), crypto = require("node:crypto");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const controls = require("../src/services/realtime/liveControlGauges");
const { runCombatLoop } = require("../src/shared/combatLoop");
const zones = ["event_boss_hutao_preview", "event_boss_rabbit_preview", "metal_throne", "hellfire_depths"];
const stats = { atk: 10, maxHp: 100000, str: 0, agi: 1, vit: 0, int: 0, dex: 100,
  luk: 0, level: 65, hit: 100, dodge: 0, crit: 0, combo: 0, def: 0, flatDef: 0,
  dmgMin: 1, dmgMax: 1, weaponType: "sword" };
function fixture(zone) {
  let now = 1000, reject = false;
  let state = { activeMonsterSeq: 1, normalLiveSpawnAt: now, currentHp: 6000000, damageMap: {}, participants: [] };
  const progress = new Map(), receipts = new Map();
  const monster = { id: "control-fixture", seq: 1, name: "控制驗收王", zone, isBoss: true,
    calc: { ...stats, atk: 100, maxHp: 6000000 } };
  const sc = {
    worldBossRepository: { getEventChoice: async () => null, replaceEventChoice: async () => true, finishEventChoice: async () => {} },
    hutaoEventService: { ensureRun: async () => ({ resolvedMarks: [], blocking: false, effect: null }) },
    worldBossServiceFor: () => ({ getConfig: async () => ({ enabled: true, phaseConfig: [] }),
      getConfigWithStatus: async () => ({ state: {}, config: { enabled: true }, status: { canChallenge: true } }),
      resolvePhase: () => ({ phase: 1, atkMultiplier: 1, defMultiplier: 1 }),
      startBossBattleIfNeeded: async () => ({ justStarted: true }), markBossWiped: async () => ({}) }),
    progressRepository: { findByPlayerId: async id => structuredClone(progress.get(id)),
      updateFields: async (id, fields) => Object.assign(progress.get(id), structuredClone(fields)) },
    rewardService: { grantCurrency: async input => { receipts.set(input.sourceRef, input); return input; } },
    monsterService: { getState: async () => structuredClone(state), listMonsters: async () => [monster],
      saveStateIfActiveMonster: async (next, key, seq, hp) => {
        if (reject || key !== zone || seq !== state.activeMonsterSeq || hp !== state.currentHp) return false;
        state = structuredClone(next); return true;
      } },
  };
  const scene = new ZoneCombatScene({ now: () => now, emit: () => {} });
  const engine = new NormalLiveCombat({ now: () => now, auto: false, starterNpcs: false, scene, emit: () => {} });
  async function join(id, kind) {
    progress.set(id, { playerId: id, activeCharacterSlot: 1, seasonKey: "test", inventory: [] });
    const job = kind === "stun" ? "job_dwarflord_t2_v1" : kind === "freeze" ? "job_elementalist_t2_v1" : null;
    engine.join({ sc, zone, monster, actorId: id, actorName: id, stats, monsterStats: monster.calc,
      options: { playerName: id, playerLevel: 65, zone, monsterIsBoss: true, part: "head",
        stance: kind === "freeze" ? "frost" : undefined,
        equipped: job ? { job_eq: { itemId: job } } : {} } }).catch(() => {});
    await engine.queues.get(zone);
    assert.ok(engine.players.get(id)?.id, "admission succeeds");
  }
  async function attack(id, at) {
    now = at; const room = engine.zones.get(zone);
    room.enemyAt = Infinity;
    for (const a of room.members.values()) a.attackAt = a.actorId === id ? at : Infinity;
    await engine.advance(zone);
  }
  async function enemy(at) {
    now = at; const room = engine.zones.get(zone); room.enemyAt = at;
    for (const a of room.members.values()) a.attackAt = Infinity;
    await engine.advance(zone);
  }
  return { engine, scene, join, attack, enemy, state: () => state, reject: () => reject = true,
    close: () => engine.failRoom(engine.zones.get(zone), Error("fixture done")) };
}
const report = { seed: 937451, source: "current-code, isolated in-memory persistence; no production player writes", checks: [] };
async function check(name, work) {
  try { await work(); report.checks.push({ name, passed: true }); console.log("PASS", name); }
  catch (error) { report.checks.push({ name, passed: false, error: error.stack }); console.error("FAIL", name, error.stack); }
}
(async () => {
  const originalRandom = Math.random; Math.random = () => .5;
  try {
    for (const zone of zones) for (const kind of ["stun", "freeze"]) {
      await check(`${zone} ${kind}: 300 actual hits, existing/late peers, expiry, immunity, CAS scene`, async () => {
        const f = fixture(zone);
        try {
          await f.join("source", kind); await f.join("peer");
          for (let i = 1; i <= 299; i++) await f.attack("source", 1000 + i);
          assert.equal(f.state().liveControlGauges[kind].value, 299);
          assert.equal(controls.active(f.state(), 1299).active, false);
          await f.attack("source", 1300);
          const gauge = f.state().liveControlGauges[kind];
          assert.equal(gauge.activeUntil, 21300); assert.equal(gauge.immuneUntil, 141300);
          assert.equal(gauge.windowContributors.source.amount, 300);
          assert.deepEqual(f.scene.publicSnapshot(f.scene.scenes.get(zone)).controlGauges, f.state().liveControlGauges);
          const hp = f.state().normalLive.actors.peer.hp;
          await f.enemy(1301); assert.equal(f.state().normalLive.actors.peer.hp, hp);
          await f.join("late");
          await f.enemy(21300 - 1); assert.equal(f.state().normalLive.actors.late.hp, stats.maxHp);
          assert.equal(f.state().liveControlGauges[kind].activeUntil, 21300, "joining never extends the control");
          await f.enemy(21300); assert.ok(f.state().normalLive.actors.peer.hp < hp, "expiry resumes real damage");
          await f.attack("source", 21301); assert.equal(f.state().liveControlGauges[kind].value, 0);
          await f.attack("source", 141300); assert.equal(f.state().liveControlGauges[kind].value, 1);
        } finally { f.close(); }
      });
      await check(`${zone} ${kind}: failed CAS cannot publish full bar`, async () => {
        const f = fixture(zone);
        await f.join("source", kind);
        f.state().liveControlGauges[kind].value = 299;
        const revision = f.scene.publicSnapshot(f.scene.scenes.get(zone)).revision;
        f.reject(); await f.attack("source", 1300);
        assert.equal(f.state().liveControlGauges[kind].value, 299);
        assert.equal(f.state().liveControlGauges[kind].activeUntil, 0);
        assert.equal(f.scene.publicSnapshot(f.scene.scenes.get(zone)).revision, revision);
      });
    }
    await check("wolf ultimate and existing DOT cannot consume HP or shield during control", async () => {
      const enemy = { ...stats, atk: 100, maxHp: 6000000 };
      for (const active of [false, true]) {
        const result = runCombatLoop(stats, enemy, "地獄狼牙王", 6000000, 15, {
          startPlayerHp: stats.maxHp, startMonsterHp: 6000000, actionSession: {}, liveNormalCombat: true, zone: "hellfire_depths", monsterIsBoss: true,
          skipPlayerAttack: true, hellfangUltimate: true, liveControlActive: active,
          liveBarrierMageShield: 50,
          playerActiveEffects: [{ key: "burn", params: { value: 100, duration: { mode: "turns", value: 3 } }, appliedAt: 0 }],
        });
        if (active) { assert.equal(result.finalPlayerHp, stats.maxHp); assert.equal(result.damageTaken, 0); assert.equal(require("../src/services/realtime/liveBarrierMage").remaining(result.playerActiveEffects), 50); }
        else assert.ok(result.finalPlayerHp < stats.maxHp);
      }
    });
    if (process.env.CONTROL_SNAPSHOT) await check("current production monster snapshot: controlled attacks preserve HP and shield", async () => {
      const bytes = fs.readFileSync(`${process.env.CONTROL_SNAPSHOT}/monsters.bson`), monsters = [];
      for (let offset = 0; offset < bytes.length;) {
        const length = bytes.readInt32LE(offset);
        monsters.push(require("mongodb").BSON.deserialize(bytes.subarray(offset, offset + length))); offset += length;
      }
      const { effectiveCalc } = require("../src/services/monster/monsterService");
      for (const zone of zones) {
        const monster = monsters.find(m => m.zone === zone && m.isBoss);
        assert.ok(monster, `production monster exists for ${zone}`);
        const calc = effectiveCalc(monster);
        for (const style of ["stun", "freeze"]) {
          const result = runCombatLoop(stats, calc, monster.name, calc.maxHp, 15, {
            startPlayerHp: stats.maxHp, startMonsterHp: 6000000, actionSession: {}, liveNormalCombat: true, liveControlActive: true, teamStunStyle: style,
            liveBarrierMageShield: 50, zone, monsterIsBoss: true, skipPlayerAttack: true,
            monsterEquipped: monster.equipped || {},
          });
          assert.equal(result.finalPlayerHp, stats.maxHp);
          assert.equal(require("../src/services/realtime/liveBarrierMage").remaining(result.playerActiveEffects), 50);
        }
      }
      report.snapshot = JSON.parse(fs.readFileSync(`${process.env.CONTROL_SNAPSHOT}/snapshot.json`));
    });
  } finally { Math.random = originalRandom; }
  report.hashes = Object.fromEntries(["src/services/realtime/liveControlGauges.js", "src/services/realtime/normalLiveCombat.js", "src/shared/combatLoop.js"]
    .map(file => [file, crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex")]));
  if (process.env.CONTROL_REPORT) fs.writeFileSync(process.env.CONTROL_REPORT, JSON.stringify(report, null, 2));
  if (report.checks.some(row => !row.passed)) process.exitCode = 1;
})();
