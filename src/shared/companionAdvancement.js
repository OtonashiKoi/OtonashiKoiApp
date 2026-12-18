'use strict';
const { definition, fail } = require('./ownedCompanions');
const plans = require('./companionAdvancementPlans');

const bosses = require('./bossCompanions');
function rows(c) { const boss = bosses.byKey.get(c.key); return boss ? bosses.advancementPlan(boss) : plans[c.key]; }
function advancement(c) {
  const boss = bosses.byKey.get(c.key);
  const details = rows(c).map(({title, scope, description}) => ({title, scope, description}));
  return { stage: c.advanceStage ?? 0, appearanceStage: Math.max(c.appearanceStage ?? 0, c.advanceStage ?? 0), costs: boss?.stages, cost: boss ? (boss.stages[c.advanceStage ?? 0] ?? 0) : definition(c.key).stars === 5 ? 1 : 2,
    details, effects: details.map(s => s.scope + '：' + s.description) };
}
function advance(c, progress, target, inventory = []) {
  const {stage, cost} = advancement(c);
  if (stage >= 6 || target !== stage + 1) fail('進階階段已更新，請重新確認。');
  const boss = bosses.byKey.get(c.key);
  if (boss) bosses.consume(inventory,boss,cost);
  else {
    const owned = progress.companionShards?.[c.key] || 0;
    if (owned < cost) fail('角色進階碎片不足。');
    progress.companionShards[c.key] = owned - cost;
  }
  c.advanceStage = target;
  c.appearanceStage = Math.max(c.appearanceStage ?? 0, target);
}

function applies(match, id, s) {
  switch (match) {
    case 'signature': return id === 'signature';
    case 'directHeal': return s.kind === 'heal' && s.target !== 'self';
    case 'guard': return s.effectKey === 'damage_reduction';
    case 'weaken': return ['atk_down','def_down'].includes(s.effectKey);
    case 'strike': return ['attack','riposte'].includes(s.kind);
    case 'dice': return s.personal === 'giftDice' || s.personal === 'midnightDice';
    case 'plainAttack': return s.kind === 'attack' && !s.personal;
    default: return s.kind === match;
  }
}
function enhanceSkill(c, id, skill) {
  if (!skill.supported) return;
  for (const row of rows(c).slice(0, c.advanceStage ?? 0)) {
    if (!row.field || !applies(row.match, id, skill)) continue;
    const base = skill[row.field] ?? (skill.kind === 'shield' && row.field === 'durationMs' ? 5000 : 0);
    skill[row.field] = Math.max(0, Math.round((base + row.delta) * 1000) / 1000);
    skill.description = (skill.description || '') + '｜' + row.title + '：' + row.description;
  }
}
module.exports = { advancement, advance, enhanceSkill };
