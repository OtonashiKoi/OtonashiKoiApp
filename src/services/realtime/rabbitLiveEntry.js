"use strict";
const { withPlayerProgressLock } = require("../progress/progressLocks");
const { CURRENCY_SOURCES } = require("../../shared/sources");
const potions = require("./liveBattlePotions");
const ZONE = "event_boss_rabbit_preview", FEE = 5000;
async function currency(sc, id, name, op, refund = false) {
  return sc.rewardService.grantCurrency({ discordId: id, displayName: name, currencyType: "gold", amount: refund ? FEE : -FEE,
    source: CURRENCY_SOURCES.MONSTER_ENTRY_FEE, sourceRef: `rabbit-entry:${op.id}:${refund ? "refund" : "debit"}`, operator: "rabbit:live-entry" });
}
async function prepare(sc, id, name, battleId) {
  return withPlayerProgressLock(id, async () => {
    let p = await sc.progressRepository.findByPlayerId(id);
    if (p?.rabbitEntryPending) {
      const pending = p.rabbitEntryPending, state = await sc.monsterService.getState(ZONE);
      const admitted = state.normalLive?.actors?.[id]?.id === pending.id;
      if (!admitted) {
        try { await currency(sc, id, name, pending); await currency(sc, id, name, pending, true); }
        catch (error) { if (error.code !== "INSUFFICIENT_BALANCE") throw error; }
      }
      await sc.progressRepository.updateFields(id, { rabbitEntryPending: null });
      p = await sc.progressRepository.findByPlayerId(id);
    }
    const pouch = potions.validate(p?.combatPotionPlan || {}, p?.inventory || [], { allowShortage: true });
    const op = { id: battleId };
    await sc.progressRepository.updateFields(id, { rabbitEntryPending: op });
    try { await currency(sc, id, name, op); }
    catch (error) {
      if (error.code === "INSUFFICIENT_BALANCE") await sc.progressRepository.updateFields(id, { rabbitEntryPending: null });
      throw error;
    }
    return { op, pouch, slot: Number(p.activeCharacterSlot || 1), seasonKey: p.seasonKey };
  });
}
async function commit(sc, id) { await sc.progressRepository.updateFields(id, { rabbitEntryPending: null }); }
async function abort(sc, id, name, entry) {
  if (!entry) return;
  await currency(sc, id, name, entry.op, true);
  await sc.progressRepository.updateFields(id, { rabbitEntryPending: null });
}
module.exports = { ZONE, FEE, prepare, commit, abort };
