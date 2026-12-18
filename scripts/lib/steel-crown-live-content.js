"use strict";

// Review candidate only. This module does not connect to MongoDB or change the
// live feature gate; a release must separately back up, CAS-write and read back.
function candidate(monster, config) {
  if (monster?.id !== "metal-steel-crown" || config?._id !== "steel_crown")
    throw new Error("Steel crown source records required");
  return {
    monster: { ...monster, level: 65, maxHp: 6000000, str: 115, agi: 90,
      def: 50, flatDef: 145, defIgnorePct: 15, entryFee: 10000 },
    config: { ...config, value: { ...config.value, enabled: false,
      phaseConfig: [
        { phase: 1, hpBelowPercent: 70, atkMultiplier: 1, defMultiplier: 1, agiBonus: 0, lightningEnabled: false, note: "鋼槌重擊" },
        { phase: 2, hpBelowPercent: 30, atkMultiplier: 1, defMultiplier: 1, agiBonus: 0, lightningEnabled: false, note: "浮游兵裝" },
        { phase: 3, hpBelowPercent: 0, atkMultiplier: 1, defMultiplier: 1, agiBonus: 0, lightningEnabled: false, note: "爐心過載" },
      ] } },
  };
}
module.exports = { candidate };
