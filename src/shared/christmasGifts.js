"use strict";

const { ENHANCE_GEMS } = require("./enhanceConfig");
const { giftId } = require("./christmasBosses");

const cardId = "christmas-midnight-postcard";
const cocoaId = "christmas-holy-night-cocoa";
const signature = "製作人 音無恋";
const greeting = "親愛的冒險者，聖誕快樂！\n\n謝謝你來音無樂園玩，也謝謝你一路以來的支持。每次看到大家揪團打王、一起研究配裝，我都很開心。\n\n今年想送你一張可以留下來的明信片。希望你拆開這份小禮物的時候，也能感受到我的心意。";
const pool = [
  { id: ENHANCE_GEMS.B, name: "B 階強化寶石", quantity: 2, weight: 30 },
  { id: cocoaId, name: "聖夜熱可可", quantity: 1, weight: 25 },
  { id: "element-stone-sun", name: "日屬性石", quantity: 1, weight: 20 },
  { id: "gold", name: "金幣", quantity: 2000, weight: 12 },
  { id: ENHANCE_GEMS.A, name: "A 階強化寶石", quantity: 1, weight: 8 },
  { id: cardId, name: "午夜的聖誕明信片", quantity: 1, weight: 5 }
];
function eligiblePool(claimed) {
  return claimed ? pool.filter(prize => prize.id !== cardId) : pool;
}
function draw(claimed, unit) {
  const choices = eligiblePool(claimed);
  let point = unit * choices.reduce((sum, row) => sum + row.weight, 0);
  for (const row of choices) {
    point -= row.weight;
    if (point < 0) return row;
  }
  return choices.at(-1);
}
function description(claimed) {
  const total = claimed ? 95 : 100;
  return eligiblePool(claimed).map(p => p.name + " ×" + p.quantity + "　" + Number((100 * p.weight / total).toFixed(2)) + "%").join("\n")
    + "\n" + (claimed ? "明信片已收藏，本次只會抽到上列五種獎品。" : "每箱抽一項。明信片每個帳號限一張，抽中即收藏，之後依其餘五項的原權重抽獎。");
}
const asset = file => "/uploads/items/christmas-2026/" + file + ".webp";
const gift = { id: giftId, name: "聖誕禮物箱", itemType: "consumable", imageUrl: asset("gift"), description: description(false), effect: { type: "open_christmas_gift" } };
const cocoa = { id: cocoaId, name: pool[1].name, itemType: "consumable", imageUrl: asset("cocoa"), description: "飲用後 10 分鐘內，討伐金幣增加 10%。再次飲用會刷新時間。", effect: { type: "christmas_cocoa" },
  useEffects: [{ key: "gold_gain_up", definitionName: "討伐金幣 +10%", params: { value: 10 }, duration: { mode: "seconds", value: 600 }, stackMode: "refresh" }] };
const card = { id: cardId, name: pool.at(-1).name, itemType: "collectible", imageUrl: asset("midnight-postcard"), description: "聖誕禮物箱限定紀念明信片。", effect: { type: "none" } };
function hasCard(progress) {
  return Boolean(progress?.christmasPostcardClaimed || progress?.inventory?.some(it => it.itemId === cardId) || progress?.chestAnnouncementKnownItemIds?.includes(cardId));
}
module.exports = { gift, cocoa, card, signature, greeting, draw, description, hasCard, pool };
