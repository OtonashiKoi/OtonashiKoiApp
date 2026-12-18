"use strict";
const { getWorldBossPartKeys,getWorldBossPartWeakness } = require("../battle/bossMechanics");
const PART_LABELS = { head: "頭部", body: "軀幹", wings: "龍翼", legs: "下盤", upper_body: "上軀幹", lower_body: "下軀幹", tail: "尾巴" };
function partsForResp(boss, partsHp, partsMaxHp) {
  const keys = getWorldBossPartKeys(boss.zone) || Object.keys(partsHp);
  return keys.filter((k) => Object.prototype.hasOwnProperty.call(partsHp, k)).map((k) => {
    const hp = Math.max(0, Number(partsHp[k] || 0));
    const max = Math.max(1, Number((partsMaxHp || {})[k] || hp || 1));
    return { key: k, name: PART_LABELS[k] || k, currentHp: Math.round(hp), maxHp: Math.round(max), broken: hp <= 0, weak: getWorldBossPartWeakness(boss.zone, k) };
  });
}

module.exports = { PART_LABELS, partsForResp };
