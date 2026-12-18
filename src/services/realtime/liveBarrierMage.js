"use strict";

const { resolveJobKey } = require("../../shared/jobAdvancement");

const COOLDOWN_MS = 25_000;
const EFFECT_SOURCE = "live_barrier_mage";
const fail = (message, status = 409) => Object.assign(new Error(message), { status, statusCode: status });
const shieldAmount = stats => Math.max(0, Math.round((Number(stats?.int) || 0) * 25));

function shieldEffect(amount) {
  return { key: "shield", params: { amount, value: amount, mode: "flat" }, sourceType: EFFECT_SOURCE, sourceId: EFFECT_SOURCE };
}

function syncEffect(effects, amount) {
  const next = (Array.isArray(effects) ? effects : []).filter(e => e?.sourceType !== EFFECT_SOURCE);
  if (amount > 0) next.push(shieldEffect(amount));
  return next;
}

function remaining(effects) {
  const effect = (effects || []).find(e => e?.sourceType === EFFECT_SOURCE);
  return Math.max(0, Math.round(Number(effect?.params?.amount ?? effect?.params?.value) || 0));
}

async function cast(engine, actorId, battleId, operationId) {
  const actor = engine.players.get(actorId);
  if (!actor || actor.joining || actor.id !== battleId) throw fail("這場戰鬥已結束或已換場");
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(String(operationId || ""))) throw fail("技能操作識別碼不正確", 400);
  if (resolveJobKey(actor.options?.equipped?.job_eq) !== "barrier_mage") throw fail("目前職業無法施放結界展開", 403);
  return engine.serial(actor.initial.zone, async () => {
    const a = engine.players.get(actorId), room = engine.zones.get(actor.initial.zone);
    if (!a || a.id !== battleId || a.done || !room || room.closed) throw fail("這場戰鬥已結束或已換場");
    for (let attempt = 0; attempt < 6; attempt++) {
      let state = await room.sc.monsterService.getState(room.zone);
      if (state.pendingLivePotion) state = await require("./liveBattlePotions").recover(room, engine, state);
      const owner = state.normalLive?.actors?.[actorId];
      if (Number(state.activeMonsterSeq) !== room.seq || state.activeTransition || state.activeEvent || Number(state.currentHp) <= 0
        || owner?.id !== battleId || !owner.active || Number(owner.hp) <= 0 || a.hp <= 0) throw fail("倒地或戰鬥結束後不能施放結界展開");
      const old = (owner.barrierOperations || []).find(row => row.id === operationId);
      if (old) return old.result;
      const progress = await room.sc.progressRepository.findByPlayerId(actorId);
      if (owner.seasonKey !== progress?.seasonKey || Number(owner.slot || 1) !== Number(progress?.activeCharacterSlot || 1)) throw fail("人物或賽季已變更");
      const now = engine.now();
      if (now < Number(owner.barrierCooldownUntil || 0)) throw fail("結界展開冷卻中");
      const amount = shieldAmount(a.stats);
      const candidate = structuredClone(state), targets = [];
      for (const member of room.members.values()) {
        const saved = candidate.normalLive?.actors?.[member.actorId];
        if (member.done || member.hp <= 0 || !saved?.active || Number(saved.hp) <= 0 || saved.id !== member.id) continue;
        // A second cast refreshes this skill's shield. Other shields keep their own pools.
        saved.barrierMageShield = amount;
        targets.push({ actorId: member.actorId, name: member.actorName });
      }
      if (!targets.some(target => target.actorId === actorId)) throw fail("你目前不在共鬥中");
      const result = { liveBattleId: battleId, amount, cooldownUntil: now + COOLDOWN_MS, targets };
      const nextOwner = candidate.normalLive.actors[actorId];
      nextOwner.barrierCooldownUntil = result.cooldownUntil;
      nextOwner.barrierOperations = [...(owner.barrierOperations || []).slice(-31), { id: operationId, result }];
      if (!await room.sc.monsterService.saveStateIfActiveMonster(candidate, room.zone, room.seq, state.currentHp)) continue;
      engine.updateScene(room, candidate, [], []);
      return result;
    }
    throw fail("結界展開尚未存檔，請重試", 503);
  });
}

module.exports = { COOLDOWN_MS, EFFECT_SOURCE, shieldAmount, syncEffect, remaining, cast };
