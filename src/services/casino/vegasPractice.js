"use strict";
const { randomInt } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const { getMongoDb } = require("../../adapters/mongo/createMongoClient");

const OWNER_ID = "865264891991425055";
const { pockets: POCKETS, rules, payoutFor } = require("./vegasBets");
const LEGACY_POCKETS = "0 28 9 26 30 11 7 20 32 17 5 22 34 15 3 24 36 13 1 00 27 10 25 29 12 8 19 31 18 6 21 33 16 4 23 35 14 2".split(" ");
const CHIPS = [10000, 50000, 100000];
const BANK = 3000000;
const MINUTE = 60000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const permitted = playerId => playerId === OWNER_ID;

// One document owns the practice balance, wagers and payout. Concurrent tabs and
// runtime restarts can only settle a round once. No player wallet is involved.
class VegasPractice {
  constructor(collection, now = Date.now, pick = randomInt) {
    this.collection = collection;
    this.now = now;
    this.pick = pick;
  }

  newRound(roundId) {
    return { wheelVersion: 2, roundId, winner: POCKETS[this.pick(POCKETS.length)], bets: {}, receipts: {}, stake: 0 };
  }

  async current(create = true) {
    for (;;) {
      const roundId = Math.floor(this.now() / MINUTE);
      const doc = await this.collection.findOne({ _id: OWNER_ID });
      if (!doc) {
        if (!create) return null;
        try {
          await this.collection.insertOne({ _id: OWNER_ID, balance: BANK, revision: 0, recent: [], ...this.newRound(roundId) });
        } catch (e) { if (e.code !== 11000) throw e; }
        continue;
      }
      if (doc.roundId >= roundId) return doc;
      const payout = doc.wheelVersion === 2 ? payoutFor(doc.bets, doc.winner) : (doc.bets[doc.winner]?.amount || 0) * 36;
      const balance = doc.balance + payout;
      const result = { wheelVersion: doc.wheelVersion || 1, roundId: doc.roundId, number: doc.winner, stake: doc.stake, payout };
      await this.collection.updateOne({ _id: OWNER_ID, revision: doc.revision }, {
        $set: { ...this.newRound(roundId), balance: balance < CHIPS[0] ? BANK : balance },
        $inc: { revision: 1 }, $push: { recent: { $each: [result], $slice: -10 } }
      });
    }
  }

  view(doc) {
    const now = this.now(), endAt = (doc.roundId + 1) * MINUTE, lockAt = endAt - 10000;
    return { wheelVersion: doc.wheelVersion || 1, now, roundId: doc.roundId, revision: doc.revision, lockAt, endAt, balance: doc.balance,
      stake: doc.stake, bets: doc.bets, recent: doc.recent, pockets: doc.wheelVersion === 2 ? POCKETS : LEGACY_POCKETS, chips: CHIPS,
      landing: now >= lockAt ? doc.winner : null };
  }

  async state() { return this.view(await this.current()); }

  async bet({ number, chip, roundId, requestId }) {
    const rule = rules.get(number);
    if ((!rule && number !== "00") || !CHIPS.includes(chip) || !Number.isSafeInteger(roundId) ||
        typeof requestId !== "string" || !uuid.test(requestId)) throw new AppError("INVALID_BET", "籌碼或號碼無效。");
    const doc = await this.current();
    if (!rule && doc.wheelVersion === 2) throw new AppError("INVALID_BET", "單零盤只開放 0～36。");
    const checkReceipt = receipt => {
      if (receipt.number !== number || receipt.chip !== chip) throw new AppError("BET_CONFLICT", "下注內容不符。", 409);
    };
    if (doc.roundId === roundId && doc.receipts[requestId]) {
      checkReceipt(doc.receipts[requestId]);
      return this.view(doc);
    }
    if (doc.wheelVersion !== 2) throw new AppError("TABLE_CHANGING", "下一局開放單零盤。", 409);
    const cost = chip * rule.units;
    const lockAt = (roundId + 1) * MINUTE - 10000;
    if (roundId !== doc.roundId || this.now() >= lockAt) throw new AppError("BETS_CLOSED", "本局已封盤。", 409);
    const updated = await this.collection.findOneAndUpdate({
      _id: OWNER_ID, roundId, balance: { $gte: cost }, [`receipts.${requestId}`]: { $exists: false },
      $expr: { $lt: ["$$NOW", new Date(lockAt)] }
    }, {
      $inc: { balance: -cost, stake: cost, revision: 1, [`bets.${number}.amount`]: cost, [`bets.${number}.count`]: 1 },
      $set: { [`receipts.${requestId}`]: { number, chip } }
    }, { returnDocument: "after", includeResultMetadata: false });
    if (updated) return this.view(updated);
    const latest = await this.current();
    if (latest.roundId === roundId && latest.receipts[requestId]) {
      checkReceipt(latest.receipts[requestId]); return this.view(latest);
    }
    if (latest.roundId !== roundId || this.now() >= lockAt) throw new AppError("BETS_CLOSED", "本局已封盤。", 409);
    throw new AppError("INSUFFICIENT_CHIPS", "測試金幣不足。", 409);
  }
}

async function openTable() {
  return new VegasPractice((await getMongoDb()).collection("vegasPracticeTables"));
}
module.exports = { VegasPractice, openTable, permitted };
