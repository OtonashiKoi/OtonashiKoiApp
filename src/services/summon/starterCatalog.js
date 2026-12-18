"use strict";
const { PACK_ID, NPC_CHANCES, GEAR_CHANCE } = require("../../shared/starterPack");
const { isUnavailableEquipment } = require("../../shared/equipmentAvailability");
const { quote } = require("./drawRules");
const gearIds = require("./gearIds.json");
const slots = ["weapon", "shield", "armor", "garment", "shoes", "head_top", "head_mid", "head_low", "accessory_l", "accessory_r"];

async function loadStarterCatalog(db) {
  const cardIds = Object.keys(NPC_CHANCES);
  const items = await db.collection("items").find({ enabled: { $ne: false }, $or: [
    { id: PACK_ID },
    { id: { $in: cardIds }, isNpcCard: true, itemType: "equipment", equipSlot: "special" },
    { id: { $in: gearIds }, itemType: "equipment", tier: "D", equipSlot: { $in: slots },
      isNpcCard: { $ne: true }, monsterCardOf: { $in: [null, ""] } },
  ] }).sort({ id: 1 }).toArray();
  const gear = [], cards = new Map();
  let pack;
  for (const item of items) {
    if (item.id === PACK_ID) pack = item;
    else if (isUnavailableEquipment(item)) continue;
    else if (Object.hasOwn(NPC_CHANCES, item.id)) cards.set(item.id, item);
    else gear.push(item);
  }
  if (!pack || cards.size !== cardIds.length || !gear.length) return null;
  return { pack, cards, gear };
}

function starterPackView(catalog) {
  if (!catalog) return null;
  const { pack, cards, gear } = catalog;
  function entry(item, chancePercent) {
    return { key: item.id, name: item.name, tier: item.tier, kind: item.isNpcCard ? "card" : "gear",
      label: item.isNpcCard ? "NPC 卡片" : item.equipSlot === "weapon" ? "武器" : "裝備",
      imageUrl: item.imageThumbnailUrl || item.imageUrl, chancePercent };
  }
  return { name: "新手卡包", imageUrl: pack.imageUrl || pack.imageThumbnailUrl,
    actions: [1, 11].map(count => ({ count, cost: quote("gold", "starter", count) })),
    entries: [...Object.entries(NPC_CHANCES).map(([id, chance]) => entry(cards.get(id), chance)),
      ...gear.map(item => entry(item, GEAR_CHANCE / gear.length))] };
}

module.exports = { loadStarterCatalog, starterPackView };
