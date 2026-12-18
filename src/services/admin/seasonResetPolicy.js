"use strict";

const { createGameProgress, createWoodenSword } = require("../../domain/progress/createGameProgress");
const { slimInventoryArray } = require("../../shared/inventoryStorage");

// 第一章劇情錨點跟著 storyProgress 跨季保留；不要泛用「綁定道具」判定，避免未來把賽季綁定物也留下。
const PERSISTENT_STORY_ITEM_IDS = new Set(["s-legend-resonance"]);

const { worldShardIds } = require("../../shared/bossCompanions");
const { CATALOG, createCompanion, definition } = require("../../shared/ownedCompanions");

function resetCompanionRoster(state) {
  const roster = state.roster.map(c => {
    const fresh = createCompanion(c.key, c.id);
    return {
      ...fresh,
      obtainedAt: c.obtainedAt,
      bagCapacity: c.bagCapacity ?? fresh.bagCapacity,
      appearanceStage: Math.max(c.appearanceStage ?? 0, c.advanceStage ?? 0),
      advanceStage: definition(c.key).stars >= 4 ? c.advanceStage ?? 0 : 0,
    };
  });
  return { ...state, roster, revision: (state.revision ?? 0) + 1, battle: null };
}

const RESET_UNSET_FIELDS = [
  "pkRating", "towerRecord", "bestiary", "jobTransfers", "levelReachedAt", "soloBoss", "zoneCombo",
  "bardScore", "bardStreak", "berserkGauge", "diceGauge", "diceLuck", "oniGauge", "sageGauge",
  "shadowGauge", "sniperGauge", "sunSpirit", "accountSoloBoss", "accountWorldBossClears", "equipPresetNames",
  "partyPendingDrops", "partyItemReceipts", "partyPotionReceipts", "partyJobStateReceipt", "partyProgressReceipts",
  "weaponChoiceReceipts", "combatPotionPlan", "combatPotionSettings", "starterPotionSeason", "starterPotionsLeft",
];

const SEASON_RESET_RULES = Object.freeze({
  keep: [
    "玩家身分與建立時間", "鑽石", "付費背包格", "會員階級", "稱號", "收藏品",
    "劇情進度", "跨季保留道具", "寵物圖鑑", "卡片圖鑑與已領收藏獎勵",
    "夥伴本體、已解鎖立繪與外觀、五星召喚碎片、世界王與五星突破、夥伴池保底",
    "交易稽核紀錄", "舊季任務/簽到封存", "舊季拍賣紀錄",
  ],
  reset: [
    "等級/經驗/職業/配點", "戰鬥裝備與一般背包", "金幣與賽季背包格", "實際寵物",
    "夥伴等級、經驗、配點、裝備與背包，世界王碎片、召喚三星碎片與三星突破戰力",
    "怪物圖鑑", "PK/爬塔/單人王/KDA", "任務/簽到/掛機/疲勞", "一般賽季錨點",
    "副本待領裝備與結算收據", "拍賣上架", "怪物與世界王狀態", "直播賽季/短期加成與里程碑", "賽季通行證",
  ],
});

function itemTypeOf(item) {
  return String(item?.itemType || "").toLowerCase();
}

function isTitle(item) {
  return String(item?.equipSlot || "") === "title_eq" || itemTypeOf(item) === "title";
}

function isCollectible(item) {
  return ["collectible", "collection"].includes(itemTypeOf(item));
}

function isPersistentStoryItem(item) {
  return isSeasonPersistentItem(item);
}

function isSeasonPersistentItem(item, persistentItemIds = PERSISTENT_STORY_ITEM_IDS) {
  const id = String(item?.itemId || item?.id || "");
  // Older inventory and auction snapshots can still carry the original persistence flag.
  if (worldShardIds.has(id)) return false;
  return item?.seasonPersistent === true || persistentItemIds.has(id);
}

function filterKeptInventory(inventory, persistentItemIds = PERSISTENT_STORY_ITEM_IDS) {
  const entries = Array.isArray(inventory) ? inventory : [];
  return slimInventoryArray(entries.filter((item) => {
    if (!item || itemTypeOf(item) === "pet_egg") return false;
    return isTitle(item) || isCollectible(item) || isSeasonPersistentItem(item, persistentItemIds);
  }));
}

function keepEquipped(item, predicate) {
  return item && predicate(item) ? item : null;
}

function buildProgressResetUpdate(oldProgress, nowIso = new Date().toISOString(), {
  seasonKey = null,
  persistentItemIds = PERSISTENT_STORY_ITEM_IDS,
} = {}) {
  const old = oldProgress || {};
  const fresh = createGameProgress(String(old.playerId || ""));
  fresh.equipment.title_eq = keepEquipped(old.equipment?.title_eq, isTitle);
  fresh.equipment.anchor = keepEquipped(old.equipment?.anchor, (item) => isSeasonPersistentItem(item, persistentItemIds));

  const set = {
    level: 1,
    levelStartedAt: null,
    levelUpHistory: [],
    exp: 0,
    job: "Novice",
    jobLevel: 1,
    jobExp: 0,
    statusPoints: 0,
    allocatedPoints: 0,
    allocatedAttrs: {},
    attributes: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 },
    equipment: fresh.equipment,
    inventory: filterKeptInventory(old.inventory, persistentItemIds),
    equipPresets: {},
    activePreset: "A",
    activeEffects: [],
    pets: [],
    activePetUuid: null,
    pkWins: 0,
    pkLosses: 0,
    flags: {},
    updatedAt: nowIso,
  };
  // Unfinished onboarding keeps its one reserved instance through a season change.
  const tutorial = old.firstAdventure;
  if (tutorial?.stage === "battle") set.equipment.weapon = null;
  if (tutorial?.stage === "inventory") {
    const sword = { ...createWoodenSword(tutorial.swordUuid, "firstAdventure"), locked: true };
    const wasEquipped = old.equipment?.weapon?.uuid === sword.uuid;
    set.equipment.weapon = wasEquipped ? sword : null;
    set.inventory = set.inventory.filter(item => item.uuid !== sword.uuid);
    if (!wasEquipped) set.inventory.push(sword);
  }
  // 跨季物可能穿在其他槽位；實體物保留，裝備方案只是引用，不從方案複製物品。
  const keptEquipment = new Set(Object.values(set.equipment).filter(Boolean).map((item) => item.uuid).filter(Boolean));
  const keptBag = new Set(set.inventory.map((item) => item.uuid).filter(Boolean));
  for (const item of filterKeptInventory([...Object.values(old.equipment || {}).filter(Boolean), ...(old.partyPendingDrops || [])], persistentItemIds)) {
    if (item.uuid && (keptEquipment.has(item.uuid) || keptBag.has(item.uuid))) continue;
    set.inventory.push(item);
    if (item.uuid) keptBag.add(item.uuid);
  }
  if (old.characterSlots && typeof old.characterSlots === "object") {
    const activeSlot = require("../../shared/characterLevelSummary").activeCharacterSlot(old);
    const slots = {};
    for (const [slot, snapshot] of Object.entries(old.characterSlots)) {
      if (Number(slot) === activeSlot || !snapshot || typeof snapshot !== "object") continue;
      const reset = buildProgressResetUpdate({ ...snapshot, playerId: old.playerId, characterSlots: null, inventory: [] }, nowIso, { seasonKey, persistentItemIds });
      // 背包為帳號共用，快照只保存人物資料。
      const { inventory: extraKept, characterSlots: _ignored, ...character } = reset.$set;
      for (const item of extraKept) {
        if (item.uuid && (keptEquipment.has(item.uuid) || keptBag.has(item.uuid))) continue;
        set.inventory.push(item);
        if (item.uuid) keptBag.add(item.uuid);
      }
      slots[slot] = character;
    }
    const { inventory: _bag, ...active } = set;
    slots[String(activeSlot)] = structuredClone(active);
    set.characterSlots = slots;
    set.activeCharacterSlot = activeSlot;
  }
  if (old.ownedCompanions) set.ownedCompanions = resetCompanionRoster(old.ownedCompanions);
  if (seasonKey) set.seasonKey = String(seasonKey);
  const unset = Object.fromEntries(RESET_UNSET_FIELDS.map((field) => [field, ""]));
  for (const c of CATALOG) {
    if (c.stars === 3 || c.shardId) unset["companionShards." + c.key] = "";
  }
  return { $set: set, $unset: unset };
}

function removableUniqueGrantFilter(discordId, persistentItemIds = PERSISTENT_STORY_ITEM_IDS) {
  return {
    discordId: String(discordId),
    itemId: { $nin: [...persistentItemIds] },
  };
}

module.exports = {
  PERSISTENT_STORY_ITEM_IDS,
  RESET_UNSET_FIELDS,
  SEASON_RESET_RULES,
  isTitle,
  isCollectible,
  isPersistentStoryItem,
  isSeasonPersistentItem,
  filterKeptInventory,
  buildProgressResetUpdate,
  removableUniqueGrantFilter,
};
