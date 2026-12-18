"use strict";
const SMALL = "f56aefd0-faa8-45b5-8451-fbbae5810c74";
const MEDIUM = "97fbd546-e207-4130-b130-2fadd799703a";
const LARGE = "3eb1d302-3d04-40a5-8335-1f9ed844dc27";
const REVIVE = "12bfb110-6489-4784-8537-f3f496759f8f";
const GREAT_REVIVE = "c4794326-ced1-4efe-983d-17c14ee2f2f8";
const HEALS = [SMALL, MEDIUM, LARGE];
const REVIVES = [REVIVE, GREAT_REVIVE];
const IDS = new Set([...HEALS, ...REVIVES]);
const PRICE = 40;
const STARTER = "season-starter-small";
const defaults = () => ({ autoBuy: false, autoHeal: true, threshold: 50, healItem: SMALL, autoRevive: false, reviveItem: REVIVE });

function settings(progress) {
  return { ...defaults(), ...progress?.combatPotionSettings };
}
function validateSettings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(k => !Object.hasOwn(defaults(), k)) ||
      ["autoBuy", "autoHeal", "autoRevive"].some(k => typeof value[k] !== "boolean") ||
      !Number.isInteger(value.threshold) || value.threshold < 1 || value.threshold > 99 ||
      !HEALS.includes(value.healItem) || !REVIVES.includes(value.reviveItem)) {
    throw Object.assign(new Error("藥水設定不正確"), { status: 400 });
  }
  return { ...value };
}
function starterCount(p) {
  if (!p?.seasonKey) return 0;
  return p.starterPotionSeason === p.seasonKey ? Math.max(0, Number(p.starterPotionsLeft) || 0) : 5;
}
function supplies(p) {
  const count = starterCount(p);
  const gift = count ? [{ uuid: STARTER, itemId: SMALL, stackCount: count }] : [];
  return [...gift, ...(p?.inventory || [])];
}
function plan(p) {
  return p?.combatPotionPlan ?? (p?.seasonKey ? { [SMALL]: 5 } : {});
}
// Unrelated saves may still carry a snapshot from before a player disabled auto-buy.
function keepNewerPreferences(fields, current) {
  if (fields.updatedAt === current.updatedAt) return;
  for (const key of ["combatPotionPlan", "combatPotionSettings"]) {
    if (current[key] !== undefined) delete fields[key];
  }
}
module.exports = { keepNewerPreferences, SMALL, MEDIUM, LARGE, REVIVE, GREAT_REVIVE, HEALS, REVIVES, IDS, PRICE, STARTER, settings, validateSettings, starterCount, supplies, plan };
