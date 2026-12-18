"use strict";
const { randomUUID } = require("crypto");
const seal = require("./steelCrownSeal");
const entry = require("./steelCrownEntry");
const { normalMaxHp } = require("../monster/normalCoopScaling");

async function click(engine, actorId, castId, operationId) {
  actorId = String(actorId);
  if (!/^[a-zA-Z0-9:_-]{8,120}$/.test(String(castId || "")) ||
      !/^[a-zA-Z0-9_-]{8,80}$/.test(String(operationId || "")))
    throw Object.assign(new Error("解印操作識別碼不正確"), { status: 400 });
  return engine.serial(seal.ZONE, async () => {
    const room = engine.zones.get(seal.ZONE);
    if (!room || room.closed || !room.members.has(actorId))
      throw Object.assign(new Error("請先加入赫鋼戰鬥"), { status: 403 });
    for (let attempt = 0; attempt < 6; attempt++) {
      const state = await room.sc.monsterService.getState(seal.ZONE);
      if (Number(state.activeMonsterSeq) !== room.seq || Number(state.currentHp) <= 0)
        throw Object.assign(new Error("本輪赫鋼戰鬥已結束"), { status: 409 });
      const candidate = structuredClone(state);
      const result = seal.click(candidate, actorId, castId, operationId, engine.now());
      if (result.duplicate) return seal.view(state, engine.now());
      if (!await room.sc.monsterService.saveStateIfActiveMonster(candidate, seal.ZONE, room.seq, state.currentHp)) continue;
      room.steelSealDeadlineAt = seal.nextDeadline(candidate);
      engine.updateScene(room, candidate, [], []);
      return seal.view(candidate, engine.now());
    }
    throw Object.assign(new Error("解印進度更新中，請重試"), { status: 409 });
  });
}

async function prepareEntry(sc, actorId, actorName, id, candidate) {
  const pending = await entry.prepare(sc, actorId, actorName, id);
  candidate.normalLive.actors[actorId].potionPouch = pending.pouch;
  candidate.normalLive.actors[actorId].entry = pending;
  return pending;
}

function beforePulse(candidate, at, enemy, room, clock) {
  const resolved = seal.finishExpired(candidate, at);
  clock.steelCrownCast = seal.prepareCast(candidate, at, enemy && !require("./liveControlGauges").active(candidate, at).active, normalMaxHp(candidate, room.monster));
  clock.steelCrownAction = (Number(candidate.normalLive.steelCrownActions) || 0) + 1;
  return { changed: resolved.changed, deaths: [...resolved.deaths] };
}

function afterPulse(candidate, at, enemy, steps, clock, deaths) {
  const resolved = seal.finishExpired(candidate, at);
  deaths.push(...resolved.deaths);
  if (enemy && steps.some(({ result }) => result.steelCrownEvents?.length > 0))
    candidate.normalLive.steelCrownActions = clock.steelCrownAction;
  return resolved.changed;
}

function deathContacts(health, deaths, state, at) {
  for (const id of deaths) health.push({actorId:id,id:randomUUID(),at,hp:0,kind:"hit",
    damage:Math.max(0,Number(state.normalLive?.actors?.[id]?.hp)||0)});
}

function lockContact(contacts, clock, at, name) {
  if (clock.steelCrownCast) contacts.push({ id:clock.steelCrownCast.id, at,
    actorId:"steel-crown-boss", actorName:name, kind:"hit", damage:0,
    fx:"steel-crown-lock", crit:false });
}

function notifyDeaths(engine, room, candidate, deaths, at, zone) {
  for (const id of deaths) {
    const a = room.members.get(id); if (!a || a.done) continue;
    a.lastAt = at; a.hp = 0; a.recoverAt = at + 30000;
    const line = "鋼冕狙鎖解印失敗：被鎖定者立即倒地，可由存活隊友使用復活藥救援。";
    a.logs.push(line);
    const packet = {id:a.id,zone,actionSeq:++a.actionSeq,kind:"seal_failure",attackCount:a.attacks,
      logs:[line],diceEvents:[],hp:0,monsterHp:candidate.currentHp,at};
    a.logPackets = [...a.logPackets.slice(-299),packet];
    engine.emit(id,{type:"normal_live_action",data:packet});
  }
}

module.exports = { click, prepareEntry, beforePulse, afterPulse, deathContacts, lockContact, notifyDeaths };
