"use strict";
const { bestiaryGainFromDamage } = require("../../shared/bestiary");
const { sortieDamage } = require("./ownedCompanionCombat");

// Save the boss identity and full HP at admission. Never use a broken part's
// remaining HP or the reset HP after a wipe as the damage denominator.
function target(monster) {
  return { monsterId: String(monster.id || monster._id || ""), maxHp: Number(monster.calc?.maxHp) };
}
function credit(book, damage) {
  if (!book?.monsterId || !(book.maxHp > 0) || !Number.isFinite(damage)) return;
  const gain = bestiaryGainFromDamage(damage, book.maxHp);
  return gain > 0 ? { monsterId: book.monsterId, gain } : undefined;
}
function recover(actorId, actor, state) {
  const book = actor.recovery?.hellfangBook;
  if (!book) return {};
  const totalDamage = sortieDamage({ actorId, result: actor.result }, state);
  return { totalDamage, liveBestiary: credit(book, totalDamage) };
}
module.exports = { target, credit, recover };
