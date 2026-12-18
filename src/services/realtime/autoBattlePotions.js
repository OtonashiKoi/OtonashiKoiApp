"use strict";
const { randomUUID } = require("crypto");
const { use } = require("./liveBattlePotions");
const rabbit = require("../../shared/rabbitLiveEvent");

function choose(state, room, id, now) {
  const actors = state.normalLive?.actors || {};
  const owner = actors[id], prefs = owner?.potionSettings;
  if (!prefs || !owner.active || owner.hp <= 0 || now < (owner.potionUseUntil || 0)) return null;
  const has = itemId => owner.potionPouch?.some(e => e.itemId === itemId && e.remaining > 0);
  if (prefs.autoRevive && has(prefs.reviveItem)) {
    const down = [...room.members.values()].find(a => !a.done && actors[a.actorId]?.hp <= 0 &&
      now >= (actors[a.actorId].potionTargetUntil || 0));
    if (down) return { itemId:prefs.reviveItem, targetId:down.actorId };
  }
  if (prefs.autoHeal && has(prefs.healItem) && owner.hp * 100 <= owner.maxHp * prefs.threshold &&
      now >= (owner.potionTargetUntil || 0) && !(room.zone === rabbit.ZONE && rabbit.selfHealBlockedUntil(state,id) > now)) {
    return { itemId:prefs.healItem, targetId:id };
  }
  return null;
}

async function apply(engine, room, state) {
  for (const a of room.members.values()) {
    if (a.done) continue;
    const request = choose(state, room, a.actorId, engine.now());
    if (!request) continue;
    try {
      state = await use(engine, room, a.actorId, { ...request, battleId:a.id, operationId:randomUUID() });
    } catch (error) {
      if (![400,409].includes(error.statusCode || error.status)) throw error;
      state = await room.sc.monsterService.getState(room.zone);
      // Traded or discarded the carried stack during battle: stop retrying this slot.
      if (error.message === "帶入藥水已用完，途中不能補帶") {
        const owner = state.normalLive?.actors?.[a.actorId];
        if (owner?.id === a.id) {
          for (const entry of owner.potionPouch) if (entry.itemId === request.itemId) entry.remaining = 0;
          await room.sc.monsterService.saveStateIfActiveMonster(state,room.zone,room.seq,state.currentHp);
        }
      }
    }
  }
  return state;
}
module.exports = { apply, choose };
