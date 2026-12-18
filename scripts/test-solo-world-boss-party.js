"use strict";
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const express = require("express");
const jwt = require("jsonwebtoken");
const path = require("node:path");

async function run(snapshot) {
  Math.random = () => 0.5;
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB_NAME = "solo_party_test";
  process.env.JWT_SECRET = "local-isolated-test-only";
  const { createSoloBossRoutes } = require("../src/api/routes/soloBossRoutes");
  const { MonsterService } = require("../src/services/monster/monsterService");
  const { createCompanion } = require("../src/shared/ownedCompanions");
  const db = await require("../src/adapters/mongo/createMongoClient").getMongoDb();
  assert.equal(db.databaseName, "solo_party_test");
  const repo = {
    findByPlayerId: id => db.collection("progress").findOne({playerId:id}),
    updateFields: (id,fields) => db.collection("progress").updateOne({playerId:id},{$set:fields}),
    incrementFields: (id,fields) => db.collection("progress").updateOne({playerId:id},{$inc:fields}),
  };
  const monster = require("./verify-normal-progression").loadBson(path.join(snapshot,"monsters.bson")).find(m=>m.id==="elite-daishi-king");
  const companion = createCompanion("egret","companion-of-A");
  companion.level = 50;
  companion.attributes.str = companion.attributes.dex = 10000000;
  const charges = [], phases = [];
  const sc = { progressRepository:repo, monsterService:new MonsterService({findAll:async()=>[monster]}),
    itemRepository:{findByIds:async()=>[],findById:async()=>null},
    walletService:{getWalletByDiscordId:async()=>({gold:50000})},
    rewardService:{grantCurrency:async x=>charges.push(x.discordId)},
    companionService:{battleFormation:async owner=>({ownerRow:2, companions:owner==="A"?[companion]:[]})},
    worldBossServiceFor:()=>({getConfig:async()=>({}),resolvePhase:(_cfg,pct)=>{phases.push(pct);return {phase:1};}}),
  };
  for (const id of ["A","B"]) await db.collection("progress").insertOne({playerId:id,level:50,equipment:{},attributes:{},inventory:[],activeEffects:[],combatPotionPlan:{}});
  const app=express();app.use(express.json());app.use(createSoloBossRoutes(sc));
  const server=app.listen(0,"127.0.0.1");
  await new Promise(r=>server.once("listening",r));
  const base="http://127.0.0.1:"+server.address().port+"/api/me/solo-boss/";
  async function request(id,action,body) {
    const r=await fetch(base+action,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",Authorization:"Bearer "+jwt.sign({discordId:id,displayName:id},process.env.JWT_SECRET)},body:body&&JSON.stringify(body)});
    const text=await r.text();assert.equal(r.status,200,text.slice(0,650));return JSON.parse(text).data;
  }
  try {
    const before = (await request("B","status")).bosses[0];
    assert.ok(before.partEffects.length);
    await request("A","status");
    await repo.updateFields("A",{"accountSoloBoss.daishi.worldBossPartsHp.head":500});
    const first = await request("A","battle",{key:"daishi",part:"head",playerId:"B"});
    assert.ok(first.partBroken && first.totalDamage>0, JSON.stringify([first.totalDamage,first.partHp,first.logs.slice(0,3)]));
    assert.ok(first.logs.some(l=>l.includes("艾妲")));
    assert.deepEqual(first.partyReport.map(row => [row.id, row.damage, row.healing]), [["A", 0, 0], [companion.id, 500, 0]]);
    const frames=first.companionFrames;
    assert.equal(frames[0].actors[0].ownerId,"A");
    assert.equal(frames[0].actors[0].companionId,companion.id);
    assert.equal(frames[0].actors[0].baseHp,frames[0].actors[0].maxHp);
    assert.equal(frames.at(-1).actors[0].active,false);
    assert.deepEqual((await request("B","status")).bosses[0].parts,before.parts);
    const second = await request("B","battle",{key:"daishi",part:"head",ownerId:"A",companions:[companion.id]});
    assert.equal(second.companionFrames,undefined);
    assert.equal(second.partyReport,undefined);
    assert.ok(second.logs.every(l=>!l.includes("艾妲")));
    await request("A","battle",{key:"daishi",part:"legs"});
    assert.deepEqual(charges,["A","B","A"]);
    assert.ok(phases[0]<100);assert.equal(phases[1],100);assert.ok(phases[2]<phases[0]);
    if (process.argv[3]) require("node:fs").writeFileSync(process.argv[3],JSON.stringify(first));
    console.log("PASS authenticated private boss: owner's deployed ally breaks a part, other account retains its own HP, personal phase, slot filtering, no foreign allies or charges");
  } finally {
    server.closeAllConnections();await new Promise(r=>server.close(r));
    await require("../src/adapters/mongo/createMongoClient").closeMongoClient?.();
    await mongo.stop();
  }
}
run(process.argv[2]).then(()=>process.exit(0),err=>{console.error(err);process.exit(1);});
