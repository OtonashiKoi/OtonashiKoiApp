"use strict";
const { encounterCount, remaining } = require("./encounterGroup");
const { isWorldBossZone } = require("../services/worldBoss/worldBossService");

function recordDefeatedUnits(state, monster, zone, beforeHp, totalHp) {
  if (monster.isBoss && isWorldBossZone(zone)) return;
  const size = encounterCount(state, monster);
  const unitHp = Math.max(1,totalHp / size);
  const before = remaining(beforeHp,unitHp,size);
  const after = remaining(state.currentHp,unitHp,size);
  if (after >= before) return;
  const alive = Object.entries(state.damageMap || {}).filter(([pid,entry]) => {
    const actor = state.normalLive?.actors?.[pid];
    const hp = actor?.hp ?? entry.rewardHp;
    return (entry.damage > 0 || entry.assist > 0) && !(hp <= 0);
  }).map(([pid])=>pid);
  // Indexed by unit: healing across a segment boundary cannot mint another reward.
  for (let i = size - before; i < size - after; i++) {
    (state.unitRewardEligibility ||= {})[i] ??= alive;
  }
}

function eligibleUnits(state,monster,zone,pid) {
  const size = encounterCount(state,monster);
  if (monster.isBoss && isWorldBossZone(zone)) return size;
  const hp = state.normalLive?.actors?.[pid]?.hp ?? state.damageMap?.[pid]?.rewardHp;
  let count = 0;
  for(let i=0;i<size;i++) {
    const recorded=state.unitRewardEligibility?.[i];
    if (recorded ? recorded.includes(pid) : !(hp <= 0)) count++;
  }
  return count;
}
module.exports={ recordDefeatedUnits, eligibleUnits };
