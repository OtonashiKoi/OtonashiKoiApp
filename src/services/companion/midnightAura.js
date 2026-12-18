'use strict';

const cardId = 'monster-card-christmas-midnight';
const skillKey = 'midnight_companion_aura';
const description = '出戰夥伴傷害、治療量及施盾量 +25%，承傷 −15%。夥伴命中時，主人下次命中傷害 +30%（冷卻 8 秒）；夥伴成功治療或施盾時，主人獲得最大 HP 10% 的護盾 6 秒（冷卻 8 秒）；夥伴受擊或分攤傷害後 HP 低於 40% 時，雙方減傷 25% 持續 5 秒（冷卻 20 秒）。';

function bondedOwner(team, actor) {
  const hero = team?.find(unit => unit.isOwner && unit.ownerId === actor.ownerId);
  if (!hero || hero.hp <= 0) return null;
  const equipped = ['special_1', 'special_2', 'special_3'].some(slot => {
    const card = hero.equipment?.[slot];
    return card && (card.monsterCardSkill?.key === skillKey || [card.id, card.itemId, card.itemLibraryId].includes(cardId));
  });
  return equipped ? hero : null;
}

function bond(team, actor) {
  const hero = bondedOwner(team, actor);
  return hero ? { hero, actor, state: hero.midnightAura ||= {} } : null;
}

function support(link, at) {
  if (!link || link.actor.isOwner || link.state.supportReadyAt > at) return;
  link.state.shield = Math.round(link.hero.maxHp * .10);
  link.state.shieldUntil = at + 6000;
  link.state.supportReadyAt = at + 8000;
}

function hit(link, at) {
  if (!link || link.actor.isOwner || link.state.hitReadyAt > at) return;
  link.state.pursuit = true;
  link.state.hitReadyAt = at + 8000;
}

function pursuit(link, damage, cap, logs) {
  if (!link?.actor.isOwner || !link.state.pursuit || damage <= 0) return 0;
  link.state.pursuit = false;
  const bonus = Math.max(0, Math.min(Math.round(damage * .30), cap > 0 ? cap - damage : Infinity));
  logs.push('🔔 聖夜同心・追擊 +' + bonus);
  return bonus;
}

function damageTaken(link, damage, at) {
  if (!link || damage <= 0) return damage;
  const guard = link.state.guardUntil > at && (link.actor.isOwner || link.state.guardId === link.actor.id);
  let amount = Math.round(damage * (link.actor.isOwner ? 1 : .85) * (guard ? .75 : 1));
  if (link.actor.isOwner && link.state.shieldUntil > at) {
    const absorbed = Math.min(amount, link.state.shield || 0);
    link.state.shield -= absorbed;
    amount -= absorbed;
  }
  return amount;
}

function wounded(link, hp, at) {
  if (!link || link.actor.isOwner || hp <= 0 || hp >= link.actor.maxHp * .4 || link.state.guardReadyAt > at) return;
  link.state.guardId = link.actor.id;
  link.state.guardUntil = at + 5000;
  link.state.guardReadyAt = at + 20000;
}

module.exports = { cardId, skillKey, description, bondedOwner, bond, support, hit, pursuit, damageTaken, wounded };
