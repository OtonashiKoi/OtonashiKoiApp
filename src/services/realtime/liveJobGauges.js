"use strict";
const berserk = require("../../shared/berserkGauge");
const jobs = require("../../shared/jobAdvancement");
const meters = {
  shadowGauge: require("../../shared/shadowGauge"),
  oniGauge: require("../../shared/oniGauge"),
  sniperGauge: require("../../shared/sniperGauge"),
  sageGauge: require("../../shared/sageGauge"),
  diceGauge: require("../../shared/diceGauge"),
};

// Private admission and reconnect responses replace all gauges from the previous fight.
function view(options, result) {
  const badge = options.equipped?.job_eq;
  const cfg = jobs.getGauge(badge);
  const fields = { berserkGauge: null };
  if (cfg) {
    const count = result?.warGaugeCount ?? options.warGaugeCount ?? 0;
    const remaining = result?.warGaugeRemaining ?? options.warGaugeRemaining ?? 0;
    fields.berserkGauge = { ...berserk.view({ berserkGauge: { count, remaining } }, cfg),
      unleashed: result?.warGaugeTriggered === true, sacrificed: options.sacrificeHpCostPct > 0 };
  }
  for (const [key, meter] of Object.entries(meters)) {
    fields[key] = meter.hasGauge(badge)
      ? meter.view(result?.[key] ?? options[key + "Grids"] ?? 0, result?.diceLuck ?? options.diceLuckStacks ?? 0)
      : null;
  }
  return fields;
}

// Send only the current resource with the owner's action, never the public scene.
function pulse(result) {
  if (result?.warGaugeCount != null) return {
    warGaugeActive: result.warGaugeActive, warGaugeCount: result.warGaugeCount,
    warGaugeRemaining: result.warGaugeRemaining,
  };
  for (const key of Object.keys(meters)) {
    if (result?.[key] != null) return { gaugeGrids: result[key], ...(key === "diceGauge" ? { diceLuck: result.diceLuck } : {}) };
  }
  return {};
}

// 舊版中斷紀錄只有預計結算格數，僅在沒有新版快照時使用。
function settleWar(planned, retreated, unusedCount, activated) {
  if (unusedCount && !activated) return { ...planned, count: unusedCount };
  return retreated ? { ...planned, count: Math.max(0, planned.count - 1) } : planned;
}
module.exports = { view, pulse, settleWar };
