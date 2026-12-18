"use strict";
const { habitatCardImages } = require("./monster-card-images");
const { branches } = require("../../src/shared/snowMountainMastery");
const names = {hare:"逐月", owl:"星譜", boar:"裂嶺", fox:"幻月", leopard:"霜盾", golem:"晶心"};
function buildCards(monsters) {
  return monsters.map(m => {
    const species = m.id.slice("snow-mountain-".length);
    const benefits = Object.values(branches).filter(([key]) => key === species)
      .map(([,job,skill]) => job + "的" + skill);
    const isStag = species === "stag";
    const description = isStag
      ? "月影回春：自身 HP 低於 50% 時，成功閃避怪物攻擊即回復自身最大 HP 的 12%。冷卻 5 次自身出手，同名卡共用冷卻。"
      : "對應招式效果 +20%。" + benefits.join("、") + "。裝入特殊欄後生效。同名卡只計一次。";
    const skill = isStag ? {
      name: "月影回春", trigger: "on_dodge", cooldownTurns: 5,
      procEffects: [{ key: "heal_over_time", target: "self", trigger: "on_dodge", chance: 100,
        sourcePhase: "proc", params: { value: 12, ownerHpBelowPct: 50, duration: { mode: "turns", value: 1 } } }],
    } : { name: names[species], trigger: "passive", cooldownTurns: 0, procEffects: [] };
    const itemId = "monster-card-" + m.id;
    return {
      id: itemId, name: m.name.replace("(B)","") + (m.isBoss ? "王卡" : "卡"),
      itemType: "equipment", equipSlot: "special", tier: "A", description, equipStats: {},
      effect: { type: "none", value: 0 }, monsterCardOf: m.id, monsterCardMeta: {monsterName:m.name, zone:m.zone},
      monsterCardSkill: { key: "snow_card_" + species, description, chance: 100, ...skill },
      ...habitatCardImages(itemId), price:0, sellPrice:1000,
    };
  });
}
module.exports = { buildCards };
