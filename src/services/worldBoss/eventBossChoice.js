"use strict";
const { randomUUID } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const christmas = require("../../shared/christmasBosses");
const events = new Map(christmas.zones.map(zone => [zone.key, { name: zone.label, ...christmas.activity }]));
events.set("event_boss_hutao_preview", { name: "北風雀神・胡桃", ...require("../../shared/hutaoActivity").view() });
events.set("event_boss_rabbit_preview", { name: "爆走饅頭兔", ...require("../../shared/rabbitActivity").view() });

async function active(sc, row, now) {
  if (!row || !events.has(row.zone) || now >= Date.parse(events.get(row.zone).endsAt)) return false;
  if (row.releaseAt != null) return now < row.releaseAt;
  if (row.pendingUntil && now >= row.pendingUntil) {
    // A runtime may have stopped after saving live admission but before confirming this record.
    if (!row.battleId || (await sc.monsterService.getState(row.zone))?.normalLive?.actors?.[row._id]?.id !== row.battleId) return false;
  }
  const { state, status, config } = await sc.worldBossServiceFor(row.zone).getConfigWithStatus();
  if (!config.enabled) return false;
  if (!state.lastKilledAt) return true;
  if (state.lastKilledAt === row.cycle) return true;
  return Boolean(state.lastKilledAt && state.previousKilledAt === row.cycle && status.cooldownRemainingMs > 0);
}

function reason(choice) {
  return `已選擇「${events.get(choice.zone).name}」，該王重生冷卻結束後才能改選。`;
}
async function current(sc, id) {
  const row = await sc.worldBossRepository.getEventChoice(id);
  return await active(sc, row, Date.now()) ? row : null;
}
async function reserve(sc, playerId, zone, battleId = null) {
  if (!events.has(zone)) return null;
  const repo = sc.worldBossRepository;
  for (let i = 0; i < 5; i++) {
    const now = Date.now();
    const old = await repo.getEventChoice(playerId);
    if (await active(sc, old, now)) {
      if (old.zone !== zone) throw new AppError("EVENT_BOSS_CHOICE", reason(old), 409);
      if (old.pendingUntil > now) throw new AppError("EVENT_BOSS_ENTERING", "活動王入場處理中，請稍候。", 409);
      return null;
    }
    const { state, status } = await sc.worldBossServiceFor(zone).getConfigWithStatus(playerId);
    if (!status.canChallenge) throw new AppError("EVENT_BOSS_CLOSED", status.lockedReason || "活動王仍在重生冷卻中。", 409);
    const token = randomUUID();
    const row = { _id: playerId, zone, token, battleId, enteredAt: now, bossKey: require("./worldBossService").bossKeyForZone(zone), cycle: state.lastKilledAt || null, pendingUntil: now + 120000 };
    if (await repo.replaceEventChoice(old, row)) return {
      confirm: () => repo.finishEventChoice(playerId, token, true),
      cancel: () => repo.finishEventChoice(playerId, token, false)
    };
  }
  throw new AppError("EVENT_BOSS_ENTERING", "活動王選擇正在更新，請再試一次。", 409);
}
module.exports = { reserve, current, reason, events };
