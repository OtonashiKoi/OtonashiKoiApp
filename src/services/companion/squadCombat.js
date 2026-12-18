"use strict";
const { randomUUID } = require('crypto');
const { runCombatLoop } = require('../../shared/combatLoop');
const { calculateBattleTickMs } = require('../../shared/battleTiming');
const { calcPlayerStats } = require('../../shared/combatStats');
const { collectEquipmentEffects } = require('../../shared/effectEngine');
const { scaleSupportPartyEffects } = require('../../shared/supportAuraScaling');
const {actorSkills,useSupport,useAttack,intercept}=require('./skillCombat');
const aura = require('./midnightAura');
const tactical=require('./tacticalState');
const bosses = require('./bossCombat');
const traits=require('./advancementCombat');
const { definition, statsFor } = require('../../shared/ownedCompanions');

const { combatEquipment } = require('../../shared/companionWeapons');

function actor(c, ownerId, at, isOwner = false) {
  const equipment = isOwner ? c.equipment || {} : combatEquipment(c);
  const d = isOwner ? null : definition(c.key); const stats = isOwner ? calcPlayerStats(c.attributes, c.equipment, [], c.inventory, require("../../shared/petFamilyBonuses").petCombatOptions(c)) : statsFor(c, equipment);
  return { id: isOwner ? ownerId : c.id, ownerId, isOwner, row: c.row, name: d?.name || c.displayName || '冒險者', key: c.key,
    advanceStage:isOwner?0:(c.advanceStage||0), ...(c.key === 'little-otonashi-christmas' && c.advanceStage >= 6 && !isOwner ? { chips:2 } : {}),
    level: c.level, avatarUrl:c.avatarUrl, stats, equipment, inventory: c.inventory || [], hp: stats.maxHp,
    maxHp: stats.maxHp, attackAt: at + 300, skillReadyAt: at + 300, skills:isOwner?[]:actorSkills(c), skillCooldowns:Object.fromEntries((isOwner?[]:actorSkills(c)).map(s=>[s.id,at+300])), buffs: [], damage: 0, healing: 0, result: null, session: {} };
}
function squad(progress, companions, ownerId, at) {
  return [actor(progress, ownerId, at, true), ...companions.map(c => actor(c, ownerId, at))];
}
function equipmentAuras(actors, recipient) {
  return actors.filter(a => a.hp > 0 && a.ownerId === recipient.ownerId).flatMap(a =>
    scaleSupportPartyEffects(collectEquipmentEffects(a.equipment, 'passive', { equipped: a.equipment, inventory: a.inventory })
      .filter(e => e.target === 'party').map(e => ({ ...e, sourceNpcId: a.id, sourceName: a.name, isSelfAura: a.id === recipient.id })),
    { providerStats: a.stats, equipped: a.equipment }));
}
function effects(actors, recipient, at) {
  const buffs = recipient.buffs.filter(b => b.until > at && b.key === 'squad_damage');
  const max = Math.max(0, ...buffs.map(b => b.value));
  const critGuard = tactical.maximum(recipient,'boss_crit_guard',at);
  return [...equipmentAuras(actors, recipient), ...(critGuard ? [{key:'party_crit_damage_reduction',target:'party',params:{value:critGuard},sourceNpcId:'wind-west',sourceName:'西場'}] : []), ...(tactical.maximum(recipient,'damage_reduction',at)?[{key:'party_damage_reduction',target:'party',params:{value:tactical.maximum(recipient,'damage_reduction',at)},sourceNpcId:'owned-defense',sourceName:'夥伴守護'}]:[]), ...(max ? [{ key: 'party_damage_up', target: 'party', params: { value: max }, sourceNpcId: 'owned-buff', sourceName: buffs.find(b=>b.value===max)?.name||'同心策' }] : [])];
}
function event(events, at, actor, kind, value = 0, text = '', targetId = null) {
  events.push({ id: randomUUID(), at, actorId: actor.id, name: actor.name, kind, value, text, targetId });
}
// Uses the existing player combat core. Caller owns the clock, atomic commit, and rewards.
function advanceSquad({ actors, actingOrder = actors, monster, monsterHp, monsterMaxHp, at, enemy = false, events = [], ownerActive = true, skipOwner = false, onResult = null, encounter = null, optionsForActor = () => ({}) }) {
  if (!ownerActive || monsterHp <= 0) return { monsterHp, events };
  tactical.pulse(actors,at,events);
  const startHp = monsterHp;
  for (const a of actingOrder) {
    if (encounter?.stopped?.()) break;
    if ((skipOwner && a.isOwner) || a.hp <= 0 || (!enemy && a.attackAt > at)) continue;
    a.buffs = a.buffs.filter(b => b.until > at);
    const support = !enemy ? useSupport(actors, a, at, events, monster) : null;
    if(support)traits.afterSupport(actors,a,support,monster,at,events);
    let stats = tactical.adjustedStats(a,at);
    const skill = !enemy && !support ? useAttack(a, at) : null;
    const dice = skill?.personal ? require('./personalSkills').rollDice(skill.personal, undefined, {...skill,advanceStage:a.advanceStage,chips:a.chips}) : null;
    if(skill && !dice)stats={...stats,atk:stats.atk*skill.multiplier};
    const before = a.hp;
    const command = {
      playerName: a.name, playerLevel: a.level, equipped: a.equipment, inventory: a.inventory,
      partyEffects: effects(actors, a, at), playerActiveEffects:a.statusEffects||[], actionSession: a.session, partyActorId: a.id,
      onEffectiveHeal: (id, value) => require("./battleReport").creditHealing(actors, id, value),
      companionStrike: enemy ? null : traits.strike(a,skill), companionSkillDice: dice, companionBellShield: a.bellShield, companionActionAt: at,
      liveNormalCombat: true, startPlayerHp: a.hp, startMonsterHp: enemy ? startHp : monsterHp,
      skipPlayerAttack: enemy, skipMonsterAttack: !enemy, tickJobSkillCooldowns: !enemy,
      monsterLevel: monster.level || 1, monsterEquipped: monster.equipment || {}, monsterActionRound: (a.enemyTurns || 0) + 1,
      monsterElement: monster.element, monsterElementLevel: monster.elementLevel,
      monsterActiveEffects: a.result?.monsterActiveEffects || [], stunRoundsLeft: a.result?.stunRoundsLeft || 0,
      ...optionsForActor(a),
    };
    let enemyStats=tactical.monsterStats(actors,a,at,monster);
    let targetMaxHp=monsterMaxHp;
    if (encounter) {
      const target=encounter.target(a,stats,enemyStats,command);
      stats=target.stats; enemyStats=target.monsterStats; targetMaxHp=target.monsterHp;
    }
    command.midnightBond = aura.bond(actors,a);
    if (command.midnightBond && !a.isOwner) command.bossVulnMult = (command.bossVulnMult ?? 1) * 1.25;
    const signature = skill?.id === 'signature';
    if (a.isOwner) bosses.ownerActions(actors,a,command,at,enemy);
    else bosses.prepare(actors,a,monster,monsterHp,monsterMaxHp,signature,command,at);
    command.bossVulnMult=(command.bossVulnMult??1)*(1+tactical.exposed(actors,a,at,monster)/100);
    if (!enemy && a.secondBreath && a.skills?.some(s=>s.id==='signature')) {
      const pct = require('../../shared/bossCompanionWeapons').equippedTrait(a,'elder');
      if (pct) {
        enemyStats = {...enemyStats};
        for (const field of ['def','flatDef','pctDef']) {
          if (Number.isFinite(enemyStats[field])) enemyStats[field] *= 1-pct/100;
        }
      }
    }
    command.livePlayerStats=stats;command.liveMonsterStats=enemyStats;
    const canTakeBasic = (command.formationStrikes || command.bossFormationStrikes)?.remaining !== 0;
    const result = runCombatLoop(stats,enemyStats,monster.name,targetMaxHp,15,command);
    if (enemy && a.isOwner) { intercept(actors,before,result,at); bosses.share(actors,before,result,at,a); }
    if (command.formationStrikes && (result.finalPlayerHp > 0 || result.finalMonsterHp <= 0)) command.formationStrikes.remaining = 0;
    if (a.isOwner) bosses.afterOwner(actors,command,result);
    if (enemy && !a.isOwner && result.finalPlayerHp < before && a.skills?.some(s=>s.kind==='riposte')) a.riposteArmed=true;
    a.statusEffects=command.playerActiveEffects||[];
    if (![result.finalPlayerHp, result.totalDamage, result.finalMonsterHp].every(Number.isFinite)) throw Error('Invalid companion combat result');
    a.hp = Math.min(a.maxHp, Math.max(0, result.finalPlayerHp)); a.result = result.cumulative;
    const damage = encounter?.settle ? encounter.settle(a,result) : Math.min(monsterHp, Math.max(0, Math.round(result.totalDamage)));
    onResult?.(result, enemy ? startHp : monsterHp, damage);
    monsterHp = Math.max(0, monsterHp - damage); a.damage += damage;
    if (enemy && a.hp>0 && a.hp<before) traits.onHurt(a,at);
    if (!enemy && a.hp>0 && command.companionStrike?.landed) traits.afterHit(actors,a,skill,support,monster,at,events);
    if (enemy) a.enemyTurns = (a.enemyTurns || 0) + 1;
    if (enemy) {
      if (canTakeBasic || a.hp < before) event(events, at, a, 'hurt', Math.max(0, before - a.hp), `${a.name} ${a.hp <= 0 ? '倒地' : `受到 ${Math.max(0, before - a.hp)} 傷害`}`);
    } else {
      a.attackAt = at + calculateBattleTickMs(a.stats.agi);
      if (!a.isOwner) bosses.after(actors,a,monster,monsterHp+damage,monsterMaxHp,signature,command,at,events);
      event(events, at, a, skill ? 'skill' : 'attack', damage, `${a.name}・${skill?.name || '普攻'}${dice ? ' '+dice.faces.join('、')+(dice.faces.length===2 && dice.faces[0]===dice.faces[1]?' 對子':'')+' '+Math.round(dice.multiplier*100)+'%' : ''} ${damage}`);
    }
    if (monsterHp <= 0 && !enemy) break;
  }
  return { monsterHp, events };
}
module.exports = { actor, squad, effects, useSupport, advanceSquad };
