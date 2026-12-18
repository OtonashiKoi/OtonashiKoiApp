"use strict";
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const gifts = require("../src/shared/christmasGifts");
const { buildEnhanceGemEntry } = require("../src/shared/inventoryStacking");

async function main() {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB_NAME = "christmas_gift_test";
  const { getMongoDb, closeMongoClient } = require("../src/adapters/mongo/createMongoClient");
  const { createGameProgress } = require("../src/domain/progress/createGameProgress");
  const { ShopService } = require("../src/services/shop/shopService");
  const { RewardService } = require("../src/services/reward/rewardService");
  const { buildRewardModifiers } = require("../src/services/battle/battleRewardRules");
  const { configure } = require("./configure-christmas-gifts");
  const random = Math.random;
  try {
    const seasonKey = "gift-test";
    const db = await getMongoDb();
    await require("../src/services/access/seasonStateStore").activate(seasonKey);
    for (const claimed of [false, true]) {
      const counts = new Map();
      const total = claimed ? 95 : 100;
      for (let i = 0; i < total; i++) {
        const id = gifts.draw(claimed, (i + 0.5) / total).id;
        counts.set(id, (counts.get(id) || 0) + 1);
      }
      for (const p of gifts.pool) assert.equal(counts.get(p.id) || 0, claimed && p.id === gifts.card.id ? 0 : p.weight);
    }
    await db.collection("items").insertMany(gifts.pool.filter(p => p.id !== "gold").map(({id,name}) => ({id,name,itemType:"consumable"})).filter(p=>![gifts.cocoa.id,gifts.card.id].includes(p.id)));
    await configure(db);
    const repos = require("../src/adapters/mongo/createMongoRepositories").createMongoRepositories();
    const { progressRepository: progress, itemRepository: items } = repos;
    const rewards = new RewardService({ ensurePlayer: async id => ({player:{discordId:id}}) }, repos.walletRepository, repos.transactionRepository);
    const shop = new ShopService(null,null,rewards,progress,null,items);
    const setup = async playerId => {
      const p = createGameProgress(playerId);
      p.seasonKey = seasonKey;
      p.inventory = [{ uuid:"box", itemId:gifts.gift.id, itemName:"封印的聖誕禮物箱", itemType:"material", stackCount:12, itemEffect:{type:"none"} }];
      await progress.save(p);
      await db.collection("wallets").insertOne({playerId,seasonKey,gold:0,diamond:0});
    };
    const open = (id, roll) => { Math.random = () => roll; return shop.useItem(id,"box","QA"); };
    await setup("a"); await setup("b");
    for (const [roll, idx] of [[0.01,0],[0.4,1],[0.6,2],[0.8,3],[0.91,4]]) {
      const prize = gifts.pool[idx];
      const {chestReward} = await open("a",roll);
      assert.equal(chestReward.rewardItemId,prize.id);
      assert.equal(chestReward.rewardQuantity,prize.quantity);
      if(prize.id !== "gold") assert.equal((await progress.findByPlayerId("a")).inventory.find(e=>e.itemId===prize.id).stackCount,prize.quantity);
    }
    assert.equal((await db.collection("wallets").findOne({playerId:"a"})).gold,2000);
    await open("a",0.4);
    const cocoa = (await progress.findByPlayerId("a")).inventory.find(p=>p.itemId===gifts.cocoa.id);
    await shop.useItem("a",cocoa.uuid); await shop.useItem("a",cocoa.uuid);
    const active = await progress.findByPlayerId("a");
    assert.equal(active.activeEffects.filter(e=>e.sourceId===gifts.cocoa.id).length,1);
    const expires = active.activeEffects.find(e=>e.sourceId===gifts.cocoa.id).expiresAt;
    assert(Math.abs(expires-Date.now()-600000)<2000);
    assert.equal(buildRewardModifiers(active,[],expires-1).goldPct,10);
    assert.equal(buildRewardModifiers(active,[],expires).goldPct,0);
    assert.equal(buildRewardModifiers(active,[],expires-1).expPct,0);
    const many = await Promise.all(Array.from({length:4},()=>open("a",0.999)));
    assert.equal(many.filter(r=>r.chestReward.rewardItemId===gifts.card.id).length,1);
    assert.equal((await open("b",0.999)).chestReward.rewardItemId,gifts.card.id);
    const raw = await db.collection("progress").findOne({playerId:"a"});
    assert.equal(raw.christmasPostcardClaimed,true);
    assert.equal(raw.inventory.filter(e=>e.itemId===gifts.card.id).length,1);
    await db.collection("progress").updateOne({playerId:"a"},{$pull:{inventory:{itemId:gifts.card.id}},$unset:{chestAnnouncementKnownItemIds:""}});
    assert.notEqual((await open("a",0.999)).chestReward.rewardItemId,gifts.card.id);
    const clear = progress.clearGiftGold;
    progress.clearGiftGold = async () => { throw new Error("interrupted after payout"); };
    assert.match((await open("b",0.85)).effectDesc, /入帳確認中/);
    progress.clearGiftGold = clear;
    await shop.recoverGiftGold(); await shop.recoverGiftGold();
    assert.equal((await db.collection("wallets").findOne({playerId:"b"})).gold,2000);
    assert.equal((await progress.pendingGiftGold()).length,0);
    const article = gifts.greeting + "\n\n" + gifts.signature;
    assert.equal(await items.setCollectionArticle(gifts.card.id, article, "親愛的玩家，謝謝你！\n聖誕快樂。"),true);
    assert.equal(await items.setCollectionArticle(gifts.card.id, article, "舊頁籤"),false);
    await configure(db);
    const edited = await items.findById(gifts.card.id);
    assert.equal(edited.collectionArticle,"親愛的玩家，謝謝你！\n聖誕快樂。");
    assert.equal(edited.description,gifts.card.description);
    await db.collection("items").updateOne({id:gifts.card.id}, {$unset:{collectionArticle:""}, $set:{description:"製作人最新的手寫內容"}});
    await configure(db);
    const migrated = await items.findById(gifts.card.id);
    assert.equal(migrated.collectionArticle, "製作人最新的手寫內容\n\n" + gifts.signature);
    assert(await items.setCollectionArticle(gifts.card.id, migrated.collectionArticle, ""));
    await items.save({...migrated, description:"獨立的道具說明"});
    await configure(db);
    assert.equal((await items.findById(gifts.card.id)).collectionArticle,"");
    assert.equal((await items.findById(gifts.card.id)).description,"獨立的道具說明");
    assert(require("../src/shared/boundItems").isBoundItemId(gifts.card.id));
    assert.equal(require("../src/services/admin/seasonResetPolicy").filterKeptInventory([buildEnhanceGemEntry(gifts.card)]).length,1);
    console.log("PASS 100/95 weighted slots, 6 rewards, legacy box, concurrent unique card, durable claim and payout recovery, cocoa expiry, cross-season collection, greeting edit and reseed.");
  } finally { Math.random = random; await closeMongoClient(); await mongo.stop(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
