"use strict";

const { randomInt } = require("node:crypto");
const { getMongoDb, withMongoTransaction, supportsMongoTransactions } = require("../createMongoClient");
const { slimInventoryArray } = require("../../../shared/inventoryStorage");
const seasonState = require("../../../services/access/seasonStateStore");
const maintenance = require("../../../services/access/maintenanceStore");
const {
  acquireCraftingLock,
  releaseCraftingLock,
  recoverCraftingOperations,
  executeStandaloneCraft
} = require("./craftingOperationJournal");

function createCraftingRepository({ emitRealtimeInvalidate = () => {}, rollPercent = () => randomInt(100) } = {}) {
  return {
    async recoverPlayerOperations(playerId) {
      const db = await getMongoDb();
      const token = await acquireCraftingLock(db, playerId);
      if (!token) throw Object.assign(new Error("合成仍在處理，請稍後重試。"), { code: "CRAFTING_CONFLICT", status: 409 });
      try { await recoverCraftingOperations(db, playerId); }
      finally { await releaseCraftingLock(db, playerId, token); }
    },
    async winterPotionProgress(playerId, seasonKey) {
      // Count only committed receipts, including the actual yield of great successes.
      const db = await getMongoDb();
      const heal = "3eb1d302-3d04-40a5-8335-1f9ed844dc27";
      const revive = ["12bfb110-6489-4784-8537-f3f496759f8f", "c4794326-ced1-4efe-983d-17c14ee2f2f8"];
      const rows = await db.collection("craftingTransactions").aggregate([
        { $match: { playerId: String(playerId), seasonKey, testOnly: { $ne: true } } },
        { $unwind: "$outputs" },
        { $match: { "outputs.itemId": { $in: [heal, ...revive] } } },
        { $group: { _id: { $cond: [{ $eq: ["$outputs.itemId", heal] }, "heal", "revive"] }, count: { $sum: "$outputs.quantity" } } },
      ]).toArray();
      return Object.fromEntries(rows.map(row => [row._id, row.count]));
    },
    async findPlayerTransaction(playerId, id) {
      const db = await getMongoDb();
      return db.collection("craftingTransactions").findOne({ id, playerId: String(playerId) });
    },
    async reserveCraftOutcome({ playerId, id, seasonKey, recipeId, quantity }, chancePct) {
      const db = await getMongoDb(), operations = db.collection("craftingOperations");
      const filter = { playerId: String(playerId), id };
      let order = await operations.findOne(filter, { projection: { transaction: 1 } });
      if (!order) {
        // This reservation moves no resources. Keep it across CAS retries, refunds
        // and process restarts so the same confirmation always has the same roll.
        const transaction = { seasonKey, recipeId, quantity, greatSuccess: rollPercent() < chancePct };
        try {
          order = await operations.findOneAndUpdate(filter, { $setOnInsert: {
            ...filter, status: "rolled", transaction, createdAt: new Date().toISOString(),
          } }, { upsert: true, returnDocument: "after", projection: { transaction: 1 } });
        } catch (error) {
          if (error.code !== 11000) throw error;
          order = await operations.findOne(filter, { projection: { transaction: 1 } });
        }
      }
      const saved = order?.transaction;
      if (saved?.seasonKey !== seasonKey || saved?.recipeId !== recipeId || saved?.quantity !== quantity) {
        throw Object.assign(new Error("同一合成請求的內容不一致。"), { code: "CRAFTING_REQUEST_CONFLICT", status: 409 });
      }
      return saved.greatSuccess === true;
    },
    async listAccessible(discordId) {
      const db = await getMongoDb();
      const id = String(discordId || "").trim();
      return db.collection("craftingRecipes")
        .find({
          enabled: true,
          $or: [{ accessMode: "public" }, { accessMode: "owner_test", testerIds: id }]
        })
        .sort({ sortOrder: 1, id: 1 })
        .toArray();
    },

    async findRecipeById(id) {
      const db = await getMongoDb();
      return db.collection("craftingRecipes").findOne({ id: String(id || "") }) || null;
    },

    async saveRecipe(recipe) {
      const db = await getMongoDb();
      await db.collection("craftingRecipes").updateOne(
        { id: recipe.id },
        { $set: recipe },
        { upsert: true }
      );
      return recipe;
    },

    async disableRecipes(ids, reason = "replaced") {
      const recipeIds = [...new Set((ids || []).map((id) => String(id || "").trim()).filter(Boolean))];
      if (recipeIds.length === 0) return { matchedCount: 0, modifiedCount: 0 };
      const db = await getMongoDb();
      return db.collection("craftingRecipes").updateMany(
        { id: { $in: recipeIds } },
        { $set: { enabled: false, disabledReason: reason, updatedAt: new Date().toISOString() } }
      );
    },

    async executeCraftAtomic({
      playerId,
      expectedSeasonKey,
      expectedUpdatedAt,
      nextInventory,
      companionChange,
      goldCost,
      transaction
    }) {
      if (maintenance.isStrict()) {
        const error = new Error("SEASON_RESET_WRITE_LOCKED");
        error.code = "SEASON_RESET_WRITE_LOCKED";
        throw error;
      }

      const safeGoldCost = Math.max(0, Math.trunc(Number(goldCost) || 0));
      const db = await getMongoDb();
      const lockToken = await acquireCraftingLock(db, playerId);
      if (!lockToken) return { ok: false, reason: "progress_conflict" };

      let result;
      try {
        await recoverCraftingOperations(db, playerId);
        const previous = await db.collection("craftingTransactions").findOne({ id: transaction.id, playerId: String(playerId) });
        if (previous) {
          if (previous.recipeId !== transaction.recipeId || previous.quantity !== transaction.quantity || previous.seasonKey !== expectedSeasonKey) {
            throw Object.assign(new Error("同一合成請求的內容不一致。"), { code: "CRAFTING_REQUEST_CONFLICT", status: 409 });
          }
          return { ok: true, replayed: true, transaction: previous };
        }
        if (await supportsMongoTransactions()) {
          const now = new Date().toISOString();
          result = await withMongoTransaction(async (txDb, session) => {
            const progressFilter = {
              ...seasonState.progressFilter(playerId, expectedSeasonKey),
              ...(companionChange?.guard || {}),
              ...(expectedUpdatedAt ? { updatedAt: expectedUpdatedAt } : {})
            };
            const progressWrite = await txDb.collection("progress").updateOne(
              progressFilter,
              { $set: { inventory: slimInventoryArray(nextInventory), ...(companionChange ? { ownedCompanions: companionChange.next } : {}), updatedAt: now } },
              { session }
            );
            if (progressWrite.matchedCount === 0) return { ok: false, reason: "progress_conflict" };

            let wallet = null;
            if (safeGoldCost > 0) {
              wallet = await txDb.collection("wallets").findOneAndUpdate(
                { playerId, gold: { $gte: safeGoldCost } },
                { $inc: { gold: -safeGoldCost }, $set: { updatedAt: now } },
                { session, returnDocument: "after" }
              );
              if (!wallet) {
                const error = new Error("INSUFFICIENT_CRAFTING_GOLD");
                error.code = "INSUFFICIENT_CRAFTING_GOLD";
                throw error;
              }
            } else {
              wallet = await txDb.collection("wallets").findOne({ playerId }, { session });
            }
            await txDb.collection("craftingTransactions").insertOne(
              { ...transaction, playerId, goldCost: safeGoldCost, createdAt: now },
              { session }
            );
            await txDb.collection("craftingOperations").updateOne(
              { id: transaction.id, playerId: String(playerId), status: "rolled" },
              { $set: { status: "completed", completedAt: now } }, { session });
            return { ok: true, wallet };
          });
        } else {
          result = await executeStandaloneCraft({
            db,
            playerId,
            expectedSeasonKey,
            expectedUpdatedAt,
            nextInventory,
            companionChange,
            safeGoldCost,
            transaction
          });
        }
      } finally {
        await releaseCraftingLock(db, playerId, lockToken);
      }

      if (result?.ok) {
        emitRealtimeInvalidate("progress", playerId);
        if (safeGoldCost > 0) emitRealtimeInvalidate("wallet", playerId);
      }
      return result;
    },

    async listPlayerTransactions(playerId, limit = 20) {
      const db = await getMongoDb();
      return db.collection("craftingTransactions")
        .find({ playerId: String(playerId || "") })
        .sort({ createdAt: -1 })
        .limit(Math.max(1, Math.min(100, Number(limit) || 20)))
        .toArray();
    }
  };
}

module.exports = { createCraftingRepository };
