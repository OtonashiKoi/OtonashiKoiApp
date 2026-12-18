"use strict";

const { createHash } = require("node:crypto");
const { SUMMON_TICKETS } = require("../../shared/summonTickets");
const { buildEnhanceGemEntry } = require("../../shared/inventoryStacking");
const { slimInventoryEntry } = require("../../shared/inventoryStorage");
const { withPlayerProgressLock } = require("../../services/progress/progressLocks");
const { AppError } = require("../../shared/errors");

const PRICE = 100, LIMIT = 2;
const offers = SUMMON_TICKETS.filter(t=>t.currency==="gold" && t.count===11 && ["companions","pets"].includes(t.pool))
  .map(({id,name})=>({id,name,price:PRICE,limit:LIMIT,image:"/uploads/items/first-snow-v1/"+id+"-thumb.webp"}));
const slotId = (owner,id,number)=>createHash("sha256").update(JSON.stringify([owner,id,number])).digest("hex");
const fail=(message,status=409)=>{throw new AppError("LIVE_TICKET",message,status);};

function createLiveTickets(collection,earned,invalidate,isLocked) {
  const wallets=()=>collection("liveFishCoinWallets");
  const progress=()=>collection("progress");
  async function orders(owner,id) {
    const slots=[slotId(owner,id,1),slotId(owner,id,2)];
    const docs=await (await wallets()).find({"ticketOrders.slot":{$in:slots}},{projection:{ticketOrders:1}}).toArray();
    return docs.flatMap(doc=>doc.ticketOrders.filter(o=>slots.includes(o.slot)).map(o=>({...o,key:doc._id})));
  }
  async function status(owner,id) {
    if (!offers.some(t=>t.id===id)) fail("找不到這張抽券。",404);
    if (!owner) return {bound:false};
    const count=(await orders(owner,id)).length;
    return {bound:true,count,quote:count<LIMIT?slotId(owner,id,count+1):null};
  }
  async function deliver(key,order) {
    if(isLocked())return false;
    const target=await progress();
    const result=await target.updateOne({playerId:order.owner,liveTicketGrants:{$ne:order.slot}},{
      $addToSet:{liveTicketGrants:order.slot},$push:{inventory:order.entry},$set:{updatedAt:new Date().toISOString()}
    });
    if(!result.matchedCount && !await target.findOne({playerId:order.owner,liveTicketGrants:order.slot},{projection:{_id:1}}))return false;
    invalidate("progress",order.owner);
    await (await wallets()).updateOne({_id:key,"ticketOrders.slot":order.slot},{$set:{"ticketOrders.$.pending":false}});
    return true;
  }
  async function finishPaid(key,order) {
    if(!order.pending)return {delivered:true};
    try{return {delivered:await deliver(key,order)};}
    catch(error){
      console.warn("[live tickets] delivery queued:",error.name);
      return {delivered:false};
    }
  }
  async function buy(key,getOwner,id,quote) {
    if(!offers.some(o=>o.id===id) || typeof quote!=="string" || !/^[0-9a-f]{64}$/.test(quote))fail("請重新選擇抽券。");
    const owner=await getOwner();
    if(!owner)fail("請先將這個聊天室帳號綁定音無樂園。",403);
    return withPlayerProgressLock(owner,async()=>{
      const previous=await orders(owner,id);
      const existing=previous.find(o=>o.slot===quote && o.key===key);
      if(existing)return finishPaid(key,existing);
      if(previous.length>=LIMIT)fail("這種抽券已買滿 2 張。");
      if(slotId(owner,id,previous.length+1)!==quote)fail("帳號或額度已變更，請重新確認。");
      if(isLocked())fail("樂園維護中，請稍後再購買。",503);
      const item=await (await collection("items")).findOne({id,enabled:{$ne:false}});
      if(!item)fail("抽券暫時缺貨。",503);
      const player=await (await progress()).findOne({playerId:owner},{projection:{_id:1}});
      if(!player)fail("請先登入音無樂園建立角色。");
      const income=await earned(key);
      if(income<PRICE)fail("直播金幣不足。");
      if(await getOwner()!==owner)fail("聊天室帳號綁定已變更，請重新確認。");
      const order={slot:quote,owner,itemId:id,price:PRICE,pending:true,at:new Date(),entry:slimInventoryEntry(buildEnhanceGemEntry(item,1))};
      const coll=await wallets();
      await coll.updateOne({_id:key},{$setOnInsert:{spent:0,owned:[]}},{upsert:true});
      // The debit and the durable delivery instruction commit together on standalone MongoDB.
      const paid=await coll.updateOne({_id:key,"ticketOrders.slot":{$ne:quote},spent:{$lte:income-PRICE}},
        {$inc:{spent:PRICE,revision:1},$push:{ticketOrders:order}});
      if(!paid.matchedCount)fail("餘額或訂單已變更，請重新確認。");
      return finishPaid(key,order);
    });
  }
  async function recover() {
    if(isLocked())return;
    const rows=await (await wallets()).find({"ticketOrders.pending":true},{projection:{ticketOrders:1}}).toArray();
    for(const row of rows)for(const order of row.ticketOrders.filter(o=>o.pending)){
      await withPlayerProgressLock(order.owner,async()=>{
        const stillPending=await (await wallets()).findOne({_id:row._id,ticketOrders:{$elemMatch:{slot:order.slot,pending:true}}},{projection:{_id:1}});
        if(stillPending)await deliver(row._id,order);
      });
    }
  }
  return {status,buy,recover};
}
module.exports={createLiveTickets,offers};
