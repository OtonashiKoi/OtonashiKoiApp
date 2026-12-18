"use strict";
const { randomUUID } = require("node:crypto");
const { withPlayerProgressLock } = require("../progress/progressLocks");
const { clearCurrentCache } = require("../../adapters/mongo/requestCache");
const rules = require("../../shared/seasonPotions");
const rabbit = require("../../shared/rabbitLiveEvent");
const potions = require("./liveBattlePotions");

// The zone queue serializes manual uses and attacks. Keep inventory stable from
// selecting the carried stack through writing the ordinary durable potion receipt.
async function resolve(engine, room, state, member, attack) {
  const id = member.actorId;
  const actor = state.normalLive.actors[id];
  const settings = actor?.potionSettings;
  const now = engine.now();
  if (!settings?.autoHeal || !actor.active || actor.hp <= 0 ||
      now < Math.max(actor.potionUseUntil || 0, actor.potionTargetUntil || 0) ||
      !actor.potionPouch?.some(s => s.itemId === settings.healItem && s.remaining > 0) ||
      (room.zone === rabbit.ZONE && rabbit.selfHealBlockedUntil(state, id) > now)) return attack();

  return withPlayerProgressLock(id, async () => {
    clearCurrentCache();
    const progress = await room.sc.progressRepository.findByPlayerId(id);
    if (!progress || actor.seasonKey !== progress.seasonKey || Number(actor.slot || 1) !== Number(progress.activeCharacterSlot || 1) || !potions.carriedSource(actor, settings.healItem, progress)) return attack();
    const item = require("../../bot/handlers/towerHandlers").TOWER_POTION_IDS[settings.healItem];
    let dose;
    const result = attack((hp, maxHp, round, logs) => {
      if (dose || hp <= 0 || hp * 100 > maxHp * settings.threshold) return hp;
      const after = potions.restoredHp(item, hp, maxHp);
      dose = { hp, maxHp };
      logs.push(`🧪 ${item.name}回復 ${after - hp} HP（你剩 ${after} HP）`);
      return after;
    });
    if (dose) {
      const saved = await potions.use(engine, room, id, { battleId:member.id, targetId:id,
        itemId:settings.healItem, operationId:randomUUID() }, dose);
      const owner = saved.normalLive.actors[id];
      actor.potionPouch = owner.potionPouch;
      actor.potionUseUntil = owner.potionUseUntil;
      actor.potionTargetUntil = owner.potionTargetUntil;
      state.livePotionReceipts = saved.livePotionReceipts;
    }
    return result;
  });
}
module.exports = { resolve };
