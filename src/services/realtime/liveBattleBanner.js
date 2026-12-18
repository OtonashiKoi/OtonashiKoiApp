"use strict";
const { withPlayerProgressLock } = require("../progress/progressLocks");
const { resolveJobKey } = require("../../shared/jobAdvancement");
const ITEM_ID = "battle-banner", DURATION_MS = 30_000;
const fail = (message, status = 409) => Object.assign(new Error(message), { status, statusCode: status });
const quantity = entry => Math.max(1, Math.floor(Number(entry.stackCount) || 1));
const buffStats = (stats, until, now) => Number(until) > now ? { ...stats, atk: Math.round(stats.atk * 1.2), agi: Math.round(stats.agi * 1.2) } : stats;

async function recover(room, engine, state, rejectCancelled = false) {
  const op = state.pendingBattleBanner;
  if (!op) return state;
  try {
    await withPlayerProgressLock(op.ownerId, async () => {
      for (let attempt = 0; attempt < 8; attempt++) {
        const p = await room.sc.progressRepository.findByPlayerId(op.ownerId);
        if ((p?.battleBannerReceipts || []).includes(op.receipt)) return;
        if (p?.seasonKey !== op.seasonKey || Number(p?.activeCharacterSlot || 1) !== op.slot) throw fail("人物或賽季已變更");
        const inventory = structuredClone(p.inventory || []), index = inventory.findIndex(e => e.itemId === ITEM_ID && e.uuid === op.uuid);
        if (index < 0) throw fail("陣旗已不在背包");
        if (quantity(inventory[index]) === 1) inventory.splice(index, 1);
        else inventory[index].stackCount = quantity(inventory[index]) - 1;
        const next = { ...p, inventory, battleBannerReceipts: [...(p.battleBannerReceipts || []).slice(-99), op.receipt], updatedAt: new Date(engine.now()).toISOString() };
        if (await room.sc.progressRepository.saveIfUnchanged(next, p.updatedAt)) return;
      }
      throw fail("陣旗儲存忙碌，請重試", 503);
    });
  } catch (error) {
    const p = await room.sc.progressRepository.findByPlayerId(op.ownerId);
    if (Number(error.statusCode || error.status) < 500 && !(p?.battleBannerReceipts || []).includes(op.receipt)) {
      const cancelled = structuredClone(state); cancelled.pendingBattleBanner = null;
      if (!await room.sc.monsterService.saveStateIfActiveMonster(cancelled, room.zone, room.seq, state.currentHp)) throw fail("陣旗取消等待存檔", 503);
      if (!rejectCancelled) return cancelled;
    }
    throw error;
  }
  const candidate = structuredClone(state);
  for (const id of op.targets) {
    const target = candidate.normalLive?.actors?.[id];
    if (target?.id === op.battleIds[id]) target.battleBannerUntil = Math.max(Number(target.battleBannerUntil) || 0, op.until);
  }
  const owner = candidate.normalLive?.actors?.[op.ownerId];
  if (owner && !(owner.battleBannerOperations || []).some(row => row.id === op.operationId)) owner.battleBannerOperations = [...(owner.battleBannerOperations || []).slice(-31), { id: op.operationId, result: op.result }];
  candidate.pendingBattleBanner = null;
  if (!await room.sc.monsterService.saveStateIfActiveMonster(candidate, room.zone, room.seq, state.currentHp)) throw fail("八門遁甲結果等待存檔", 503);
  if (room.members?.size) engine.updateScene?.(room, candidate, [], []);
  require("../../adapters/mongo/requestCache").clearCurrentCache();
  require("./playerEventBus").playerEventBus.invalidateInventory(op.ownerId);
  return candidate;
}

async function cast(engine, actorId, battleId, operationId) {
  const actor = engine.players.get(actorId);
  if (!actor || actor.joining || actor.id !== battleId) throw fail("這場戰鬥已結束或已換場");
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(String(operationId || ""))) throw fail("技能操作識別碼不正確", 400);
  if (resolveJobKey(actor.options?.equipped?.job_eq) !== "tactician" || String(actor.options.equipped.job_eq.itemId || actor.options.equipped.job_eq.id) !== "job_sage_t2_v1") throw fail("目前職業無法施放八門遁甲", 403);
  return engine.serial(actor.initial.zone, async () => {
    const a = engine.players.get(actorId), room = engine.zones.get(actor.initial.zone);
    if (!a || a.id !== battleId || a.done || !room || room.closed) throw fail("這場戰鬥已結束或已換場");
    for (let attempt = 0; attempt < 6; attempt++) {
      let state = await room.sc.monsterService.getState(room.zone);
      if (state.pendingLivePotion) state = await require("./liveBattlePotions").recover(room, engine, state);
      if (state.pendingBattleBanner) state = await recover(room, engine, state);
      const owner = state.normalLive?.actors?.[actorId];
      if (Number(state.activeMonsterSeq) !== room.seq || state.activeTransition || state.activeEvent || Number(state.currentHp) <= 0 || owner?.id !== battleId || !owner.active || owner.hp <= 0 || a.hp <= 0) throw fail("倒地或戰鬥結束後不能施放八門遁甲");
      const old = (owner.battleBannerOperations || []).find(row => row.id === operationId);
      if (old) return old.result;
      const now = engine.now();
      if ([...room.members.values()].some(member => !member.done && state.normalLive?.actors?.[member.actorId]?.id === member.id && Number(state.normalLive.actors[member.actorId].battleBannerUntil) > now))
        throw fail("八門遁甲仍在生效，結束後才能再次消耗陣旗");
      const p = await room.sc.progressRepository.findByPlayerId(actorId);
      if (owner.seasonKey !== p?.seasonKey || Number(owner.slot || 1) !== Number(p?.activeCharacterSlot || 1)) throw fail("人物或賽季已變更");
      const item = (p.inventory || []).find(e => e.itemId === ITEM_ID && e.uuid && quantity(e) > 0);
      if (!item) throw fail("背包沒有陣旗");
      const targets = [...room.members.values()].filter(m => !m.done && state.normalLive.actors[m.actorId]?.id === m.id);
      if (!targets.some(m => m.actorId === actorId)) throw fail("你目前不在共鬥中");
      const result = { liveBattleId: battleId, until: now + DURATION_MS, targets: targets.map(m => ({ actorId: m.actorId, name: m.actorName })) };
      const candidate = structuredClone(state);
      candidate.pendingBattleBanner = { receipt: `${battleId}:${actorId}:${operationId}`, operationId, ownerId: actorId, uuid: item.uuid,
        seasonKey: p.seasonKey, slot: Number(p.activeCharacterSlot || 1), until: result.until, targets: targets.map(m => m.actorId), battleIds: Object.fromEntries(targets.map(m => [m.actorId, m.id])), result };
      if (!await room.sc.monsterService.saveStateIfActiveMonster(candidate, room.zone, room.seq, state.currentHp)) continue;
      return (await recover(room, engine, candidate, true)).normalLive.actors[actorId].battleBannerOperations.at(-1).result;
    }
    throw fail("八門遁甲尚未存檔，請重試", 503);
  });
}
module.exports = { ITEM_ID, DURATION_MS, buffStats, recover, cast };
