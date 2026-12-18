"use strict";
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { MongoMemoryServer } = require("mongodb-memory-server");
const express = require("express");

async function main() {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB_NAME = "guest_account_test";
  process.env.JWT_SECRET = randomUUID();
  process.env.DISCORD_CLIENT_SECRET = randomUUID();
  process.env.DISCORD_CLIENT_ID = "100000000000000001";
  process.env.DISCORD_GUILD_ID = "100000000000000002";
  process.env.PLAYER_ROLE_IDS = "100000000000000003";
  const { getMongoDb, closeMongoClient } = require("../src/adapters/mongo/createMongoClient");
  const { createPlayerAppRoutes } = require("../src/api/routes/playerAppRoutes");
  const { serviceContext: sc } = require("../src/bot/runtimeContext");
  const db = await getMongoDb();
  assert.equal(db.databaseName, "guest_account_test");
  await sc.accessControlService.accessControlRepository.save({discord:{playerRoleIds:[process.env.PLAYER_ROLE_IDS],playerUserIds:[],adminRoleIds:[],adminUserIds:[]}});
  const target = "100000000000000011";
  let memberId = target;
  let qualified = false;
  const guild = { members: { cache: new Map(), fetch: async () => ({
    displayName: "正式旅人", roles: {cache: new Set(qualified ? [process.env.PLAYER_ROLE_IDS] : [])}
  }) } };
  const client = {on:()=>{},guilds:{cache:new Map([[process.env.DISCORD_GUILD_ID,guild]])}, users:{fetch:async()=>({displayAvatarURL:()=>null})}};
  const app = express();
  app.use(express.json(), createPlayerAppRoutes(sc, client));
  const server = await new Promise(resolve => { const http = app.listen(0,"127.0.0.1",() => resolve(http)); });
  const original = global.fetch;
  global.fetch = async (url, options) => {
    if (url === "https://discord.com/api/oauth2/token") return Response.json({access_token:"fixture"});
    if (url === "https://discord.com/api/users/@me") return Response.json({id:memberId,username:"旅人"});
    return original(url,options);
  };
  const base = "http://127.0.0.1:" + server.address().port;
  const call = async (path, body, headers={}) => {
    const response = await fetch(base+path,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",...headers},body:body && JSON.stringify(body)});
    return {status:response.status,body:await response.json(),cookie:response.headers.get("set-cookie")?.split(";")[0]};
  };
  try {
    const created = await call("/api/auth/guest",{});
    assert.equal(created.status,200);
    const id = created.body.data.discordId, h = {cookie:created.cookie,authorization:"Bearer "+created.body.data.token};
    assert.equal((await call("/api/auth/guest",{resume:true},h)).body.data.discordId,id);
    for (const [path,body] of [["/api/auction/list"],["/api/casino/bet",{}],["/api/me/invite/use",{}],["/api/chat/lobby",{text:"試玩"}],["/api/combat/quick-battle",{zone:"event_boss"}]])
      assert.equal((await call(path,body,h)).body.code,"MEMBER_REQUIRED",path);
    const state = async () => new URL((await call("/api/auth/guest/link",{},h)).body.data.url).searchParams.get("state");
    const originalState=await state();
    const link = (state,headers=h) => call("/api/auth/discord",{code:"fixture-code",state,redirect_uri:base+"/auth/discord/callback"},headers);
    assert.equal((await link(originalState,{})).body.code,"GUEST_LINK_EXPIRED");
    assert.equal((await link(originalState)).body.code,"NO_PLAYER_ROLE");
    assert.ok(await require("../src/services/access/guestAccount").awaitsGuestLink(target));
    assert.equal(await db.collection("players").countDocuments({discordId:target}),0);
    qualified=true;
    memberId="100000000000000022";
    await sc.playerService.ensurePlayer(memberId,"原角色");
    const originalWallet=await db.collection("wallets").findOne({playerId:memberId});
    assert.equal((await link(await state())).body.code,"DISCORD_HAS_CHARACTER");
    assert.deepEqual(await db.collection("wallets").findOne({playerId:memberId}),originalWallet);
    memberId=target;
    await db.collection("progress").updateOne({playerId:id},{$set:{level:12,inventory:[{uuid:"kept-item"}]}});
    await db.collection("wallets").updateOne({playerId:id},{$set:{gold:731}});
    await db.collection("weeklyQuestProgress").insertOne({discordId:id,cadence:"job",periodKey:"once",progress:{trial:{claimed:true}}});
    await db.collection("ownedCompanionReceipts").insertOne({_id:{playerId:id,id:"test-operation"},receipt:{id:"test-operation"}});
    // Simulate the process stopping after the first wallet write on a standalone DB.
    const transfer = require("../src/adapters/mongo/guestProgressTransfer");
    const completeTransfer = transfer.transferGuestProgress;
    transfer.transferGuestProgress = async (database, from, to) => {
      await database.collection("wallets").updateOne({playerId:from},{$set:{playerId:to}});
      throw new (require("../src/shared/errors").AppError)("GUEST_RETRY","interrupted",503);
    };
    assert.equal((await link(await state())).body.code,"GUEST_RETRY");
    assert.equal((await call("/api/auth/guest",{resume:true},h)).body.code,"GUEST_RESUME_LINK");
    await assert.rejects(sc.playerService.ensurePlayer(target,"旅人"),{code:"GUEST_IMPORT_PENDING"});
    transfer.transferGuestProgress = completeTransfer;
    const pending=await state();
    const results=await Promise.all([link(pending),link(pending)]);
    assert.equal(results.filter(x=>x.status===200).length,1,JSON.stringify(results.map(x=>x.body.code)));
    assert.equal((await db.collection("wallets").findOne({playerId:target})).gold,731);
    assert.equal((await db.collection("progress").findOne({playerId:target})).inventory[0].uuid,"kept-item");
    assert.ok(await db.collection("weeklyQuestProgress").findOne({discordId:target,"progress.trial.claimed":true}));
    assert.ok(await db.collection("ownedCompanionReceipts").findOne({_id:{playerId:target,id:"test-operation"}}));
    assert.equal((await call("/api/me/profile",null,h)).body.code,"GUEST_CLOSED");
    const regular=await call("/api/auth/discord",{code:"fixture-code",redirect_uri:base+"/auth/discord/callback"});
    assert.equal(regular.body.data.discordId,target);
    assert.equal((await db.collection("progress").findOne({playerId:target})).level,12);
    console.log("PASS guest resume, member-only actions, Discord gate, conflict, simultaneous callbacks, receipts and subsequent member login");
  } finally {
    global.fetch=original;
    await new Promise(resolve=>server.close(resolve));
    await closeMongoClient();
    await mongo.stop();
  }
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
