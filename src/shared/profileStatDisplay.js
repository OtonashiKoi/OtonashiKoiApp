"use strict";

function equipmentAttributeBonus(mergedEquipment) {
  const equipBonus = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
  equipBonus.luk += require("./holyBellsTitle").holyBellsBonus(mergedEquipment).luk;
  for (const item of Object.values(mergedEquipment)) {
    if (!item?.equipStats) continue;
    for (const [k, v] of Object.entries(item.equipStats)) {
      if (k in equipBonus) equipBonus[k] += (Number(v) || 0);
    }
  }
  return equipBonus;
}

function combatStatDisplay(cs) {
  return {
    maxHp: Math.ceil(cs.maxHp),
    atk: Math.ceil(cs.atk),
    def: Math.ceil(cs.def),
    hit: Math.ceil(cs.hit || 0),
    dodge: Math.ceil(cs.dodge || 0),
    block: Math.ceil(cs.blockChance || 0),
    crit: Math.ceil(cs.crit || 0),
    combo: Math.ceil(cs.combo || 0),
  };
}

module.exports = { equipmentAttributeBonus, combatStatDisplay };
