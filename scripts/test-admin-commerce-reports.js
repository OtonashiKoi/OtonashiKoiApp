"use strict";
const assert = require("node:assert/strict");
const { MongoMemoryServer, MongoMemoryReplSet } = require("mongodb-memory-server");
const { MongoClient } = require("mongodb");
const { readDiamondSpending, readDiamondHoldings } = require("../src/adapters/mongo/diamondSpending");
const { readAdminSummonHistory } = require("../src/adapters/mongo/adminSummonHistory");
const { createCurrencySettlement } = require("../src/adapters/mongo/currencySettlement");
const { createStandaloneCurrencySettlement } = require("../src/adapters/mongo/standaloneCurrencySettlement");

async function testBackpack(db, grant) {
  await db.collection("wallets").insertOne({playerId:"buyer",diamond:1,bonusBackpackSlots:5});
  const input = {playerId:"buyer", currencyType:"diamond", source:"backpack:expand", amount:-1, purchasedBackpackSlots:20, sourceRef:"first"};
  await grant(input);
  await grant(input);
  await assert.rejects(grant({...input,sourceRef:"second"}),{code:"INSUFFICIENT_BALANCE"});
  const wallet = await db.collection("wallets").findOne({playerId:"buyer"});
  assert.equal(wallet.diamond,0);
  assert.equal(wallet.bonusBackpackSlots,25);
  assert.equal(await db.collection("transactions").countDocuments({source:"backpack:expand",direction:"debit",amount:-1}),1);
}

async function testReports(db) {
  const wallets = db.collection("wallets");
  assert.deepEqual((await readDiamondHoldings(wallets)).entries, []);
  await wallets.insertMany([
    {playerId:"865264891991425055",diamond:99}, {playerId:"a",diamond:5},
    {playerId:"b",diamond:5}, {playerId:"c",diamond:0}, {playerId:"d",gold:10}
  ]);
  await db.collection("players").insertOne({discordId:"b",displayName:"音無恋"});
  const holdings = await readDiamondHoldings(wallets);
  assert.equal(holdings.total,10);
  assert.deepEqual(holdings.entries, [
    {playerId:"a",diamond:5,name:"a"}, {playerId:"b",diamond:5,name:"音無恋"}
  ]);
  const now = new Date("2026-12-04T18:00:00.000Z");
  const today = "2026-12-04T16:00:00.000Z", yesterday = "2026-12-04T15:59:59.999Z";
  const tx = db.collection("transactions");
  const row = {currencyType:"diamond",source:"shop:purchase",createdAt:today,playerId:"p",amount:-3,direction:"debit"};
  await tx.insertMany([row,{...row,source:"auction:purchase",amount:4},{...row,direction:"credit",amount:8},
    {...row,source:"admin:manual-deduct",amount:-9},{...row,currencyType:"gold"},{...row,createdAt:yesterday}]);
  const daily = await readDiamondSpending(tx,{},now);
  assert.deepEqual(daily.totals,{player:3,auction:4,admin:9});
  assert.equal(daily.count,3);
  assert.equal((await readDiamondSpending(tx,{period:"all"},now)).totals.player,6);
  await db.collection("players").insertOne({discordId:"p",displayName:"測試"});
  await db.collection("items").insertOne({id:"gear",name:"短劍"});
  const receipt = {playerId:"p",pending:false,completedAt:new Date(today),pool:"companions",currency:"gold",cost:5,result:{prizes:[{key:"gear",kind:"gear"}]}};
  const orders = db.collection("summonOrders");
  await orders.insertMany(Array.from({length:26},(_,i)=>({...receipt,_id:"receipt-"+i})));
  await orders.insertMany([{...receipt,playerId:"other",ticketId:"summon-ticket-diamond-companions-five",cost:0,currency:"diamond"},
    {...receipt,completedAt:new Date(yesterday)}, {...receipt,pending:true},{...receipt,result:null,error:"failed"}]);
  const first = await readAdminSummonHistory(db,{},now);
  assert.equal(first.orders,27); assert.equal(first.draws,27); assert.equal(first.entries.length,25);
  assert.ok(first.entries.some(e=>e.playerName==="測試" && e.prizes[0].name==="短劍"));
  assert.ok((await readAdminSummonHistory(db,{player:"other"},now)).entries[0].ticketName);
  const filtered = await readAdminSummonHistory(db,{player:"測試",page:"2",asOf:first.asOf},now);
  assert.equal(filtered.orders,26); assert.equal(filtered.entries.length,1);
  assert.equal((await readAdminSummonHistory(db,{period:"all"},now)).orders,28);
  assert.equal((await readAdminSummonHistory(db,{player:"none"},now)).draws,0);
  await assert.rejects(readAdminSummonHistory(db,{player:{$ne:"p"}},now));
}

async function run(replica) {
  const server = replica ? await MongoMemoryReplSet.create({replSet:{count:1}}) : await MongoMemoryServer.create();
  const client = await MongoClient.connect(server.getUri());
  try {
    const db = client.db("commerce");
    if (!replica) await testReports(db);
    const grant = replica ? createCurrencySettlement({withTransaction:fn=>client.withSession(session=>session.withTransaction(()=>fn(db,session)))})
      : createStandaloneCurrencySettlement({getDb:async()=>db}).grantCurrencyAtomic;
    await testBackpack(db,grant);
  } finally { await client.close(); await server.stop(); }
}
(async()=>{await run(false);await run(true);console.log("PASS admin reports, historical receipts, Taipei date boundary, independent auction and admin debits, and atomic expansion on standalone and replica set");})().catch(e=>{console.error(e);process.exitCode=1;});
