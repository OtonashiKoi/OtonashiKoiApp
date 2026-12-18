"use strict";
const { AppError } = require("../../shared/errors");

const pageSize = 25;
const periodDays = new Map([["today", 1], ["7d", 7], ["30d", 30], ["all", 0]]);
const day = 86400000;
const taipeiOffset = 8 * 3600000;

function reportWindow(query, now = new Date()) {
  const period = query.period ?? "today";
  const pageValue = query.page ?? "1";
  if (!periodDays.has(period) || typeof pageValue !== "string" || !/^[1-9]\d{0,6}$/.test(pageValue))
    throw new AppError("INVALID_ARGUMENT", "查詢期間或頁碼不正確", 400);
  const asOf = query.asOf ?? now.toISOString();
  if (typeof asOf !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(asOf) ||
      !Number.isFinite(Date.parse(asOf)) || new Date(asOf).toISOString() !== asOf || Date.parse(asOf) > now.getTime())
    throw new AppError("INVALID_ARGUMENT", "查詢截止時間不正確", 400);
  const days = periodDays.get(period);
  const midnight = Math.floor((Date.parse(asOf) + taipeiOffset) / day) * day - taipeiOffset;
  return { page:Number(pageValue), asOf, since:days ? new Date(midnight - (days - 1) * day).toISOString() : null };
}

function category(source) {
  if (source === "auction:purchase") return "auction";
  if (source.startsWith("admin:")) return "admin";
  return "player";
}

async function readDiamondSpending(transactions, query, now) {
  const { page, since, asOf } = reportWindow(query, now);
  const [data] = await transactions.aggregate([
    { $match:{ currencyType:"diamond", createdAt:{ ...(since && { $gte:since }), $lte:asOf },
      $or:[{direction:"debit"}, {direction:{$exists:false},amount:{$lt:0}}] } },
    { $sort:{createdAt:-1, _id:-1} },
    { $project:{ createdAt:1, playerId:1, source:{$ifNull:["$source","unknown"]}, amount:{$abs:"$amount"} } },
    { $facet:{
      bySource:[{$group:{_id:"$source", amount:{$sum:"$amount"}, count:{$sum:1}}}, {$sort:{amount:-1,_id:1}}],
      entries:[{$skip:(page-1)*pageSize},{$limit:pageSize},
        {$lookup:{from:"players",localField:"playerId",foreignField:"discordId",as:"player",
          pipeline:[{$project:{_id:0,displayName:1,name:1}}]}},
        {$project:{_id:0,createdAt:1,source:1,amount:1,playerId:1,
          name:{$ifNull:[{$arrayElemAt:["$player.displayName",0]},{$arrayElemAt:["$player.name",0]}]}}}]
    } }
  ], {maxTimeMS:10000}).toArray();
  const sources = data.bySource.map(({_id:source,...row}) => ({source, category:category(source), ...row}));
  const totals = {player:0,auction:0,admin:0};
  for (const row of sources) totals[row.category] += row.amount;
  return { asOf, since, page, pageSize, count:sources.reduce((n,r)=>n+r.count,0), totals, sources, entries:data.entries };
}
// Exclude the owner's wallet by account ID even if the display name changes.
const otonashiPlayerId = "865264891991425055";

async function readDiamondHoldings(wallets) {
  const entries = await wallets.aggregate([
    { $match: { diamond: { $gt: 0 }, playerId: { $ne: otonashiPlayerId } } },
    { $sort: { diamond: -1, playerId: 1 } },
    { $lookup: { from: "players", localField: "playerId", foreignField: "discordId", as: "player",
      pipeline: [{ $project: { _id: 0, displayName: 1, name: 1 } }] } },
    { $project: { _id: 0, playerId: 1, diamond: 1,
      name: { $ifNull: [{ $first: "$player.displayName" }, { $first: "$player.name" }, "$playerId"] } } }
  ], { maxTimeMS: 10000 }).toArray();
  return { asOf: new Date().toISOString(), total: entries.reduce((sum, entry) => sum + entry.diamond, 0), entries };
}

module.exports = { readDiamondSpending, readDiamondHoldings, reportWindow };
