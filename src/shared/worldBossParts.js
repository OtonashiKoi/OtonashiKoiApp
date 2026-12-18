"use strict";
// 部位戰限於這四隻既有世界王。新增世界王預設為單一本體。
const multipartZones = new Set(["elite", "event_boss", "dragon_king_lair", "hellfire_depths"]);
function isSingleBodyBoss(zoneKey) {
  return Boolean(zoneKey) && !multipartZones.has(zoneKey);
}

const DEFAULT_PART_LABELS = Object.freeze({
  head: "頭部",
  body: "軀幹",
  wings: "龍翼",
  legs: "下盤",
  upper_body: "上軀幹",
  lower_body: "下軀幹",
  tail: "尾巴",
});

const TURTLE_PART_LABELS = Object.freeze({
  head: "龜首",
  body: "島背",
  wings: "左鰭",
  legs: "右鰭",
});

function getWorldBossPartLabel(zoneKey, partKey) {
  const key = String(partKey || "");
  if (isSingleBodyBoss(zoneKey)) return "本體";
  if (zoneKey === "event_boss") return TURTLE_PART_LABELS[key] || "島背";
  if (zoneKey === "event_boss_hutao_preview" || ["metal_throne", "event_boss_rabbit_preview"].includes(zoneKey)) return "本體";
  return DEFAULT_PART_LABELS[key] || key || "部位";
}

const PART_EFFECTS = {
  elite: [
    { key: "head", name: "頭部", desc: "怪物技能發動率↑（高風險）" },
    { key: "body", name: "軀幹", desc: "防禦極高、你的傷害被削減" },
    { key: "legs", name: "下盤", desc: "怪物攻擊更兇（你受到傷害 ×1.3）" }
  ],
  dragon_king_lair: [
    { key: "head", name: "頭部", desc: "取其首級，傳說落幕（破頭無削弱）" },
    { key: "body", name: "軀幹", desc: "破其逆鱗 → 王技能發動率降到 30%" },
    { key: "wings", name: "龍翼", desc: "折其雙翼 → 王技能傷害 −15%" },
    { key: "legs", name: "下盤", desc: "撼其根基 → 王普攻 −20%" }
  ],
  hellfire_depths: [
    { key: "head", name: "頭部", desc: "與其他部位共用狼王目前的屬性" },
    { key: "upper_body", name: "上軀幹", desc: "與其他部位共用狼王目前的屬性" },
    { key: "lower_body", name: "下軀幹", desc: "與其他部位共用狼王目前的屬性" },
    { key: "tail", name: "尾巴", desc: "與其他部位共用狼王目前的屬性" },
    { key: "legs", name: "腿部", desc: "與其他部位共用狼王目前的屬性" }
  ]
};
module.exports = { PART_EFFECTS, isSingleBodyBoss, DEFAULT_PART_LABELS, TURTLE_PART_LABELS, getWorldBossPartLabel };
