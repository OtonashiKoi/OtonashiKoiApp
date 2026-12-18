"use strict";
const { freshState, fail } = require('../../shared/ownedCompanions');
const { isDeepStrictEqual } = require('node:util');
const GUARDS = ['companionShards', 'inventory', 'equipment', 'characterSlots', 'activeCharacterSlot', 'seasonKey', 'playerTier', 'ownedCompanions', 'updatedAt', 'level', 'exp', 'attributes', 'statusPoints'];
function createCompanionRepository(collection) {
  // Persist already-committed operations before trimming the hot document. The
  // existing CAS below commits the shorter tail together with the new action.
  async function archiveReceipts(playerId, receipts) {
    const ledger = await collection('ownedCompanionReceipts');
    for (let start = 0; start < receipts.length; start += 256) {
      const batch = receipts.slice(start, start + 256);
      const keys = batch.map(r => ({ playerId, id: r.id }));
      try {
        await ledger.bulkWrite(batch.map((receipt, i) => ({
          updateOne: { filter: { _id: keys[i] }, update: { $setOnInsert: { receipt } }, upsert: true },
        })), { ordered: false });
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
      const stored = new Map((await ledger.find({ _id: { $in: keys } }).toArray()).map(r => [r._id.id, r.receipt]));
      if (!batch.every(r => isDeepStrictEqual(stored.get(r.id), r))) throw Error('夥伴收據封存核對失敗。');
    }
  }
  return {
    async formation(playerId) {
      return (await collection('progress')).findOne({ playerId }, { projection: {
        playerTier: 1, isTestAccount: 1, 'ownedCompanions.ownerRow': 1, 'ownedCompanions.deployed': 1, 'ownedCompanions.roster': 1
      } });
    },
    async read(playerId) { return (await collection('progress')).findOne({ playerId }); },
    async mutate(playerId, operationId, fingerprint, change, { recordReceipt = true } = {}) {
      if (!/^[a-zA-Z0-9:_-]{8,180}$/.test(operationId || '')) fail('缺少有效操作識別碼。');
      const coll = await collection('progress');
      for (let attempt = 0; attempt < 12; attempt++) {
        const current = await coll.findOne({ playerId });
        if (!current) fail('找不到玩家資料。', 'COMPANION_PLAYER_MISSING', 404);
        const state = structuredClone(current.ownedCompanions || freshState());
        const cached = state.receipts.find(r => r.id === operationId);
        const receipt = cached || (await (await collection('ownedCompanionReceipts'))
          .findOne({ _id: { playerId, id: operationId } }))?.receipt;
        if (receipt) {
          if (receipt.fingerprint !== fingerprint) fail('操作識別碼已用於不同內容。');
          return { progress: current, result: receipt.result, duplicate: true };
        }
        const inventory = structuredClone(current.inventory || []);
        const working = structuredClone(current);
        const result = await change(state, inventory, working);
        if (state.receipts.length >= 256) {
          const committed = state.receipts.slice(0, -64);
          await archiveReceipts(playerId, committed);
          state.receipts = state.receipts.slice(-64);
        }
        state.revision++; if (recordReceipt) state.receipts.push({ id: operationId, fingerprint, result });
        const filter = { playerId, ...Object.fromEntries(GUARDS.map(k => [k, current[k] === undefined ? { $exists: false } : current[k]])) };
        const updatedAt = new Date(Math.max(Date.now(), (Date.parse(current.updatedAt) || 0) + 1)).toISOString();
        const write = { ownedCompanions: state, updatedAt };
        for (const key of ["level", "exp", "attributes", "statusPoints", "companionShards"])
          if (JSON.stringify(working[key]) !== JSON.stringify(current[key])) write[key] = working[key];
        if (!isDeepStrictEqual(working.storyProgress, current.storyProgress)) {
          filter.storyProgress = current.storyProgress === undefined ? { $exists: false } : current.storyProgress;
          write.storyProgress = working.storyProgress;
        }
        if (JSON.stringify(inventory) !== JSON.stringify(current.inventory || [])) write.inventory = inventory;
        const saved = await coll.updateOne(filter, { $set: write });
        if (saved.matchedCount) return { progress: { ...current, ...write }, result };
      }
      fail('資料正在更新，請使用同一筆操作重試。', 'COMPANION_CONFLICT');
    },
  };
}
module.exports = { createCompanionRepository };
