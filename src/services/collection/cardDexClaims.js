"use strict";

const { getMongoDb } = require("../../adapters/mongo/createMongoClient");
const { clearCurrentCache } = require("../../adapters/mongo/requestCache");
const { nextTime } = require("../../adapters/mongo/progressReceiptLedger");
const { getCardRegistry, computeCardDexState, resolveClaim, syncCardDexFromInventory } = require("../../shared/cardDex");
const { pushRewardItemsToInventory } = require("../../shared/jobBadgeBonus");
const { slimInventoryEntry } = require("../../shared/inventoryStorage");
const { AppError } = require("../../shared/errors");
const { CURRENCY_SOURCES } = require("../../shared/sources");
const maintenance = require("../access/maintenanceStore");
const season = require("../access/seasonStateStore");
const projection = { playerId: 1, displayName: 1, seasonKey: 1, inventory: 1, equipment: 1, cardDex: 1, cardDexClaims: 1, cardDexPending: 1, updatedAt: 1 };

function requireWritable() {
  if (maintenance.isStrict()) throw new AppError("SEASON_RESET_WRITE_LOCKED", "換季中，暫停圖鑑領取。", 503);
}

async function settleGold(sc, db, playerId, order) {
  requireWritable();
  const { key, seasonKey, reward } = order;
  const filter = season.progressFilter(playerId, seasonKey);
  const boundWallet = await db.collection("wallets").updateOne(
    { playerId, seasonKey: { $in: [seasonKey, null] } }, { $set: { seasonKey } });
  if (!boundWallet.matchedCount) throw new AppError("STALE_SEASON_WRITE", "圖鑑獎勵所屬錢包尚未就緒。", 409);
  await sc.rewardService.grantCurrency({
    discordId: playerId, displayName: order.displayName, currencyType: "gold", amount: reward.gold,
    source: CURRENCY_SOURCES.QUEST_REWARD, sourceRef: 'card-dex:' + JSON.stringify([playerId, key]),
    expectedSeasonKey: seasonKey, operator: 'card-dex:' + key,
  });
  const finished = await db.collection("progress").findOneAndUpdate(
    { ...filter, cardDexPending: { $elemMatch: { key, seasonKey } } },
    { $set: { ["cardDexClaims." + key]: new Date().toISOString() }, $pull: { cardDexPending: { key, seasonKey } } },
    { returnDocument: "after", projection: { cardDex: 1, cardDexClaims: 1 } });
  clearCurrentCache();
  return finished;
}

async function claimCardDex(sc, playerId, key) {
  await maintenance.ensureLoaded();
  requireWritable();
  const db = await getMongoDb(), progress = db.collection("progress");
  const registry = await getCardRegistry(db);
  for (let attempt = 0; attempt < 12; attempt++) {
    const player = await progress.findOne({ playerId }, { projection });
    if (!player) throw new AppError("NOT_FOUND", "找不到玩家進度", 404);
    let order = (player.cardDexPending || []).find(x => x.key === key);
    if (!order) {
      const before = { ...player.cardDex };
      syncCardDexFromInventory(player, registry);
      const resolved = resolveClaim(player.cardDex || {}, player.cardDexClaims || {}, registry, key);
      if (!resolved.ok) throw new AppError("CLAIM_FAILED", resolved.reason, 400);
      const { reward } = resolved;
      const itemSpecs = [...reward.items, ...(reward.title ? [{ itemId: reward.title, qty: 1 }] : [])];
      const bag = { inventory: (player.inventory || []).map(entry => ({ ...entry })) };
      const granted = await pushRewardItemsToInventory({ progress: bag, itemRepository: sc.itemRepository, rewardItems: itemSpecs, source: "card_dex" });
      if (granted.length !== itemSpecs.length) throw new AppError("ITEM_NOT_FOUND", "圖鑑獎品暫時無法發放，請稍後再試。", 503);
      const seasonKey = player.seasonKey || season.LEGACY_KEY;
      order = { key, seasonKey, reward, grantedItems: granted.map(x => x.name), displayName: player.displayName || playerId };
      // Admit the order and deliver all items in one document write. Once admitted,
      // retries finish only its original gold transfer, even after a restart.
      const match = { ...season.progressFilter(playerId, seasonKey), updatedAt: player.updatedAt ?? null,
        ["cardDexClaims." + key]: { $exists: false }, "cardDexPending.key": { $ne: key } };
      const fields = { updatedAt: nextTime(player) };
      for (const [id, stamp] of Object.entries(player.cardDex)) if (!before[id]) fields['cardDex.' + id] = stamp;
      if (granted.length) {
        match.inventory = player.inventory ?? null;
        const oldLength = player.inventory?.length || 0;
        fields.inventory = bag.inventory.map((entry, i) => i < oldLength ? entry : slimInventoryEntry(entry));
      }
      requireWritable();
      const admitted = await progress.updateOne(match, { $set: fields, $push: { cardDexPending: order } });
      if (!admitted.matchedCount) continue;
    }
    const finished = await settleGold(sc, db, playerId, order);
    if (!finished) throw new AppError("CLAIM_FAILED", "已領取", 400);
    const { playerEventBus } = require("../realtime/playerEventBus");
    playerEventBus.invalidateInventory(playerId);
    return { claimKey: key, reward: order.reward, grantedItems: order.grantedItems,
      state: computeCardDexState(finished.cardDex || {}, finished.cardDexClaims, registry) };
  }
  throw new AppError("CLAIM_BUSY", "圖鑑資料更新中，請再領取一次。", 409);
}

async function recoverCardDexClaims(sc) {
  await maintenance.ensureLoaded();
  if (maintenance.isStrict()) return;
  const db = await getMongoDb();
  const players = db.collection("progress").find({ "cardDexPending.0": { $exists: true } }, { projection: { playerId: 1, cardDexPending: 1 } });
  for await (const player of players) {
    for (const order of player.cardDexPending) await settleGold(sc, db, player.playerId, order);
  }
}

module.exports = { claimCardDex, recoverCardDexClaims };
