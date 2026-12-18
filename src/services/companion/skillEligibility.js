'use strict';
const state = require('./tacticalState');
const aura = require('./midnightAura');

function targetsFor(team, actor, skill) {
  return (skill.target === 'self' ? [actor] : team).filter(unit => unit.ownerId === actor.ownerId && unit.hp > 0);
}

function supportChoice(team, actor, skill, at, monster) {
  const targets = targetsFor(team, actor, skill);
  const low = unit => unit.hp / unit.maxHp < skill.threshold;
  if ((skill.condition === 'self_hp_below' && !low(actor)) ||
      (skill.condition === 'target_hp_below' && !targets.some(low))) return { reason: '未達血量門檻' };

  if (skill.kind === 'buff') {
    const key = skill.effectKey || 'squad_damage';
    const eligible = targets.filter(unit => state.maximum(unit, key, at) < skill.value);
    if (eligible.length) return { targets: eligible, key };
    return { reason: key === 'squad_damage' && targets.every(unit => state.maximum(unit, key, at) > skill.value)
      ? '已有更強增傷' : '同類增益生效中' };
  }
  if (skill.kind === 'debuff') {
    if (!monster) return { reason: '等待目標' };
    if (state.immune(monster, skill.effectKey)) return { reason: '目標免疫' };
    const owner = team.find(unit => unit.ownerId === actor.ownerId && unit.isOwner)
      || team.find(unit => unit.ownerId === actor.ownerId);
    if (owner?.targetKey === state.monsterKey(monster) && owner.enemyDebuffs?.some(effect =>
      effect.key === skill.effectKey && effect.until > at && effect.value >= skill.value)) return { reason: '同類減益生效中' };
    return {};
  }
  if (skill.kind === 'cleanse') {
    const affected = targets.map(unit => ({unit, effects: state.cleanable(unit, at)})).filter(entry => entry.effects.length)
      .sort((a, b) => b.effects.length - a.effects.length || a.unit.hp/a.unit.maxHp - b.unit.hp/b.unit.maxHp);
    if (!affected.length) return { reason: '等待可淨化效果' };
    const {unit, effects} = affected[0];
    const effect = effects.sort((a, b) => (a.appliedAt ?? 0) - (b.appliedAt ?? 0))[0];
    return { target: unit, effect };
  }
  if (['heal', 'regen', 'self_heal', 'shield'].includes(skill.kind)) {
    const target = targets.filter(low).sort((a, b) => a.hp/a.maxHp - b.hp/b.maxHp)[0];
    if (!target) return { reason: '未達血量門檻' };
    const stats = state.adjustedStats(actor, at);
    if (skill.kind === 'shield') {
      const value = Math.max(1, Math.round(2 * stats.int + 2 * actor.level));
      const strength = aura.bondedOwner(team, actor) ? Math.round(value * 1.25) : value;
      if (target.bellShield?.until > at && target.bellShield.remaining >= strength) return { reason: '護盾生效中' };
      return { target, value };
    }
    const value = skill.kind === 'self_heal' ? target.maxHp * skill.value / 100
      : Math.max(skill.minimumHeal ?? 1, Math.round((skill.fixedHeal ?? 0) + stats.int * (skill.healingIntScale ?? 2) + actor.level * (skill.healingLevelScale ?? 3)));
    if (skill.kind === 'regen' && target.regen?.some(r => r.nextAt <= r.until && r.until >= at && r.value >= value))
      return { reason: '持續回復中' };
    return { target, value };
  }
  return {};
}

function attackBlock(actor, skill) {
  if (skill.kind === 'riposte' && !actor.riposteArmed) return '等待受擊';
  if (skill.personal && actor.equipment?.weapon?.weaponType !== 'dice') return '需裝備骰子';
}

function waitingReason(team, actor, skill, at, monster) {
  if (skill.kind === 'intercept') return actor.hp > 1 ? '等待主人受傷' : '無法分攤';
  if (skill.kind === 'attack' || skill.kind === 'riposte') return attackBlock(actor, skill);
  return supportChoice(team, actor, skill, at, monster).reason;
}
module.exports = { supportChoice, attackBlock, waitingReason };
