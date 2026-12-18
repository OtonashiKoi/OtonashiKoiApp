"use strict";
require("dotenv").config({ quiet: true });
const { MongoClient } = require("mongodb");
const assert = require("node:assert/strict");
const { ENHANCE_GEMS: gems } = require("../src/shared/enhanceConfig");
const potions = require("../src/shared/seasonPotions");

// One batch. Gold and ingredients together exceed the NPC resale value of the output.
const recipes = [
  [potions.SMALL, "small", 2, 10, [gems.D]],
  [potions.MEDIUM, "medium", 2, 20, [gems.C]],
  [potions.LARGE, "large", 2, 40, [gems.B]],
  [potions.REVIVE, "revive", 1, 160, [gems.C, "element-stone-wood"]],
  [potions.GREAT_REVIVE, "great-revive", 2, 100, [gems.A, "element-stone-water"]]
];
async function configure(db, apply) {
  const shop = db.collection("shopItems"), book = db.collection("craftingRecipes");
  const changes = [];
  for (const [output, key, quantity, goldCost, materials] of recipes) {
    const defs = await db.collection("items").find({ id: { $in: [output, ...materials] } }).toArray();
    assert.equal(defs.length, materials.length + 1, key + " missing ingredients");
    const [listing, ...duplicates] = await shop.find({ itemLibraryId: output }).toArray();
    assert(listing && !duplicates.length, key + " ambiguous shop listing");
    const basic = output === potions.SMALL;
    const shopFields = basic ? { price: potions.PRICE, currency: "gold", enabled: true, stock: -1, maxOwn: 0, maxPerMonth: 0, allowedTiers: [], isSale: false } : { enabled: false };
    const name = defs.find(item => item.id === output).name;
    const recipe = { id: "brew-" + key, name, category: "potions", categoryLabel: "藥水製作", enabled: true, accessMode: "public", testOnly: false,
      goldCost, inputs: materials.map(itemId => ({ itemId, quantity: 1 })), outputs: [{ itemId: output, quantity }], maxBatch: 99, sortOrder: 201 + changes.length };
    const old = await book.findOne({ id: recipe.id });
    if (old) for (const [k,v] of Object.entries(recipe)) assert.deepEqual(old[k], v, recipe.id + " conflicts with existing recipe");
    changes.push({ recipe, shopFields, listing });
  }
  for (const { recipe, shopFields, listing } of changes) {
    if (!apply) continue;
    const filter = { _id: listing._id, itemLibraryId: listing.itemLibraryId, price: listing.price, enabled: listing.enabled };
    assert.equal((await shop.updateOne(filter, { $set: shopFields })).matchedCount, 1);
    await book.updateOne({ id: recipe.id }, { $setOnInsert: recipe }, { upsert: true });
    const actual = await shop.findOne({ _id: listing._id });
    for (const [k,v] of Object.entries(shopFields)) assert.deepEqual(actual[k],v);
    const saved = await book.findOne({ id: recipe.id });
    for (const [k,v] of Object.entries(recipe)) assert.deepEqual(saved[k],v);
  }
  return changes.map(c => ({ recipe: c.recipe.name, gold: c.recipe.goldCost, quantity: c.recipe.outputs[0].quantity, shop: c.shopFields.enabled }));
}
if (require.main === module) (async () => {
  const client = new MongoClient(process.env.MONGODB_URI);
  try { await client.connect(); console.log(await configure(client.db(process.env.MONGODB_DB_NAME || "equipment_game"), process.argv.includes("--apply"))); }
  finally { await client.close(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { configure, recipes };
