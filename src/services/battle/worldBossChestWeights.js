"use strict";

const { isMonsterCardItem } = require("./battleRewardRules");

// The chest still awards one available item. Scale only card weights so the
// combined chance of opening any monster card cannot exceed one percent.
function capCardWeights(candidates) {
  const nonCard = candidates.reduce((n, { drop, item }) =>
    n + (isMonsterCardItem(item) ? 0 : Number(drop.chance)), 0);
  if (nonCard <= 0) return [];
  const card = candidates.reduce((n, { drop, item }) =>
    n + (isMonsterCardItem(item) ? Number(drop.chance) : 0), 0);
  const scale = card > 0 ? Math.min(1, nonCard / (99 * card)) : 1;
  return candidates.map(({ drop, item }) => ({ ...drop,
    chance: Number(drop.chance) * (isMonsterCardItem(item) ? scale : 1) }));
}

async function buildWorldBossChestPool(sc, monster) {
  if (!monster) return [];
  const { buildMonsterDropPool } = require('./battleRewardRules');
  const { isUnavailableEquipment } = require('../../shared/equipmentAvailability');
  const base = await buildMonsterDropPool(sc,monster);
  const exclusive = require('../../shared/bossCompanionWeapons').byMonster.get(monster.id) || [];
  const rows = [...base,...exclusive].filter(d => d?.itemId && Number(d.chance)>0 && !isUnavailableEquipment(d.itemId));
  const candidates = await Promise.all(rows.map(async drop => ({ drop, item:await sc.itemRepository.findById(drop.itemId) })));
  return capCardWeights(candidates.filter(({item}) => item && !isUnavailableEquipment(item)));
}

module.exports = { capCardWeights, buildWorldBossChestPool };
