"use strict";
const { randomInt } = require("node:crypto");
const { getMongoDb } = require("../../adapters/mongo/createMongoClient");
const { AppError } = require("../../shared/errors");
const { CURRENCY_SOURCES } = require("../../shared/sources");
const { notifyPlayer } = require("../realtime/playerNotifyService");
const { withPlayerProgressLock } = require("../progress/progressLocks");
const { pockets, rules, payoutFor } = require("./vegasBets");

const CHIPS = [10000, 50000, 100000];
const MINUTE = 60000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const closesAt = round => (round + 1) * MINUTE - 10000;
const closed = () => new AppError("BETS_CLOSED", "本局已封盤。", 409);

function totals(orders, winner) {
  const bets = {};
  let stake = 0;
  for (const order of orders) {
    const bet = bets[order.number] ||= { amount: 0, count: 0 };
    bet.amount += order.cost;
    bet.count++;
    stake += order.cost;
  }
  return { bets, stake, payout: payoutFor(bets, winner) };
}

class VegasTable {
  constructor({ rewardService, walletRepository, getDb = getMongoDb, now = Date.now, pick = randomInt, notify = notifyPlayer }) {
    Object.assign(this, { rewardService, walletRepository, getDb, now, pick, notify });
    this.readyRound = null;
  }

  async debit(db, order) {
    try {
      await this.rewardService.grantCurrency({ discordId: order.discordId, displayName: order.displayName, currencyType: "gold",
        amount: -order.cost, source: CURRENCY_SOURCES.CASINO_BET, sourceRef: order._id, expectedSeasonKey: order.seasonKey });
    } catch (error) {
      if (!["INSUFFICIENT_BALANCE", "STALE_SEASON_WRITE"].includes(error.code)) throw error;
      await db.collection("vegasWagers").updateOne({ _id: order._id }, { $set: { status: "rejected", reason: error.code } });
      return;
    }
    await db.collection("vegasWagers").updateOne({ _id: order._id }, { $set: { status: "accepted" } });
  }

  async settle(db, round) {
    const wagers = db.collection("vegasWagers");
    for await (const order of wagers.find({ roundId: round._id, status: "pending" })) await this.debit(db, order);
    const groups = new Map();
    for await (const order of wagers.find({ roundId: round._id, status: "accepted" })) {
      if (!groups.has(order.discordId)) groups.set(order.discordId, []);
      groups.get(order.discordId).push(order);
    }
    for (const [discordId, orders] of groups) {
      const { stake, payout } = totals(orders, round.winner);
      if (!payout) continue;
      const sourceRef = `vegas:payout:${round._id}:${discordId}`;
      try {
        await this.rewardService.grantCurrency({ discordId, displayName: orders[0].displayName, currencyType: "gold",
          amount: payout, source: CURRENCY_SOURCES.CASINO_PAYOUT, sourceRef, expectedSeasonKey: orders[0].seasonKey });
      } catch (error) {
        if (error.code === "STALE_SEASON_WRITE") continue;
        throw error;
      }
      if (payout > stake) this.notify(discordId, { type: "vegas_round", title: "拉斯維加斯輪盤中獎",
        message: `開出 ${round.winner}，拿回 ${payout.toLocaleString("zh-TW")} 金幣。`, meta: { roundId: round._id, totalBet: stake, payout } });
    }
    await db.collection("vegasRounds").updateOne({ _id: round._id }, { $set: { settled: true } });
  }

  async sync() {
    const minute = Math.floor(this.now() / MINUTE);
    if (this.readyRound === minute) return;
    // The runtime lease gives one writer. Admission and rollover share its lock.
    await withPlayerProgressLock("vegas:table", async () => {
      const id = Math.floor(this.now() / MINUTE);
      if (this.readyRound === id) return;
      const db = await this.getDb(), rounds = db.collection("vegasRounds");
      for await (const round of rounds.find({ settled: false, _id: { $lt: id } }).sort({ _id: 1 })) await this.settle(db, round);
      await rounds.updateOne({ _id: id }, { $setOnInsert: { winner: pockets[this.pick(pockets.length)], settled: false } }, { upsert: true });
      this.readyRound = id;
    });
  }

  async state(player) {
    await this.sync();
    const db = await this.getDb(), discordId = player.discordId;
    const [rounds, wallet] = await Promise.all([
      db.collection("vegasRounds").find({}).sort({ _id: -1 }).limit(11).toArray(),
      this.walletRepository.findByPlayerId(discordId)
    ]);
    const [round, ...history] = rounds;
    const orders = await db.collection("vegasWagers").find({ discordId, status: "accepted", roundId: { $in: rounds.map(r => r._id) } }).toArray();
    const mine = id => orders.filter(o => o.roundId === id);
    const { bets, stake } = totals(mine(round._id));
    const now = this.now(), lockAt = closesAt(round._id);
    return { wheelVersion: 2, roundId: round._id, now, revision: mine(round._id).length, lockAt, endAt: lockAt + 10000,
      balance: wallet?.gold || 0, stake, bets, chips: CHIPS, pockets, landing: now >= lockAt ? round.winner : null,
      recent: history.reverse().map(r => {
        const { stake, payout } = totals(mine(r._id), r.winner);
        return { roundId: r._id, number: r.winner, stake, payout };
      }) };
  }

  async bet(player, { number, chip, roundId, requestId }) {
    const rule = rules.get(number);
    if (!rule || !CHIPS.includes(chip) || !Number.isSafeInteger(roundId) || typeof requestId !== "string" || !uuid.test(requestId))
      throw new AppError("INVALID_BET", "籌碼或押位無效。");
    await this.sync();
    await withPlayerProgressLock("vegas:table", async () => {
      const db = await this.getDb(), wagers = db.collection("vegasWagers");
      const { discordId, displayName } = player;
      const id = `vegas:bet:${discordId}:${requestId}`;
      let order = await wagers.findOne({ _id: id });
      if (order && (order.roundId !== roundId || order.number !== number || order.chip !== chip))
        throw new AppError("BET_CONFLICT", "下注內容不符。", 409);
      if (!order) {
        const wallet = await this.walletRepository.findByPlayerId(discordId);
        if (roundId !== this.readyRound || this.now() >= closesAt(roundId)) throw closed();
        if (!wallet || wallet.gold < chip * rule.units) throw new AppError("INSUFFICIENT_BALANCE", "金幣不足。", 409);
        order = { _id: id, discordId, displayName, roundId, number, chip, cost: chip * rule.units,
          seasonKey: wallet.seasonKey, status: "pending" };
        await wagers.insertOne(order);
      }
      if (order.status === "pending") {
        await this.debit(db, order);
        order = await wagers.findOne({ _id: id });
      }
      if (order.status === "rejected") throw new AppError(order.reason, order.reason === "STALE_SEASON_WRITE" ? "賽季已結束。" : "金幣不足。", 409);
    });
    return this.state(player);
  }
}
module.exports = { VegasTable };
