"use strict";
const { randomUUID } = require("node:crypto");
const rules = require("../battle/bossMechanics");
const { MIDNIGHT: ZONE, attackAt } = require("../../shared/christmasBosses");
const { makePieces, GOAL, DURATION } = require("../worldBoss/christmasGiftRain");

const MARKS = [70, 30];
const error = (message, status = 409) => Object.assign(new Error(message), { status });

function ensure(state) {
  // Existing attempts can already be below a mark when this update arrives.
  return state.normalLive.midnight ||= {
    marks: MARKS.filter(mark => state.currentHp < threshold(state, mark)),
    interrupts: 0, action: 0, rain: null,
  };
}
function threshold(state, mark) {
  return Math.floor(rules.sumWorldBossPartHp(state.worldBossPartsMaxHp) * mark / 100);
}
function combatOptions(room, actor, state, now, stats, monsterStats, command) {
  const phase = room.sc.worldBossServiceFor(ZONE).resolvePhase(room.worldBossConfig,
    100 * state.currentHp / room.monster.calc.maxHp);
  command.worldBossPhase = phase;
  command.isWorldBoss = true;
  const event = ensure(state);
  command.liveHpLocked = MARKS.some(mark => !event.marks.includes(mark));
  command.midnightAction = event.action + 1;
  command.midnightInterrupt = event.interrupts > 0;
  return { stats, monsterStats: rules.applyWorldBossPhaseModifiers(monsterStats, phase), monsterHp: state.currentHp };
}
function applyDamage(state, actor, result, now) {
  const event = ensure(state);
  if (event.rain || state.currentHp <= 0) return { damage: 0, directDamage: 0 };
  const mark = MARKS.find(value => !event.marks.includes(value));
  const floor = mark ? threshold(state, mark) : 0;
  const damage = Math.min(Math.max(0, state.currentHp - floor), Math.max(0, Math.round(Number(result.totalDamage) || 0)));
  state.currentHp -= damage;
  state.worldBossPartsHp = { body: state.currentHp };
  if (mark && state.currentHp === floor && floor > 0) {
    event.marks.push(mark);
    event.rain = { id: randomUUID(), mark, startedAt: now, endsAt: now + DURATION, goal: GOAL,
      gifts: 0, errors: 0, pieces: makePieces(), removed: [], status: "playing" };
    result.roundLogs.push(`🎁 鐘樓亮起！總 HP ${mark}%：午夜禮物雨！`);
  }
  return { damage, directDamage: damage };
}
function recordMove(state, steps, now) {
  const event = ensure(state);
  const names = [1, 2, 3].map(phase => attackAt(ZONE, event.action % 3 + 1, phase, event.interrupts > 0).name);
  const name = names.find(move => steps.some(({result}) => result.roundLogs.some(line => line.includes(`施放【${move}】`))));
  if (name) {
    event.action++;
    event.move = { name, at: now };
    if (name === "鐘擺失拍") event.interrupts--;
  }
}
function settle(event, now) {
  const rain = event.rain;
  if (!rain || (rain.gifts < GOAL && now < rain.endsAt)) return false;
  rain.status = rain.gifts >= GOAL ? "won" : "expired";
  if (rain.status === "won") event.interrupts++;
  event.lastRain = { ...rain, finishedAt: now };
  event.rain = null;
  return true;
}
function view(state, now) {
  const event = state.normalLive?.midnight;
  const rain = event?.rain || (event?.lastRain?.finishedAt + 1300 > now ? event.lastRain : null);
  return rain ? { ...rain, serverNow: now } : null;
}
async function waitForRain(engine, room, state) {
  const event = state.normalLive?.midnight;
  if (!event?.rain) return false;
  if (settle(event, engine.now()) && !await room.sc.monsterService.saveStateIfActiveMonster(state,ZONE,room.seq,state.currentHp)) return true;
  engine.updateScene(room,state,[],[]);
  return true;
}
async function tap(engine, actorId, castId, pieceId) {
  actorId = String(actorId);
  return engine.serial(ZONE, async () => {
    const actor = engine.players.get(actorId), room = engine.zones.get(ZONE);
    if (!room || room.closed || !actor || actor.done || actor.hp <= 0 || !room.members.has(actorId)) throw error("請先加入午夜鈴姬戰鬥", 403);
    const state = await room.sc.monsterService.getState(ZONE), event = state.normalLive?.midnight;
    if (state.normalLive?.actors?.[actorId]?.id !== actor.id || !event || Number(state.activeMonsterSeq) !== room.seq) throw error("討伐已結束");
    const now = engine.now();
    if (event.lastRain?.id === castId) return { ...event.lastRain, serverNow: now };
    const rain = event.rain;
    if (!rain || rain.id !== castId) throw error("這場禮物雨已結束");
    const piece = rain.pieces.find(p => p.id === pieceId), age = now - rain.startedAt;
    const hit = now < rain.endsAt && piece && age >= piece.at && age < piece.at + piece.life && !rain.removed.includes(pieceId);
    if (hit) { rain.removed.push(pieceId); if (piece.kind === "gift") rain.gifts++; else rain.errors++; }
    const finished = settle(event, now);
    if (hit || finished) {
      if (!await room.sc.monsterService.saveStateIfActiveMonster(state, ZONE, room.seq, state.currentHp)) throw error("戰場更新中，請再試一次");
      engine.updateScene(room, state, [], []);
    }
    return { ...rain, serverNow: now };
  });
}
module.exports = { ZONE, ensure, combatOptions, applyDamage, recordMove, waitForRain, settle, tap, view };
