"use strict";
const { randomUUID } = require("node:crypto");
const { withPlayerProgressLock } = require("../progress/progressLocks");
const { beforeEntry } = require("../realtime/potionPreparation");
const { validate } = require("../realtime/liveBattlePotions");
const { clearCurrentCache } = require("../../adapters/mongo/requestCache");
const { calculateBattleTickMs } = require("../../shared/battleTiming");
const { runCombatLoop } = require("../../shared/combatLoop");
const rules = require("../../shared/seasonPotions");
const { isWorldBossZone } = require("../worldBoss/worldBossService");

// Web and personal encounters read the same equipped boss skill card, including older catalog entries.
async function monsterEquipment(monster) {
  const own = monster.equipment?.special_1;
  if (own?.monsterCardSkill?.key) return { special_1: own };
  try {
    const db = await require("../../adapters/mongo/createMongoClient").getMongoDb();
    const monsterCard = await db.collection("items").findOne({
      name: { $regex: monster.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '卡' },
      equipSlot: 'special'
    });
    return monsterCard ? { special_1: monsterCard } : {};
  } catch { return {}; }
}

async function fight(sc, playerId, zone, initial, stats, monsterStats, name, hp, rounds, options) {
  if (!isWorldBossZone(zone)) return runCombatLoop(stats,monsterStats,name,hp,rounds,options);
  const party = await require('../companion/worldBossTurns').prepare(sc,playerId,initial,stats,monsterStats,name,hp,options);
  function run(heal) {
    const result = runCombatLoop({...stats},monsterStats,name,hp,rounds,{...options,worldBossParty:party,partyActorId:playerId,onEffectiveHeal:party?.creditHealing,turnPotionHeal:heal,hitPotionHeal:heal});
    if (party) {
      result.ownedCompanionIds = party.ids;
      if (options.recordCompanionFrames) result.companionFrames = party.finish();
    }
    return result;
  }
  const prepared = await beforeEntry(sc,playerId,randomUUID(),initial);
  const prefs = rules.settings(prepared);
  if (!prefs.autoHeal || !rules.plan(prepared)[prefs.healItem]) return run();

  return withPlayerProgressLock(playerId, async () => {
    clearCurrentCache();
    const p = await sc.progressRepository.findByPlayerId(playerId);
    const { autoHeal, healItem, threshold } = rules.settings(p);
    const pouch = validate(rules.plan(p),rules.supplies(p),{allowShortage:true}).filter(e=>e.itemId===healItem);
    if (!autoHeal || !pouch.length) return run();
    const item = require("../../bot/handlers/towerHandlers").TOWER_POTION_IDS[healItem];
    const consumed = new Map();
    let availableAt = 0;
    const tick = calculateBattleTickMs(stats.agi || 1);
    function heal(current, maximum, round, logs) {
      if (current <= 0 || current * 100 > maximum * threshold || round * tick < availableAt) return current;
      const slot = pouch.find(e=>e.remaining>0);
      if (!slot) return current;
      slot.remaining--;
      consumed.set(slot.uuid,(consumed.get(slot.uuid)||0)+1);
      availableAt = round * tick + 10000;
      const value = item.effect.type === "tower_heal_flat" ? item.effect.value : Math.round(maximum*item.effect.value/100);
      const next = Math.min(maximum,current+value);
      logs.push(`🧪 ${item.name}回復 ${next-current} HP（你剩 ${next} HP）`);
      return next;
    }
    const result = run(heal);
    if (!consumed.size) return result;
    for (let attempt=0;attempt<4;attempt++) {
      clearCurrentCache();
      const fresh = await sc.progressRepository.findByPlayerId(playerId);
      if (p.seasonKey !== fresh.seasonKey || p.activeCharacterSlot !== fresh.activeCharacterSlot) break;
      const inventory = structuredClone(fresh.inventory||[]);
      let gift = rules.starterCount(fresh);
      for (const [uuid, count] of consumed) {
        if (uuid === rules.STARTER && gift >= count) { gift -= count; continue; }
        const index = inventory.findIndex(e=>!e.locked && e.uuid===uuid && e.itemId===healItem);
        const owned = index < 0 ? 0 : (inventory[index].stackCount || 1);
        if (owned < count) throw Object.assign(new Error("帶入藥水已變更，請重新出戰"),{status:409});
        if (owned === count) inventory.splice(index,1);
        else inventory[index].stackCount = owned-count;
      }
      const next = {...fresh,inventory,starterPotionSeason:fresh.seasonKey,starterPotionsLeft:gift,
        updatedAt:new Date(Math.max(Date.now(),(Date.parse(fresh.updatedAt)||0)+1)).toISOString()};
      if (await sc.progressRepository.saveIfUnchanged(next,fresh.updatedAt)) return result;
    }
    throw Object.assign(new Error("藥水庫存已變更，請重新出戰"),{status:409});
  });
}
module.exports = { fight, monsterEquipment };
