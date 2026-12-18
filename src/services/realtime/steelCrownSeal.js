"use strict";

const ZONE = "metal_throne";
const DURATION_MS = 30000;
const REQUIRED_CLICKS = 15;
const HELPER_COOLDOWN_MS = 180;

function phase(hp, maxHp) {
  const pct = Math.max(0, Number(hp) || 0) / Math.max(1, Number(maxHp) || 1);
  return pct >= .7 ? 1 : pct >= .3 ? 2 : 3;
}

function rankedDamage(damageMap = {}) {
  return Object.entries(damageMap)
    .filter(([id, row]) => id && Number(row?.damage) > 0)
    .sort((a, b) => Number(b[1].damage) - Number(a[1].damage) || a[0].localeCompare(b[0]))
    .map(([id]) => id);
}

function targetsOf(cast) {
  return Array.isArray(cast?.targetIds) && cast.targetIds.length
    ? cast.targetIds : cast?.targetId ? [cast.targetId] : [];
}

function livingTargets(cast, state) {
  return targetsOf(cast).filter(id => {
    const actor = state.normalLive?.actors?.[id];
    return actor?.active && Number(actor.hp) > 0;
  });
}

// The ranking is frozen at the HP boundary, so later damage never changes the
// target of a phase's cast. If the leader is down, use the next living player.
function crossThreshold(state, maxHp, at) {
  const live = state.normalLive;
  if (!live) return null;
  const seal = live.steelCrownSeal ||= { phase: 1, snapshots: {}, casts: {} };
  const current = phase(state.currentHp, maxHp);
  for (let next = Math.max(2, Number(seal.phase) + 1); next <= current; next++) {
    seal.snapshots[next] = rankedDamage(state.damageMap);
    seal.casts[next] = { status: "pending", readyAt: at + 3000 };
  }
  seal.phase = Math.max(Number(seal.phase) || 1, current);
  return seal;
}

function currentCast(state, now) {
  const seal = state?.normalLive?.steelCrownSeal;
  if (!seal) return null;
  return [2, 3].map(p => seal.casts?.[p]).find(c => c?.status === "active" && c.endsAt > now) || null;
}

function nextDeadline(state) {
  const casts = Object.values(state?.normalLive?.steelCrownSeal?.casts || {});
  return Math.min(...casts.filter(c => c?.status === "active").map(c => Number(c.endsAt) || Infinity));
}

function prepareCast(state, at, enemy, maxHp, controlled = false) {
  const seal = crossThreshold(state, maxHp, at);
  if (!enemy || controlled || !seal || currentCast(state, at)) return null;
  for (const p of [2, 3]) {
    const c = seal.casts[p];
    if (c?.status !== "pending" || at < c.readyAt) continue;
    const ranking = seal.snapshots[p] || [];
    const targetIds = ranking.filter(id => {
      const a = state.normalLive.actors?.[id];
      return a?.active && Number(a.hp) > 0;
    }).slice(0, Math.max(1, Math.ceil(ranking.length / 3)));
    if (!targetIds.length) return null;
    const cast = { id: `${state.normalLive.encounterKey}:steel-seal:${p}`, phase: p,
      status: "active", targetId: targetIds[0], targetIds, startedAt: at, endsAt: at + DURATION_MS,
      clicks: 0, receipts: {}, helperAt: {} };
    seal.casts[p] = cast;
    return cast;
  }
  return null;
}

function finishExpired(state, now) {
  const seal = state?.normalLive?.steelCrownSeal;
  const result = { changed: false, deaths: [] };
  if (!seal) return result;
  for (const c of Object.values(seal.casts || {})) {
    if (c?.status === "active" && (now >= c.endsAt || !livingTargets(c, state).length)) {
      const alive = livingTargets(c, state);
      if (now >= c.endsAt && alive.length) {
        for (const id of alive) {
          const target = state.normalLive.actors[id];
          target.hp = 0;
          target.active = false;
          target.recoverAt = now + 30000;
          state.normalLiveDeath = { ...state.normalLiveDeath,
            [id]: { kind: "steel_seal_failed", recoverAt: now + 30000,
              name: state.damageMap?.[id]?.name || id, maxHp: target.maxHp } };
          result.deaths.push(id);
        }
        c.status = "failed";
        c.deathIds = alive;
      } else c.status = "target_down";
      c.resolvedAt = now; result.changed = true;
    }
  }
  return result;
}

function click(state, helperId, castId, operationId, now) {
  const previous = Object.values(state?.normalLive?.steelCrownSeal?.casts || {})
    .find(c => c?.id === castId && c.receipts?.[operationId] === helperId);
  if (previous) return { duplicate: true, cast: previous };
  const cast = currentCast(state, now);
  if (!cast || cast.id !== castId) throw Object.assign(new Error("封印已結束，請更新戰況"), { status: 409 });
  if (cast.receipts?.[operationId] && cast.receipts[operationId] !== helperId)
    throw Object.assign(new Error("解印操作識別碼已被使用"), { status: 409 });
  if (targetsOf(cast).includes(helperId)) throw Object.assign(new Error("被封印者需要隊友協助"), { status: 403 });
  const helper = state.normalLive?.actors?.[helperId];
  if (!helper?.active || Number(helper.hp) <= 0) throw Object.assign(new Error("只有本場存活的隊友能解印"), { status: 403 });
  if (cast.receipts?.[operationId]) return { duplicate: true, cast };
  if (now - Number(cast.helperAt?.[helperId] || 0) < HELPER_COOLDOWN_MS)
    throw Object.assign(new Error("點擊太快，請稍後再試"), { status: 429 });
  cast.receipts[operationId] = helperId;
  cast.helperAt[helperId] = now;
  cast.clicks = Math.min(REQUIRED_CLICKS, Number(cast.clicks || 0) + 1);
  if (cast.clicks >= REQUIRED_CLICKS) { cast.status = "released"; cast.resolvedAt = now; }
  return { duplicate: false, cast };
}

function view(state, now) {
  const seal = state?.normalLive?.steelCrownSeal;
  if (!seal) return null;
  const p = Number(seal.phase) || 1;
  const cast = seal.casts?.[p];
  const shown = currentCast(state, now) || cast;
  return { phase: p, targetBasis: shown?.phase === 3 ? "第一、二階段累積傷害排名前 1/3" : "第一階段傷害排名前 1/3",
    cast: shown ? { id: shown.id || null, phase: shown.phase || p, status: shown.status,
      targetId: (shown.status === "active" ? livingTargets(shown, state)[0] : shown.targetId) || null,
      targetIds: shown.status === "active" ? livingTargets(shown, state) : targetsOf(shown),
      deathIds: shown.deathIds || [],
      readyAt: shown.readyAt || 0, startedAt: shown.startedAt || 0, endsAt: shown.endsAt || 0, resolvedAt: shown.resolvedAt || 0,
      remainingMs: shown.status === "active" ? Math.max(0, shown.endsAt - now) : 0,
      clicks: Number(shown.clicks) || 0, requiredClicks: REQUIRED_CLICKS } : null };
}

module.exports = { ZONE, DURATION_MS, REQUIRED_CLICKS, HELPER_COOLDOWN_MS,
  phase, rankedDamage, targetsOf, livingTargets, crossThreshold, currentCast, nextDeadline, prepareCast, finishExpired, click, view };
