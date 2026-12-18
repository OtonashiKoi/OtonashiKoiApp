"use strict";

const families = require("./petFamilyCatalog.json");
const { PET_TIERS, statBonusOf } = require("./petDex");
const HUNGER_HOURS = { D: 16, C: 12, B: 9, A: 6 };
const labels = {
  boss: "對首領傷害", flatDef: "固定防禦", comboDamage: "連擊傷害",
  dodge: "迴避率", physical: "物理減傷", hit: "命中率", maxHp: "生命上限",
  healing: "施予治療量", crit: "爆擊率", magic: "魔法減傷", dot: "中毒、燃燒與流血傷害",
  block: "格擋率（需可格擋）", combo: "連擊率", critDamage: "爆擊傷害", atk: "攻擊力",
};
const chanceStats = new Set(["dodge", "hit", "crit", "block", "combo"]);
const formsById = new Map();
const formsByName = new Map();
for (const family of families) {
  family.forms.forEach(([id, name], index) => {
    const form = { family, stage: index + 1 };
    formsById.set(id, form);
    formsByName.set(name, form);
  });
}

function effectiveSatiety(pet, now = Date.now()) {
  const last = Number(pet.lastSatietyAt || pet.lastSettleAt || now);
  const hours = HUNGER_HOURS[String(pet.rarity || "D").toUpperCase()] || HUNGER_HOURS.D;
  return (Number(pet.satiety) || 0) - Math.max(0, now - last) * 100 / (hours * 3600000);
}

function formOf(pet) {
  return formsById.get(pet?.petId) || formsByName.get(pet?.speciesName);
}

function formTrait(pet) {
  const form = formOf(pet);
  if (!form || pet.stage !== "grown") return null;
  const stat = form.family.stat;
  return { icon: "🐾", label: "出戰加成", value: `第 ${form.stage} 階 · ${labels[stat]} +${form.stage * 4 / 10}${chanceStats.has(stat) ? " 個百分點" : "%"}` };
}

function familyBonuses(progress = {}, now = Date.now()) {
  const dex = progress?.petDex || {};
  const pet = progress?.activePetUuid && progress.pets?.find(p => p?.uuid === progress.activePetUuid);
  const form = pet?.stage === "grown" && formOf(pet);
  const fed = form && effectiveSatiety(pet, now) > 0;
  const totals = {};
  const rows = families.map(family => {
    const { stat, name } = family;
    const count = family.forms.filter(([id]) => PET_TIERS.some(t => dex[`${id}:${t}`])).length;
    const collection = count === 5 ? 1 : count >= 3 ? 0.5 : 0;
    const selected = form?.family === family;
    const active = selected && fed ? form.stage * 4 / 10 : 0;
    const total = Math.min(3, active + collection);
    if (total) totals[stat] = total;
    return { name, label: labels[stat], unit: chanceStats.has(stat) ? " 個百分點" : "%", count,
      stage: selected ? form.stage : null, active, collection, total };
  });
  return { rows, totals, status: !pet ? "待命" : pet.stage === "egg" ? "孵化中" : fed ? "出戰中" : "出戰加成暫停" };
}

function applyFamilyStats(stats, progress) {
  if (!progress) return stats;
  const values = familyBonuses(progress).totals;
  if (values.hit) stats.petHitChance = values.hit;
  if (values.dodge) stats.petDodgeChance = values.dodge;
  for (const key of ["crit", "combo"]) if (values[key]) stats[key] += values[key];
  if (values.block && stats.blockChance > 0) {
    stats.petBlockBonus = values.block;
    stats.blockChance = Math.min(95, stats.blockChance + values.block);
  }
  const multiplied = { atk: "atk", maxHp: "maxHp", flatDef: "flatDef", boss: "tierBossDamageMultiplier",
    comboDamage: "comboDamageMultiplier", critDamage: "tierCritDamageMultiplier" };
  for (const [key, field] of Object.entries(multiplied)) {
    if (values[key]) stats[field] *= 1 + values[key] / 100;
  }
  if (values.atk) stats.atk = Math.round(stats.atk);
  if (values.maxHp) stats.maxHp = Math.round(stats.maxHp);
  if (values.physical) stats.petPhysicalReduction = values.physical;
  if (values.magic) stats.petMagicReduction = values.magic;
  if (values.healing) stats.petHealingMultiplier = 1 + values.healing / 100;
  if (values.dot) stats.petDotMultiplier = 1 + values.dot / 100;
  return stats;
}

function petCombatOptions(progress) {
  return { petStat: statBonusOf(progress?.petDex), petProgress: progress };
}

module.exports = { familyBonuses, formTrait, applyFamilyStats, petCombatOptions, effectiveSatiety, HUNGER_HOURS };
