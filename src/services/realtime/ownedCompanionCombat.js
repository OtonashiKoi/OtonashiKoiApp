'use strict';
const { LIVE_ZONES, encounterCount } = require('../../shared/encounterGroup');
const { normalMaxHp } = require('../monster/normalCoopScaling');
const rules = require('../../shared/ownedCompanions');
const combat = require('../companion/squadCombat');
const tactical=require('../companion/tacticalState');
const { waitingReason } = require('../companion/skillEligibility');
const { recordMonsterAction, monsterCardOptions } = require('./monsterActionClock');
async function join(sc, zone, owner, saved, at) {
  if (!sc.companionService || !LIVE_ZONES.has(zone)) return;
  const { companions, ownerRow } = await sc.companionService.battleFormation(owner.actorId);
  if (!companions.length) return;
  const hero = { row: ownerRow, attributes: owner.stats, equipment: owner.options.equipped || {}, inventory: [], level: owner.options.playerLevel || 1, displayName: owner.actorName };
  saved.ownedSquad = combat.squad(hero, companions, owner.actorId, at);
  // Preserve actual player stats; the owner is a support target, never an extra attack.
  saved.ownedSquad[0].stats = owner.stats; saved.ownedSquad[0].hp = owner.hp; saved.ownedSquad[0].maxHp = owner.maxHp;
  saved.ownedSquad[0].statusEffects=owner.options.playerActiveEffects||[];
  saved.ownedCompanionIds = companions.map(c => c.id);
}
function due(room, state, at, enemy) {
  return [...room.members.values()].some(owner => !owner.done && state.normalLive?.actors?.[owner.actorId]?.hp > 0 &&
    state.normalLive.actors[owner.actorId].ownedSquad?.some(c => c.hp > 0 && ((!c.isOwner && (enemy || c.attackAt <= at)) || c.regen?.some(r=>r.nextAt<=at&&r.nextAt<=r.until))));
}
function effects(ownerId, state, at) {
  const team = state.normalLive?.actors?.[ownerId]?.ownedSquad || [];
  // The live room already adds the human owner’s equipment auras.
  return team.length ? combat.effects(team.filter(a => !a.isOwner), team[0], at) : [];
}
// AoE and scripted replacement actions keep their existing owner-first resolution.
function usesFormation(room, state, at, clock) {
  if (clock.hutaoBossRiichi?.outcome === 'strike' || room.zone === require('./midnightLiveCombat').ZONE) return false;
  if (room.zone === require('./hellfangLiveCombat').ZONE && require('./hellfangStages').ultimateDue(state, at)) return false;
  if (room.zone === require('./steelCrownSeal').ZONE) {
    const steel = require('../../shared/steelCrownBoss');
    return steel.attacks(steel.phaseAt(state.currentHp, room.monster.calc.maxHp), clock.steelCrownAction).some(hit => !hit.name);
  }
  return LIVE_ZONES.has(room.zone);
}
function advance(room, state, { at, enemy, clock, contacts, health, steps, beforeOwner = false }) {
  // Decide once, before counters or phase thresholds can change the shared state.
  const useRows = enemy && (clock.useFormation ??= usesFormation(room, state, at, clock));
  if (beforeOwner && !useRows) return false;
  let changed = false;
  for (const owner of room.members.values()) {
    const saved = state.normalLive?.actors?.[owner.actorId];
    if (owner.done || !saved?.ownedSquad?.length || saved.hp <= 0 || state.currentHp <= 0) continue;
    const team = saved.ownedSquad; const hero = team[0]; hero.hp = saved.hp; hero.maxHp = saved.maxHp; hero.statusEffects=owner.options.playerActiveEffects||[];
    let actingOrder = team;
    let strikeBudget;
    if (useRows) {
      const budgets = clock.formationBudgets ||= new Map();
      if (beforeOwner) budgets.set(owner.actorId, { remaining: null });
      strikeBudget = budgets.get(owner.actorId);
      const order = require('../../shared/companionFormation').formationOrder(team,owner.options.equipped);
      const ownerIndex = order.indexOf(hero);
      actingOrder = beforeOwner ? order.slice(0,ownerIndex) : order.slice(ownerIndex + 1);
      if (!actingOrder.length) continue;
    }
    const events = []; const start = state.currentHp;
    const boss = require('../worldBoss/worldBossService').isWorldBossZone(room.zone);
    const encounter = boss ? require('./ownedBossEncounter').encounter(room,owner,state,at,clock) : null;
    const result = combat.advanceSquad({ actors: team, monster: room.monster, monsterHp: start, monsterMaxHp: normalMaxHp(state, room.monster),
      at, enemy, actingOrder, skipOwner: true, events, encounter, onResult: encounter?.record || ((result, hp) => recordMonsterAction(clock,result,hp)),
      optionsForActor: a => ({ formationStrikes: boss ? undefined : strikeBudget, bossFormationStrikes: boss ? strikeBudget : undefined, ...monsterCardOptions(clock, a.result), encounterCount: encounterCount(state,room.monster),
        encounterUnitHp: normalMaxHp(state,room.monster)/encounterCount(state,room.monster) }) });
    if (!encounter) state.currentHp = result.monsterHp;
    const damage = Math.max(0, start - state.currentHp);
    if (damage) {
      const prior = state.damageMap?.[owner.actorId] || {};
      state.damageMap = { ...state.damageMap, [owner.actorId]: { ...prior, name: owner.actorName,
        level: owner.options.playerLevel || 1, damage: (prior.damage || 0) + damage } };
      state.participants = [...new Set([...(state.participants || []), owner.actorId])];
      const steel = require('./steelCrownSeal');
      if (room.zone === steel.ZONE) steel.crossThreshold(state,normalMaxHp(state,room.monster),at);
    }
    saved.hp = hero.hp;owner.options.playerActiveEffects=hero.statusEffects||[];
    const ownerStep = steps.find(s => s.a.actorId === owner.actorId);
    if (ownerStep) ownerStep.result.finalPlayerHp = hero.hp;
    for (const e of events) {
      const actorId = `owned:${owner.actorId}:${e.actorId}`;
      if (['attack', 'skill'].includes(e.kind)) contacts.push({ id: e.id, at, actorId, actorName: e.name, kind: 'hit', damage: e.value, crit: false, fx: 'hit' });
      else if (useRows && e.kind === 'hurt' && e.value > 0) health.push({ id:e.id, at, actorId, kind:'hit', damage:e.value });
      else if (e.kind === 'heal') health.push({ id: e.id, at, actorId: e.targetId === owner.actorId ? owner.actorId : `owned:${owner.actorId}:${e.targetId}`, kind: 'heal', damage: e.value });
    }
    saved.ownedEvents = [...(saved.ownedEvents || []), ...events].slice(-12); changed ||= events.length > 0;
  }
  return changed;
}
function sortieDamage(owner,state) {
  const squad = state.normalLive?.actors?.[owner.actorId]?.ownedSquad || [];
  return (Number(owner.result?.totalDamage) || 0) + squad.reduce((sum,a)=>sum+(a.isOwner ? 0 : a.damage || 0),0);
}
function squadView(squad, ownerId, active, at, health = [], events = [], monster) {
  return squad.filter(a => !a.isOwner).map(a => {
    const def = rules.definition(a.key);
    const bond = squad[0].midnightAura;
    const cardBuffs = [];
    if (bond?.guardId === a.id && bond.guardUntil > at)
      cardBuffs.push({ key:'damage_reduction', name:'聖夜同心・守護', value:25, until:bond.guardUntil });
    if (bond?.shield > 0 && bond.shieldUntil > at)
      cardBuffs.push({ key:'midnight_ward', name:'主人護盾 '+bond.shield+' HP', until:bond.shieldUntil });
    return { actorId: `owned:${ownerId}:${a.id}`, ownerId: ownerId, companionId: a.id, companionKey:a.key, isOwnedCompanion: true,
      name: a.name, level: a.level, jobName: def.job, avatarUrl: a.avatarUrl || `/reception/starter-companions/${def.art}-v2.webp`,
      maxHp: a.maxHp, baseHp: a.hp, active: active && a.hp > 0, events: health.filter(e => e.actorId === `owned:${ownerId}:${a.id}`).map(e => ({...e,hp:a.hp})), at,
      skillName: a.lastSkillName || a.skills?.[0]?.name || (a.skills ? '未配置技能' : def.skill.name), skillReadyAt: a.skillReadyAt, lastSkillId:a.lastSkillId,lastSkillAt:a.lastSkillAt,
      skills:(a.skills||[]).slice(0,4).map(s=>({id:s.id,name:s.name,waitingReason:waitingReason(squad,a,s,at,monster),iconUrl:s.iconUrl,description:s.description||'',kind:s.kind,category:s.category,cooldownMs:s.cooldownMs,readyAt:a.skillCooldowns?.[s.id]??a.skillReadyAt??at})),
      buffs:[...cardBuffs,...a.buffs.filter(b=>b.until>at),...(a.regen||[]).filter(r=>r.until>at&&r.nextAt<=r.until).map(r=>({key:'companion_regen',name:r.name,iconUrl:r.iconUrl,value:r.value,until:r.until,sourceId:r.sourceId}))],
      lastAction: events.filter(e => e.actorId === a.id).at(-1)?.text || '' };
  });
}
function scene(room, state, at, health = []) {
  return [...room.members.values()].flatMap(owner => {
    const saved = state.normalLive?.actors?.[owner.actorId];
    return squadView(saved?.ownedSquad || [], owner.actorId, !owner.done && saved?.hp > 0, at, health, saved?.ownedEvents, room.monster);
  });
}
function prepare(owner,state,monster,at,stats,monsterStats){
  const saved=state.normalLive?.actors?.[owner.actorId],team=saved?.ownedSquad;if(!team?.length)return {stats,monsterStats};
  const hero=team[0];hero.hp=saved.hp;hero.stats=stats;hero.statusEffects=owner.options.playerActiveEffects||[];
  const events=[];tactical.pulse(team,at,events);saved.hp=hero.hp;
  if(events.length)saved.ownedEvents=[...(saved.ownedEvents||[]),...events].slice(-12);
  return {stats:tactical.adjustedStats(hero,at),monsterStats:tactical.monsterStats(team,hero,at,monster,monsterStats),exposed:tactical.exposed(team,hero,at,monster)};
}
function wakeAt(state) {
  return Math.min(...Object.values(state.normalLive?.actors || {}).filter(a => a.active && a.hp > 0)
    .flatMap(a => (a.ownedSquad || []).filter(c => c.hp > 0).flatMap(c => [c.isOwner ? Infinity : c.attackAt,...(c.regen||[]).filter(r=>r.nextAt<=r.until).map(r=>r.nextAt)])));
}
module.exports = { sortieDamage, join, due, effects, advance, scene, squadView, wakeAt, prepare };
