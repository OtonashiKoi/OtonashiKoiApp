'use strict';
const { resolveJobKey } = require('./jobAdvancement');

const jobRows = {
  swordsman: 0, warrior: 0, dwarf_warrior: 0,
  rogue: 1, gambler: 1, barrier_mage: 1,
  mage: 2, healer: 2, archer: 2, tactician: 2, bard: 2,
};
const companionRows = {
  egret: 0, maren: 0, brant: 0, 'boss-slime-king': 0, 'boss-turtle': 0,
  tactician: 1, 'little-otonashi-christmas': 1, 'boss-fang': 1, 'boss-rabbit': 1, 'boss-elder': 1,
  ilse: 2, healer: 2, 'otonashi-wisteria-healer': 2, 'boss-hutao': 2, 'boss-steel': 2, 'boss-ribbon': 2,
};
function playerRow(equipment, override) { return [0, 1, 2].includes(override) ? override : jobRows[resolveJobKey(equipment?.job_eq)] ?? 1; }
function companionRow(key, override) { return [0, 1, 2].includes(override) ? override : companionRows[key] ?? 1; }

// The saved squad starts with its owner, then companions in deployment order.
// Stable sort preserves owner priority and deployment order within a row.
function formationOrder(squad, equipment) {
  const row = actor => actor.isOwner ? playerRow(equipment, actor.row) : companionRow(actor.key, actor.row);
  return [...squad].sort((left, right) => row(left) - row(right));
}
module.exports = { playerRow, companionRow, formationOrder };
