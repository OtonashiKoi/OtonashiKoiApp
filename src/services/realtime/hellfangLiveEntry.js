"use strict";
const { withPlayerProgressLock } = require("../progress/progressLocks");
const { CURRENCY_SOURCES } = require("../../shared/sources");
const potions = require("./liveBattlePotions");
const ZONE = "hellfire_depths";

async function currency(sc, id, name, op, refund = false) {
  const fee = Math.max(0, Number(op.fee) || 0);
  if (!fee) return;
  const boss = op.zone === require("../../shared/christmasBosses").MIDNIGHT ? "midnight" : "hellfang";
  return sc.rewardService.grantCurrency({
    discordId: id, displayName: name, currencyType: "gold", amount: refund ? fee : -fee,
    source: CURRENCY_SOURCES.MONSTER_ENTRY_FEE,
    sourceRef: `${boss}-entry:${op.id}:${refund ? "refund" : "debit"}`,
    operator: `${boss}:live-entry`
  });
}

async function prepare(sc, id, name, battleId, fee, zone = ZONE) {
  return withPlayerProgressLock(id, async () => {
    let progress = await sc.progressRepository.findByPlayerId(id);
    if (progress?.hellfangEntryPending) {
      const previous = progress.hellfangEntryPending;
      const state = await sc.monsterService.getState(previous.zone || ZONE);
      if (state.normalLive?.actors?.[id]?.id !== previous.id) {
        try { await currency(sc, id, name, previous); await currency(sc, id, name, previous, true); }
        catch (error) { if (error.code !== "INSUFFICIENT_BALANCE") throw error; }
      }
      await sc.progressRepository.updateFields(id, { hellfangEntryPending: null });
      progress = await sc.progressRepository.findByPlayerId(id);
    }
    const pouch = potions.validate(progress?.combatPotionPlan || {}, progress?.inventory || [], { allowShortage: true });
    const op = { id: battleId, zone, fee: Math.max(0, Number(fee) || 0) };
    await sc.progressRepository.updateFields(id, { hellfangEntryPending: op });
    try { await currency(sc, id, name, op); }
    catch (error) {
      if (error.code === "INSUFFICIENT_BALANCE") await sc.progressRepository.updateFields(id, { hellfangEntryPending: null });
      throw error;
    }
    return { op, pouch, slot: Number(progress.activeCharacterSlot || 1), seasonKey: progress.seasonKey };
  });
}

async function commit(sc, id) { await sc.progressRepository.updateFields(id, { hellfangEntryPending: null }); }
async function abort(sc, id, name, entry) {
  if (!entry) return;
  await currency(sc, id, name, entry.op, true);
  await sc.progressRepository.updateFields(id, { hellfangEntryPending: null });
}
module.exports = { ZONE, prepare, commit, abort };
