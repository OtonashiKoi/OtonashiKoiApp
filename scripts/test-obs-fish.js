"use strict";

const assert = require("node:assert/strict");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { createGameProgress } = require("../src/domain/progress/createGameProgress");
const { createObsFishRepository, fishIdentity } = require("../src/adapters/mongo/obsFishCharacters");
const { FishSchool, prepareFishSlot, reconcileFishBinding } = require("../src/services/chat/fishSchool");
const { FishBattle, zonesFor, fishRole } = require("../src/services/chat/fishBattle");

async function testImport(db) {
  const repo = createObsFishRepository(name => db.collection(name));
  const key = fishIdentity("youtube", "yt-UCtest");
  assert.equal(key, fishIdentity("youtube", "UCtest"));
  assert.notEqual(key, fishIdentity("twitch", "UCtest"));

  await repo.observe(key, "條紋魚");
  await repo.observe(key, "新暱稱");
  await Promise.all([repo.record(key, "encounter-1"), repo.record(key, "encounter-1")]);
  const guest = await repo.find(key);
  assert.equal(guest.displayName, "新暱稱");
  assert.equal(guest.progress.level, 1);
  assert.equal(guest.progress.exp, 0);
  assert.equal(guest.battles, 1);

  const main = createGameProgress("test-owner");
  main.level = 28;
  main.playerTier = "C";
  main.characterSlots = { 2: { level: 9 } };
  const progress = db.collection("progress");
  await progress.insertOne(main);
  const bindings = [{ platform: "youtube", platformUserId: "UCtest", discordId: main.playerId }];
  const sc = { obsFishRepository: repo, streamAccountBindingRepository: { listAll: async () => bindings } };
  bindings.push({ ...bindings[0], discordId: "ambiguous-owner" });
  await reconcileFishBinding(sc, key, main.playerId);
  assert.equal((await repo.find(key)).state, "guest");
  bindings.pop();
  await Promise.all([reconcileFishBinding(sc,key,main.playerId), reconcileFishBinding(sc,key,main.playerId)]);
  const linked = await progress.findOne({playerId:main.playerId});
  assert.equal(linked.level, main.level);
  assert.deepEqual(linked.characterSlots[2], main.characterSlots[2]);
  assert.equal(linked.characterSlots[3], undefined);
  assert.deepEqual(linked.characterSlots[4], guest.progress);
  assert.deepEqual(linked.inventory, main.inventory);
  assert.equal((await repo.find(key)).state,"linked");

  require("../src/adapters/mongo/createMongoClient").getMongoDb = async () => db;
  const stores = require("../src/adapters/mongo/createMongoRepositories").createMongoRepositories();
  sc.progressRepository = stores.progressRepository;
  sc.itemRepository = stores.itemRepository;
  sc.streamAccountBindingRepository.listByDiscordId = async owner => bindings.filter(b=>b.discordId===owner);
  sc.playerRepository = {findByExternalId:async()=>({discordId:main.playerId})};
  sc.liveCoins = {appearance:async()=>({revision:0})};
  const service = new (require("../src/services/character/characterService").CharacterService)(sc);
  const fish = {key, platform:"youtube",id:"UCtest",name:"條紋魚"};
  const school = new FishSchool(sc,()=>{});
  await school.profile(fish);
  assert.equal(fish.progress.level,1);
  const selected = await service.switchCharacter(main.playerId,4);
  assert.equal(selected.activeSlot,4);
  assert.equal(selected.slots.at(-1).kind,"liveFish");
  const {ProgressService} = require("../src/services/progress/progressService");
  const {expToNextLevel} = require("../src/shared/progression");
  const xp = new ProgressService({ensurePlayer:async id => ({player:{discordId:id},progress:await stores.progressRepository.findByPlayerId(id)})}, stores.progressRepository);
  await xp.grantExp({discordId:main.playerId,displayName:"魚",amount:expToNextLevel(1),source:"monster:kill"});
  assert.equal((await stores.progressRepository.findByPlayerId(main.playerId)).level,2);
  await progress.updateOne({playerId:main.playerId},{$set:{level:12,job:"劍士","equipment.weapon.enhanceLevel":4}});
  await school.profile(fish);
  assert.equal(fish.progress.level,12);
  await service.switchCharacter(main.playerId,1);
  await school.profile(fish);
  assert.equal(fish.progress.job,"劍士");
  assert.equal(fish.progress.equipment.weapon.enhanceLevel,4);
  assert.equal((await progress.findOne({playerId:main.playerId})).equipment.weapon.enhanceLevel,0);
  bindings.push({platform:"twitch",platformUserId:"extra",discordId:main.playerId});
  await reconcileFishBinding(sc,"twitch:extra",main.playerId);
  assert.equal((await progress.findOne({playerId:main.playerId})).characterSlots[4].level,12);

  const starter=createGameProgress("new-owner");
  await progress.insertOne(starter);
  bindings.push({platform:"twitch",platformUserId:"fresh",discordId:starter.playerId});
  await prepareFishSlot(sc,starter.playerId);
  assert.equal((await service.switchCharacter(starter.playerId,4)).activeSlot,4);

  const battle=new FishBattle({}, "normal", {name:"試煉怪",calc:{maxHp:5000,level:1,agi:1,atk:4,hit:100}},null,0,1);
  for(let i=0;i<6;i++) battle.add({key:String(i),name:"魚"+i,progress:createGameProgress("f"+i),health:1},0);
  const before=[...battle.actors.values()].map(a=>a.hp);
  const pulse=battle.advance(2050);
  assert.equal(battle.monsterClock.turn,1);
  assert.equal(pulse.length,6);
  for(const t of pulse) {
    assert(t.enemy);
    assert.equal(t.hp,battle.hp);
    assert.equal(t.damage,Math.max(0,before[Number(t.key)]-battle.actors.get(t.key).hp));
    if(t.miss) assert.equal(t.damage,0);
  }
}

function testFormation(){
  const {BASE_JOBS}=require("../src/shared/jobAdvancement");
  const ids=["swordsman","dwarf_warrior","mage",null,"healer","barrier_mage"];
  const b=new FishBattle({},"normal",{name:"陣形測試",calc:{maxHp:50000,level:1,agi:1,atk:4,hit:100}},null,0,1);
  ids.forEach((job,i)=>{
    const progress=createGameProgress("formation-"+i);
    if(job)progress.equipment.job_eq={itemId:BASE_JOBS[job].badgeId};
    b.add({key:String(i),name:"魚"+i,progress,health:1},0);
    b.actors.get(String(i)).at=Infinity;
  });
  assert.deepEqual(Object.values(b.summary().roles),["tank","tank","dps","novice","support","support"]);
  assert.equal(b.summary(1000).introMs,600);assert.equal(b.summary(5000).introMs,0);
  assert.equal(fishRole({equipment:{job_eq:{itemId:"job_swordoni_t2_v1"}}}),"dps");
  assert.equal(fishRole({job:"聖劍士"}),"tank");
  function pulse(expected){
    const before=[...b.actors.values()].map(a=>a.hp);
    const turns=b.advance(b.enemyAt);
    assert.deepEqual(turns.map(t=>t.key),expected);
    for(const [k,a] of b.actors)if(!expected.includes(k))assert.equal(a.hp,before[Number(k)]);
  }
  pulse(["0","1"]);
  b.actors.get("0").hp=0;b.actors.get("1").done=true;
  pulse(["1"]);
  b.actors.get("1").hp=0;pulse(["2","3"]);
  b.actors.get("2").hp=0;b.actors.get("3").hp=0;pulse(["4","5"]);
}

async function main() {
  const memory = await MongoMemoryServer.create();
  const client = await MongoClient.connect(memory.getUri());
  try {
    testFormation();
    await testImport(client.db("obs-fish-test"));
    assert.deepEqual(zonesFor(3), ["beginner"]);
    assert.deepEqual(zonesFor(4), ["normal"]);
    assert.deepEqual(zonesFor(19), ["mid"]);
    assert.deepEqual(zonesFor(49), zonesFor(50));
    console.log("OBS fish: identity, EXP, duplicate bindings, independent fish, character switching, shared platform binding, gear, six targets and level bands passed");
  } finally {
    await client.close();
    await memory.stop();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
