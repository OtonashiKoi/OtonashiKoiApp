"use strict";
const { randomUUID } = require("crypto");
const { ELEMENTS, COUNTERS, normalizeElement, normalizeElementLevel, getElementLabel } = require("../../shared/elementSystem");
const ZONE = "hellfire_depths", CHARGE_MS = 3000;

function ensure(state) {
  state.normalLive ||= {};
  const old = state.normalLive.hellfangStages;
  // Keep the boss clock on a rolling upgrade, without reusing school totals.
  if (!old || !old.elementDamage) {
    state.normalLive.hellfangStages = { phase:old?.phase || 1, element:null, elementDamage:{}, cast:old?.cast || null };
  }
  return state.normalLive.hellfangStages;
}
function current(state, monster) {
  return normalizeElement(state?.normalLive?.hellfangStages?.element) || normalizeElement(monster?.element);
}
function counterFor(totals) {
  let high = 0, leader = null;
  for (const element of ELEMENTS) {
    const value = Number(totals?.[element]) || 0;
    if (value > high) { high = value; leader = element; }
    else if (value === high) leader = null;
  }
  return leader && ELEMENTS.find(element => COUNTERS[element] === leader);
}
function shift(stage) {
  const next = counterFor(stage.elementDamage);
  if (next) stage.element = next;
  stage.phase++;
  stage.elementDamage = {};
  return next ? `🐺 狼王轉為【${getElementLabel(next)}】屬性！` : "🐺 沒有單一領先的傷害屬性，狼王維持目前屬性。";
}
function recordDamage(state, result, direct, mirror, now, maxHp) {
  const stage = ensure(state);
  if (stage.phase >= 3) return null;
  const add = (element, amount) => {
    if (element && amount > 0) stage.elementDamage[element] = (stage.elementDamage[element] || 0) + amount;
  };
  // The session returns deltas per action. Named elemental skills own their
  // effective share of this part's HP before the weapon gets the remainder.
  const stats = result.combatStats || {};
  let remaining = direct;
  for (const key of [...ELEMENTS, "neutral"]) {
    const amount = Math.min(remaining, Math.max(0, Number(stats["wolfHit_" + key]) || 0));
    if (key !== "neutral") add(key, amount);
    remaining -= amount;
  }
  const attack = stats.battleElement;
  if (attack?.playerElementLevel > 0) add(normalizeElement(attack.playerElement), remaining);
  add("fire", mirror);
  if (stage.phase === 1 && !stage.cast && state.currentHp > 0 && state.currentHp <= maxHp * .7) {
    stage.cast = { id: randomUUID(), startedAt: now, endsAt: now + CHARGE_MS, status: "charging", resolvedAt: 0 };
    return "🐺 狼王蓄力：獄牙三連！全場三牙即將落下。";
  }
  return chooseFinal(state, maxHp);
}
function chooseFinal(state, maxHp) {
  const stage = ensure(state);
  if (stage.phase !== 2 || state.currentHp <= 0 || state.currentHp > maxHp * .3) return null;
  return shift(stage);
}
function ultimateDue(state, now) {
  const cast = state.normalLive?.hellfangStages?.cast;
  return cast?.status === "charging" && now >= cast.endsAt;
}
async function beforeAdvance(engine, room, state) {
  if (room.zone !== ZONE) return false;
  const cast = state.normalLive?.hellfangStages?.cast;
  return cast?.status === "charging" && engine.now() < cast.endsAt;
}
function afterPulse(state, now, maxHp, ultimate) {
  if (!ultimate || !ultimateDue(state, now)) return null;
  const stage = ensure(state);
  stage.cast.status = "resolved"; stage.cast.resolvedAt = now;
  const message = shift(stage);
  chooseFinal(state, maxHp);
  return message;
}
function view(state, now, monster) {
  const stage = state.normalLive?.hellfangStages;
  const phase = stage?.phase || 1;
  return { phase, element:current(state,monster), elementLevel:normalizeElementLevel(monster?.elementLevel || 4),
    nextElement:phase < 3 ? counterFor(stage?.elementDamage) : null,
    cast: stage?.cast ? { ...stage.cast, remainingMs: Math.max(0, stage.cast.endsAt - now) } : null };
}
module.exports = { ZONE, CHARGE_MS, ensure, current, counterFor, recordDamage, chooseFinal, ultimateDue, beforeAdvance, afterPulse, view };
