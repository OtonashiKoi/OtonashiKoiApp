'use strict';

const hellfang = require('./hellfangLiveCombat');
const midnight = require('./midnightLiveCombat');
const quiz = require('./hutaoLiveQuiz');
const rabbit = require('../../shared/rabbitLiveEvent');
const seal = require('./steelCrownSeal');
const controls = require('./liveControlGauges');

function encounter(room, owner, state, at, clock) {
  const usesLiveBossRules = hellfang.usesLiveBossRules(room.zone);
  const parts = room.zone === midnight.ZONE ? midnight : hellfang;
  const quizGate = quiz.threshold(room,state);
  const rabbitGate = room.zone === rabbit.ZONE && rabbit.nextThreshold(state,room.monster.calc.maxHp);
  const floor = quizGate.hp || rabbitGate?.hp || 0;
  const locked = room.zone === seal.ZONE && seal.targetsOf(seal.currentCast(state,at)).includes(owner.actorId);
  function stopped() {
    return locked || state.currentHp <= floor || state.normalLive.midnight?.rain ||
      (state.normalLive.hellfangStages?.cast?.status === 'charging' && !clock.enemy) ||
      state.normalLive.rabbit?.cast;
  }
  function source(actor) { return { actorId:owner.actorId, stats:actor.stats }; }
  function target(actor, stats, monsterStats, command) {
    command.isWorldBoss = command.monsterIsBoss = true;
    command.zone = room.zone;
    command.liveControlActive = controls.supports(room.zone) && controls.active(state,at).active;
    command.hutaoBossStrike = clock.enemy && clock.hutaoBossRiichi?.outcome === 'strike';
    if (room.zone === seal.ZONE && clock.enemy) command.steelCrownAction = clock.steelCrownAction;
    command.rabbitSelfHealBlocked = room.zone === rabbit.ZONE && rabbit.selfHealBlockedUntil(state,owner.actorId) > at;
    return require('./normalLiveAction').bossTarget(room,source(actor),state,at,stats,monsterStats,command,clock.enemy);
  }
  function settle(actor,result) {
    if (usesLiveBossRules) return parts.applyDamage(state,source(actor),result,at).damage;
    const damage = Math.min(Math.max(0,state.currentHp-floor),Math.max(0,result.totalDamage));
    state.currentHp -= damage;
    if (quizGate.mark && state.currentHp === floor) state.normalLive.hutaoQuizMark = quizGate.mark;
    if (rabbitGate && state.currentHp === floor) rabbit.startCast(state,rabbitGate.mark,at);
    if (room.zone === rabbit.ZONE && damage && !clock.enemy) rabbit.recordHit(state,damage,at);
    return damage;
  }
  function record(result,hp,damage) {
    const heal = usesLiveBossRules ? 0 : Math.max(0,result.finalMonsterHp-hp+result.totalDamage);
    require('./monsterActionClock').recordMonsterAction(clock,{...result,totalDamage:damage,finalMonsterHp:hp-damage+heal},hp);
  }
  return { stopped, target, settle, record };
}
module.exports = { encounter };
