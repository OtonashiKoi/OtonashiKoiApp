"use strict";
const christmas = require("./christmasBosses");
const steel = require("./steelCrownBoss");

// Shares the segmented-hit model between boss moves; each combat session owns its counter.
function bossAttackPattern(options, steelCrownEvents, name) {
  const isSteel = options.zone === "metal_throne" && options.monsterIsBoss === true;
  const isChristmas = options.monsterIsBoss === true && [christmas.RIBBON, christmas.MIDNIGHT].includes(options.zone);
  // A turn-based companion runs a one-action combat session for its recipient.
  const actionNumber = options.bossAttackAction ?? (isSteel && options.liveNormalCombat ? options.steelCrownAction : 0);
  let action = Math.max(0, (Number(actionNumber) || 0) - 1);
  return (log, hp, maxHp, stats, levelMult, reference, maxSegments) => {
    if (isSteel) {
      const phase = steel.phaseAt(hp, maxHp), hits = steel.attacks(phase, ++action);
      const segments = steel.splitAttacks(hits, stats.atk, stats.finalDamageMultiplier || 1, levelMult, reference, maxSegments);
      steelCrownEvents.push({phase, action, hits, segments: segments.length});
      return segments;
    }
    if (isChristmas) {
      const live = options.midnightAction > 0;
      const turn = live ? (options.midnightAction - 1) % 3 + 1 : ++action;
      const move = christmas.attackAt(options.zone, turn, Number(options.worldBossPhase?.phase) || 0,
        live ? options.midnightInterrupt : options.christmasGiftRainPassed);
      log.push(`${name} 施放【${move.name}】！${move.cue}`);
      return steel.splitAttacks(move.factors.map(factor => ({factor, name: move.name})),
        stats.atk, stats.finalDamageMultiplier || 1, levelMult, reference, maxSegments);
    }
    if (options.hutaoBossStrike) return [{ factor: require("../services/realtime/hutaoBossRiichi").STRIKE_MULTIPLIER, name: "立直重擊" }];
    return null;
  };
}
// Only unnamed segments use up a squad's ordinary hits. Named segments still
// run for every original target, including a rear target on a mixed attack.
function remainingSegments(segments, formation) {
  if (!segments || !formation) return segments;
  const ordinary = segments.filter(hit => !hit.name).length;
  formation.remaining ??= ordinary;
  const spent = Math.max(0, ordinary - formation.remaining);
  let seen = 0;
  return segments.filter(hit => hit.name || ++seen > spent);
}

function segmentSummary(hits, name, phrase, crit, great, spiritSeen, spiritHp, spiritMaxHp, playerHp) {
  const total = hits.reduce((s, x) => s + (x.dmg || 0), 0);
  const parts = hits.map((x) =>
    x.kind === "block" ? `🛡️${x.dmg}` :
    x.kind === "spirit" ? `☀️${x.dmg}` :
    x.kind === "dodge" ? "閃避" :
    x.kind === "fail" ? "揮空" :
    (x.shield > 0 ? `${x.dmg}(盾${x.shield})` : String(x.dmg)));
  const note = `${great ? "⚡" : ""}${crit ? "✨**會心**！" : ""}`;
  const tail = spiritSeen ? `｜精靈剩 ${Math.max(0, spiritHp)}` : `｜你剩 ${Math.max(0, playerHp)} HP`;
  return `💥 ${note}${name} ${phrase || "連番攻勢襲來"}——${hits.length} 段連襲共 **${total}**（${parts.join("＋")}${tail}）`;
}

module.exports = { bossAttackPattern, remainingSegments, segmentSummary };
