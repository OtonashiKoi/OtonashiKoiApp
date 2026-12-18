"use strict";
const { createWoodenSword, WOODEN_SWORD_ID } = require("../../domain/progress/createGameProgress");
const { slimInventoryEntry } = require("../../shared/inventoryStorage");
const maintenance = require("../../services/access/maintenanceStore");
const season = require("../../services/access/seasonStateStore");

function createFirstAdventureProgress({ collection, emitRealtimeInvalidate }) {
  async function advance(progress, filter, update) {
    if (maintenance.isStrict()) throw new Error("SEASON_RESET_WRITE_LOCKED");
    const result = await (await collection("progress")).updateOne({
      ...season.progressFilter(progress.playerId, progress.seasonKey),
      "firstAdventure.swordUuid": progress.firstAdventure.swordUuid, ...filter,
    }, update);
    if (result.matchedCount) emitRealtimeInvalidate("progress", progress.playerId);
    return result.matchedCount === 1;
  }
  return {
    async settleFirstAdventureVictory(progress, battle) {
      const sword = createWoodenSword(progress.firstAdventure.swordUuid, "firstAdventure");
      sword.locked = true;
      return advance(progress, { "firstAdventure.stage": "battle" }, {
        $push: { inventory: slimInventoryEntry(sword) },
        $set: { "firstAdventure.stage": "inventory", "firstAdventure.battle": battle, updatedAt: new Date().toISOString() },
      });
    },
    async finishFirstAdventure(progress) {
      return advance(progress, {
        "firstAdventure.stage": "inventory",
        "equipment.weapon.uuid": progress.firstAdventure.swordUuid, "equipment.weapon.itemId": WOODEN_SWORD_ID,
      }, { $set: { "firstAdventure.stage": "complete", "equipment.weapon.locked": false, updatedAt: new Date().toISOString() } });
    },
  };
}
module.exports = { createFirstAdventureProgress };
