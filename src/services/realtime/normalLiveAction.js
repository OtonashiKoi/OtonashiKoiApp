"use strict";
const { runCombatLoop } = require("../../shared/combatLoop");
const { normalMaxHp } = require("../monster/normalCoopScaling");
const { encounterCount } = require("../../shared/encounterGroup");
const riichiRules = require("../../shared/hutaoRiichiCard");
const hutaoRules = require("../../shared/hutaoEvent");
const { monsterCardOptions } = require("./monsterActionClock");
const { companionEffects } = require("./starterCompanions");
const controls = require("./liveControlGauges");
const bossRiichi = require("./hutaoBossRiichi");
const hutaoEntry = require("./hutaoLiveEntry");
const rabbit = require("../../shared/rabbitLiveEvent");
const steelSeal = require("./steelCrownSeal");
const hellfang = require("./hellfangLiveCombat");

function partyEffects(room, recipient, state, at = Date.now()) {
  const humans=[...room.members.values()].filter(provider => {
    const hp = state?.normalLive?.actors?.[provider.actorId]?.hp ?? provider.hp;
    return !provider.done && provider.hp > 0 && Number(hp) > 0;
  }).flatMap(provider => (provider.options.partyEffects || [])
    .filter(effect => effect && String(effect.sourceDiscordId || "") === provider.actorId && (state.normalLive?.actors?.[provider.actorId]?.bardEnabled || !require('../../shared/bardSong').hasSong(provider.options?.equipped?.job_eq) || effect.srcItem !== '吟遊詩人徽章'))
    .map(effect => ({ ...effect, isSelfAura: provider.actorId === recipient.actorId })));
  return require("./ownedCompanionCombat").effects(recipient.actorId,state,at).concat(humans,companionEffects(room,state).filter(n=>!humans.some(h=>h.key===n.key&&Number(h.params?.value??h.value)>0)));
}

function action(engine, room, a, state, enemy, clock, hitPotionHeal) {
  const now=engine.now();
  const sealed = room.zone === steelSeal.ZONE && steelSeal.targetsOf(steelSeal.currentCast(state, now)).includes(a.actorId);
  const command={...a.options,partyEffects:engine.partyEffects(room,a,state),actionSession:a.session,partyActorId:a.actorId,liveNormalCombat:true,liveBarrierMageShield:Math.max(0,Number(state.normalLive?.actors?.[a.actorId]?.barrierMageShield)||0),liveSunSpiritRevision:Number(state.normalLive?.actors?.[a.actorId]?.sunSpiritRevision)||0,liveSunSpiritHp:Number(state.normalLive?.actors?.[a.actorId]?.result?.sunSpirit?.hp),startPlayerHp:a.hp,startMonsterHp:state.currentHp,encounterUnitHp:normalMaxHp(state,room.monster)/encounterCount(state,room.monster),skipPlayerAttack:enemy||sealed,skipMonsterAttack:!enemy,monsterActionRound:(a.enemyTurns||0)+1,tickJobSkillCooldowns:!enemy&&!sealed,monsterActiveEffects:a.result?.monsterActiveEffects||[],stunRoundsLeft:a.result?.stunRoundsLeft||0,monsterStunImmuneUntil:a.result?.monsterStunImmuneUntil||0,monsterKnockbackPending:a.result?.monsterKnockbackPending,sageMistPending:a.result?.sageMistPending,forceMonsterCritFailPending:a.result?.forceMonsterCritFailPending,...monsterCardOptions(clock,a.result)};
  command.allowCoopRevive = room.zone === hutaoEntry.ZONE || room.zone === rabbit.ZONE || room.zone === steelSeal.ZONE || hellfang.usesLiveBossRules(room.zone);
  command.liveHpLocked = clock.liveHpLocked === true;
  command.steelCrownSealImmune = sealed; command.skipMonsterAttack = !enemy || sealed;
  command.hutaoBossStrike = room.zone === hutaoEntry.ZONE && enemy && clock.hutaoBossRiichi?.outcome === "strike";
  if (room.zone === steelSeal.ZONE && enemy) command.steelCrownAction = clock.steelCrownAction;
  if (controls.supports(room.zone)) {
    const control = controls.active(state, now);
    command.liveControlActive = control.active;
    command.teamStunStyle = control.style;
    command.teamControlContributors = control.contributors;
  }
  const saved = state.normalLive.actors[a.actorId];
  command.rabbitSelfHealBlocked = room.zone === rabbit.ZONE && rabbit.selfHealBlockedUntil(state, a.actorId) > now;
  if (require("../../shared/bardSong").hasSong(a.options?.equipped?.job_eq)) { command.bardDamageMult=1;command.bardChordPct=0;command.bardPerformNote=null; }
  const pulse = room.riichiPulses?.get(a.actorId);
  let stats = riichiRules.timedStats(a.stats, saved?.riichi, now);
  stats = require("./liveBattleBanner").buffStats(stats, saved?.battleBannerUntil, now);
  if (room.zone === hutaoEntry.ZONE) stats = bossRiichi.playerStats(stats, saved, now);
  command.startPlayerHp = saved?.hp ?? a.hp;
  if (!enemy && pulse?.tsumo) command.hutaoRiichiPulse = true;
  command.riichiOnly = !enemy && a.attackAt > now;
  command.tickJobSkillCooldowns = !enemy && !command.riichiOnly && !sealed;
  const target = bossTarget(room,a,state,now,stats,a.monsterStats,command,enemy);
  stats = target.stats;
  let {monsterStats, monsterHp} = target;
  const owned=require('./ownedCompanionCombat').prepare(a,state,room.monster,now,stats,monsterStats);
  stats=owned.stats;monsterStats=owned.monsterStats;command.startPlayerHp=saved?.hp??command.startPlayerHp;
  if(owned.exposed)command.bossVulnMult=(command.bossVulnMult??1)*(1+owned.exposed/100);
  command.companionBellShield = saved?.ownedSquad?.[0]?.bellShield; command.companionActionAt = now;
  command.livePlayerStats = stats; command.liveMonsterStats = monsterStats;
  const team = saved?.ownedSquad;
  command.onEffectiveHeal = (id, value) => {
    const sourceTeam = state.normalLive.actors[id]?.ownedSquad || team;
    require("../companion/battleReport").creditHealing(sourceTeam, id, value);
  };
  command.midnightBond = team?.length ? require('../companion/midnightAura').bond(team,team[0]) : null;
  const bosses = require('../companion/bossCombat');
  if (team?.length) bosses.ownerActions(team,team[0],command,now,enemy);
  const strikes = clock.formationBudgets?.get(a.actorId);
  if (strikes && require('../worldBoss/worldBossService').isWorldBossZone(room.zone)) command.bossFormationStrikes = strikes;
  else command.formationStrikes = strikes;
  command.hitPotionHeal = hitPotionHeal;
  const result=runCombatLoop(stats,monsterStats,room.monster.name,monsterHp,15,command);
  const shared = enemy && require('../companion/skillCombat').intercept(team,command.startPlayerHp,result,now);
  if (command.formationStrikes && result.finalPlayerHp > 0) command.formationStrikes.remaining = 0;
  if (team?.length) {
    if (enemy && !(command.formationStrikes && shared)) bosses.share(team,command.startPlayerHp,result,now,team[0],Boolean(command.formationStrikes));
    bosses.afterOwner(team,command,result);
  }
  if (strikes) {
    const guards = saved.ownedEvents?.filter(event => event.at === now && event.kind === 'hurt') || [];
    for (const event of guards) result.roundLogs.push('【夥伴】' + event.text);
  }
  if (command.hellfangUltimate && !command.liveControlActive) result.roundLogs.unshift("🐺 獄牙三連！全場必中三牙，各75%攻擊力。");
  if (clock.hutaoBossRiichi) result.roundLogs.unshift(bossRiichi.resultText(clock.hutaoBossRiichi.outcome));
  if (pulse && !enemy) result.roundLogs.unshift(pulse.tsumo ? "🀄 立直・自摸！全體共鬥AGI+15，持續15秒。" : "🀄 立直未自摸：全體共鬥LUK+5，持續15秒；自身扣當前HP10%。");
  a.options.playerActiveEffects=command.playerActiveEffects;
  return result;
}

function bossTarget(room,a,state,now,stats,monsterStats,command,enemy) {
  if (room.zone === hutaoEntry.ZONE) {
    const wind = hutaoRules.windAt(now);
    const effect = room.hutaoEvent?.effect;
    monsterStats = { ...room.monster.calc, dodge: wind.bossDodgeZero ? 0 : Math.min(95, (room.monster.calc.dodge || 0) + (wind.bossDodgeBonus || 0)),
      finalDamageMultiplier: (room.monster.calc.finalDamageMultiplier || 1) * (wind.bossDamageMultiplier || 1) };
    if (effect?.hpCrush && now < Number(effect.resolvedAt) + Number(effect.recoveryMs || 0))
      monsterStats.finalDamageMultiplier *= .6;
    monsterStats = bossRiichi.monsterStats(monsterStats, state, now);
    command.eventPlayerCritDamageMultiplier = wind.playerCritDamageMultiplier || 1;
    command.eventPlayerHitBonus = (command.eventPlayerHitBonus || 0) + (Number(effect?.playerHitBonus) || 0);
    command.bossVulnMult = (command.bossVulnMult || 1) * (wind.playerFinalDamageMultiplier || 1) * (Number(effect?.playerFinalDamageMultiplier) || 1);
  } else if (room.zone === rabbit.ZONE) {
    const mods = rabbit.combatModifiers(state, now);
    if (enemy && rabbit.isQuiet(state, now)) command.skipMonsterAttack = true;
    monsterStats = { ...room.monster.calc,
      dodge: mods.bossDodge ? Math.min(85, (Number(room.monster.calc.dodge) || 0) + mods.bossDodge) : 0,
      finalDamageMultiplier: (Number(room.monster.calc.finalDamageMultiplier) || 1) * mods.bossDamage };
    command.bossVulnMult = (command.bossVulnMult || 1) * mods.incoming;
    if (!mods.rage) command.monsterEquipped = { ...(command.monsterEquipped || {}) , special_1: undefined };
  }
  let monsterHp = normalMaxHp(state,room.monster);
  if (hellfang.usesLiveBossRules(room.zone)) {
    const mechanics = room.zone === hellfang.ZONE ? hellfang : require("./midnightLiveCombat");
    const target = mechanics.combatOptions(room, a, state, now, stats, monsterStats, command);
    stats = target.stats; monsterStats = target.monsterStats;
    monsterHp = target.monsterHp;
    command.startMonsterHp = monsterHp;
  }
  return {stats,monsterStats,monsterHp};
}

module.exports = { partyEffects, action, bossTarget };
