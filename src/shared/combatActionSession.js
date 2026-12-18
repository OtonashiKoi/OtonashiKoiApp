"use strict";
// A party action resumes the same combat instance. Keeping the instance alive preserves
// every existing class/card flag and resource, rather than rebuilding a battle per hit.
const actionSessions = new WeakMap();
function runCombatSession(combatSequence, pStats, mCalc, mName, mHpInit, MAX_ROUNDS, options) {
  let state = actionSessions.get(options.actionSession);
  if (!state) {
    const iterator = combatSequence(pStats, mCalc, mName, mHpInit, MAX_ROUNDS, { ...options });
    iterator.next(); // Initialise once; wait for the first action command.
    state = { iterator, damage: 0, logs: 0, dice: 0, stats: {}, taken: 0, healed: 0, stolen: 0 };
    actionSessions.set(options.actionSession, state);
  }
  const step = state.iterator.next(options);
  const value = step.value;
  if (!value) throw new Error("Combat session has already ended");
  const result = { ...value, roundLogs: value.roundLogs.slice(state.logs), diceEvents: value.diceEvents.slice(state.dice),
    totalDamage: value.totalDamage - state.damage, damageTaken: value.damageTaken - state.taken,
    healDone: value.healDone - state.healed, jobSkillComboSpent: value.jobSkillComboSpent - state.stolen,
    combatStats: { ...value.combatStats }, actionComplete: step.done, cumulative: value };
  for (const [key, n] of Object.entries(value.combatStats)) if (typeof n === "number") result.combatStats[key] = n - (state.stats[key] || 0);
  result.combatStats.supportShotBySource = Object.fromEntries(Object.entries(value.combatStats.supportShotBySource || {}).map(([id, n]) => [id, n - (state.stats.supportShotBySource?.[id] || 0)]));
  Object.assign(state, { damage: value.totalDamage, taken: value.damageTaken, healed: value.healDone,
    stolen: value.jobSkillComboSpent, logs: value.roundLogs.length, dice: value.diceEvents.length, stats: structuredClone(value.combatStats) });
  options.playerActiveEffects = value.playerActiveEffects;
  if (step.done) actionSessions.delete(options.actionSession);
  return result;
}

module.exports = { runCombatSession };
