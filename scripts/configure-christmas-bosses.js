"use strict";

const assert = require("node:assert/strict");
const christmas = require("../src/shared/christmasBosses");
const [ribbon, bell] = christmas.materialIds;
const icons = "/uploads/items/christmas-2026/";

function item(id, name, icon, fields) {
  return { id, name, imageUrl: icons + icon + ".webp", imageThumbnailUrl: icons + icon + ".webp",
    limitedEvent: true, noPetGather: true, effect: { type: "none", value: 0 }, ...fields };
}
function equipment(key, name, icon, equipSlot, requiredLevel, tier, equipStats) {
  return item("christmas-" + key, name, icon, { itemType: "equipment", equipSlot, tier, requiredLevel, equipStats,
    description: Object.entries(equipStats).map(([stat, value]) => stat.toUpperCase() + " +" + value).join("、") + "。聖誕少女限定裝備。" });
}
const items = [
  equipment("velvet-hat", "聖夜絨帽", "hat", "head_top", 10, "C", { int: 3, luk: 2 }),
  equipment("snow-boots", "踏雪短靴", "boots", "shoes", 10, "C", { agi: 3, dex: 2 }),
  equipment("rose-crown", "薔薇小王冠", "crown", "head_top", 40, "A", { int: 6, dex: 4, luk: 3 }),
  equipment("clock-cape", "午夜鐘紋披風", "cape", "garment", 40, "A", { vit: 6, agi: 4, str: 3 }),
  item(ribbon, "冬青緞帶", "ribbon", { itemType: "material", description: "集齊緞帶 ×3、銀鈴碎片 ×2，到鍊金工房包裝聖誕禮物箱。" }),
  item(bell, "銀鈴碎片", "bell", { itemType: "material", description: "午夜鐘聲留下的銀片，可在鍊金工房製作聖誕禮物箱。" }),
  item(christmas.giftId, "封印的聖誕禮物箱", "gift", { itemType: "material", description: "打上冬青緞帶的節慶禮物。封印尚未開放，可在背包保存。" }),
];
const recipe = { id: "wrap-christmas-gift", name: "封印的聖誕禮物箱", category: "christmas", categoryLabel: "聖誕鍊金",
  enabled: true, accessMode: "public", testOnly: false, goldCost: 100, maxBatch: 99, sortOrder: 250,
  inputs: [{ itemId: ribbon, quantity: 3 }, { itemId: bell, quantity: 2 }], outputs: [{ itemId: christmas.giftId, quantity: 1 }] };
const tiers = [
  { id: "ribbon", stats: { level: 12, maxHp: 24000, str: 9, agi: 10, vit: 9, int: 8, dex: 10, luk: 4, def: 8, flatDef: 6, defIgnorePct: 0, goldReward: 400, expReward: 140 },
    drops: [[ribbon, 85], [bell, 55], ["christmas-velvet-hat", 12], ["christmas-snow-boots", 12]],
    phases: [[50, 1, 1, "藏起禮盒"], [0, 1.15, 1, "驚喜拆封"]], cooldown: 15 },
  { id: "midnight", stats: { level: 48, maxHp: 1600000, str: 76, agi: 53, vit: 75, int: 49, dex: 66, luk: 35, def: 38, flatDef: 88, defIgnorePct: 35, goldReward: 6500, expReward: 2200 },
    drops: [[ribbon, 95, 3], [bell, 75, 2], ["christmas-rose-crown", 8], ["christmas-clock-cape", 8]],
    phases: [[60, 1, 1, "午夜序曲"], [25, 1.15, 1, "第二聲鐘響"], [0, 1.35, 0.85, "銀鈴碎鳴"]], cooldown: 30 },
];
const monsters = [], configs = [];
for (const [i, tier] of tiers.entries()) {
  const zone = christmas.zones[i];
  const monster = { id: "christmas-" + tier.id + "-maiden", name: "邪惡聖誕少女・" + zone.label, seq: 1, zone: zone.key,
    ...tier.stats, entryFee: zone.defaultEntryFee, element: "water", elementLevel: i ? 3 : 1, isBoss: true, enabled: true,
    spawnRate: 100, equipment: {}, skills: [], passiveEffects: [], procEffects: [],
    drops: tier.drops.map(([itemId, chance, maxQuantity]) => ({ itemId, itemName: items.find(it => it.id === itemId).name, chance, ...(maxQuantity ? { maxQuantity } : {}) })),
    imageUrl: "/uploads/monsters/christmas-" + tier.id + ".webp", imageThumbnailUrl: "/uploads/monsters/christmas-" + tier.id + "-face.webp" };
  monsters.push(monster);
  items.push(item("chest-christmas-" + tier.id, i ? "午夜貢獻寶箱" : "偷禮貢獻寶箱", tier.id + "-chest", {
    itemType: "consumable", description: "世界王貢獻排名獎勵，隨機取得該階少女的一項掉落。",
    effect: { type: "open_world_boss_chest", monsterId: monster.id, bossName: monster.name } }));
  configs.push({ _id: zone.bossKey, value: { enabled: true, targetZone: zone.key, eliteZoneKey: zone.key,
    weeklyUnlockKillTarget: 1, battleTimeLimitMinutes: 60, respawnCooldownMinutes: tier.cooldown,
    phaseConfig: tier.phases.map(([hpBelowPercent, atkMultiplier, defMultiplier, note], j) => ({
      phase: j + 1, hpBelowPercent, atkMultiplier, defMultiplier, note, agiBonus: 0, lightningEnabled: false })) } });
}

// Retain the first release as a migration baseline, including already-issued equipment IDs.
const previous = new Map([...monsters, ...items].map(row => [row.id, structuredClone(row)]));
const setName = "聖夜鐘樓";
const gear = require("../src/shared/christmasGear.json").map(({ key, name, stats, atkStat, twoHanded }) => {
  const weapon = Boolean(atkStat);
  const id = { head_top: "rose-crown", garment: "clock-cape" }[key] || key;
  const icon = { head_top: "crown", garment: "cape", shoes: "boots" }[key] || key;
  const row = equipment(id, name, icon, weapon ? "weapon" : key, weapon ? 50 : 40, weapon ? "S" : "A", stats);
  Object.assign(row, { eventBossKey: "christmas_midnight", setKey: "christmas_midnight", setName,
    elementDrop: { element: "water", chancePct: 100, minLevel: weapon ? 3 : 2, maxLevel: weapon ? 4 : 3 },
    description: weapon ? "水屬性 3～4。對世界王及首領傷害 +8%。聖夜鐘樓套裝武器。" : "水屬性 2～3。聖夜鐘樓套裝，3 件生命 +8%、5 件減傷 8%、7 件對首領傷害 +10%。" });
  if (weapon) Object.assign(row, { weaponType: key, atkStat, isTwoHanded: twoHanded,
    passiveEffects: [{ key: "bonus_vs_boss", target: "self", trigger: "passive", chance: 100, params: { value: 8 } }] });
  const index = items.findIndex(it => it.id === row.id);
  if (index < 0) items.push(row);
  else items[index] = row;
  return row;
});
const [apprentice, midnight] = monsters;
Object.assign(apprentice, tiers[1].stats, { level: 30, str: 83, def: 49, flatDef: 155, elementLevel: 3, drops: apprentice.drops.slice(0, 2) });
Object.assign(midnight, { level: 60, maxHp: 4500000, str: 110, agi: 79, vit: 124, int: 74, dex: 101, luk: 68,
  def: 55, flatDef: 184, defIgnorePct: 70, drops: [...midnight.drops.slice(0, 2),
    ...gear.map(row => ({ itemId: row.id, itemName: row.name, chance: row.tier === "S" ? 5 : 4.25 }))] });
for (const monster of monsters) {
  monster.imageUrl = monster.imageUrl.replace(".webp", "-companion.webp");
  monster.imageThumbnailUrl = monster.imageUrl.replace(".webp", "-face.webp");
}

// The second release used water on both bosses and throughout the set.
const waterRelease = new Map([...monsters, ...gear].map(row => [row.id, structuredClone(row)]));
Object.assign(apprentice, { element: "sun", elementLevel: 3 });
Object.assign(midnight, { element: "sun", elementLevel: 4 });
for (const row of gear) {
  row.elementDrop.element = "sun";
  if (["accessory_l", "accessory_r"].includes(row.equipSlot)) row.elementDrop.allowAccessory = true;
  row.description = row.description.replace("水屬性", "日屬性");
}

const sunRelease = new Map(monsters.map(row => [row.id, structuredClone(row)]));
for (const monster of monsters) {
  const art = require('../src/shared/bossCompanionCatalog.json').find(row => row.monsterId === monster.id);
  monster.imageUrl = art.portrait;
  monster.imageThumbnailUrl = art.portraitThumbnail;
}
const currentArtRelease = structuredClone(midnight);
const midnightCard = require('./configure-midnight-bell-card').cardFor(midnight);
items.push(midnightCard);
midnight.equipment.special_1 = midnightCard;
midnight.drops.push({ itemId: midnightCard.id, itemName: midnightCard.name, chance: 1 });

const beforeNaming = new Map(monsters.map(row => [row.id, structuredClone(row)]));
const maidenForms = require("../src/shared/bossCompanionCatalog.json").filter(row =>
  row.slug === "ribbon" || row.advancedFormOf === "ribbon");
for (const monster of monsters) {
  const form = maidenForms.find(row => row.monsterId === monster.id);
  monster.name = form.name;
}

const gifts = require("../src/shared/christmasGifts");
Object.assign(items.find(row => row.id === christmas.giftId), gifts.gift);
const previousRecipe = structuredClone(recipe);
recipe.name = gifts.gift.name;

async function configure(db, apply) {
  const groups = { items, monsters, craftingRecipes: [recipe], worldBossConfig: configs };
  function verify(row, expected) {
    for (const key of Object.keys(expected)) assert.deepEqual(row[key], expected[key], String(expected.id || expected._id) + "." + key);
  }
  const changes = [];
  const { isDeepStrictEqual } = require("node:util");
  for (const [name, rows] of Object.entries(groups)) for (const row of rows) {
    const key = row.id ? { id: row.id } : { _id: row._id };
    const collection = db.collection(name);
    const existing = await collection.findOne(key);
    if (!existing) {
      changes.push({ collection, filter: key, update: { $setOnInsert: row }, options: { upsert: true }, row, key });
      continue;
    }
    const diff = Object.keys(row).filter(field => !isDeepStrictEqual(row[field], existing[field]));
    if (!diff.length) continue;
    const old = [beforeNaming.get(row.id), row.id === recipe.id ? previousRecipe : null, row.id === midnight.id ? currentArtRelease : null, sunRelease.get(row.id), waterRelease.get(row.id), previous.get(row.id)].find(candidate =>
      candidate && Object.keys(candidate).every(field => isDeepStrictEqual(existing[field], candidate[field])));
    assert(old, "Unexpected existing definition: " + (row.id || row._id));
    verify(existing, old);
    if (name === "monsters" && diff.includes("maxHp")) {
      const zone = row.zone;
      const active = await db.collection("monsters").findOne({ _id: "monsterState:" + zone })
        || await db.collection("monsterState").findOne({ _id: zone });
      assert(!active?.value?.battleStartedAt && !active?.value?.currentHp,
        "An encounter already owns the old HP pool in " + zone);
    }
    const filter = { ...key }, fields = {};
    for (const field of diff) {
      assert.deepEqual(existing[field], old[field], row.id + "." + field);
      filter[field] = old[field] === undefined ? { $exists: false } : old[field];
      fields[field] = row[field];
    }
    changes.push({ collection, filter, update: { $set: fields }, options: {}, row, key });
  }
  if (apply) for (const { collection, filter, update, options, row, key } of changes) {
    await collection.updateOne(filter, update, options);
    verify(await collection.findOne(key), row);
  }
  return Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length]));
}
module.exports = { configure, monsters, items, recipe, configs };
if (require.main === module) (async () => {
  require("dotenv").config({ quiet: true });
  const { MongoClient } = require("mongodb");
  const client = await MongoClient.connect(process.env.MONGODB_URI);
  try { console.log(await configure(client.db(process.env.MONGODB_DB_NAME || "equipment_game"), process.argv.includes("--apply"))); }
  finally { await client.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
