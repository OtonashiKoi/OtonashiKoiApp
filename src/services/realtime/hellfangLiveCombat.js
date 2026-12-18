"use strict";
const rules = require("../battle/bossMechanics");
const { getWorldBossPartLabel } = require("../../shared/worldBossParts");
const { mirrorDamageToOtherParts } = require("../../shared/supportContribution");
const ZONE = "hellfire_depths";
const midnight = require("./midnightLiveCombat");
const usesLiveBossRules = zone => zone === ZONE || zone === midnight.ZONE;
const PARTS = rules.getWorldBossPartKeys(ZONE);
const stages = require("./hellfangStages");
const ATTACK_INTERVAL_MS = 1000;
function tunedEquipment(equipped) {
  const skill = equipped?.special_1?.monsterCardSkill;
  if (skill?.key !== "hellfang_combo") return equipped;
  return { ...equipped, special_1: { ...equipped.special_1, monsterCardSkill: { ...skill,
    extraHitChances: [0.35], description: "連牙亂舞：前兩牙必中，第三牙35%追加，最多三牙。" } } };
}

// Live actions own all target/phase modifiers. Admission must retain raw bases.
function entryInput(zone, prepared, base) {
  if (!usesLiveBossRules(zone)) return prepared;
  return { stats: base.stats, monsterStats: base.monsterStats,
    options: { ...prepared.options, monsterEquipped: base.monsterEquipped } };
}

function ensureParts(state, maxHp, zone = ZONE) {
  const ensured = rules.ensureWorldBossPartState(state, maxHp, zone);
  if (!ensured.changed) return state;
  return { ...state, worldBossPartsHp: ensured.worldBossPartsHp,
    worldBossPartsMaxHp: ensured.worldBossPartsMaxHp, currentHp: ensured.currentHp };
}
async function prepareState(sc, actorId, fresh, monster, part, zone = ZONE) {
  const gate = await sc.worldBossServiceFor(zone).getConfigWithStatus(actorId);
  if (!gate.status.canChallenge) throw Object.assign(new Error(gate.status.lockedReason || "世界王暫停開放"), { status: 403 });
  const state = ensureParts(fresh, monster.calc.maxHp, zone);
  if (zone === ZONE) requirePart(state, part, zone);
  return state;
}
function aliveParts(state) {
  return PARTS.filter(part => Number(state.worldBossPartsHp?.[part]) > 0);
}
function requirePart(state, part, zone = ZONE) {
  if (!rules.getWorldBossPartKeys(zone).includes(part)) throw Object.assign(new Error("請選擇要攻擊的部位"), { code: "INVALID_PART", status: 400 });
  if (Number(state.worldBossPartsHp?.[part]) <= 0)
    throw Object.assign(new Error("此部位已被擊破，請選擇其他部位"), { code: "PART_BROKEN", status: 409 });
  return part;
}
function activePart(state, actor) {
  const saved = state.normalLive?.actors?.[actor.actorId];
  const chosen = saved?.part || actor.part;
  if (Number(state.worldBossPartsHp?.[chosen]) > 0) return chosen;
  const next = aliveParts(state)[0] || null;
  if (saved && next) saved.part = next;
  return next;
}
function combatOptions(room, actor, state, now, stats, monsterStats, command) {
  const part = activePart(state, actor);
  if (!part) return { stats, monsterStats, monsterHp: 0, part: null };
  const player = rules.applyWorldBossTargetToPlayerStats(stats, part, ZONE).stats;
  const target = rules.applyWorldBossTargetToMonster(monsterStats, command.monsterEquipped, part, ZONE);
  const phasePct = 100 * Number(state.currentHp) / Math.max(1, Number(room.monster.calc.maxHp));
  const service = room.sc.worldBossServiceFor?.(ZONE);
  const phase = service?.resolvePhase({ ...room.worldBossConfig, phaseConfig: room.worldBossConfig?.phaseConfig?.map(p => p.phase === 2 ? { ...p, hpBelowPercent: 30 } : p) }, phasePct);
  const phased = rules.applyWorldBossPhaseModifiers(target.monsterStats, phase);
  const mods = rules.hellfangBossPhaseMods(state);
  command.monsterEquipped = tunedEquipment(target.monsterEquipped);
  command.worldBossPhase = phase;
  command.isWorldBoss = true;
  const stage = stages.ensure(state);
  command.monsterElement = stages.current(state, room.monster);
  command.monsterElementLevel = room.monster.elementLevel || 4;
  command.hellfangAdaptive = Boolean(stage.element);
  command.bossVulnMult = rules.hellfangAlivePartCount(state) <= 1 ? .7 : 1;
  command.hellfangHasOtherParts = aliveParts(state).length > 1;
  command.hellfangUltimate = stages.ultimateDue(state, now) && command.skipPlayerAttack;
  if (command.hellfangUltimate) {
    phased.atk = Math.max(1, Math.round(rules.applyWorldBossPhaseModifiers(monsterStats, phase).atk * .75));
    phased.critRate = 0;
  }
  return { stats: player,
    monsterStats: { ...phased, dodge: Math.min(95, Number(phased.dodge || 0) + mods.dodgeBonus),
      finalDamageMultiplier: (Number(phased.finalDamageMultiplier) || 1) * mods.dmgMult },
    monsterHp: Math.max(0, Number(state.worldBossPartsHp[part]) || 0), part };
}
function applyDamage(state, actor, result, at) {
  const part = activePart(state, actor);
  if (!part) return { damage: 0, part: null, event: null };
  const before = Math.max(0, Number(state.worldBossPartsHp[part]) || 0);
  const damage = Math.min(before, Math.max(0, Math.round(Number(result.totalDamage) || 0)));
  state.worldBossPartsHp = { ...state.worldBossPartsHp, [part]: before - damage };
  const mirror = mirrorDamageToOtherParts(state.worldBossPartsHp, part, result.combatStats?.fireCircleDamage);
  state.worldBossPartsHp = mirror.partsHp;
  state.currentHp = rules.sumWorldBossPartHp(state.worldBossPartsHp);
  const event = stages.recordDamage(state, result, damage, mirror.total, at, rules.sumWorldBossPartHp(state.worldBossPartsMaxHp));
  if (event) result.roundLogs.push(event);
  if (before > 0 && state.worldBossPartsHp[part] <= 0) {
    result.roundLogs.push(`💥 地獄狼牙王的【${getWorldBossPartLabel(ZONE, part)}】已被擊破。`);
  }
  const next = aliveParts(state)[0];
  if (next) for (const saved of Object.values(state.normalLive?.actors || {}))
    if (Number(state.worldBossPartsHp[saved.part]) <= 0) saved.part = next;
  return { damage: damage + mirror.total, directDamage: damage, part, event };
}
function view(state, now = Date.now(), zone = ZONE) {
  return rules.getWorldBossPartKeys(zone).map(key => ({ key, name: getWorldBossPartLabel(zone, key),
    currentHp: Math.max(0, Number(state.worldBossPartsHp?.[key]) || 0),
    maxHp: Math.max(1, Number(state.worldBossPartsMaxHp?.[key]) || 1),
    weak: null,
    flipRemainMs: 0,
    broken: Number(state.worldBossPartsHp?.[key]) <= 0 }));
}
async function selectPart(engine, actorId, battleId, part) {
  const zone = ZONE;
  actorId = String(actorId);
  return engine.serial(zone, async () => {
    const actor = engine.players.get(actorId), room = engine.zones.get(zone);
    if (!actor || actor.id !== battleId || actor.done || actor.hp <= 0 || !room || room.closed || !room.members.has(actorId))
      throw Object.assign(new Error("請先加入世界王戰鬥"), { status: 403 });
    for (let attempt = 0; attempt < 6; attempt++) {
      const state = await room.sc.monsterService.getState(zone);
      if (Number(state.activeMonsterSeq) !== room.seq || Number(state.currentHp) <= 0)
        throw Object.assign(new Error("本輪世界王戰鬥已結束"), { status: 409 });
      requirePart(state, part, zone);
      const candidate = structuredClone(state);
      if (candidate.normalLive?.actors?.[actorId]?.id !== battleId)
        throw Object.assign(new Error("本場戰鬥已結束"), { status: 409 });
      candidate.normalLive.actors[actorId].part = part;
      if (!await room.sc.monsterService.saveStateIfActiveMonster(candidate, zone, room.seq, state.currentHp)) continue;
      actor.part = part;
      engine.updateScene(room, candidate, [], []);
      return { part, parts: view(candidate, engine.now(), zone) };
    }
    throw Object.assign(new Error("部位更新中，請重試"), { status: 409 });
  });
}
async function startDeadline(sc, room) {
  const timer = await sc.worldBossServiceFor(room.zone).startBossBattleIfNeeded()
    .catch(error => { console.error("[WorldBossLive] battle timer pending", error); return null; });
  const started = Date.parse(timer?.state?.battleStartedAt);
  if (Number.isFinite(started)) room.battleDeadlineAt = started
    + Math.max(1, Number(room.worldBossConfig?.battleTimeLimitMinutes) || 60) * 60000;
}
async function expireDeadline(engine, room, state) {
  if (!(room.battleDeadlineAt > 0 && engine.now() >= room.battleDeadlineAt)) return false;
  const wiped = engine.wipeState(room, structuredClone(state), engine.now());
  if (await room.sc.monsterService.saveStateIfActiveMonster(wiped, room.zone, room.seq, state.currentHp)) {
    room.wiped = true;
    await room.sc.worldBossServiceFor(room.zone).markBossFailedTimeout()
      .catch(error => console.error("[WorldBossLive] timeout cooldown pending", error));
    for (const actor of room.members.values()) actor.logs.push(`⌛ ${room.monster.name}挑戰超過時限，本輪共鬥失敗。`);
    engine.finishRoom(room, wiped, "lose");
    engine.scene.ensure(room.zone, wiped, room.monster, { force: true });
    engine.updateScene(room, wiped, [], []);
  }
  return true;
}
module.exports = { startDeadline, expireDeadline, usesLiveBossRules, ATTACK_INTERVAL_MS, tunedEquipment, entryInput, prepareState, ZONE, PARTS, ensureParts, aliveParts, requirePart, activePart, combatOptions, applyDamage, view, selectPart };
