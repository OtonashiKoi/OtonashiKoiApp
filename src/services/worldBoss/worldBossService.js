"use strict";

function getTWParts(date = new Date()) {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const partMap = {};
  for (const p of dtf.formatToParts(date)) {
    if (p.type !== "literal") partMap[p.type] = p.value;
  }
  return {
    year: Number(partMap.year),
    month: Number(partMap.month),
    day: Number(partMap.day)
  };
}

function toIsoWeekLabelFromTWDate({ year, month, day }) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const isoYear = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((date - firstThursday) / 604800000);
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

function currentWeekLabelTW() {
  return toIsoWeekLabelFromTWDate(getTWParts(new Date()));
}

function toNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

const DEFAULT_CONFIG = {
  enabled: true,
  targetZone: "ancient_city_deep",
  weeklyUnlockKillTarget: 300,
  battleTimeLimitMinutes: 60,
  respawnCooldownMinutes: 60,
  eliteZoneKey: "elite",
  phaseConfig: [
    { phase: 1, hpBelowPercent: 70, atkMultiplier: 1.0, defMultiplier: 1.0, agiBonus: 0, lightningEnabled: false, note: "第一階段" },
    { phase: 2, hpBelowPercent: 40, atkMultiplier: 1.2, defMultiplier: 1.1, agiBonus: 0, lightningEnabled: true, lightningHitChance: 20, lightningDamagePct: 25, note: "第二階段" },
    { phase: 3, hpBelowPercent: 0, atkMultiplier: 1.4, defMultiplier: 1.2, agiBonus: 35, lightningEnabled: true, lightningHitChance: 20, lightningDamagePct: 25, note: "第三階段" }
  ]
};

function normalizePhaseList(list, { bossKey = "default" } = {}) {
  if (bossKey === "northwind_hutao" || bossKey === "mantou_rabbit") return [];
  const hasConfiguredPhases = Array.isArray(list) && list.length > 0;
  const source = hasConfiguredPhases ? list : DEFAULT_CONFIG.phaseConfig;
  const normalized = source
    .map((p, idx) => {
      const phase = Math.max(1, Math.floor(toNum(p?.phase, idx + 1)));
      // 舊資料沒有 lightningEnabled：只有大史王沿用原本的二／三階雷擊，
      // 其餘世界王一律不再因「有三階段」就誤繼承同一招。
      const legacyLightningDefault = bossKey === "default" && phase >= 2;
      return {
        phase,
        hpBelowPercent: Math.max(0, Math.min(100, toNum(p?.hpBelowPercent, idx === 0 ? 70 : idx === 1 ? 40 : 0))),
        atkMultiplier: Math.max(0.1, toNum(p?.atkMultiplier, 1)),
        defMultiplier: Math.max(0.1, toNum(p?.defMultiplier, 1)),
        agiBonus: Math.max(0, Math.floor(toNum(p?.agiBonus, idx === 2 ? 35 : 0))),
        lightningEnabled: !hasConfiguredPhases || p?.lightningEnabled == null
          ? legacyLightningDefault
          : p.lightningEnabled === true,
        lightningHitChance: Math.max(0, Math.min(100, toNum(p?.lightningHitChance, 20))),
        lightningDamagePct: Math.max(0, toNum(p?.lightningDamagePct, 25)),
        note: String(p?.note || "").trim()
      };
    })
    .sort((a, b) => b.hpBelowPercent - a.hpBelowPercent);
  return normalized.slice(0, 3);
}

function normalizeConfig(input = {}, { bossKey = "default" } = {}) {
  return {
    enabled: input.enabled !== false,
    targetZone: String(input.targetZone || DEFAULT_CONFIG.targetZone),
    weeklyUnlockKillTarget: Math.max(1, Math.floor(toNum(input.weeklyUnlockKillTarget, DEFAULT_CONFIG.weeklyUnlockKillTarget))),
    battleTimeLimitMinutes: Math.max(1, Math.floor(toNum(input.battleTimeLimitMinutes, DEFAULT_CONFIG.battleTimeLimitMinutes))),
    respawnCooldownMinutes: Math.max(0, Math.floor(toNum(input.respawnCooldownMinutes, DEFAULT_CONFIG.respawnCooldownMinutes))),
    eliteZoneKey: String(input.eliteZoneKey || DEFAULT_CONFIG.eliteZoneKey),
    phaseConfig: normalizePhaseList(input.phaseConfig, { bossKey })
  };
}

function defaultStateForWeek(weekKey) {
  return {
    weekKey,
    hardKills: 0,
    unlockedAt: null,
    lastKilledAt: null,
    battleStartedAt: null,
    lastFailedAt: null
  };
}

class WorldBossService {
  // options.bossKey：多隻世界王用（default = 大史王；dragon_king = 龍王(B)）
  // options.unlockRequiresBossKey：需先擊殺某隻世界王才解鎖（例如龍王B需先電大史王）
  // options.unlockServiceGetter：取得「前置 boss」service 的函式（避免循環依賴）
  constructor(worldBossRepository, options = {}) {
    this.repo = worldBossRepository;
    this.bossKey = options.bossKey || "default";
    this.progressRepository = options.progressRepository || null;
    this.unlockRequiresBossKey = require("./worldBossProgression").PREREQUISITES[this.bossKey] || null;
    this.unlockServiceGetter = typeof options.unlockServiceGetter === "function" ? options.unlockServiceGetter : null;
  }

  async getConfig() {
    const stored = await this.repo.getConfig(this.bossKey);
    return normalizeConfig(stored || {}, { bossKey: this.bossKey });
  }

  async saveConfig(payload = {}) {
    const current = await this.getConfig();
    const merged = normalizeConfig({ ...current, ...(payload || {}) }, { bossKey: this.bossKey });
    await this.repo.saveConfig(merged, this.bossKey);
    return merged;
  }

  async _getStateEnsured() {
    const weekKey = currentWeekLabelTW();
    const raw = (await this.repo.getState(this.bossKey)) || defaultStateForWeek(weekKey);
    if (raw.weekKey !== weekKey) {
      const reset = defaultStateForWeek(weekKey);
      await this.repo.saveState(reset, this.bossKey);
      return reset;
    }
    return {
      ...defaultStateForWeek(weekKey),
      ...raw
    };
  }

  async _isPrerequisiteCleared(playerId) {
    if (!playerId || !this.unlockRequiresBossKey) return true;
    if (!this.progressRepository) return false;
    const progress = await this.progressRepository.findByPlayerId(playerId);
    return Boolean(progress?.accountWorldBossClears?.[this.unlockRequiresBossKey]);
  }

  _buildStatus(config, state, now = Date.now(), unlocked = true) {
    const hardKills = Math.max(0, Number(state.hardKills || 0));
    const lastKilledAtMs = state.lastKilledAt ? Date.parse(state.lastKilledAt) : NaN;
    const cooldownMs = Math.max(0, Number(config.respawnCooldownMinutes || 0) * 60 * 1000);
    const cooldownRemainingMs = Number.isFinite(lastKilledAtMs)
      ? Math.max(0, (lastKilledAtMs + cooldownMs) - now)
      : 0;

    const battleStartedAtMs = state.battleStartedAt ? Date.parse(state.battleStartedAt) : NaN;
    const battleLimitMs = Math.max(1, Number(config.battleTimeLimitMinutes || 60)) * 60 * 1000;
    const battleRemainingMs = Number.isFinite(battleStartedAtMs)
      ? Math.max(0, (battleStartedAtMs + battleLimitMs) - now)
      : 0;
    const persistentCoop = this.bossKey === "steel_crown";
    const battleTimeoutReached = !persistentCoop && Number.isFinite(battleStartedAtMs) && battleRemainingMs <= 0;

    return {
      weekKey: state.weekKey,
      hardKills,
      unlockTarget: 0,
      remainingUnlockKills: 0,
      unlocked,
      lockedReason: unlocked ? null : `需先親自擊敗${require("./worldBossProgression").BOSS_NAMES[this.unlockRequiresBossKey]}，才能挑戰此世界王`,
      cooldownRemainingMs,
      cooldownRemainingMinutes: Math.ceil(cooldownRemainingMs / 60000),
      battleStartedAt: state.battleStartedAt || null,
      battleRemainingMs: persistentCoop ? 0 : battleRemainingMs,
      battleRemainingMinutes: persistentCoop ? 0 : Math.ceil(battleRemainingMs / 60000),
      battleTimeoutReached,
      canChallenge: config.enabled && cooldownRemainingMs <= 0 && unlocked
    };
  }

  async getConfigWithStatus(playerId) {
    const availability = require("../../shared/worldBossAvailability");
    if (availability.isBossClosed(this.bossKey)) {
      const [config, state] = await Promise.all([this.getConfig(), this._getStateEnsured()]);
      return { config: { ...config, enabled: false }, state, status: { ...this._buildStatus(config, state), unlocked: false, canChallenge: false, lockedReason: availability.CLOSED_REASON } };
    }
    const [config, state, unlocked] = await Promise.all([
      this.getConfig(),
      this._getStateEnsured(),
      this._isPrerequisiteCleared(playerId)
    ]);
    return {
      config,
      state,
      status: this._buildStatus(config, state, Date.now(), unlocked)
    };
  }

  async recordHardZoneKill(count = 1) {
    const [config, state] = await Promise.all([this.getConfig(), this._getStateEnsured()]);
    const next = { ...state, hardKills: Math.max(0, Number(state.hardKills || 0) + Math.max(1, Math.floor(toNum(count, 1)))) };
    await this.repo.saveState(next, this.bossKey);
    return {
      state: next,
      status: this._buildStatus(config, next, Date.now())
    };
  }

  async startBossBattleIfNeeded() {
    const [config, state] = await Promise.all([this.getConfig(), this._getStateEnsured()]);
    // justStarted:本次呼叫是否真的把 battleStartedAt 從未設定 → 設定(供呼叫端只發一次開戰公告)
    const justStarted = !state.battleStartedAt;
    if (justStarted) {
      state.battleStartedAt = new Date().toISOString();
      await this.repo.saveState(state, this.bossKey);
    }
    return {
      state,
      justStarted,
      status: this._buildStatus(config, state, Date.now())
    };
  }

  async finishEventChoiceCooldown(config, at) {
    const zone = Object.keys(WORLD_BOSS_ZONES).find(key => WORLD_BOSS_ZONES[key] === this.bossKey);
    if (require("./eventBossChoice").events.has(zone)) {
      const time = Date.parse(at);
      await this.repo.endEventChoiceRound(this.bossKey, time, time + config.respawnCooldownMinutes * 60000);
    }
  }

  async markBossKilled() {
    const [config, state] = await Promise.all([this.getConfig(), this._getStateEnsured()]);
    const nowIso = new Date().toISOString();
    state.previousKilledAt = state.lastKilledAt || null;
    state.lastKilledAt = nowIso;
    state.battleStartedAt = null;
    await this.repo.saveState(state, this.bossKey);
    await this.finishEventChoiceCooldown(config, nowIso);
    return {
      state,
      status: this._buildStatus(config, state, Date.now())
    };
  }

  async markBossWiped() {
    const [config, state] = await Promise.all([this.getConfig(), this._getStateEnsured()]);
    state.battleStartedAt = null;
    await this.repo.saveState(state, this.bossKey);
    return { state, status: this._buildStatus(config, state, Date.now()) };
  }

  async markBossFailedTimeout() {
    const [config, state] = await Promise.all([this.getConfig(), this._getStateEnsured()]);
    const nowIso = new Date().toISOString();
    state.battleStartedAt = null;
    state.lastFailedAt = nowIso;
    state.previousKilledAt = state.lastKilledAt || null;
    state.lastKilledAt = nowIso; // 觸發冷卻計時，讓 boss 隔一段時間才再出現
    await this.repo.saveState(state, this.bossKey);
    await this.finishEventChoiceCooldown(config, nowIso);
    return {
      state,
      status: this._buildStatus(config, state, Date.now())
    };
  }

  resolvePhase(configOrPhaseList, hpPercent) {
    const phaseList = Array.isArray(configOrPhaseList)
      ? normalizePhaseList(configOrPhaseList, { bossKey: this.bossKey })
      : normalizePhaseList(configOrPhaseList?.phaseConfig || [], { bossKey: this.bossKey });
    const pct = Math.max(0, Math.min(100, Number(hpPercent || 0)));
    // 區間對映（2026-07-23 修正）：hpBelowPercent＝該階段的「下緣」。
    // phaseList 已依 hpBelowPercent 由大到小排序 → 第一個「下緣 ≤ 當前血量%」的就是所屬階段。
    //   例：70/40/0 → [70,100]=第一階段、[40,70)=第二階段（逆鱗）、[0,40)=第三階段（龍王之怒）。
    // 舊版 bug：`pct <= hpBelowPercent` 全都不匹配時掉進預設「最後一個階段」——
    // **滿血王（100%~71%）一直在吃最終狂怒 ×1.6，打到 69% 反而變回 ×1.0，40% 以下只有 ×1.3**，
    // 三個階段全部接錯，上線以來的世界王都是這樣跑的。
    let chosen = phaseList[0] || { phase: 1, hpBelowPercent: 0, atkMultiplier: 1, defMultiplier: 1 };
    for (const phase of phaseList) {
      if (pct >= phase.hpBelowPercent) { chosen = phase; break; }
    }
    return chosen;
  }
}

// 世界王 zone 註冊表：zoneKey → bossKey（新增世界王只要在這裡加一條）
const WORLD_BOSS_ZONES = {
  ...Object.fromEntries(require("../../shared/christmasBosses").zones.map(zone => [zone.key, zone.bossKey])),
  event_boss_rabbit_preview: "mantou_rabbit",
  metal_throne: "steel_crown",
  elite: "default",            // 大史王
  dragon_king_lair: "dragon_king", // 龍王(B)
  hellfire_depths: "hellfang_king", // 地獄狼牙王（終局）
  event_boss: "island_turtle", // 島島龜王（期間限定活動；潮汐/海嘯機制在 shared/turtleTide.js）
  event_boss_hutao_preview: "northwind_hutao", // 北風雀神・胡桃（音無恋私測；獨立狀態，不覆寫龜王）
};
function isWorldBossZone(zoneKey) {
  return Object.prototype.hasOwnProperty.call(WORLD_BOSS_ZONES, zoneKey);
}
function bossKeyForZone(zoneKey) {
  return WORLD_BOSS_ZONES[zoneKey] || null;
}

module.exports = {
  WorldBossService,
  normalizeConfig,
  currentWeekLabelTW,
  WORLD_BOSS_ZONES,
  isWorldBossZone,
  bossKeyForZone
};
