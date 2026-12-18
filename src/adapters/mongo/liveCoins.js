"use strict";

const { createHash, randomBytes } = require("crypto");
const { catalog, winCoins, fields } = require("../../services/chat/liveCoinCatalog");

const hash = s => createHash("sha256").update(s).digest("hex");
const SESSION_MS = 30*86400000;

function appearance(wallet) {
  return {style:wallet?.style || null, skin:wallet?.skin || null, head:wallet?.head || null, title:wallet?.title || null, revision:wallet?.revision || 0};
}

function createLiveCoins(collection,invalidate=()=>{},isLocked=()=>false) {
  const wins = () => collection("liveFishCoinWins");
  const wallets = () => collection("liveFishCoinWallets");
  const sessions = () => collection("liveFishCoinSessions");
  async function earned(key) {
    const [row] = await (await wins()).aggregate([
      { $match: { recipients:key } }, { $group:{ _id:null, amount:{ $sum:"$amount" } } },
    ]).toArray();
    return row?.amount || 0;
  }
  return {
    tickets:require("./liveTickets").createLiveTickets(collection,earned,invalidate,isLocked),
    activities:require("./liveActivities").createLiveActivities(collection,earned),
    // A victory and every recipient commit in a single document, even on standalone Mongo.
    async award(battleId, participants) {
      const recipients = [...new Set(participants)];
      if (!recipients.length) return;
      await (await wins()).updateOne({ _id:battleId }, { $setOnInsert:{
        recipients, amount:winCoins, wonAt:new Date(),
      } }, { upsert:true });
    },
    // A run has one receipt. Retrying an old or partially written batch cannot add or retract coins.
    async creditFloating(rows) {
      if (!rows.length) return;
      await (await wins()).bulkWrite(rows.map(({id,key,periods}) => ({ updateOne:{
        filter:{_id:id}, upsert:true, update:{
          $setOnInsert:{source:"floating", recipients:[key], wonAt:new Date()}, $max:{amount:periods},
        },
      } })), {ordered:false});
    },
    async view(key) {
      const [income,wallet] = await Promise.all([earned(key),(await wallets()).findOne({_id:key})]);
      return {balance:income-(wallet?.spent || 0), owned:wallet?.owned || [], ...appearance(wallet)};
    },
    async appearance(key) {
      return appearance(await (await wallets()).findOne({_id:key},{projection:{style:1,skin:1,head:1,title:1,revision:1}}));
    },
    async redeem(key,id) {
      const item = catalog.find(c => c.id === id);
      if (!item) throw new Error("找不到這個兌換品。");
      const income = await earned(key);
      const coll = await wallets();
      await coll.updateOne({_id:key},{$setOnInsert:{spent:0,owned:[]}},{upsert:true});
      const paid = await coll.updateOne({_id:key, owned:{$ne:id},spent:{$lte:income-item.price}},
        {$inc:{spent:item.price,revision:1},$addToSet:{owned:id},$set:{[fields.get(item.category)]:id}});
      if (!paid.matchedCount && !await coll.findOne({_id:key,owned:id},{projection:{_id:1}}))
        throw new Error("直播金幣不足。");
      return this.view(key);
    },
    async equip(key,id,category = "plate") {
      const item = catalog.find(entry=>entry.id===id);
      const field = fields.get(id === null ? category : item?.category);
      if (!field) throw new Error("找不到這個兌換品。");
      const coll = await wallets();
      const filter = id === null ? {_id:key} : {_id:key,owned:id};
      const result = await coll.updateOne(filter,{$set:{[field]:id},$inc:{revision:1}});
      if (id !== null && !result.matchedCount) throw new Error("請先兌換這個商品。");
      return this.view(key);
    },
    async applyOutfit(key, outfit, revision) {
      if (!Number.isSafeInteger(revision) || revision < 0 || !outfit ||
          typeof outfit !== "object" || Array.isArray(outfit) || Object.keys(outfit).some(key => !fields.has(key)))
        throw new Error("試穿資料不完整。");
      const items = [];
      const look = {};
      for (const [category, field] of fields) {
        // Older clients send the three original slots. Preserve their equipped headwear.
        if (category === "head" && !Object.hasOwn(outfit, category)) continue;
        const id = outfit[category];
        if (id !== null) {
          const item = catalog.find(entry => entry.id === id && entry.category === category);
          if (!item) throw new Error("試穿資料不完整。");
          items.push(item);
        }
        look[field] = id;
      }

      const current = await this.view(key);
      const alreadyWearing = wallet => Object.entries(look).every(([field,id]) => wallet[field] === id);
      if (alreadyWearing(current)) return current;
      const changed = "穿戴資料已更新，請重新確認搭配。";
      if (revision !== current.revision) throw new Error(changed);
      const missing = items.filter(item => !current.owned.includes(item.id));
      const cost = missing.reduce((sum,item) => sum + item.price, 0);
      if (current.balance < cost) throw new Error("直播金幣不足。");

      const coll = await wallets();
      await coll.updateOne({_id:key}, {$setOnInsert:{spent:0,owned:[]}}, {upsert:true});
      const filter = revision === 0
        ? {_id:key,$or:[{revision:0},{revision:{$exists:false}}]}
        : {_id:key,revision};
      const update = {$set:look,$inc:{spent:cost,revision:1}};
      if (missing.length) update.$addToSet = {owned:{$each:missing.map(item => item.id)}};
      const result = await coll.updateOne(filter, update);
      const next = await this.view(key);
      if (!result.matchedCount && !alreadyWearing(next)) throw new Error(changed);
      return next;
    },
    async challenge() {
      const secret = randomBytes(32).toString("hex"), code = randomBytes(6).toString("hex").toUpperCase();
      await (await sessions()).insertOne({_id:hash(secret), code, expiresAt:new Date(Date.now()+300000)});
      return {secret,code};
    },
    async confirm(code,key,name) {
      await (await sessions()).updateOne({code, key:{$exists:false},expiresAt:{$gt:new Date()}},
        {$set:{key,name,expiresAt:new Date(Date.now()+SESSION_MS)},$unset:{code:""}});
    },
    async session(secret) {
      if (!/^[a-f0-9]{64}$/.test(secret || "")) return null;
      return (await sessions()).findOne({_id:hash(secret),expiresAt:{$gt:new Date()}},{projection:{key:1,name:1}});
    },
    async logout(secret) {
      if (secret) await (await sessions()).updateOne({_id:hash(secret)},{$set:{expiresAt:new Date(0)}});
    },
  };
}
module.exports = { createLiveCoins, SESSION_MS };
