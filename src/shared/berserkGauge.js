"use strict";

// 每個有效命中回合充一格。保留舊版的半格存量，集滿後恢復整格循環。
function read(progress, cfg) {
  const value = Number(progress?.berserkGauge?.count) || 0;
  return Math.max(0, Math.min(cfg?.max ?? 5, Math.floor(value * 2) / 2));
}

function remaining(progress, cfg) {
  const value = Number(progress?.berserkGauge?.remaining) || 0;
  return Math.max(0, Math.min((cfg?.burstRounds ?? 7) - 1, Math.floor(value)));
}

function isFull(count, cfg) {
  return count >= (cfg?.max ?? 5);
}

function save(count, remaining, now = Date.now()) {
  return { count: remaining > 0 ? 0 : count, remaining, updatedAt: now };
}

function settle(result, initial, now = Date.now()) {
  return save(result?.warGaugeCount ?? initial.count, result?.warGaugeRemaining ?? initial.remaining ?? 0, now);
}

// 每個戰鬥實例獨立保存。伺服器先取本回合的爆擊加成，再由首個有效命中推進。
function createMeter(options, cfg) {
  if (!cfg || options.warGaugeCount == null) return null;
  const initial = { berserkGauge: {count: options.warGaugeCount, remaining: options.warGaugeRemaining} };
  let left = remaining(initial, cfg);
  let count = left ? 0 : read(initial, cfg);
  let triggered = false;
  let lastRound = null;
  const history = options.actionSession ? null : [{count, remaining: left}];
  function recordThrough(index) {
    if (history) while (history.length <= index) history.push({count, remaining: left});
  }
  return {
    critBonus: () => left > 0 || isFull(count, cfg) ? cfg.critRateBonus : 0,
    hit(round, logIndex, log) {
      if (lastRound === round) return;
      lastRound = round;
      recordThrough(logIndex);
      if (isFull(count, cfg)) {
        count = 0;
        left = cfg.burstRounds;
        log.push(`🔥 **戰意全開**！接下來 ${left} 個命中回合（含本次）爆擊率 **+${cfg.critRateBonus}%**！`);
      }
      if (left > 0) {
        triggered = true;
        left--;
      } else {
        count = Math.min(cfg.max, count + cfg.max / cfg.chargeRounds);
      }
    },
    snapshot(logLength) {
      recordThrough(logLength);
      return {
        warGaugeCount: count, warGaugeRemaining: left,
        warGaugeActive: left > 0, warGaugeTriggered: triggered,
        ...(history ? {warGaugeHistory: history} : {}),
      };
    },
  };
}

/** 血祭那一場的攻擊加成（設定來源 jobAdvancement 的 sacrifice） */
function sacrificeBuffs(sacrificeCfg) {
  const value = Math.max(0, Number(sacrificeCfg?.atkUpPct) || 0);
  if (!value) return [];
  return [{
    key: "atk_up",
    target: "self",
    trigger: "passive",
    chance: 100,
    params: { value },
    duration: { mode: "battle", value: 1 },
    appliedAt: 1,
    sourceType: "blood_sacrifice",
    notes: "血祭",
  }];
}

/** 給前端／面板的顯示狀態 */
function view(progress, cfg) {
  if (!cfg) return null;
  const max = Math.max(1, Number(cfg.max) || 5);
  const left = remaining(progress, cfg);
  const count = left ? 0 : read(progress, cfg);
  return {
    count,
    remaining: left,
    burstRounds: cfg.burstRounds,
    max,
    full: count >= max,
    critRateBonus: Math.max(0, Number(cfg.critRateBonus) || 0),
  };
}

module.exports = { read, remaining, isFull, save, settle, createMeter, sacrificeBuffs, view };
