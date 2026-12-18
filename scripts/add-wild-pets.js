"use strict";

const { MongoClient } = require("mongodb");
const { isDeepStrictEqual } = require("node:util");
const { FAMILIES } = require("./lib/wild-pet-families");

// The family form and the owned pet's D/C/B/A tier are two separate rolls.
const FORMS = [
  { weight: 39, rarity: "D", interval: 1, gemDelta: 0, quality: 0 },
  { weight: 30, rarity: "C", interval: 1, gemDelta: 0.1, quality: 0 },
  { weight: 20, rarity: "B", interval: 0.7, gemDelta: 0, quality: 0 },
  { weight: 10, rarity: "B", interval: 1, gemDelta: -0.1, quality: 0.15 },
  { weight: 1, rarity: "A", interval: 1.3, gemDelta: 0, quality: 0.3 },
];

function familyContent(family, index, source) {
  const eggType = family.egg;
  const eggId = "pet-egg-" + family.key;
  const art = "/uploads/pets/families/" + family.key + "/";
  const egg = {
    id: eggId, name: family.egg, eggType, itemType: "pet_egg",
    description: source.name + "掉落的寵物蛋，可孵出" + family.forms.join("、") + "。",
    imageUrl: art + "egg.webp", imageThumbnailUrl: art + "egg.webp",
    tradeable: true, dropable: true, effect: { type: "none", value: 0 }, tier: null,
  };
  const pets = family.forms.map((name, i) => {
    const form = FORMS[i];
    const id = "pet-" + family.key + "-" + (i + 1);
    const imageUrl = art + (i + 1) + ".webp";
    return {
      id, species: id, name, seq: 31 + 5 * index + i, sourceMonsterId: source.id,
      familyStage: i + 1, eggType, eggItemId: eggId, hatchWeight: form.weight, rarity: form.rarity,
      imageUrl, imageThumbnailUrl: imageUrl,
      gather: {
        intervalMult: Number((family.baseMinutes / 20 * form.interval).toFixed(3)),
        gemBias: Number((family.gemBias + form.gemDelta).toFixed(2)),
        qualityUpChance: form.quality,
      },
    };
  });
  return { source, pets, egg, drop: { itemId: eggId, itemName: egg.name, chance: 1 } };
}

function checkExisting(row, expected) {
  if (!expected || row._id !== expected.id ||
      !Object.entries(expected).every(([key, value]) => isDeepStrictEqual(row[key], value))) {
    throw new Error("資料識別或內容衝突：" + row.name);
  }
}

async function addWildPets(db, { apply = false } = {}) {
  const pets = db.collection("pets"), items = db.collection("items"), monsters = db.collection("monsters");
  const sourceRows = await monsters.find({ name: { $in: FAMILIES.map(f => f.source) } }).toArray();
  const families = FAMILIES.map((family, i) => {
    const matches = sourceRows.filter(m => m.name === family.source);
    const [source] = matches;
    if (matches.length !== 1 || !source.id || source.enabled === false || source.previewOnly) {
      throw new Error("找不到唯一可用的掉蛋怪物：" + family.source);
    }
    const content = familyContent(family, i, source);
    const existing = (source.drops || []).filter(d => d.itemId === content.egg.id);
    if (existing.length && (existing.length !== 1 || !isDeepStrictEqual(existing[0], content.drop))) {
      throw new Error("既有掉落內容不符：" + source.name);
    }
    return content;
  });
  const species = families.flatMap(f => f.pets), eggs = families.map(f => f.egg);
  const requestedPets = new Map(species.map(p => [p.id, p]));
  const requestedEggs = new Map(eggs.map(e => [e.id, e]));
  const types = eggs.map(e => e.eggType);
  const petKeys = [...requestedPets.keys()], eggKeys = [...requestedEggs.keys()];
  for await (const p of pets.find({ $or: [{ _id: { $in: petKeys } }, { id: { $in: petKeys } }, { eggType: { $in: types } },
    { name: { $in: species.map(p => p.name) } }, { seq: { $in: species.map(p => p.seq) } }] })) {
    checkExisting(p, requestedPets.get(p.id));
  }
  for await (const e of items.find({ $or: [{ _id: { $in: eggKeys } }, { id: { $in: eggKeys } }, { name: { $in: types } }, { eggType: { $in: types } }] })) {
    checkExisting(e, requestedEggs.get(e.id));
  }
  const counts = { species: species.length, eggs: eggs.length, sources: families.length, insertedPets: 0, insertedEggs: 0, addedDrops: 0 };
  if (!apply) return counts;

  // No monster can drop an egg until all five of its forms exist.
  const stamp = new Date().toISOString();
  async function insertMissing(collection, entries) {
    const updates = entries.map(doc => ({ updateOne: {
      filter: { _id: doc.id }, update: { $setOnInsert: { ...doc, createdAt: stamp, updatedAt: stamp } }, upsert: true,
    } }));
    return (await collection.bulkWrite(updates)).upsertedCount;
  }
  counts.insertedPets = await insertMissing(pets, species);
  counts.insertedEggs = await insertMissing(items, eggs);
  for (const { source, drop } of families) {
    const result = await monsters.updateOne({ _id: source._id, "drops.itemId": { $ne: drop.itemId } }, {
      $push: { drops: drop }, $set: { updatedAt: stamp },
    });
    counts.addedDrops += result.modifiedCount;
  }
  return counts;
}

async function main() {
  require("dotenv").config({ quiet: true });
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some(a => !["--apply", "--dry-run"].includes(a))) throw new Error("請使用 --dry-run 或 --apply");
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    console.log(await addWildPets(client.db(process.env.MONGODB_DB_NAME || "equipment_game"), { apply: args.includes("--apply") }));
  } finally { await client.close(); }
}

module.exports = { addWildPets, familyContent, FORMS };
if (require.main === module) main().catch(err => { console.error(err.message); process.exitCode = 1; });
