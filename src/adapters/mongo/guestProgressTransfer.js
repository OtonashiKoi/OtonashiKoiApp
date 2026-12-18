"use strict";
const { createHash } = require("node:crypto");
const hash = fields => createHash("sha256").update(JSON.stringify(fields)).digest("hex");

// Archived operation keys include their owner's ID. Keep the original audit rows and generate
// the same keys the receiving account will use for lookups, pagination and retry protection.
async function transferGuestProgress(db, from, to, displayName) {
  const ledgers = [
    ["summonOrders", {playerId:from}, r => ({playerId:to, _id:to + ":" + r.operationId})],
    ["ownedCompanionReceipts", {"_id.playerId":from}, r => ({_id:{playerId:to,id:r._id.id}})],
    ["questOperationReceipts", {discordId:from}, r => ({discordId:to,_id:hash([to,r.cadence,r.periodKey,r.id])})],
    ["progressReceipts", {playerId:from}, r => ({playerId:to,_id:hash([to,r.seasonKey,r.field,typeof r.value === "string" ? r.value : r.value.id])})],
    ["normalLiveRewardReceipts", {playerId:from}, r => ({playerId:to,_id:hash([to,r.seasonKey,r.id])})],
  ];
  for (const [name, filter, identify] of ledgers) {
    const collection = db.collection(name);
    for await (const row of collection.find(filter)) {
      const copy = {...row,...identify(row)};
      await collection.updateOne({_id:copy._id},{$setOnInsert:copy},{upsert:true});
    }
  }
  for (const [name,field] of [["wallets","playerId"],["progress","playerId"],["weeklyQuestProgress","discordId"],["transactions","playerId"],["craftingOperations","playerId"],["uniqueItemGrants","discordId"],["shopClaims","discordId"]]) {
    const values = {[field]:to};
    if (name === "progress") Object.assign(values,{excludeFromLeaderboards:false,displayName});
    await db.collection(name).updateMany({[field]:from},{$set:values});
  }
}
module.exports = { transferGuestProgress };
