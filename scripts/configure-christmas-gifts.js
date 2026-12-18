"use strict";
const { gift, card, cocoa, pool, signature, greeting } = require("../src/shared/christmasGifts");

async function migratePostcard(db) {
  // Copy the text as it exists at the instant of the write, including producer edits.
  // An intentionally empty article is already migrated and must stay empty.
  await db.collection("items").updateOne(
    { id: card.id, collectionArticle: { $exists: false } },
    [{ $set: {
      collectionArticle: { $cond: [
        { $ne: [{ $trim: {input: { $ifNull: ["$description", ""] }} }, ""] },
        { $concat: ["$description", "\n\n", { $literal: signature }] }, ""
      ] },
      description: { $literal: card.description }
    } }]
  );
}

async function configure(db) {
  const items = db.collection("items");
  for (const item of [gift, cocoa, card]) {
    const { description, ...fields } = item;
    const update = { $set: { ...fields, imageThumbnailUrl: item.imageUrl, limitedEvent: true, noPetGather: true } };
    if (item.id === card.id) update.$setOnInsert = { description, collectionArticle: greeting + "\n\n" + signature };
    else update.$set.description = description;
    await items.updateOne({ id: item.id }, update, { upsert: true });
  }
  await migratePostcard(db);
  await db.collection("craftingRecipes").updateOne({ id: "wrap-christmas-gift" }, { $set: { name: gift.name } });
  for (const row of pool.filter(p => p.id !== "gold")) {
    if (!await items.findOne({ id: row.id }, { projection: { _id: 1 } })) throw new Error("Missing gift prize " + row.id);
  }
}
module.exports = { configure, migratePostcard };
if (require.main === module) (async () => {
  require("dotenv").config({quiet:true});
  if (!process.argv.includes("--apply")) throw new Error("Pass --apply to register gifts.");
  const { getMongoDb, closeMongoClient } = require("../src/adapters/mongo/createMongoClient");
  try { await (process.argv.includes("--article-only") ? migratePostcard : configure)(await getMongoDb()); } finally { await closeMongoClient(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
