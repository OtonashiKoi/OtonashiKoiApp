"use strict";
const { createHash } = require("node:crypto");
const { chapterId } = require("./villageEgret");

const chapterReceiptId = id => "story:chapter:" + createHash("sha256").update(id).digest("hex");
const legacyReceipt = "story:village-egret:v1";
const receiptIds = [legacyReceipt, chapterReceiptId(chapterId)];
const confirmsEgret = receipt => receipt?.id === legacyReceipt ||
  (receipt?.id === receiptIds[1] && receipt.result?.key === "egret");

async function canSummonCompanions(db, playerId) {
  const player = await db.collection("progress").findOne({ playerId }, { projection: {
    "ownedCompanions.roster": { $slice: 1 },
    "ownedCompanions.villageEgretCompleted": 1, "ownedCompanions.villageEgretReceived": 1,
    "ownedCompanions.receipts": { $filter: { input: { $ifNull: ["$ownedCompanions.receipts", []] },
      as: "r", cond: { $in: ["$$r.id", receiptIds] } } }
  } });
  const state = player?.ownedCompanions;
  if (state?.roster?.length) return true;
  if (!state?.villageEgretCompleted) return false;
  if (state.villageEgretReceived || state.receipts.some(confirmsEgret)) return true;
  const archived = await db.collection("ownedCompanionReceipts").find({
    _id: { $in: receiptIds.map(id => ({ playerId, id })) }
  }, { projection: { receipt: 1 } }).toArray();
  return archived.some(row => confirmsEgret(row.receipt));
}
module.exports = { canSummonCompanions, chapterReceiptId };
