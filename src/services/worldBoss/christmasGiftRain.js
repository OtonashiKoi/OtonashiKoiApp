"use strict";
const { randomUUID, randomInt } = require("node:crypto");

const DURATION = 15000, GOAL = 15;
const sessions = new Map();
function view(s, now) {
  return { id: s.id, startedAt: s.startedAt, endsAt: s.endsAt, serverNow: now, goal: GOAL,
    gifts: s.gifts, errors: s.errors, removed: [...s.removed], pieces: s.pieces,
    status: s.gifts >= GOAL ? "won" : now >= s.endsAt ? "expired" : "playing" };
}
function makePieces() {
  const pieces = [];
  for (let wave = 0; wave < 15; wave++) {
    const lanes = [0, 1, 2, 3, 4];
    const rock = randomInt(3);
    for (let n = 0; n < 3; n++) {
      const offset = wave * 950 + n * 90;
      pieces.push({ id: randomUUID(), lane: lanes.splice(randomInt(lanes.length), 1)[0], kind: n === rock ? "rock" : "gift",
        at: offset, life: Math.min(2700, DURATION - offset) });
    }
  }
  return pieces;
}
function begin(player, now = Date.now()) {
  const known = sessions.get(player);
  if (known && now < known.endsAt + 60000) return view(known, now);
  const pieces = makePieces();
  const s = { id: randomUUID(), startedAt: now, endsAt: now + DURATION, pieces, removed: new Set(), gifts: 0, errors: 0 };
  sessions.set(player, s);
  const timer = setTimeout(() => { if (sessions.get(player) === s) sessions.delete(player); }, DURATION + 60000);
  timer.unref();
  return view(s, now);
}
function lookup(player, id, now) {
  const s = sessions.get(player);
  return s && s.id === id && now < s.endsAt + 60000 ? s : null;
}
function tap(player, id, pieceId, now = Date.now()) {
  const s = lookup(player, id, now);
  if (!s) return null;
  const p = s.pieces.find(p => p.id === pieceId);
  const age = now - s.startedAt;
  if (now < s.endsAt && s.gifts < GOAL && p && age >= p.at && age < p.at + p.life && !s.removed.has(p.id)) {
    s.removed.add(p.id);
    if (p.kind === "gift") s.gifts++; else s.errors++;
  }
  return view(s, now);
}
function result(player, id, now = Date.now()) {
  const s = lookup(player, id, now);
  if (!s || (s.gifts < GOAL && now < s.endsAt)) return null;
  return { passed: s.gifts >= GOAL, gifts: s.gifts, errors: s.errors };
}
function consume(player, id) {
  if (sessions.get(player)?.id === id) sessions.delete(player);
}
module.exports = { makePieces, begin, tap, result, consume, DURATION, GOAL };
