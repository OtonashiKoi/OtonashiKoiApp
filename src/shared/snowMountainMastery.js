"use strict";
const { getT2Branch } = require("./jobAdvancement");

// Keep the player-facing card text and the branch eligibility in the same table.
const branches = Object.freeze({
  shadowdancer: ["hare", "影舞者", "殘影亂舞的保證連擊傷害"],
  sniper: ["hare", "神射手", "震盪射擊傷害"],
  sage: ["owl", "兵聖", "火攻之計與落石之計的直接傷害"],
  minstrel: ["owl", "吟遊詩人", "完美和弦傷害"],
  berserker: ["boar", "狂戰士", "血怒的攻擊加成"],
  dwarflord: ["boar", "矮人戰士長", "崩山提供的終傷與爆傷加成"],
  elementalist: ["fox", "元素師", "炎圈傷害"],
  dicegod: ["fox", "賭神", "手氣正旺每層的傷害加成"],
  holyblade: ["leopard", "聖劍士", "防禦姿態格擋後的盾擊傷害"],
  sanctum: ["golem", "聖域師", "共鳴反爆傷害"],
  spiritmaster: ["golem", "聖靈師", "大治療術的治療量"],
});
const specialSlots = ["special_1","special_2","special_3"];
const noBonus = () => 1;
function snowMastery(equipped = {}) {
  const id = equipped?.job_eq?.itemId || equipped?.job_eq?.id;
  const branch = id && getT2Branch(id);
  if (!branch || branch.seasonLocked || !branches[branch.key]) return noBonus;
  const keys = new Set(specialSlots.map(s => equipped[s]?.monsterCardSkill?.key));
  const species = branches[branch.key][0];
  if (!keys.has("snow_card_" + species)) return noBonus;
  return key => key === branch.key ? 1.2 : 1;
}
function snowMoonSet(passiveEff) {
  return {
    name: "月痕雪裝", tiers: [
      { count: 2, desc: "VIT、DEX 各 +4", numeric: { stats: { vit: 4, dex: 4 } } },
      { count: 4, desc: "雪山內受到物理與魔法傷害 -12%", effects: () => [
        passiveEff("physical_damage_reduction", 12, { zone: ["snow_mountain"] }),
        passiveEff("magic_damage_reduction", 12, { zone: ["snow_mountain"] }),
      ] },
      { count: 6, desc: "最大生命 +12%", effects: () => [passiveEff("max_hp_multiplier_up", 12)] },
    ],
  };
}

function masterySkillParams(skill, effect, multiplier) {
  const params = effect.params || {};
  if (skill.key === "dwarflord_mountain_breaker" && ["final_damage_up", "crit_damage_up"].includes(effect.key)) {
    return { ...params, value: Number(params.value) * multiplier("dwarflord") };
  }
  return { ...params };
}
module.exports = { branches, snowMastery, snowMoonSet, masterySkillParams };
