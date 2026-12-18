'use strict';
const combat = require('./squadCombat');
const bosses = require('./bossCombat');
const aura = require('./midnightAura');
const tactical = require('./tacticalState');
const { formationOrder } = require('../../shared/companionFormation');
const { intercept } = require('./skillCombat');
const { calculateBattleTickMs } = require('../../shared/battleTiming');
const { crushHp } = require('../../shared/eventWorldBoss');
const { applyWorldBossTargetToPlayerStats } = require('../battle/bossMechanics');

async function prepare(sc, id, progress, stats, monsterStats, name, hp, options) {
  const formation = await sc.companionService?.battleFormation(id);
  if (!formation?.companions.length) return null;
  const equipment = options.equipped || progress.equipment;
  const team = combat.squad({ ...progress, row: formation.ownerRow, equipment }, formation.companions, id, 0);
  const order = formationOrder(team, equipment);
  const beforeOwner = new Set(order.slice(0, order.indexOf(team[0])));
  const [hero, ...companions] = team;
  hero.name = options.playerName || hero.name;
  hero.stats = { ...stats };
  hero.hp = hero.maxHp = stats.maxHp;
  const tick = calculateBattleTickMs(stats.agi);
  const monster = {
    name, level: options.monsterLevel, isBoss: true, zone: options.zone, calc: monsterStats,
    equipment: options.monsterEquipped, element: options.monsterElement, elementLevel: options.monsterElementLevel,
  };
  let at = 0;
  let enemyAction = 0;
  const frames = [];
  function capture(active) {
    if (options.recordCompanionFrames) {
      const actors = require('../realtime/ownedCompanionCombat').squadView(team, id, active, at, [], [], monster);
      frames.push({ at, actors });
    }
  }
  const encounter = {
    target(actor, base, enemy) {
      return { stats: applyWorldBossTargetToPlayerStats(base, options.part, options.zone).stats, monsterStats: enemy, monsterHp: hp };
    },
  };
  function logEvents(events, logs) {
    for (const event of events) logs.push('🐾 ' + event.text);
  }
  function step(now, enemy, monsterHp, logs, strikes) {
    const events = [];
    const result = combat.advanceSquad({
      actors: team, monster, monsterHp, monsterMaxHp: hp, at: now, enemy, skipOwner: true, events, encounter,
      actingOrder: enemy ? order : team,
      optionsForActor: actor => ({
        // Companions resolve before the owner. Those behind the living owner still receive special moves.
        bossFormationStrikes: enemy ? (beforeOwner.has(actor) ? strikes : { remaining: 0 }) : undefined,
        bossAttackAction: enemy ? enemyAction : undefined,
        christmasGiftRainPassed: options.christmasGiftRainPassed,
        hutaoBossStrike: options.hutaoBossStrike, hellfangUltimate: options.hellfangUltimate,
        zone: options.zone, isWorldBoss: true, monsterIsBoss: true, bossVulnMult: options.bossVulnMult,
        worldBossPhase: options.worldBossPhase, teamStunRounds: options.teamStunRounds, forcePlayerHit: options.forcePlayerHit,
      }),
    });
    logEvents(events, logs);
    return result.monsterHp;
  }
  return {
    ids: companions.map(actor => actor.id),
    creditHealing(sourceId, value) { require('./battleReport').creditHealing(team, sourceId, value); },
    report(total) {
      hero.damage = Math.max(0, total - companions.reduce((sum, actor) => sum + actor.damage, 0));
      return require('./battleReport').battleReport(team);
    },
    finish() { capture(false); return frames; },
    begin(playerHp, monsterHp, round, command, playerStats, logs) {
      hero.hp = playerHp;
      hero.statusEffects = command.playerActiveEffects || [];
      if (at) bosses.afterOwner(team, command, { damageTaken: 0 });
      capture(playerHp > 0);
      at = round * tick;
      const crushRound = options.eventHpCrushRound ?? options.tsunamiDeathRound;
      if ((round === 1 && (options.eventHpCrush || options.tsunamiDeath)) || round === crushRound) {
        for (const ally of companions) ally.hp = crushHp(ally.hp, ally.maxHp);
      }
      while (monsterHp > 0) {
        const next = Math.min(...companions.filter(actor => actor.hp > 0).map(actor => actor.attackAt));
        if (next > at) break;
        monsterHp = step(next, false, monsterHp, logs);
      }
      const events = [];
      tactical.pulse(team, at, events);
      logEvents(events, logs);
      command.companionActionAt = at;
      command.companionBellShield = hero.bellShield;
      command.midnightBond = aura.bond(team, hero);
      command.partyEffects = (options.partyEffects || []).concat(combat.effects(companions, hero, at));
      const adjusted = tactical.adjustedStats(hero, at);
      playerStats.atk = adjusted.atk;
      playerStats.int = adjusted.int;
      command.forcePlayerHit = options.forcePlayerHit;
      command.bossMainHit = null;
      bosses.ownerActions(team, hero, command, at, false);
      return { playerHp: hero.hp, monsterHp };
    },
    enemy(playerHp, monsterHp, logs, strikes) {
      enemyAction++;
      hero.hp = playerHp;
      return step(at, true, monsterHp, logs, strikes);
    },
    share(playerHp, damage, logs) {
      const result = { finalPlayerHp: playerHp - damage, damageTaken: damage, roundLogs: logs };
      intercept(team, playerHp, result, at);
      bosses.share(team, playerHp, result, at, hero);
      bosses.afterOwner(team, { bossWardActor: hero, companionActionAt: at, skipPlayerAttack: true }, result);
      return result.damageTaken;
    },
  };
}
module.exports = { prepare };
