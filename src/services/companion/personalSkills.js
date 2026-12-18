"use strict";
function rollDice(personal, roll = () => 1 + Math.floor(Math.random() * 6), skill = {}) {
  const stage = skill.advanceStage || 0;
  const chips = stage >= 4 ? (skill.chips || 0) : 0;
  const jackpot = stage >= 6 && chips === 2;
  const bonus = (skill.diceBonus || 0) + chips * 0.25;
  const multiplier = base => Math.round((base + bonus) * (jackpot ? 1.5 : 1) * 1000) / 1000;
  let first = jackpot ? 6 : roll();
  if (personal === 'midnightDice') {
    if (stage >= 2 && first <= 3) first = Math.max(first,roll());
    return { faces:[first], multiplier:multiplier(first <= 3 ? 2.6 : first <= 5 ? 3.3 : 4.8) };
  }
  let second = jackpot ? 6 : roll();
  if (stage >= 2 && first+second <= 6) {
    if (first <= second) first=Math.max(first,roll()); else second=Math.max(second,roll());
  }
  const pair = first === second ? 0.6 + (skill.pairBonus || 0) : 0;
  return { faces:[first,second], multiplier:multiplier((150 + 10 * (first + second)) / 100 + pair) };
}
function absorb(shield, damage, at) {
  if (!shield || shield.until <= at || shield.remaining <= 0 || damage <= 0) return { damage, heal: 0 };
  const blocked = Math.min(damage, shield.remaining);
  shield.remaining -= blocked;
  return { damage: damage - blocked, heal: shield.remaining === 0 ? Math.round(shield.initial * (shield.breakHealFactor ?? 1)) : 0 };
}
function receiveWithBell(shield, incoming, at, hp, maxHp, logs) {
  const result = absorb(shield, incoming, at);
  const remaining = hp - result.damage;
  result.heal = remaining > 0 ? Math.max(0, Math.min(result.heal, maxHp - remaining)) : 0;
  if (result.heal) logs.push('循鈴歸隊・破盾回復 ' + result.heal + ' HP');
  return result;
}
module.exports = { rollDice, absorb, receiveWithBell };
