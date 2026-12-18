"use strict";
/** Idempotent shop data for the Sage's 八門遁甲. Dry run unless --apply. */
require("dotenv").config();
const { MongoClient } = require("mongodb");
const config = require("../src/config");
const ITEM_ID = "battle-banner", SHOP_ID = "shop-battle-banner";
async function main() {
  const client = new MongoClient(config.storage.mongoUri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  try {
  const db = client.db(config.storage.mongoDbName), item = await db.collection("items").findOne({ id: ITEM_ID });
  const shop = await db.collection("shopItems").findOne({ itemLibraryId: ITEM_ID });
  if (shop && shop.id !== SHOP_ID) throw new Error("陣旗已有其他商店商品，請先人工核對");
  if (shop && (Number(shop.price) !== 50000 || shop.currency !== "gold" || !shop.enabled)) throw new Error("陣旗現有商店設定不是 50,000 金幣且上架，請先人工核對");
  if (item && (item.name !== "陣旗" || item.itemType !== "consumable")) throw new Error("陣旗道具 ID 已被其他道具使用");
  if (!process.argv.includes("--apply")) { console.log(JSON.stringify({ item: item ? "exists" : "create", shop: shop ? "exists" : "create", price: 50000, apply: false })); return; }
  const now = new Date().toISOString();
  if (!item) await db.collection("items").insertOne({ id: ITEM_ID, name: "陣旗", description: "兵聖施放八門遁甲時消耗。", itemType: "consumable", effect: { type: "none", value: 0 }, useEffects: [], passiveEffects: [], procEffects: [], combatEffects: [], tier: null, sellPrice: 0, createdAt: now, updatedAt: now });
  if (!shop) await db.collection("shopItems").insertOne({ id: SHOP_ID, itemLibraryId: ITEM_ID, name: "陣旗", description: "兵聖施放八門遁甲時消耗。", itemType: "consumable", effect: { type: "none", value: 0 }, currency: "gold", price: 50000, stock: -1, maxPerMonth: 0, maxPerDay: 0, maxOwn: 0, enabled: true, isSale: false, allowedTiers: [], useEffects: [], passiveEffects: [], procEffects: [], combatEffects: [], createdAt: now });
  console.log(JSON.stringify({ item: item ? "exists" : "created", shop: shop ? "exists" : "created", price: 50000, apply: true }));
  } finally { await client.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
