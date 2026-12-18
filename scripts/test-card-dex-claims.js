"use strict";
const assert = require("node:assert/strict");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");

async function main() {
  const mongo = await MongoMemoryServer.create();
  const client = await MongoClient.connect(mongo.getUri());
  try {
    const db = client.db("card_dex_claims_test");
    const mongoClient = require("../src/adapters/mongo/createMongoClient");
    mongoClient.getMongoDb = async () => db;
    const { claimCardDex, recoverCardDexClaims } = require("../src/services/collection/cardDexClaims");
    const season = require("../src/services/access/seasonStateStore");
    await season.activate("test-season");
    const { createStandaloneCurrencySettlement } = require("../src/adapters/mongo/standaloneCurrencySettlement");
    const currency = createStandaloneCurrencySettlement({ getDb: async () => db });
    const sc = { itemRepository: { findById: id => db.collection("items").findOne({ id }) },
      rewardService: { grantCurrency: input => currency.grantCurrencyAtomic({ ...input, playerId: input.discordId }) } };
    const { ITEM } = require("../src/shared/cardDex");
    const cards = Array.from({ length: 20 }, (_, i) => ({ id: 'card-' + i, name: '卡片' + i, isNpcCard: true }));
    await db.collection("items").insertMany(cards);
    const players = db.collection("progress"), wallets = db.collection("wallets");
    const seed = async id => {
      await players.insertOne({ playerId: id, seasonKey: "test-season", inventory: cards.map(c => ({ itemId:c.id, uuid:c.id })), updatedAt: new Date().toISOString() });
      await wallets.insertOne({ playerId: id, gold: 0 });
    };
    await seed("race");
    const claim = (key, id = "race") => claimCardDex(sc, id, key);
    await assert.rejects(claim("ms:m40"), /尚未達成/);
    await assert.rejects(claim("ms:m20"), /暫時無法發放/);
    assert.equal((await wallets.findOne({playerId:"race"})).gold, 0);
    assert.equal((await players.findOne({playerId:"race"})).cardDexPending, undefined);
    await db.collection("items").insertOne({ id: ITEM.bagExpand.itemId, name: ITEM.bagExpand.name, itemType: "consumable" });
    await players.updateOne({playerId:"race"},{$set:{cardDexClaims:{"zone:old":"2026-01-01"},cardDex:{"old":"2026-01-01"}}});
    const repo = require("../src/adapters/mongo/createMongoRepositories").createMongoRepositories().progressRepository;
    const stale = await repo.findByPlayerId("race");
    const results = await Promise.allSettled([
      ...Array.from({ length: 10 }, () => claim("ms:m20")), claim("ms:m10"),
    ]);
    for (const r of results.filter(x=>x.status==="rejected")) assert.match(r.reason.message,/已領取/);
    assert.equal(results.filter(x => x.status === "fulfilled").length, 2);
    let p = await players.findOne({playerId:"race"});
    assert(p.cardDexClaims["ms:m10"] && p.cardDexClaims["ms:m20"] && p.cardDexClaims["zone:old"]);
    const verifyItems = p => assert.equal(p.inventory.filter(x=>x.itemId===ITEM.bagExpand.itemId).reduce((n,x)=>n+(x.stackCount||1),0),1);
    verifyItems(p);
    assert.equal((await wallets.findOne({playerId:"race"})).gold, 16000);
    await repo.save(stale);
    p = await players.findOne({playerId:"race"});
    assert(p.cardDexClaims["ms:m10"] && p.cardDexClaims["ms:m20"]);
    verifyItems(p);
    assert.equal(Object.keys(p.cardDex).length, 21);
    await repo.updateFields("race", { cardDex: { old: "2026-01-01" } });
    assert.equal(Object.keys((await players.findOne({playerId:"race"})).cardDex).length, 21);

    await seed("interrupted");
    const interrupted = { ...sc, rewardService: { grantCurrency: async x => {
      await sc.rewardService.grantCurrency(x);
      throw Error("disconnect-after-credit");
    } } };
    await assert.rejects(claimCardDex(interrupted, "interrupted", "ms:m20"), /disconnect-after-credit/);
    let paused = await players.findOne({playerId:"interrupted"});
    assert.equal(paused.cardDexPending.length, 1);
    verifyItems(paused);
    assert.equal((await wallets.findOne({playerId:"interrupted"})).gold,8000);
    const preview = await require("../src/services/admin/seasonResetCoordinator").preflight();
    assert.equal(preview.pending.cardDexClaims, 1);
    await recoverCardDexClaims(sc);
    paused = await players.findOne({playerId:"interrupted"});
    assert(paused.cardDexClaims["ms:m20"]);
    assert.equal(paused.cardDexPending.length, 0);
    verifyItems(paused);
    assert.equal((await wallets.findOne({playerId:"interrupted"})).gold,8000);
    await assert.rejects(claim("ms:m20", "interrupted"), /已領取/);
    console.log("card-dex claims passed: eligibility, missing item, overlap, retry, stale saves, season preflight, startup recovery");
  } finally {
    await client.close(); await mongo.stop();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
