"use strict";
const { randomInt, randomUUID } = require("node:crypto");
const gearIds = require("./gearIds.json");
const petIds = require("./petsIds.json");
const { acquireCompanion } = require("../companion/companionStarterWeapon");
const { CATALOG, freshState } = require("../../shared/ownedCompanions");
const { isUnavailableEquipment } = require("../../shared/equipmentAvailability");
const { slimInventoryEntry } = require("../../shared/inventoryStorage");
const { MAX_PETS } = require("../pet/petService");
const { spendTicket } = require("../../shared/summonTickets");
const backpack = require("../backpack/backpackService");
const { AppError } = require("../../shared/errors");

// Keep the relative D/C hatch weights (60:29) in the gold summon pool.
function rollGoldPetTier(random = randomInt) {
  return random(89) < 60 ? "D" : "C";
}

function equipmentAward(item, starter = false) {
  const { _id, id, name, effect, ...fields } = item;
  const entry = { ...fields, uuid: randomUUID(), itemId: id, itemName: name, itemEffect: effect, enhanceLevel: 0, source: "summon" };
  const card = starter && item.isNpcCard === true;
  if (!card) require("../enchant/enchantService").rollForEntry(entry);
  const display = { name, label: card ? "NPC 卡片" : item.equipSlot === "weapon" ? "武器" : "裝備", tier: item.tier };
  if (starter) display.imageUrl = item.imageThumbnailUrl || item.imageUrl;
  return { kind: card ? "card" : "gear", key: id, value: slimInventoryEntry(entry), display };
}

async function prepareRewards(db, sc, buckets, currency, pool) {
  if (pool === "starter") {
    const catalog = await require("./starterCatalog").loadStarterCatalog(db);
    if (!catalog) throw new AppError("SUMMON_CATALOG", "新手卡包獎品準備中。", 503);
    return buckets.map(key => equipmentAward(key === "starterGear" ? catalog.gear[randomInt(catalog.gear.length)] : catalog.cards.get(key), true));
  }
  // Keep the original bucket ID for pending summon orders.
  const lists = { fourStar: CATALOG.filter(c => !c.shardId && c.stars === 3), fiveStar: CATALOG.filter(c => !c.shardId && c.stars === 5), pet: [] };
  const equipment = await db.collection("items").find({ id: { $in: gearIds }, enabled: { $ne: false }, itemType: "equipment" }).toArray();
  for (const item of equipment) {
    if (isUnavailableEquipment(item)) continue;
    const bucket = item.tier === "A" ? (item.equipSlot === "weapon" ? "weaponA" : "armorA") : "gear" + item.tier;
    (lists[bucket] ||= []).push(item);
  }
  if (buckets.includes("pet")) lists.pet = await db.collection("pets").find({ id: { $in: petIds }, enabled: { $ne: false } }).toArray();
  const awards = [];
  for (const bucket of buckets) {
    const list = lists[bucket];
    if (!list?.length) throw new AppError("SUMMON_CATALOG", "此卡池獎品準備中。", 503);
    const item = list[randomInt(list.length)];
    if (bucket === "fourStar" || bucket === "fiveStar") {
      awards.push({ kind: "companion", key: item.key, value: await acquireCompanion(item.key, sc.itemRepository) });
    } else if (bucket === "pet") {
      const now = Date.now();
      awards.push({ kind: "pet", key: item.id, value: {
        uuid: randomUUID(), petId: item.id, species: item.species, speciesName: item.name, nickname: item.name,
        eggType: item.eggType || "dragon", familyStage: item.familyStage, imageUrl: item.imageUrl,
        imageThumbnailUrl: item.imageThumbnailUrl, rarity: rollGoldPetTier(),
        gatherMod: item.gather, combatPassives: item.combatPassives || null, stage: "grown", level: 1,
        growthExp: 0, satiety: 100, lastSatietyAt: now, lastSettleAt: now, accruedItems: [], bornAt: new Date(now).toISOString()
      } });
    } else {
      awards.push(equipmentAward(item));
      continue;
    }
    const award = awards.at(-1);
    award.display = { name:item.name, label:award.kind==='companion' ? item.job : award.kind==='pet' ? '寵物' : item.equipSlot==='weapon' ? '武器' : '裝備' };
    if (award.kind==='companion') award.display.stars=item.stars;
  }
  return awards;
}

// Use only targeted updates: unrelated player state must survive settlement retries.
function assertSpace(progress, op, capacity) {
  const pets = op.awards.filter(a => a.kind === "pet");
  const gear = op.awards.filter(a => a.kind === "gear");
  if (pets.length && (progress.pets?.length || 0) + pets.length > MAX_PETS)
    throw new AppError("SUMMON_SPACE", "寵物欄空間不足，整理後回來領取這次召喚。", 409);
  if (gear.length && backpack.countEquipment(progress.inventory) + gear.length > capacity)
    throw new AppError("SUMMON_SPACE", "背包空間不足，整理後回來領取這次召喚。", 409);
}
function delivery(progress, op, capacity) {
  assertSpace(progress, op, capacity);
  const pets = op.awards.filter(a => a.kind === "pet");
  const inventoryAwards = op.awards.filter(a => a.kind === "gear" || a.kind === "card");
  const set = { updatedAt: new Date(Math.max(Date.now(), (Date.parse(progress.updatedAt) || 0) + 1)).toISOString() };
  if (op.pool !== "starter") set["summonCounters." + op.poolKey] = op.misses;
  const push = {}, inc = {}, prizes = [];
  const state = progress.ownedCompanions ? { ...progress.ownedCompanions, roster: [...progress.ownedCompanions.roster] } : freshState();
  const owned = new Set(state.roster.map(c => c.key));
  for (const a of op.awards) {
    const prize = { key: a.key, kind: a.kind, ...a.display };
    if (a.kind === "companion") {
      if (owned.has(a.key)) {
        const field = "companionShards." + a.key; inc[field] = (inc[field] || 0) + 1; prize.shards = 1;
      } else {
        owned.add(a.key); state.roster.push(a.value); state.revision++; set.ownedCompanions = state;
      }
    } else if (a.kind === "card") {
      if (!progress.cardDex?.[a.key]) set["cardDex." + a.key] = set.updatedAt;
    } else if (a.kind === "pet") {
      prize.petRarity = a.value.rarity;
      const dexKey = a.key + ":" + a.value.rarity;
      if (!progress.petDex?.[dexKey]) set["petDex." + dexKey] = set.updatedAt;
    }
    prizes.push(prize);
  }
  const entries = inventoryAwards.map(a => a.value);
  if (op.ticketId) {
    // One guarded progress write spends the ticket and records every prize and the receipt.
    set.inventory = spendTicket(progress.inventory || [], op.ticketId).concat(entries);
  } else if (entries.length) push.inventory = { $each: entries };
  if (pets.length) push.pets = { $each: pets.map(a => a.value) };
  set.summonReceipt = { id: op._id, prizes, misses: op.misses };
  return { $set: set, ...(Object.keys(push).length ? { $push: push } : {}), ...(Object.keys(inc).length ? { $inc: inc } : {}) };
}
module.exports = { rollGoldPetTier, prepareRewards, delivery, assertSpace };
