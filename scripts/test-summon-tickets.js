"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { SummonService } = require("../src/services/summon/summonService");
const { SUMMON_TICKETS, ticketBalances, spendTicket } = require("../src/shared/summonTickets");
const { ShopService } = require("../src/services/shop/shopService");

async function main() {
  const server = await MongoMemoryServer.create();
  const client = new MongoClient(server.getUri());
  try {
    const db = client.db("isolated_ticket_redemption");
    const playerId = "ticket-player", seasonKey = "first-snow-wishes";
    const game = db.collection("gameSeasonState"), maintenance = db.collection("maintenanceState");
    const setSeason = activeKey => game.updateOne({_id:"default"},{$set:{activeKey}},{upsert:true});
    const setGate = fields => maintenance.replaceOne({_id:"default"},{_id:"default", enabled:false,strict:false,...fields},{upsert:true});
    await setSeason(seasonKey);
    await setGate({});
    const orders = db.collection("summonOrders"), progress = db.collection("progress");
    const fixed = (itemId, fields = {}) => ({ uuid: randomUUID(), itemId, itemType: "consumable", ...fields });
    const goldTickets = SUMMON_TICKETS.filter(t => t.currency === "gold");
    const singles = goldTickets.filter(t => t.count === 1);
    assert.equal(goldTickets.length, 6);
    assert.equal(SUMMON_TICKETS.length, 8);
    const target = singles[0];
    const locked = fixed(target.id, {locked:true,stackCount:9});
    const inventory = [locked, ...goldTickets.map(t => fixed(t.id, t === target ? {stackCount:2} : {}))];
    await progress.insertOne({playerId,seasonKey,inventory,summonCounters:{diamond_companions:19}});
    await db.collection("wallets").insertOne({playerId,seasonKey,gold:0,diamond:9});
    const player = () => progress.findOne({playerId});
    const roll = t => ({ticketId:t.id,currency:"gold",pool:t.pool,count:t.count,operationId:randomUUID(),seasonKey});
    let cap=100, charges=0;
    const sc={transactionRepository:{grantCurrencyAtomic(){charges++;throw Error("ticket must not debit wallet");}}};
    // Stub individual item materialization only. The real pool, 10+1 logic and pity run before prepare().
    const options={ownership(){},capacity: async()=>({cap}),
      prepare:async (_db,_sc,buckets)=>buckets.map(bucket=>({
        kind:"gear",key:bucket,display:{name:bucket},value:{uuid:randomUUID(),itemId:bucket,itemType:"equipment"}
      }))};
    const service = new SummonService(sc,async()=>db,options);
    for (const ticket of SUMMON_TICKETS.filter(t => t.pool === "companions")) {
      await assert.rejects(service.purchase(playerId, { ...roll(ticket), currency:ticket.currency }), {code:"SUMMON_COMPANION_LOCKED"});
    }
    assert.equal((await service.state(playerId)).companionSummonUnlocked,false);
    assert.equal(await orders.countDocuments({playerId}),0);
    assert.deepEqual((await player()).inventory,inventory);
    await progress.updateOne({playerId},{$set:{ownedCompanions:{
      ...require("../src/shared/ownedCompanions").freshState(), roster:[{id:"returning-member",key:"healer"}], deployed:[]
    }}});
    const shop = new ShopService(null,null,null,{findByPlayerId:player});
    await assert.rejects(shop.useItem(playerId,inventory[1].uuid),/請到抽卡區/);
    const initialState = await service.state(playerId);
    assert.equal(initialState.companionSummonUnlocked,true);
    assert.deepEqual(initialState.tickets,ticketBalances(inventory));
    assert.equal(initialState.seasonKey,seasonKey);
    assert.equal(initialState.ticketsOpen,true);
    for (const invalid of [
      {...roll(target),ticketId:"unknown"}, {...roll(target),ticketId:null}, {...roll(target),count:11},
      {...roll(target),pool:"starter"},{...roll(target),currency:"diamond"}
    ]) await assert.rejects(service.purchase(playerId,invalid),{code:"SUMMON_TICKET_INVALID"});
    for (const stale of [undefined, null, "", "s20261001"])
      await assert.rejects(service.purchase(playerId,{...roll(target),seasonKey:stale}), {code:"SUMMON_TICKET_SEASON"});
    for (const gate of [{enabled:true},{strict:true},{openAt:new Date(Date.now()+60_000)},{activateAt:new Date(0)}]) {
      await setGate(gate);
      assert.equal((await service.state(playerId)).ticketsOpen,false);
      await assert.rejects(service.purchase(playerId,roll(target)),{code:"SUMMON_TICKET_CLOSED"});
    }
    await maintenance.deleteOne({_id:"default"});
    await assert.rejects(service.purchase(playerId,roll(target)),{code:"SUMMON_TICKET_CLOSED"});
    await setGate({});
    await setSeason("s20261001");
    for (const key of ["s20261001",seasonKey])
      await assert.rejects(service.purchase(playerId,{...roll(target),seasonKey:key}),{code:"SUMMON_TICKET_SEASON"});
    await setSeason(seasonKey);
    await progress.updateOne({playerId},{$set:{seasonKey:"s20261001"}});
    assert.equal((await service.state(playerId)).ticketsOpen,false);
    await assert.rejects(service.purchase(playerId,roll(target)),{code:"SUMMON_TICKET_SEASON"});
    await progress.updateOne({playerId},{$set:{seasonKey}});
    // The season can close while the catalog is generating awards, before the order is accepted.
    const closingService = new SummonService(sc,async()=>db,{...options,prepare:async(...args)=>{
      const prizes=await options.prepare(...args);
      await setGate({enabled:true});
      return prizes;
    }});
    await assert.rejects(closingService.purchase(playerId,roll(target)),{code:"SUMMON_TICKET_CLOSED"});
    await setGate({});
    assert.equal(await orders.countDocuments({}),0);

    // Bag space and failure between delivery and order completion must leave a recoverable order.
    const initial = roll(target);
    cap=0;
    await assert.rejects(service.purchase(playerId,initial),{code:"SUMMON_SPACE"});
    assert.deepEqual((await service.state(playerId)).pending,initial);
    assert.equal(ticketBalances((await player()).inventory)[target.id],2);
    cap=100;
    await setSeason("future-season");
    await assert.rejects(service.purchase(playerId,initial),{code:"SUMMON_TICKET_SEASON"});
    await progress.updateOne({playerId},{$set:{seasonKey:"future-season"}});
    await assert.rejects(service.purchase(playerId,initial),{code:"SUMMON_TICKET_SEASON"});
    await progress.updateOne({playerId},{$set:{seasonKey}});
    await setSeason(seasonKey);
    await setGate({enabled:true,strict:true});
    await assert.rejects(service.purchase(playerId,initial),{code:"SUMMON_TICKET_CLOSED"});
    assert.equal(ticketBalances((await player()).inventory)[target.id],2);
    await setGate({enabled:true});
    const collection = await service.collections();
    const updateOrder = collection.orders.updateOne.bind(collection.orders);
    collection.orders.updateOne=async (...args)=>{
      if(args[1]?.$set?.completedAt) throw Error("injected interruption after delivery");
      return updateOrder(...args);
    };
    service.collections=async()=>collection;
    await assert.rejects(service.purchase(playerId,initial),/interruption after delivery/);
    assert.equal(ticketBalances((await player()).inventory)[target.id],1);
    const restarted=new SummonService(sc,async()=>db,options);
    await assert.rejects(restarted.purchase(playerId,{...initial,ticketId:undefined}),{code:"SUMMON_CONFLICT"});
    await assert.rejects(restarted.purchase(playerId,{...initial,seasonKey:"future-season"}),{code:"SUMMON_TICKET_SEASON"});
    await setGate({strict:true,enabled:true});
    await setSeason("future-season");
    const responses=await Promise.all(Array.from({length:6},()=>restarted.purchase(playerId,initial)));
    assert(responses.every(r=>r.prizes[0].key===responses[0].prizes[0].key && r.ticketId===target.id && r.seasonKey===seasonKey));
    const seen=await player();
    assert.equal(seen.inventory.filter(x=>x.itemType==="equipment").length,1);
    assert.equal(ticketBalances(seen.inventory)[target.id],1);
    await setSeason(seasonKey);
    await setGate({});
    const lastTicket = await Promise.allSettled([roll(target),roll(target)].map(o=>restarted.purchase(playerId,o)));
    assert.equal(lastTicket.filter(r=>r.status==="fulfilled").length,1);
    assert(lastTicket.some(r=>r.status==="rejected"&&r.reason.code==="SUMMON_TICKET_MISSING"));
    for(const t of goldTickets.filter(t=>t!==target)){
      const request=roll(t), result=await restarted.purchase(playerId,request);
      assert.equal(result.prizes.length,t.count);
      if(t.count===11 && t.pool!=="starter") assert(result.prizes.slice(0,10).some(a=>a.key===(t.pool==="pets"?"pet":"fourStar")));
      assert.equal(result.ticketId,t.id);
      assert.deepEqual(await restarted.purchase(playerId,request),result);
      assert.equal(ticketBalances((await player()).inventory)[t.id],0);
    }
    assert.equal((await player()).inventory.find(i=>i.uuid===locked.uuid).stackCount,9);
    assert.equal((await player()).summonCounters.diamond_companions,19);
    assert((await restarted.history(playerId)).entries.every(e=>e.currency==="gold"&&e.ticketId&&e.seasonKey===seasonKey));
    assert.equal(charges,0);

    // Later loss of the ticket closes an unpaid order without awarding it or blocking the next draw.
    const retry=roll(target);
    await progress.updateOne({playerId},{$push:{inventory:fixed(target.id)}});
    cap=0;
    await assert.rejects(restarted.purchase(playerId,retry),{code:"SUMMON_SPACE"});
    const bag=await player();
    await progress.updateOne({playerId},{$set:{inventory:spendTicket(bag.inventory,target.id)}});
    cap=100;
    await assert.rejects(restarted.purchase(playerId,retry),{code:"SUMMON_TICKET_MISSING"});
    assert.equal((await restarted.state(playerId)).pending,null);
    const terminal=await orders.findOne({_id:playerId+":"+retry.operationId});
    assert.equal(terminal.error,"SUMMON_TICKET_MISSING");
    assert(!terminal.result);
    assert.equal(charges,0);
    console.log("PASS six gold tickets, 10+1, pity, locked stacks, atomic consumption/reward, concurrent retries, season binding, strict/soft/scheduled closure, historical receipts and zero wallet debits");
  }finally{await client.close();await server.stop();}
}
main().catch(e=>{console.error(e);process.exitCode=1});
