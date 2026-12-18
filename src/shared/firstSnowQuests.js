"use strict";

const { ENHANCE_GEMS } = require("./enhanceConfig");

const SEASON_KEY = "first-snow-wishes";
const GROUP_KEY = "first_snow_wishes_v1";
const QUEST_PREFIX = "first-snow-";
const TITLE_ID = "title-first-snow-stargazer";
const titleArt = `/uploads/items/first-snow-v1/${TITLE_ID}`;
const titleItem = {
  id: TITLE_ID, name: "初雪引星人", description: "星願初雪賽季累積討伐 3,000 次的紀念稱號。永久收藏，無能力加成。",
  itemType: "equipment", equipSlot: "title_eq", tier: null, seasonPersistent: true,
  effect: { type: "none", value: 0 }, equipStats: {}, useEffects: [], passiveEffects: [],
  procEffects: [], combatEffects: [], imageUrl: `${titleArt}.webp`, imageThumbnailUrl: `${titleArt}-thumb.webp`,
};

const { DIAMOND_FIVE } = require("./summonTickets");
const { HOLY_BELLS_ID } = require("./holyBellsTitle");
const christmasTitle = {
  ...titleItem, id: HOLY_BELLS_ID, name: "聖夜聽鈴人",
  description: "本季參與擊敗進階聖誕世界王午夜鈴姬 10 場的永久稱號。持有即可在遊戲大廳及綁定的 OBS 聊天室使用聖誕信封。每年 12 月裝備時，LUK +5，戰鬥與掛機經驗值、金幣各 +3%（台灣時間）。",
  imageUrl: "/uploads/items/christmas-2026/handbell.webp", imageThumbnailUrl: "/uploads/items/christmas-2026/handbell.webp",
};

const gem = (tier, qty) => ({ itemId: ENHANCE_GEMS[tier], qty });
const specifications = {
  daily: [
    ["patrol", "雪徑巡行", "battle_count", 30, "出戰 30 次。", 0, [], 30],
    ["hunt", "雪線討伐", "battle_win", 20, "擊敗 20 隻怪物。", 0, [], 30],
    ["strike", "破霜一擊", "damage_total", 3000, "累積造成 3,000 點傷害。", 0, [], 20],
    ["equip", "整裝出發", "equip_count", 1, "穿戴裝備 1 次。", 0, [], 20],
    ["combo", "連擊熱身", "combo_count", 3, "觸發連擊 3 次。", 0, [], 20],
    ["forge", "冬日鍛造", "enhance_count", 1, "成功強化裝備 1 次。", 0, [], 30],
    ["score-30", "30 分補給", "daily_score", 30, "累積 30 分。", 1000],
    ["score-50", "50 分補給", "daily_score", 50, "累積 50 分。", 0, [gem("D", 2)]],
    ["score-80", "80 分補給", "daily_score", 80, "累積 80 分。", 2000, [gem("C", 1)]],
    ["complete", "初雪補給", "daily_score", 100, "累積 100 分。", 0, [{ itemId: DIAMOND_FIVE, qty: 1 }]],
  ],
  weekly: [
    ["patrol", "雪原長巡", "battle_count", 500, "出戰 500 次。", 6000],
    ["hunt", "雪夜討伐", "battle_win", 300, "擊敗 300 隻怪物。", 6000],
    ["equip", "整裝待雪", "equip_count", 5, "穿戴裝備 5 次。", 4000],
    ["forge", "冬夜爐火", "enhance_count", 3, "成功強化裝備 3 次。", 4000],
    ["strike", "穿越風雪", "damage_total", 50000, "累積造成 50,000 點傷害。", 4000],
    ["complete", "雪原週補給", "weekly_complete_count", 5, "完成全部每週任務，領取樂園星願券・十抽 1 張。", 0, [{ itemId: "summon-ticket-diamond-companions-ten", qty: 1 }]],
  ],
  season: [
    ["trail", "踏雪尋星", "battle_win", 100, "擊敗 100 隻怪物。", 1000, [gem("D", 2)]],
    ["patrol", "雪原足跡", "battle_count", 500, "出戰 500 次。", 3000, [gem("C", 2)]],
    ["equip", "雪行整備", "equip_count", 20, "穿戴裝備 20 次。", 5000, [gem("B", 2)]],
    ["forge", "星火鍛造", "enhance_count", 25, "成功強化裝備 25 次。", 5000, [gem("A", 2)]],
    ["strike", "破霜之光", "damage_total", 500000, "累積造成 500,000 點傷害。", 10000, [gem("B", 3)]],
    ["veteran", "聖夜討伐", "christmas_boss_clear", 10, "參與擊敗午夜鈴姬 10 場。領取永久稱號與樂園星願券・五抽。", 0,
      [{ itemId: christmasTitle.id, qty: 1, oncePerAccount: true }, { itemId: DIAMOND_FIVE, qty: 1 }]],
    ["stargazer", "初雪引星人", "battle_win", 3000, "擊敗 3,000 隻怪物，取得本季永久紀念稱號「初雪引星人」。", 10000,
      [gem("B", 3), { itemId: TITLE_ID, qty: 1, oncePerAccount: true }]],
    ["potions", "冬日製藥", "winter_potion_craft", 20, "親手製作復活藥水 10 瓶（大小合計），以及回復藥水（大）10 瓶。", 0,
      [{ itemId: "summon-ticket-gold-companions-single", qty: 10 }]],
    ["battles", "千場征途", "battle_count", 1001, "本季出戰超過 1,000 場（達到 1,001 場）。", 0,
      [{ itemId: "summon-ticket-gold-pets-single", qty: 10 }]],
  ],
};

const quests = Object.entries(specifications).flatMap(([cadence, rows]) => rows.map(
  ([slug, title, type, target, description, rewardGold, rewardItems = [], dailyPoints], index) => ({
    id: QUEST_PREFIX + cadence + "-" + slug, groupKey: GROUP_KEY, cadence, title, type, target, description,
    ...(dailyPoints ? { dailyPoints } : {}),
    rewardGold, rewardItems, rewardExp: 0, rewardDiamond: 0, rewardItemId: null, sortOrder: (index + 1) * 10,
    resetPolicy: { daily: "tw_daily", weekly: "tw_weekly", season: "once" }[cadence],
    claimOnce: cadence === "season", unlockLevel: 0, levelLimit: 0, hideIfRewardOwned: false,
  })
));

module.exports = { SEASON_KEY, GROUP_KEY, QUEST_PREFIX, titleItem, christmasTitle, quests };
