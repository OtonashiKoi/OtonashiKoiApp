"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { BSON, MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { NPC_CHANCES, PACK_ID } = require("../src/shared/starterPack");
const { quote, drawBatch } = require("../src/services/summon/drawRules");
const { createStandaloneCurrencySettlement } = require("../src/adapters/mongo/standaloneCurrencySettlement");

function verifyRules() {
  const counts = {};
  for (let i = 0; i < 100; i++) {
    const drawn = drawBatch({ currency: "gold", pool: "starter", count: 1, misses: 59 }, () => i);
    const [key] = drawn.buckets;
    counts[key] = (counts[key] || 0) + 1;
    assert.equal(drawn.misses, 0);
  }
  assert.deepEqual(counts, { ...NPC_CHANCES, starterGear: 47 });
  const allGear = drawBatch({ currency: "gold", pool: "starter", count: 11, misses: 59 }, () => 99);
  assert.deepEqual(allGear.buckets, Array(11).fill("starterGear"));
  assert.throws(() => quote("diamond", "starter", 5));
  assert.throws(() => quote("gold", "starter", 10));
  assert.equal(quote("gold", "starter", 1), 100000);
  assert.equal(quote("gold", "starter", 11), 1000000);
}

function snapshotItems() {
  const path = process.argv[2];
  if (!path) throw Error("Provide the item library BSON snapshot path");
  const raw = fs.readFileSync(path);
  const bytes = path.endsWith(".gz") ? require("node:zlib").gunzipSync(raw) : raw;
  let pos = 0;
  const items = [];
  while (pos < bytes.length) {
    const size = bytes.readInt32LE(pos);
    assert.ok(size >= 5 && pos + size <= bytes.length);
    items.push(BSON.deserialize(bytes.subarray(pos, pos + size)));
    pos += size;
  }
  return items;
}

async function run() {
  verifyRules();
  const items = snapshotItems();
  const server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri();
  process.env.MONGODB_DB_NAME = "starter_pack_test";
  process.env.JWT_SECRET = randomUUID();
  const client = await MongoClient.connect(server.getUri());
  const { prepareRewards, delivery } = require("../src/services/summon/rewards");
  const { SummonService } = require("../src/services/summon/summonService");
  const { ShopService } = require("../src/services/shop/shopService");
  try {
    const db = client.db(process.env.MONGODB_DB_NAME);
    const getDb = async () => db;
    await db.collection("items").insertMany(items);
    const shopRow = { id: "legacy", itemLibraryId: PACK_ID, enabled: true, price: 50000 };
    const shop = new ShopService({ findAll: async () => [shopRow], findById: async () => shopRow });
    assert.equal((await shop.listItems()).length, 0);
    assert.equal((await shop.listItems({ includeDisabled: true })).length, 1);
    await assert.rejects(shop.purchase("test", "Test", "legacy"), error => error.code === "SHOP_ITEM_DISABLED");

    const playerId = "starter-tester", seasonKey = "test-season";
    const keys = Object.keys(NPC_CHANCES);
    const counters = { gold_pets: 59, gold_companions: 29, diamond_companions: 6 };
    await db.collection("progress").insertOne({ playerId, seasonKey, inventory: [], summonCounters: counters });
    await db.collection("wallets").insertOne({ playerId, seasonKey, gold: 1100000, diamond: 3 });
    let failAfterCharge = true, cap = 100;
    const transactionRepository = createStandaloneCurrencySettlement({ getDb, fault: async point => {
      if (point === "after-wallet" && failAfterCharge) { failAfterCharge = false; throw Error("simulated stop after debit"); }
    } });
    const sc = { transactionRepository };
    const service = new SummonService(sc, getDb, { ownership() {}, capacity: async () => ({ cap }),
      // Pin one representative 10+1 so catalog, card dex, slot, and recovery checks are deterministic.
      prepare: (db, sc, buckets, currency, pool) => prepareRewards(db, sc,
        buckets.length === 11 ? [...keys, "starterGear", "starterGear", "starterGear"] : [keys[0]], currency, pool) });
    const { starterPack } = await service.state(playerId);
    const cards = starterPack.entries.filter(row => row.kind === "card");
    const gear = starterPack.entries.filter(row => row.kind === "gear");
    assert.equal(cards.length, 8);
    assert.ok(gear.length && gear.every(row => row.tier === "D" && row.chancePercent === 47 / gear.length));
    assert.ok(starterPack.entries.every(row => row.imageUrl && row.name));
    assert.ok(gear.some(row => row.label === "武器") && gear.some(row => row.label === "裝備"));
    assert.deepEqual(Object.fromEntries(cards.map(row => [row.key, row.chancePercent])), NPC_CHANCES);
    assert.ok(Math.abs(starterPack.entries.reduce((sum, row) => sum + row.chancePercent, 0) - 100) < 1e-9);

    const order = { currency: "gold", pool: "starter", count: 11, expectedCost: 1000000, operationId: randomUUID() };
    await assert.rejects(service.purchase(playerId, { ...order, expectedCost: 500000 }), e => e.code === "SUMMON_PRICE_CHANGED");
    assert.equal(await db.collection("summonOrders").countDocuments({}), 0);
    cap = 2;
    await assert.rejects(service.purchase(playerId, order), e => e.code === "SUMMON_SPACE");
    assert.equal((await db.collection("wallets").findOne({ playerId })).gold, 1100000);
    const saved = await db.collection("summonOrders").findOne({ playerId });
    assert.equal(saved.awards.length, 11);
    // Eight NPC cards use no bag slots. Restoring three free slots lets the exact reserved draws settle.
    cap = 3;
    await assert.rejects(service.purchase(playerId, order), /simulated stop/);
    assert.equal((await db.collection("wallets").findOne({ playerId })).gold, 100000);
    assert.equal((await db.collection("progress").findOne({ playerId })).inventory.length, 0);
    const restarted = new SummonService(sc, getDb, { ownership() {}, capacity: async () => ({ cap }) });
    const retries = await Promise.all(Array.from({ length: 8 }, () => restarted.purchase(playerId, order)));
    for (const result of retries) assert.deepEqual(result, retries[0]);
    const p = await db.collection("progress").findOne({ playerId });
    assert.deepEqual(p.inventory.map(i => i.uuid), saved.awards.map(a => a.value.uuid));
    assert.deepEqual(Object.keys(p.cardDex).sort(), keys.slice().sort());
    assert.deepEqual(p.summonCounters, counters);
    assert.deepEqual((await restarted.history(playerId)).entries[0].prizes, retries[0].prizes);
    assert.equal(await db.collection("transactions").countDocuments({ playerId }), 1);

    const single = { ...order, count: 1, expectedCost: 100000, operationId: randomUUID() };
    const result = await service.purchase(playerId, single);
    assert.equal(result.prizes[0].kind, "card");
    const after = await db.collection("progress").findOne({ playerId });
    assert.equal(after.inventory.length, 12);
    assert.equal(after.cardDex[keys[0]], p.cardDex[keys[0]]);
    const wallet = await db.collection("wallets").findOne({ playerId });
    assert.deepEqual([wallet.gold, wallet.diamond], [0, 3]);
    await assert.rejects(service.purchase(playerId, { ...single, operationId: randomUUID() }), e => e.code === "INSUFFICIENT_BALANCE");
    assert.equal(await db.collection("transactions").countDocuments({ playerId }), 2);
    const card = saved.awards[0];
    assert.equal(card.value.isNpcCard, true);
    assert.ok(card.value.monsterCardSkill);
    assert.equal(delivery(after, { ...saved, awards: [card] }, 3).$push.inventory.$each.length, 1);
    await checkHttp(db, sc, starterPack);
    await db.collection("items").updateOne({ id: keys[0] }, { $set: { enabled: false } });
    assert.equal((await service.state(playerId)).starterPack, null);
    await assert.rejects(prepareRewards(db, sc, ["starterGear"], "gold", "starter"), e => e.code === "SUMMON_CATALOG");
    console.log("PASS starter pack: 8 NPC cards + " + gear.length + " D-grade weapons/equipment; exact odds, shop removal, 10+1, bag and dex, durable debit retry ×8, history, missing catalog.");
  } finally {
    await require("../src/adapters/mongo/createMongoClient").closeMongoClient();
    await client.close();
    await server.stop();
  }
}
async function checkHttp(db, sc, starterPack) {
  const playerId = "starter-http", seasonKey = "test-season";
  await db.collection("progress").insertOne({ playerId, seasonKey, inventory: [] });
  await db.collection("wallets").insertOne({ playerId, seasonKey, gold: 1000000, diamond: 1 });
  const express = require("express");
  const app = express();
  app.use(express.json());
  app.use(require("../src/api/routes/summonRoutes").createSummonRoutes(sc));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ code: err.code }));
  const http = app.listen(0, "127.0.0.1");
  try {
    await require("node:events").once(http, "listening");
    const url = "http://127.0.0.1:" + http.address().port + "/api/me/summon";
    const token = require("jsonwebtoken").sign({ discordId: playerId }, process.env.JWT_SECRET);
    const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
    assert.equal((await fetch(url)).status, 401);
    const get = await fetch(url, { headers });
    assert.equal(get.status, 200);
    assert.deepEqual((await get.json()).data.starterPack, starterPack);
    const op = { currency: "gold", pool: "starter", count: 11, expectedCost: 1000000, operationId: randomUUID() };
    const post = () => fetch(url, { method: "POST", headers, body: JSON.stringify(op) });
    const bought = await post();
    assert.equal(bought.status, 200);
    const result = (await bought.json()).data;
    assert.equal(result.prizes.length, 11);
    for (const prize of result.prizes) assert.ok(starterPack.entries.some(i => i.key === prize.key && i.kind === prize.kind));
    assert.deepEqual((await (await post()).json()).data, result);
    const history = await fetch(url + "/history", { headers });
    assert.deepEqual((await history.json()).data.entries[0].prizes, result.prizes);
    assert.equal((await db.collection("wallets").findOne({ playerId })).gold, 0);
  } finally {
    await new Promise(resolve => http.close(resolve));
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
