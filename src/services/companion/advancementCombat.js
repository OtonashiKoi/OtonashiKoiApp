'use strict';
const aura = require('./midnightAura');
const state = require('./tacticalState');

const allies = (team, a) => team.filter(t => t.ownerId === a.ownerId && t.hp > 0);
const wounded = team => team.filter(t => t.hp < t.maxHp).sort((x,y) => x.hp / x.maxHp - y.hp / y.maxHp);
function buff(target, a, key, value, duration, name, at) {
  target.buffs = (target.buffs || []).filter(b => b.until > at && !(b.key === key && b.sourceId === a.id && b.name === name));
  target.buffs.push({key, value, until: at + duration, sourceId: a.id, name});
}
function weaken(team, a, monster, key, value, duration, name, at) {
  if (!monster || state.immune(monster,key)) return;
  const store = state.targetStore(team,a,monster);
  store.enemyDebuffs = (store.enemyDebuffs || []).filter(b => b.until > at && !(b.key === key && b.sourceId === a.id && b.name === name));
  store.enemyDebuffs.push({key, value, until: at + duration, sourceId: a.id, name});
}
function bell(team, a, target, initial, duration, name, at, events) {
  const link = aura.bond(team,a);
  if (link) initial = Math.round(initial * 1.25);
  function give(t) {
    if (t.bellShield?.until > at && t.bellShield.remaining >= initial) return false;
    t.bellShield = {initial, remaining:initial, until:at+duration, sourceId:a.id, name, breakHealFactor:a.advanceStage >= 6 ? 1.5 : 1};
    state.record(events,a,at,'buff',initial,name+' → '+t.name+' 護盾 '+initial,t.id);
    return true;
  }
  if (!give(target)) return false;
  aura.support(link,at);
  if (a.advanceStage >= 6) for (const t of allies(team,a)) if (t !== target) give(t);
  return true;
}
function lesserBell(team, a, target, at, events) {
  const amount = Math.max(1,Math.round(state.adjustedStats(a,at).int+a.level));
  return bell(team,a,target,amount,5000,'雙鈴相應',at,events);
}
function afterDirectHeal(team, a, target, healed, at, events) {
  if (!(a.advanceStage >= 2)) return;
  if (a.key === 'otonashi-wisteria-healer') lesserBell(team,a,target,at,events);
  if (a.key !== 'healer') return;
  const others = wounded(allies(team,a).filter(t => t !== target));
  const targets = a.advanceStage >= 6 ? others : others.slice(0,1);
  for (const t of targets) state.heal(a,t,healed*(a.advanceStage >= 6 ? 1 : 0.5),at,events,'巡診',team,true);
}
function afterSupport(team, a, skill, monster, at, events) {
  if (!(a.advanceStage >= 2)) return;
  if (a.key === 'ilse' && a.advanceStage >= 4 && skill.kind === 'debuff') a.aim = 2;
  if (a.key === 'maren' && skill.effectKey === 'damage_reduction') state.heal(a,a,a.maxHp*.08,at,events,'回潮',team);
  if (a.key !== 'tactician') return;
  if (skill.kind === 'buff') weaken(team,a,monster,'def_down',10,6000,'攻守互換',at);
  if (skill.kind === 'debuff') for (const t of allies(team,a)) buff(t,a,'squad_damage',8,6000,'攻守互換',at);
}
function swordGain(a, skill) { return a.advanceStage >= 4 && skill ? 2 : 1; }
function strike(a, skill) {
  if (!(a.advanceStage >= 2) || a.isOwner) return null;
  let multiplier = 1;
  if (a.key === 'egret' && (a.blade || 0)+swordGain(a,skill) >= (a.advanceStage >= 6 ? 2 : 3))
    multiplier += a.advanceStage >= 6 ? 1.2 : .55;
  if (a.key === 'ilse' && skill) multiplier += a.advanceStage >= 6 && a.aim === 2 ? 1.5 : (a.aim || 0)*.3;
  if (a.key === 'brant' && a.shock) multiplier += a.advanceStage >= 6 ? a.shock*.8 : .45;
  return { multiplier, landed:false };
}
function afterHit(team, a, skill, support, monster, at, events) {
  switch (a.key) {
    case 'egret':
      a.blade = ((a.blade || 0)+swordGain(a,skill)) % (a.advanceStage >= 6 ? 2 : 3);
      break;
    case 'ilse':
      a.aim = skill ? (a.advanceStage >= 6 && a.aim === 2 ? 1 : 0) : Math.min(2,(a.aim || 0)+1);
      break;
    case 'brant': {
      const spent = a.advanceStage >= 6 ? (a.shock || 0) : Math.min(a.shock || 0,1);
      a.shock = (a.shock || 0)-spent;
      if (spent && a.advanceStage >= 4) state.heal(a,a,a.maxHp*.03*spent,at,events,'熔爐之心',team);
      break;
    }
    case 'little-otonashi-christmas':
      if (a.advanceStage >= 4) a.chips = skill?.personal ? 0 : Math.min(2,(a.chips || 0)+1);
      break;
    case 'healer':
      if (!support && a.advanceStage >= 4) a.herbs = Math.min(2,(a.herbs || 0)+1);
      break;
    case 'tactician': {
      if (a.advanceStage < 4) break;
      const types = new Set(state.debuffs(team,a,at,monster).map(b=>b.key));
      if (!types.size) break;
      weaken(team,a,monster,'atk_down',12,5000,'誘敵深入',at);
      if (a.advanceStage >= 6 && types.size >= 2)
        for (const t of allies(team,a)) buff(t,a,'squad_damage',35,8000,'合圍成局',at);
      break;
    }
    case 'maren': {
      if (a.advanceStage < 4 || a.escortAt > at) break;
      const squad = allies(team,a), low = wounded(squad)[0];
      if (!low || low.hp / low.maxHp >= .5) break;
      a.escortAt = at+8000;
      for (const t of a.advanceStage >= 6 ? squad : [low]) {
        buff(t,a,'damage_reduction',a.advanceStage >= 6 ? 40 : 25,6000,'護渡',at);
        if (a.advanceStage >= 6) state.heal(a,t,t.maxHp*.2,at,events,'全員靠岸',team);
      }
      break;
    }
    case 'otonashi-wisteria-healer': {
      if (support || a.advanceStage < 4 || a.trailBellAt > at) break;
      const low = wounded(allies(team,a))[0];
      if (low && low.hp / low.maxHp < .6 && lesserBell(team,a,low,at,events)) a.trailBellAt = at+8000;
      break;
    }
  }
}
function onHurt(a, at) {
  if (a.key === 'brant' && a.advanceStage >= 2)
    a.shock = Math.min(2,(a.shock || 0)+(a.advanceStage >= 4 && state.maximum(a,'damage_reduction',at)>0 ? 2 : 1));
}
module.exports = { bell, lesserBell, afterDirectHeal, afterSupport, strike, afterHit, onHurt };
