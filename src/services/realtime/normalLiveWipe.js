"use strict";
const { normalMaxHp } = require("../monster/normalCoopScaling");

function wipeState(room, state, at) {
  const maxHp = normalMaxHp(state, room.monster);
  const hellfang = room.zone === "hellfire_depths";
  const parts = hellfang
    ? require("../battle/bossMechanics").createWorldBossPartHpTemplate(maxHp, room.zone)
    : { body: maxHp };
  const actors = Object.fromEntries(Object.entries(state.normalLive?.actors || {}).map(([id, actor]) =>
    [id, { ...actor, active: false, recoverAt: actor.hp <= 0 ? 0 : actor.recoverAt }]));
  return { ...state, currentHp: maxHp, worldBossPartsHp: parts,
    ...(hellfang || room.zone === require("../../shared/christmasBosses").MIDNIGHT ? { worldBossPartsMaxHp: parts } : {}),
    ...(hellfang ? { ...require("../battle/bossMechanics").freshHellfangFields() } : {}),
    damageMap: {}, participants: [],
    normalLive: { ...state.normalLive, actors, rabbit: null, midnight: null, wipedAt: at, steelCrownSeal: null, steelCrownActions: 0, hellfangStages: null },
    normalLiveDeath: {}, normalLiveSpawnAt: at,
    normalLiveAttempt: (Number(state.normalLiveAttempt) || 0) + 1, lastHitAt: null,
    liveControlGauges: null, hutaoCrushReceipts: {}, pendingLivePotion: null };
}

module.exports = { wipeState };
