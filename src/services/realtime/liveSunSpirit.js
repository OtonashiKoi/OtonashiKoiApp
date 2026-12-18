"use strict";

const { resolveJobKey } = require("../../shared/jobAdvancement");
const COOLDOWN_MS = 60_000;
const fail = (message, status = 409) => Object.assign(new Error(message), { status, statusCode: status });
const clamp = (value, max) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));

function currentHp(actor, saved) {
  const max = Math.max(1, Number(actor.maxHp) || 1);
  if (saved?.result?.sunSpirit) return clamp(saved.result.sunSpirit.hp, max);
  return clamp(max * (Number(actor.options.sunSpiritHpPct ?? 100) / 100), max);
}

async function cast(engine, actorId, battleId, operationId, action, targetId) {
  const actor = engine.players.get(actorId);
  if (!actor || actor.joining || actor.id !== battleId) throw fail("這場戰鬥已結束或已換場");
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(String(operationId || ""))) throw fail("技能操作識別碼不正確", 400);
  if (!['revive_player', 'revive_spirit'].includes(action)) throw fail("技能類型不正確", 400);
  if (resolveJobKey(actor.options?.equipped?.job_eq) !== "healer" || !require("../../shared/sunSpirit").hasSpirit(actor.options?.equipped?.job_eq)) throw fail("目前職業無法施放聖靈復活", 403);
  return engine.serial(actor.initial.zone, async () => {
    const a = engine.players.get(actorId), room = engine.zones.get(actor.initial.zone);
    if (!a || a.id !== battleId || a.done || !room || room.closed) throw fail("這場戰鬥已結束或已換場");
    for (let attempt = 0; attempt < 6; attempt++) {
      let state = await room.sc.monsterService.getState(room.zone);
      if (state.pendingLivePotion) state = await require("./liveBattlePotions").recover(room, engine, state);
      const owner = state.normalLive?.actors?.[actorId];
      if (Number(state.activeMonsterSeq) !== room.seq || state.activeTransition || state.activeEvent || Number(state.currentHp) <= 0 || owner?.id !== battleId || !owner.active || Number(owner.hp) <= 0 || a.hp <= 0) throw fail("倒地或戰鬥結束後不能使用聖靈復活");
      const old = (owner.sunSpiritOperations || []).find(row => row.id === operationId);
      if (old) { if (old.result.action !== action || old.result.targetId !== (action === 'revive_player' ? targetId : undefined)) throw fail("技能操作識別碼不能重複用於不同目標"); return old.result; }
      const progress = await room.sc.progressRepository.findByPlayerId(actorId);
      if (owner.seasonKey !== progress?.seasonKey || Number(owner.slot || 1) !== Number(progress?.activeCharacterSlot || 1)) throw fail("人物或賽季已變更");
      const spiritHp = currentHp(a, owner), now = engine.now(), candidate = structuredClone(state);
      const saved = candidate.normalLive.actors[actorId];
      let result;
      if (action === 'revive_player') {
        const target = candidate.normalLive.actors[String(targetId || '')], member = room.members.get(String(targetId || ''));
        if (!target || !member || member.done || target.id !== member.id || target.hp > 0) throw fail("請選擇本場已倒地的共鬥玩家");
        if (spiritHp <= 0) throw fail("聖靈已倒下，請先復活聖靈");
        const hp = Math.max(1, Math.round(Number(target.maxHp) * .3));
        target.hp = hp; target.active = true; target.recoverAt = 0;
        if (candidate.normalLiveDeath) delete candidate.normalLiveDeath[targetId];
        saved.result = saved.result || {}; saved.result.sunSpirit = { hp: 0, maxHp: a.maxHp, hpPct: 0 };
        saved.sunSpiritRevision = (Number(saved.sunSpiritRevision) || 0) + 1;
        result = { liveBattleId: battleId, action, targetId, hp, spiritHp: 0, cooldownUntil: Number(saved.sunSpiritCooldownUntil) || 0 };
      } else {
        if (spiritHp > 0) throw fail("聖靈仍在場");
        if (now < Number(saved.sunSpiritCooldownUntil || 0)) throw fail("復活聖靈冷卻中");
        const hp = Math.max(1, Math.round(a.maxHp * .5));
        saved.result = saved.result || {}; saved.result.sunSpirit = { hp, maxHp: a.maxHp, hpPct: Math.round(hp / a.maxHp * 1000) / 10 };
        saved.sunSpiritRevision = (Number(saved.sunSpiritRevision) || 0) + 1;
        saved.sunSpiritCooldownUntil = now + COOLDOWN_MS;
        result = { liveBattleId: battleId, action, spiritHp: hp, cooldownUntil: saved.sunSpiritCooldownUntil };
      }
      saved.sunSpiritOperations = [...(owner.sunSpiritOperations || []).slice(-31), { id: operationId, result }];
      if (!await room.sc.monsterService.saveStateIfActiveMonster(candidate, room.zone, room.seq, state.currentHp)) continue;
      a.result = saved.result;
      if (action === 'revive_player') {
        const member = room.members.get(targetId);
        member.hp = result.hp; member.recoverAt = 0; member.attackAt = now + 300;
      }
      engine.updateScene(room, candidate, [], []);
      return result;
    }
    throw fail("聖靈技能尚未存檔，請重試", 503);
  });
}

module.exports = { COOLDOWN_MS, currentHp, cast };
