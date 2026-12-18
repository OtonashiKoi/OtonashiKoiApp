"use strict";
const { randomInt } = require("node:crypto");

const { AppError } = require("../../shared/errors");
const { drawStarterBucket } = require("../../shared/starterPack");
const price = { gold: { 1: 100_000, 11: 1_000_000 }, diamond: { 5: 1, 11: 2 } };
function quote(currency, pool, count, ticketId) {
  if (ticketId !== undefined) {
    require("../../shared/summonTickets").validateTicket(ticketId, currency, pool, count);
    return 0;
  }
  if (pool === "pets" && currency === "diamond") throw new AppError("SUMMON_CLOSED", "鑽石寵物池已關閉。", 409);
  if (pool === "starter" && currency !== "gold") throw new AppError("INVALID_ARGUMENT", "新手卡包僅支援金幣。", 400);
  if (!["companions", "pets", "starter"].includes(pool) || !["gold", "diamond"].includes(currency) ||
      !Number.isInteger(count) || !Object.hasOwn(price[currency], count)) {
    throw new AppError("INVALID_ARGUMENT", "此卡池不支援這個抽數。", 400);
  }
  return price[currency][count];
}

// Bucket identifiers refer to server-side reward lists. Never accept a list or odds from a client.
function drawBatch({ currency, pool, count, misses, ticketId }, random = randomInt) {
  const cost = quote(currency, pool, count, ticketId);
  if (pool === "starter") return { cost, buckets: Array.from({ length: count }, () => drawStarterBucket(random)), misses: 0 };
  if (!Number.isInteger(misses) || misses < 0 || misses >= 60) throw Error("保底進度無效。");
  const diamond = currency === "diamond";
  const split = diamond && pool === "companions";
  const headliner = pool === "pets" ? "pet" : split ? "fiveStar" : "fourStar";
  const normal = diamond ? [
    ...(split ? [["fiveStar", 1], ["fourStar", 11]] : [["pet", 12]]),
    ["weaponA", 80], ["armorA", 7], ["gearS", 1],
  ] : [[headliner, 6], ["gearD", 66], ["gearC", 22], ["gearB", 6]];
  const buckets = [];
  let qualified = false;
  for (let i = 0; i < count; i++) {
    let bucket;
    if (misses === 59) bucket = headliner;
    else if (count >= 10 && i === 9 && !qualified) {
      bucket = split && random(100) >= 1 ? "fourStar" : headliner;
    } else {
      let roll = random(100);
      bucket = normal.find(([, weight]) => (roll -= weight) < 0)[0];
    }
    qualified ||= bucket === headliner || (split && bucket === "fourStar");
    misses = bucket === headliner ? 0 : misses + 1;
    buckets.push(bucket);
  }
  return { cost, buckets, misses };
}
module.exports = { quote, drawBatch };
