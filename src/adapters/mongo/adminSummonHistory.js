"use strict";
const { reportWindow } = require("./diamondSpending");
const { AppError } = require("../../shared/errors");
const { SUMMON_TICKETS } = require("../../shared/summonTickets");
const { CATALOG } = require("../../shared/ownedCompanions");

async function readAdminSummonHistory(db, query, now) {
  const { page, since, asOf } = reportWindow(query, now);
  const pageSize = 25;
  if (query.player !== undefined && (typeof query.player !== "string" || query.player.length > 100))
    throw new AppError("INVALID_ARGUMENT", "請輸入角色名稱或玩家 ID", 400);
  const player = query.player?.trim();
  const players = db.collection("players");
  const filter = { pending: false, "result.prizes.0": { $exists:true },
    completedAt: { ...(since && { $gte:new Date(since) }), $lte:new Date(asOf), $type:"date" } };
  if (player) {
    const matches = await players.find({ $or:[{displayName:player}, {name:player}] }, {projection:{discordId:1}}).toArray();
    filter.playerId = { $in:[player, ...matches.map(p=>p.discordId)] };
  }
  const [report] = await db.collection("summonOrders").aggregate([
    {$match:filter}, {$sort:{completedAt:-1,_id:-1}},
    {$facet:{
      totals:[{$group:{_id:null, orders:{$sum:1}, draws:{$sum:{$size:"$result.prizes"}}}}],
      entries:[{$skip:(page-1)*pageSize}, {$limit:pageSize}, {$project:{
        _id:0, completedAt:1, playerId:1, currency:1, pool:1, ticketId:1, cost:1,
        "result.prizes.key":1,"result.prizes.name":1,"result.prizes.kind":1,"result.prizes.shards":1,
        "result.prizes.stars":1,"result.prizes.tier":1,"result.prizes.petRarity":1
      }}]
    }}
  ], {maxTimeMS:10000}).toArray();
  const oldPrizes = report.entries.flatMap(row=>row.result.prizes.filter(p=>!p.name));
  const keys = kind => oldPrizes.filter(p=>kind.includes(p.kind)).map(p=>p.key);
  const projection = {projection:{id:1,name:1}};
  const [profiles, items, pets] = await Promise.all([
    players.find({discordId:{$in:report.entries.map(row=>row.playerId)}},{projection:{discordId:1,displayName:1,name:1}}).toArray(),
    db.collection("items").find({id:{$in:keys(["card","gear"])}},projection).toArray(),
    db.collection("pets").find({id:{$in:keys(["pet"])}},projection).toArray()
  ]);
  const names = new Map(profiles.map(p=>[p.discordId,p.displayName || p.name]));
  const rewards = new Map([...items,...pets].map(p=>[p.id,p.name]));
  for (const companion of CATALOG) rewards.set(companion.key,companion.name);
  const entries = report.entries.map(({result,...order})=>({...order, playerName:names.get(order.playerId) || order.playerId,
    ticketName:SUMMON_TICKETS.find(t=>t.id===order.ticketId)?.name,
    prizes:result.prizes.map(p=>({...p,name:p.name || rewards.get(p.key) || p.key}))}));
  const totals = report.totals[0];
  return {page,pageSize,asOf,orders:totals?.orders || 0,draws:totals?.draws || 0,entries};
}
module.exports = {readAdminSummonHistory};
