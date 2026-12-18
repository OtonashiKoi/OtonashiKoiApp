"use strict";
const { withPlayerProgressLock } = require("../progress/progressLocks");
const rules = require("../../shared/seasonPotions");
const { countAvailable } = require("../crafting/craftingService");
const { randomUUID } = require("crypto");

// Reuse the crash-recoverable wallet + inventory settlement used by the workshop.
// The battle identity is server generated. An unsuccessful admission leaves purchased stock in the bag.
async function beforeEntry(sc, id, battleId, initial) {
  if (!rules.settings(initial).autoBuy || !rules.plan(initial)[rules.SMALL]) return initial;
  return withPlayerProgressLock(id, async () => {
    const repo = sc.craftingRepository;
    await repo.recoverPlayerOperations(id);
    for (let attempt = 0; attempt < 4; attempt++) {
      require("../../adapters/mongo/requestCache").clearCurrentCache();
      const p = await sc.progressRepository.findByPlayerId(id);
      const qty = Math.max(0, (rules.plan(p)[rules.SMALL] || 0) - countAvailable(rules.supplies(p), rules.SMALL));
      if (!qty || !rules.settings(p).autoBuy) return p;
      const price = rules.PRICE * qty;
      const wallet = await sc.walletRepository.findByPlayerId(id);
      if (Number(wallet?.gold || 0) < price) return p;
      const inventory = (p.inventory || []).map(entry => ({ ...entry }));
      const stack = inventory.find(item => !item.locked && item.itemId === rules.SMALL);
      if (stack) stack.stackCount = (stack.stackCount || 1) + qty;
      else inventory.push({ uuid: randomUUID(), itemId:rules.SMALL, itemName:"回復藥水（小）", itemType:"consumable", stackCount:qty, source:"shop" });
      try {
        const result = await repo.executeCraftAtomic({playerId:id, expectedSeasonKey:p.seasonKey, expectedUpdatedAt:p.updatedAt,
          nextInventory:inventory, goldCost:price, transaction:{id:"potion-refill-"+battleId, seasonKey:p.seasonKey,
            recipeId:"npc-small-potion", recipeName:"出戰前補購小回復藥", quantity:qty, inputs:[], outputs:[{itemId:rules.SMALL,quantity:qty}]}});
        if (result.ok) {
          require("../../adapters/mongo/requestCache").clearCurrentCache();
          return await sc.progressRepository.findByPlayerId(id);
        }
      } catch (error) {
        if (error.code === "INSUFFICIENT_CRAFTING_GOLD") return p;
        throw error;
      }
    }
    throw Object.assign(new Error("背包正在更新，請重新出戰"), {status:409});
  });
}
async function equip(sc, id, battleId, initial, actor) {
  const prepared = await beforeEntry(sc, id, battleId, initial);
  actor.potionSettings = rules.settings(prepared);
  actor.potionPouch = require("./liveBattlePotions").validate(rules.plan(prepared), rules.supplies(prepared), { allowShortage: true });
}
module.exports = { beforeEntry, equip };
