"use strict";
const { hasSong } = require("../../shared/bardSong");
const fail = (message, status = 409) => Object.assign(new Error(message), { status, statusCode: status });
async function setEnabled(engine, actorId, battleId, operationId, enabled) {
  const actor = engine.players.get(actorId);
  if (!actor || actor.joining || actor.id !== battleId) throw fail("這場戰鬥已結束或已換場");
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(String(operationId || "")) || typeof enabled !== "boolean") throw fail("演奏操作資料不正確", 400);
  if (!hasSong(actor.options?.equipped?.job_eq)) throw fail("目前職業無法切換演奏", 403);
  return engine.serial(actor.initial.zone, async () => {
    const a = engine.players.get(actorId), room = engine.zones.get(actor.initial.zone);
    if (!a || a.id !== battleId || a.done || !room || room.closed) throw fail("這場戰鬥已結束或已換場");
    for (let attempt = 0; attempt < 6; attempt++) {
      const state = await room.sc.monsterService.getState(room.zone), owner = state.normalLive?.actors?.[actorId];
      if (Number(state.activeMonsterSeq) !== room.seq || state.activeTransition || state.activeEvent || Number(state.currentHp) <= 0 || owner?.id !== battleId || owner.hp <= 0 || !owner.active || a.hp <= 0) throw fail("倒地或戰鬥結束後不能切換演奏");
      const old = (owner.bardSwitchOperations || []).find(row => row.id === operationId);
      if (old) { if (old.result.enabled !== enabled) throw fail("演奏操作識別碼不能重複切換"); return old.result; }
      const progress = await room.sc.progressRepository.findByPlayerId(actorId);
      if (owner.seasonKey !== progress?.seasonKey || Number(owner.slot || 1) !== Number(progress?.activeCharacterSlot || 1)) throw fail("人物或賽季已變更");
      const candidate = structuredClone(state), saved = candidate.normalLive.actors[actorId];
      saved.bardEnabled = enabled;
      const result = { liveBattleId: battleId, enabled, damageMultiplier: 1, auraMultiplier: enabled ? 1 : 0 };
      saved.bardSwitchOperations = [...(owner.bardSwitchOperations || []).slice(-31), { id: operationId, result }];
      if (!await room.sc.monsterService.saveStateIfActiveMonster(candidate, room.zone, room.seq, state.currentHp)) continue;
      engine.updateScene(room, candidate, [], []);
      return result;
    }
    throw fail("演奏切換尚未存檔，請重試", 503);
  });
}
module.exports = { setEnabled };
