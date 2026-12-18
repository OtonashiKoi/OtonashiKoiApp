"use strict";
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const { ShopService } = require("../src/services/shop/shopService");
const { PlayerTierService } = require("../src/services/playerTier/playerTierService");
const membership = require("../src/services/shop/membership");
const { createPlayerAppRoutes } = require("../src/api/routes/playerAppRoutes");

async function test() {
  process.env.JWT_SECRET = "local-membership-fixture";
  let roles = ["鯉長", "鯉民"];
  membership.currentRoleIds = async () => roles;
  const tierService = new PlayerTierService({ getAll: async () => Object.fromEntries([["A", "鯉市長"], ["B", "鯉長"], ["C", "鯉民"]].map(([tier, role]) => [tier, {roleIds:[role]}])) });
  const items = ["A","B","C","一般"].map(id => ({ id, name:id, enabled:true, price:0, stock:-1, itemType:"consumable", imageUrl:"/x", maxPerMonth:1, allowedTiers:id==="一般"?[]:[id] }));
  let progress = { playerId:"test", playerTier:"A", inventory:[] };
  const progressRepository = { findByPlayerId:async()=>structuredClone(progress), save:async p=>{ progress=structuredClone(p); } };
  const shop = new ShopService({ findAll:async()=>items, findById:async id=>items.find(i=>i.id===id) }, { ensurePlayer:async()=>({player:{discordId:"test", streamBindings:[{platform:"youtube",platformUserId:"test",linkedSupportAtLink:false}]}}) }, {}, progressRepository);
  shop.playerTierService = tierService;
  shop.assertLinkedStreamAccount = async () => {};
  const app = express();app.use(express.json(),createPlayerAppRoutes({liveCoins:{},shopService:shop,progressRepository,playerTierService:tierService}));
  app.use((err,_req,res,_next)=>res.status(err.statusCode || err.status || 500).json({ message:err.message }));
  const server = app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  const base = "http://127.0.0.1:"+server.address().port+"/api/shop/";
  const headers = {Authorization:"Bearer "+jwt.sign({discordId:"test",displayName:"測試"},process.env.JWT_SECRET)};
  const list = async()=>{const r=await fetch(base+"items",{headers});assert.equal(r.status,200);return (await r.json()).data;};
  const buy = async(id,status)=>{const r=await fetch(base+"buy/"+id,{method:"POST",headers});assert.equal(r.status,status,await r.text());};
  try {
    assert.deepEqual((await list()).map(i=>i.locked),[true,false,true,false]);
    roles=["鯉市長"];await buy("B",403);
    assert.deepEqual((await list()).map(i=>i.locked),[false,true,true,false]);
    roles=["鯉長"];await buy("B",200);await buy("B",403);
    assert.equal((await list()).find(i=>i.id==="B").monthlyExhausted,true);
    roles=[];await buy("A",403);assert.deepEqual((await list()).map(i=>i.locked),[true,true,true,false]);
    roles=null;assert.match((await list())[0].lockReason,/稍後再試/);await buy("A",503);await buy("一般",200);
    assert.equal(progress.inventory.length,2);
    console.log("PASS current roles control listing and checkout; role changes, no roles, monthly limit, Discord outage and unrestricted purchase");
  } finally {server.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
