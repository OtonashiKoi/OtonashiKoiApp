"use strict";
const assert = require("node:assert/strict");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const kill = require("../src/services/battle/monsterKillSettlement");

const previousKill = kill.handleMonsterKill;
let settlements = 0;
kill.handleMonsterKill = async ({ state }) => {
  settlements++;
  const lines = [];
  lines._perPidRewards = Object.fromEntries(state.participants.map(id => [id, { gold: 0, exp: 0, drops: [] }]));
  return lines;
};

async function main() {
  let state = { activeMonsterSeq: 1, normalLiveSpawnAt: 100, currentHp: 5,
    encounterCount: 1, encounterMonsterSeq: 1, damageMap: {}, participants: [] };
  let now = 1000;
  const stats = { atk: 10000, maxHp: 10000, agi: 1, dex: 20, level: 1,
    int: 0, def: 0, flatDef: 0, hit: 100, dodge: 0, crit: 0, dmgMin: 1, dmgMax: 1 };
  const monster = { id: "overkill-test", seq: 1, name: "低血量怪", zone: "normal",
    calc: { ...stats, atk: 30, maxHp: 5 } };
  const sc = { monsterService: {
    getState: async () => structuredClone(state),
    saveStateIfActiveMonster: async (next, zone, seq, expectedHp) => {
      if (zone !== "normal" || seq !== state.activeMonsterSeq || expectedHp !== state.currentHp) return false;
      state = structuredClone(next);
      return true;
    }
  } };
  const engine = new NormalLiveCombat({ now: () => now, auto: false, starterNpcs: false,
    scene: new ZoneCombatScene({ now: () => now, emit: () => {} }), emit: () => {} });
  const pending = engine.join({ sc, zone: "normal", monster, actorId: "A", actorName: "A",
    stats, monsterStats: monster.calc,
    options: { playerName: "A", playerLevel: 1, equipped: {}, inventory: [] } });
  pending.catch(() => {});
  await engine.queues.get("normal");
  now = 1300;
  await engine.advance("normal");
  assert.equal(state.currentHp, 0, "overkill must not turn into monster healing");
  assert.equal(state.damageMap.A.damage, 5, "damage credit stays capped by remaining HP");
  assert.equal(settlements, 1, "a lethal hit settles once");
  assert.equal((await pending).outcome, "win");
  console.log("PASS low-HP overkill kills once without phantom healing");
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => { kill.handleMonsterKill = previousKill; });
