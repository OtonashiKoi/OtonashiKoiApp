"use strict";
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { MongoClient } = require("mongodb");

async function main() {
  const mongo = await MongoMemoryServer.create();
  const client = await MongoClient.connect(mongo.getUri());
  try {
    const db = client.db("first_adventure_isolated");
    require("../src/adapters/mongo/createMongoClient").getMongoDb = async () => db;
    const { createGameProgress, createWoodenSword, WOODEN_SWORD_ID } = require("../src/domain/progress/createGameProgress");
    const { PlayerService } = require("../src/services/player/playerService");
    const { ShopService } = require("../src/services/shop/shopService");
    const { StoryService } = require("../src/services/story/storyService");
    const { CharacterService } = require("../src/services/character/characterService");
    const { buildProgressResetUpdate } = require("../src/services/admin/seasonResetPolicy");
    const tutorial = require("../src/services/player/firstAdventure");
    const repos = require("../src/adapters/mongo/createMongoRepositories").createMongoRepositories();
    const { progressRepository: progress, playerRepository: players, walletRepository: wallets } = repos;
    const accounts = new PlayerService(players, wallets, progress);
    const shop = new ShopService(null, accounts, null, progress, null, repos.itemRepository);
    for (const [name, key] of [["players", "discordId"], ["wallets", "playerId"], ["progress", "playerId"]]) {
      await db.collection(name).createIndex({ [key]: 1 }, { unique: true });
    }
    const id = "new-account";
    const profile = async () => (await accounts.getProfile(id, id)).progress;
    const [initial, ...concurrent] = await Promise.all(Array.from({length: 10}, profile));
    const reserved = initial.firstAdventure.swordUuid;
    assert.ok(reserved);
    assert.equal(initial.equipment.weapon, null);
    assert.equal(initial.inventory.length, 0);
    assert.equal(tutorial.firstAdventureView(initial).stage, "battle");
    assert(concurrent.every(p => p.firstAdventure.swordUuid === reserved));
    assert.equal((await players.findByDiscordId(id)).pendingFirstAdventure, undefined);
    assert.equal(buildProgressResetUpdate(initial).$set.equipment.weapon, null);

    for (const [name, document] of [
      ["players", {discordId:"old-player"}], ["wallets", {playerId:"old-wallet"}],
      ["progress", createGameProgress("old-progress")],
    ]) {
      await db.collection(name).insertOne(document);
      const old = document.playerId || document.discordId;
      const { progress: resulting } = await accounts.ensurePlayer(old, old);
      assert.equal(tutorial.firstAdventureView(resulting), null);
      assert.equal(resulting.equipment.weapon.itemId, WOODEN_SWORD_ID);
      await assert.rejects(tutorial.fight(progress, old), {code: "FIRST_ADVENTURE_UNAVAILABLE"});
    }
    const interruptedId = "creation-interrupted";
    await players.createIfAbsent({discordId:interruptedId, pendingFirstAdventure:"reserved-before-interruption"});
    assert.equal((await accounts.ensurePlayer(interruptedId, interruptedId)).progress.firstAdventure.swordUuid, "reserved-before-interruption");
    const characters = new CharacterService({ progressRepository: progress });
    await assert.rejects(characters.switchCharacter(id, 2), /請先完成新手村教學/);
    await assert.rejects(tutorial.complete(progress, id, "beginner"), {code:"FIRST_ADVENTURE_EQUIP_REQUIRED"});

    const walletBeforeFight = await wallets.findByPlayerId(id);
    const outsiderBeforeFight = await db.collection("progress").findOne({playerId:interruptedId});
    const victories = await Promise.all(Array.from({length: 10}, () => tutorial.fight(progress, id)));
    assert.deepEqual(await wallets.findByPlayerId(id), walletBeforeFight);
    assert.deepEqual(await db.collection("progress").findOne({playerId:interruptedId}), outsiderBeforeFight);
    const { battle } = victories[0];
    for (const receipt of victories) assert.deepEqual(receipt.battle, battle);
    assert.equal(battle.outcome, "win");
    assert.equal(battle.monsterMaxHp, 10);
    assert(battle.rounds.length > 0 && battle.rounds.at(-1).monsterHp === 0);
    assert(battle.rounds.every(r => Number.isFinite(r.playerHp) && r.monsterHp >= 0 && r.monsterHp <= 10));
    assert(battle.roundLogs.some(log => log.includes("小史")));
    const dropped = await profile();
    assert.equal(tutorial.firstAdventureView(dropped).stage, "inventory");
    assert.deepEqual(dropped.inventory.map(i => i.uuid), [reserved]);
    assert.equal(dropped.inventory[0].itemId, WOODEN_SWORD_ID);
    assert.equal(dropped.inventory[0].locked, true);
    await assert.rejects(shop.toggleItemLock(id, reserved, false), /完成新手村教學/);
    await assert.rejects(shop.discardItemBulk(id, reserved), /已鎖定/);
    await assert.rejects(shop.sellItem(id, reserved), /裝備不可販售|已鎖定/);
    const removed = await profile();
    removed.inventory = [];
    await assert.rejects(progress.save(removed), {code:"FIRST_ADVENTURE_SWORD_REQUIRED"});
    const duplicated = await profile();
    duplicated.equipment.weapon = {...duplicated.inventory[0]};
    await assert.rejects(progress.saveIfUnchanged(duplicated, duplicated.updatedAt), {code:"FIRST_ADVENTURE_SWORD_REQUIRED"});
    const afterReset = buildProgressResetUpdate(dropped).$set;
    assert.equal(afterReset.equipment.weapon, null);
    assert.deepEqual(afterReset.inventory.map(i => i.uuid), [reserved]);
    initial.exp = 1;
    await progress.save(initial); // Stale snapshots cannot remove the receipt or reward.
    assert.deepEqual((await profile()).inventory.map(i => i.uuid), [reserved]);

    await db.collection("progress").updateOne({playerId:id}, {$set:{"equipment.weapon":createWoodenSword()}});
    assert.equal(tutorial.firstAdventureView(await profile()).stage, "inventory");
    await assert.rejects(tutorial.complete(progress, id, "beginner"), {code:"FIRST_ADVENTURE_EQUIP_REQUIRED"});
    await shop.equipItem(id, reserved);
    const equipped = await profile();
    assert.equal(equipped.equipment.weapon.uuid, reserved);
    assert(!equipped.inventory.some(i => i.uuid === reserved));
    assert.equal(tutorial.firstAdventureView(equipped).stage, "map");
    assert.equal(buildProgressResetUpdate(equipped).$set.equipment.weapon.uuid, reserved);
    await assert.rejects(tutorial.complete(progress, id, "forest"), {code:"INVALID_ARGUMENT"});
    const story = new StoryService({listChapters:async () => [
      {id:"village",zoneKey:"beginner"},{id:"forest",zoneKey:"forest"},
    ]}, progress);
    assert.equal((await story.checkZoneStoryGate(id, "beginner")).chapterId, "village");
    const completed = await Promise.all(Array.from({length: 5}, () => tutorial.complete(progress, id, "beginner")));
    assert(completed.every(c => c.firstAdventure === null && c.firstAdventureCompleted === true));
    assert.equal(await story.checkZoneStoryGate(id, "beginner"), null);
    assert.equal((await story.checkZoneStoryGate(id, "forest")).chapterId, "forest");
    const done = await profile();
    assert.equal(done.equipment.weapon.locked, false);
    assert.equal(tutorial.firstAdventureView(done), null);
    assert.equal((await tutorial.fight(progress, id)).firstAdventure, null);
    assert.deepEqual((await profile()).inventory.map(i=>i.uuid), done.inventory.map(i=>i.uuid));
    await db.collection("progress").updateOne({playerId:id}, buildProgressResetUpdate(done));
    assert.equal(tutorial.firstAdventureView(await profile()), null);
    await db.collection("progress").deleteOne({playerId:id});
    assert.equal(tutorial.firstAdventureView(await profile()), null);
    console.log("PASS isolated account creation and repair, concurrent battle and completion, real equip and protected reward, exact map, season rollover");
  } finally {
    await client.close();
    await mongo.stop();
  }
}
main().catch(e => {console.error(e);process.exitCode = 1;});
