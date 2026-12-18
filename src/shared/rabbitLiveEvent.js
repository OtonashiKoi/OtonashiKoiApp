"use strict";

const ZONE = "event_boss_rabbit_preview";
const MARKS = Object.freeze([70, 40]);
const DECLARE_MS = 3200;
const POKE_MS = 10000;
const POKES_PER_PLAYER = 5;
const RECOVERY_MS = 30000;
const SELF_HEAL_BLOCK_MS = 30000;
const FAILURE_QUIET_MS = 10000;
const RAGE_MS = 30000;
const TAUNT_GAP_MS = 8000;

function ensure(state) {
  if (!state.normalLive) state.normalLive = {};
  const rabbit = state.normalLive.rabbit ||= { marks: [], cast: null, taunt: 0, lastTauntAt: 0, rageUntil: 0, recoveryUntil: 0, recoveryKind: null };
  rabbit.selfHealBlockedUntil ||= {};
  return rabbit;
}
function selfHealBlockedUntil(state, actorId) {
  return Number(state.normalLive?.rabbit?.selfHealBlockedUntil?.[String(actorId)]) || 0;
}
function isQuiet(state, now) { return now < Number(state.normalLive?.rabbit?.quietUntil || 0); }
function targetFor(alive) {
  return Math.max(1, Math.ceil(Math.max(0, alive) * .7));
}
function hitsOf(value) { return value === true ? POKES_PER_PLAYER : Math.max(0, Math.min(POKES_PER_PLAYER, Number(value) || 0)); }
function completeCount(pokes) { return Object.values(pokes || {}).filter(value => hitsOf(value) >= POKES_PER_PLAYER).length; }
function aliveIds(state) {
  return Object.entries(state.normalLive?.actors || {}).filter(([, a]) => a.active && Number(a.hp) > 0).map(([id]) => id);
}
function nextThreshold(state, maxHp) {
  const r = ensure(state);
  if (r.cast || Number(state.currentHp) <= 0) return null;
  const mark = MARKS.find(m => !r.marks.includes(m));
  return mark == null ? null : { mark, hp: Math.max(1, Math.floor(maxHp * mark / 100)) };
}
function startCast(state, mark, now) {
  const r = ensure(state);
  if (!MARKS.includes(mark) || r.marks.includes(mark) || r.cast) return null;
  r.marks.push(mark);
  r.cast = { id: `${state.normalLive.encounterKey}:${mark}`, mark, declaredAt: now,
    pokeAt: now + DECLARE_MS, endsAt: now + DECLARE_MS + POKE_MS, pokes: {}, target: targetFor(aliveIds(state).length) };
  r.rageUntil = 0;
  r.taunt = 0;
  return r.cast;
}
function recordHit(state, damage, now) {
  if (!(Number(damage) > 0)) return false;
  const r = ensure(state);
  if (r.cast || now < r.recoveryUntil || now < r.rageUntil || now - r.lastTauntAt < TAUNT_GAP_MS) return false;
  r.lastTauntAt = now;
  r.taunt = Math.min(5, r.taunt + 1);
  if (r.taunt === 5) { r.taunt = 0; r.rageUntil = now + RAGE_MS; return true; }
  return false;
}
function poke(state, actorId, castId, now, step) {
  const r = ensure(state), cast = r.cast, id = String(actorId);
  if (!cast || cast.id !== castId || now < cast.pokeAt || now >= cast.endsAt) {
    if (r.lastCast?.id === castId && hitsOf(r.lastCast?.pokes?.[id]) >= POKES_PER_PLAYER) return { ok: true, duplicate: true, interrupted: r.lastCast.kind === "success", hits: POKES_PER_PLAYER };
    return { ok: false, reason: "蒸氣詠唱尚未開始或已結束" };
  }
  if (!aliveIds(state).includes(id)) return { ok: false, reason: "只有本輪存活的參戰者能戳破蒸氣" };
  const current = hitsOf(cast.pokes[id]);
  if (!Number.isInteger(step) || step < 1 || step > POKES_PER_PLAYER || step > current + 1)
    return { ok: false, reason: "請依序戳破場上的漫畫字" };
  if (step <= current) return { ok: true, duplicate: true, interrupted: false, hits: current };
  cast.pokes[id] = step;
  const target = Math.min(cast.target, targetFor(aliveIds(state).length));
  const interrupted = completeCount(cast.pokes) >= target;
  if (interrupted) finish(state, now, "success");
  return { ok: true, duplicate: false, interrupted, hits: step };
}
// Each pipelined request carries the complete ordered prefix of actual clicks.
// Later delivery can safely cover an earlier lost request; retries never add hits.
function pokeThrough(state, actorId, castId, now, step, steps) {
  if (steps === undefined) return poke(state, actorId, castId, now, step);
  if (!Number.isInteger(step) || step < 1 || step > POKES_PER_PLAYER || !Array.isArray(steps) ||
      steps.length !== step || steps.some((value, index) => value !== index + 1))
    return { ok: false, reason: "請依序戳破場上的漫畫字" };
  let result;
  for (const value of steps) {
    result = poke(state, actorId, castId, now, value);
    if (!result.ok || result.interrupted) return result;
  }
  return result;
}
function finish(state, now, kind) {
  const r = ensure(state);
  if (!r.cast) return false;
  r.lastCast = { id: r.cast.id, pokes: r.cast.pokes, kind };
  r.cast = null; r.taunt = 0; r.rageUntil = 0;
  r.recoveryKind = kind; r.recoveryUntil = now + RECOVERY_MS;
  r.quietUntil = kind === "failure" ? now + FAILURE_QUIET_MS : 0;
  if (kind === "failure") for (const [id, actor] of Object.entries(state.normalLive.actors || {})) {
    if (Number(actor.hp) > 0) {
      actor.hp = Math.min(actor.hp, Math.max(1, Math.floor(Number(actor.maxHp || 1) * .01)));
      r.selfHealBlockedUntil[id] = now + SELF_HEAL_BLOCK_MS;
    }
  }
  return true;
}
function expire(state, now) {
  const r = ensure(state);
  if (!r.cast || now < r.cast.endsAt) return false;
  finish(state, now, "failure");
  return true;
}
function view(state, now) {
  const r = ensure(state), cast = r.cast;
  if (cast) return { serverNow: now, phase: now < cast.pokeAt ? "declaration" : "casting", castId: cast.id,
    remainingMs: Math.max(0, cast.endsAt - now), durationMs: DECLARE_MS + POKE_MS,
    pokeAt: cast.pokeAt, endsAt: cast.endsAt, pokes: completeCount(cast.pokes), hits: Object.fromEntries(Object.entries(cast.pokes).map(([id, value]) => [id, hitsOf(value)])), pokesPerPlayer: POKES_PER_PLAYER,
    target: Math.min(cast.target, targetFor(aliveIds(state).length)), marks: r.marks.slice(), taunt: r.taunt };
  if (now < r.recoveryUntil) return { serverNow: now, castId: r.lastCast?.id, endsAt: r.recoveryUntil, phase: "recovery", kind: r.recoveryKind, remainingMs: r.recoveryUntil - now,
    quietRemainingMs: Math.max(0, Number(r.quietUntil || 0) - now), quietUntil: Number(r.quietUntil || 0),
    durationMs: RECOVERY_MS, marks: r.marks.slice(), taunt: r.taunt };
  if (now < r.rageUntil) return { phase: "rage", remainingMs: r.rageUntil - now, durationMs: RAGE_MS, marks: r.marks.slice(), taunt: r.taunt };
  return { phase: "small", marks: r.marks.slice(), taunt: r.taunt, tauntTarget: 5 };
}
// Startup stops actor sessions, so there is no room clock left to finish a cast.
// Cancel it without punishing stopped players or replaying the HP threshold.
function interrupt(state, now) {
  const r = state.normalLive?.rabbit;
  if (!r?.cast) return false;
  r.lastCast = { id: r.cast.id, pokes: r.cast.pokes, kind: "interrupted", at: now };
  r.cast = null; r.taunt = 0; r.rageUntil = 0;
  r.recoveryUntil = 0; r.recoveryKind = null; r.quietUntil = 0;
  return true;
}
function combatModifiers(state, now) {
  const v = view(state, now);
  if (v.phase === "rage") return { bossDamage: 1.35, bossDodge: 0, incoming: 1.25, rage: true };
  if (v.phase === "recovery") return { bossDamage: .6, bossDodge: 0, incoming: v.kind === "success" ? 1.3 : 1.15, rage: false };
  return { bossDamage: .75, bossDodge: 25, incoming: 1, rage: false };
}
module.exports = { ZONE, MARKS, DECLARE_MS, POKE_MS, POKES_PER_PLAYER, RECOVERY_MS, SELF_HEAL_BLOCK_MS, FAILURE_QUIET_MS, RAGE_MS, TAUNT_GAP_MS,
  ensure, selfHealBlockedUntil, isQuiet, targetFor, aliveIds, nextThreshold, startCast, recordHit, poke, pokeThrough, expire, interrupt, view, combatModifiers };
