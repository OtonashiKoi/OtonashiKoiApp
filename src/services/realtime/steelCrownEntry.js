"use strict";
const { withPlayerProgressLock } = require("../progress/progressLocks");
const { CURRENCY_SOURCES } = require("../../shared/sources");
const potions = require("./liveBattlePotions");
const ZONE = "metal_throne", FEE = 100000, PREVIOUS_FEE = 10000;
async function currency(sc, id, name, op, refund = false) {
  const fee = Number(op.fee) || PREVIOUS_FEE;
  return sc.rewardService.grantCurrency({ discordId: id, displayName: name, currencyType: "gold",
    amount: refund ? fee : -fee, source: CURRENCY_SOURCES.MONSTER_ENTRY_FEE,
    sourceRef: `steel-crown-entry:${op.id}:${refund ? "refund" : "debit"}`, operator: "steel-crown:live-entry" });
}
async function prepare(sc, id, name, battleId) {
  return withPlayerProgressLock(id, async () => {
    let p = await sc.progressRepository.findByPlayerId(id);
    if (p?.steelCrownEntryPending) {
      const pending = p.steelCrownEntryPending, state = await sc.monsterService.getState(ZONE);
      if (state.normalLive?.actors?.[id]?.id !== pending.id) {
        try { await currency(sc, id, name, pending); await currency(sc, id, name, pending, true); }
        catch (error) { if (error.code !== "INSUFFICIENT_BALANCE") throw error; }
      }
      await sc.progressRepository.updateFields(id, { steelCrownEntryPending: null });
      p = await sc.progressRepository.findByPlayerId(id);
    }
    const pouch = potions.validate(p?.combatPotionPlan || {}, p?.inventory || [], { allowShortage: true });
    const op = { id: battleId, fee: FEE };
    await sc.progressRepository.updateFields(id, { steelCrownEntryPending: op });
    try { await currency(sc, id, name, op); }
    catch (error) {
      if (error.code === "INSUFFICIENT_BALANCE") await sc.progressRepository.updateFields(id, { steelCrownEntryPending: null });
      throw error;
    }
    return { op, pouch, slot: Number(p.activeCharacterSlot || 1), seasonKey: p.seasonKey };
  });
}
async function commit(sc, id) { await sc.progressRepository.updateFields(id, { steelCrownEntryPending: null }); }
async function abort(sc, id, name, entry) {
  if (!entry) return;
  await currency(sc, id, name, entry.op, true);
  await sc.progressRepository.updateFields(id, { steelCrownEntryPending: null });
}
module.exports = { ZONE, FEE, prepare, commit, abort };
