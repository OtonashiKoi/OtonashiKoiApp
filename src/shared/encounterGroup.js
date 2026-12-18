"use strict";

// One species per scene; each segment is one original monster, not a stronger template.
const NORMAL_ZONES = new Set(['beginner', 'normal', 'mid', 'ancient_city', 'mistwood', 'ancient_city_deep', 'dragon_realm', 'hellfire', 'metal_mine', 'snow_mountain']);
const STARTER_ZONES = new Set(['beginner', 'normal', 'mid', 'ancient_city']);
const LIVE_ZONES = new Set([...NORMAL_ZONES, 'event_boss_hutao_preview', 'event_boss_rabbit_preview','metal_throne','hellfire_depths', require('./christmasBosses').MIDNIGHT]);
function count(value, max = 5) { return Math.min(max, Math.max(1, Math.floor(Number(value) || 1))); }
function randomCount(max = 3, random = Math.random) { return 1 + Math.min(max - 1, Math.max(0, Math.floor(random() * max))); }
function encounterCount(state, monster) {
  if (monster?.isBoss || !NORMAL_ZONES.has(monster?.zone)) return 1;
  return Number(state?.encounterMonsterSeq) === Number(monster?.seq) ? count(state?.encounterCount, 3) : 1;
}
function expBonusPct(state, monster) { return (encounterCount(state, monster) - 1) * 10; }
function remaining(hp, unitHp, total = 5) { return Math.min(count(total), Math.max(0, Math.ceil(Math.max(0, Number(hp) || 0) / Math.max(1, Number(unitHp) || 1)))); }
function targetHp(hp, unitHp) { return Math.max(0, Number(hp) || 0) - Math.max(0, remaining(hp, unitHp) - 1) * Math.max(1, Number(unitHp) || 1); }
function spawnState(state, monster, random = Math.random, { zone = monster.zone, playerCount = 0 } = {}) {
  let n = 1;
  if (!monster.isBoss && NORMAL_ZONES.has(zone) && NORMAL_ZONES.has(monster.zone)) {
    if (STARTER_ZONES.has(zone) && playerCount <= 1) {
      const roll = random();
      if (roll >= 0.95) n = 3;
      else if (roll >= 0.80) n = 2;
    } else {
      n = randomCount(3, random);
    }
  }
  const maxHp = Math.max(1, Number(monster.calc.maxHp)) * n;
  return { ...state, unitRewardEligibility: {}, encounterCount: n, encounterMonsterSeq: monster.seq, currentHp: maxHp, coopMaxHp: maxHp, coopHpMonsterSeq: monster.seq };
}
module.exports = { STARTER_ZONES, NORMAL_ZONES, LIVE_ZONES, count, randomCount, encounterCount, expBonusPct, remaining, targetHp, spawnState };
