'use strict';
const { byKey } = require('../../shared/bossCompanions');
const { hellfangPlayerSchool } = require('../battle/bossMechanics');
const { equippedTrait } = require('../../shared/bossCompanionWeapons');
const aura = require('./midnightAura');
const tactical = require('./tacticalState');

function active(a) { return a.hp > 0 && byKey.has(a.key) && a.skills?.some(s => s.id === 'signature'); }
function tier(a,base,two,six) { return a.advanceStage >= 6 ? six : a.advanceStage >= 2 ? two : base; }
function feature(a) { return byKey.get(a.key)?.slug; }
function shield(actor, amount, at, source) {
  (actor.bossWards ||= {})[source] = {left:amount, initial:amount, until:at+6500};
}
function absorb(actor, amount, at) {
  const shock = actor?.crownShock;
  if (amount > 0 && shock && shock.until > at && shock.target === actor.targetKey) {
    amount = Math.round(amount * (1 - shock.pct / 100));
    delete actor.crownShock;
  }
  for (const ward of Object.values(actor?.bossWards || {})) {
    if (ward.until <= at || ward.left <= 0) continue;
    const used = Math.min(amount,ward.left);
    amount -= used; ward.left -= used;
  }
  return amount;
}
function weaken(team,a,monster,key,value,at) {
  if (tactical.immune(monster,key)) return;
  const owner = tactical.targetStore(team,a,monster);
  owner.enemyDebuffs = [...(owner.enemyDebuffs || []).filter(d => d.until > at && !(d.sourceId === a.id && d.key === key)),
    {sourceId:a.id,key,value,until:at+6000,name:byKey.get(a.key).skillName}];
}
function bonus(target,key,value,at,source) {
  target.buffs = [...(target.buffs || []).filter(b => b.until > at && !(b.key === key && b.sourceId === source.id)),
    {key,value,until:at+6500,sourceId:source.id,name:byKey.get(source.key).skillName}];
}
function ownerActions(team,hero,command,at,enemy) {
  const helpers = team?.filter(a => active(a) && a.ownerId === hero.ownerId) || [];
  if (!helpers.length) return;
  command.bossWardActor = hero;
  if (enemy || command.skipPlayerAttack || command.riichiOnly) return;
  const hit = command.bossMainHit = { multiplier:1 };
  hit.marks = Object.values(hero.weaponMarks || {}).filter(mark => !mark.used && mark.until > at && mark.target === hero.targetKey);

  for (const a of helpers) {
    if (feature(a) === 'foreman' && a.misses >= 2) { command.forcePlayerHit = true; hit.multiplier += tier(a,0,.25,.55); }
    if (feature(a) === 'hutao' && a.riichi) {
      hit.multiplier += a.advanceStage>=6 ? .9 : .55;
      const pct = equippedTrait(a,'hutao');
      if (pct) (hit.riichiShields ||= []).push({ id:a.id, amount:Math.max(1,Math.round(hero.maxHp*pct/100)) });
    }
  }
}
function afterOwner(team,command,result) {
  const hit = command.bossMainHit;
  for (const a of team?.filter(a => active(a) && a.ownerId === command.bossWardActor?.ownerId) || []) {
    switch (feature(a)) {
      case 'foreman':
        if (hit?.attempted) a.misses = hit.landed ? 0 : Math.min(2,(a.misses || 0)+1);
        break;
      case 'hutao':
        if (hit?.landed) a.riichi=false;
        break;
      case 'rabbit':
        if (hit?.landed && a.lidUntil > command.companionActionAt) a.pokes = Math.min(5,(a.pokes || 0)+1);
        break;
      case 'mira':
        if (command.skipPlayerAttack && result.damageTaken > 0 && a.charmedUntil > command.companionActionAt) a.riposte = true;
        break;
    }
  }
}
function share(team,before,result,at,hero,once = false) {
  for (const a of team?.filter(a => active(a) && a.ownerId === hero.ownerId) || []) {
    const role = feature(a);
    if (a === hero) continue;
    if (role !== 'golem' && !(role === 'turtle' && a.tideUntil > at)) continue;
    const loss = Math.max(0,before-result.finalPlayerHp);
    if (!loss || result.finalPlayerHp <= 0) continue;
    const taken = Math.min(a.hp-1,Math.round(loss*tier(a,.25,.30,.36)));
    if (taken <= 0) continue;
    const link = aura.bond(team,a);
    a.hp -= aura.damageTaken(link,taken,at);
    aura.wounded(link,a.hp,at);
    result.finalPlayerHp += taken; result.damageTaken = Math.max(0,result.damageTaken-taken);
    if (role === 'turtle') a.water = (a.water || 0)+taken;
    result.roundLogs.push(a.name + '・守護分攤 ' + taken);
    if (once) return;
  }
}
// Prepare the next main hit. Charges are spent only after a successful main hit.
function prepare(team,a,monster,hp,maxHp,skill,command,at) {
  if (!active(a)) return;
  const hero = team.find(t => t.isOwner && t.ownerId === a.ownerId);
  if (!hero) return;
  command.bossWardActor = a;
  if (command.skipPlayerAttack) return;
  const hit = command.bossMainHit = {multiplier:1};
  const role = feature(a);
  const ward = hero.bossWards?.[a.id];
  switch (role) {
    case 'slime': hit.forceCrit = a.bounces >= 2; if (hit.forceCrit) hit.multiplier += tier(a,0,.2,.5); break;
    case 'mira': if (a.riposte) hit.multiplier += .6; break;
    case 'general': if (tactical.debuffs(team,a,at,monster).length) hit.multiplier += .4; break;
    case 'ruin': if (hp <= maxHp*.3) hit.multiplier += .4 + tier(a,.2,.28,.38)*(a.marks || 0); break;
    case 'slime-king':
      if (ward && (ward.left < ward.initial || ward.until <= at)) { hit.multiplier += ward.left < ward.initial ? .85 : .4; hit.discharge = true; }
      break;
    case 'elder': if (a.scales >= 3 || a.secondBreath) hit.multiplier += a.secondBreath ? tier(a,1,1.25,1.7) : .7; break;
    case 'flame': if (a.embers > 0) hit.multiplier += a.advanceStage>=6 ? .60 : .35; break;
    case 'fang': hit.fangs = tier(a,.45,.55,.70); break;
    case 'turtle': if (a.tideUntil && a.tideUntil <= at) hit.multiplier += .3 + Math.min(1.5,(a.water || 0)/Math.max(1,a.stats.atk)); break;
    case 'steel': if (a.cannons === 2) hit.multiplier += tier(a,1.4,1.75,2.3); break;
    case 'rabbit': if (a.lidUntil && (a.pokes >= 4 || a.lidUntil <= at)) { hit.steam = true; if (a.advanceStage>=6 && (a.pokes>=5 || (a.pokes>=4 && at<a.lidUntil))) hit.jump=.5; hit.multiplier += .3*Math.min(5,(a.pokes||0)+(at<a.lidUntil?1:0)); } break;
    case 'ribbon': if (a.gifts === 2 && hero.hp >= hero.maxHp) hit.multiplier += 1; break;
    case 'midnight': if (skill && a.chime === 2) hit.multiplier += tier(a,1.3,1.65,2.15); break;
  }
}
function after(team,a,monster,hp,maxHp,skill,command,at,events) {
  const hit = command.bossMainHit;
  if (!hit?.landed || !active(a)) return;
  const hero = team.find(t => t.isOwner && t.ownerId === a.ownerId);
  if (!hero) return;
  tactical.targetStore(team,a,monster);
  function mark(value, duration, name) {
    (hero.weaponMarks ||= {})[a.id] = { value:Math.round(value), target:hero.targetKey, until:at+duration, name };
  }
  const protect = target => {
    const link = aura.bond(team,a);
    shield(target,Math.max(1,Math.round((a.stats.vit+a.level*2)*(link ? 1.25 : 1)*(feature(a)==='slime-king'?tier(a,1,1.3,1.7):feature(a)==='mist'&&a.advanceStage>=2?1.3:1))),at,a.id);
    aura.support(link,at);
  };
  switch (feature(a)) {
    case 'slime': a.bounces = hit.crit ? 0 : (a.bounces||0)+1; break;
    case 'mira':
      a.riposte = false;
      if (skill && !tactical.immune(monster,'atk_down')) { weaken(team,a,monster,'atk_down',tier(a,18,22,28),at); a.charmedUntil=at+6000; }
      break;
    case 'golem':
      if (a.hp < a.maxHp*.35 && !(a.repairAt>at)) {
        tactical.heal(a,a,a.maxHp*Math.max(.08,.22-.04*(a.repairs||0)),at,events,'石化再生',team);
        a.repairs=(a.repairs||0)+1; a.repairAt=at+8000;
      }
      break;
    case 'general': case 'dragon': if (skill) weaken(team,a,monster,'def_down',tier(a,20,24,30),at); break;
    case 'ruin': a.marks = hp <= maxHp*.3 ? 0 : Math.min(3,(a.marks||0)+1); break;
    case 'slime-king':
      if (hit.discharge) {
        const ward = hero.bossWards[a.id], pct = equippedTrait(a,'slime-king');
        if (pct && ward.left < ward.initial) hero.crownShock = {pct, target:hero.targetKey, until:at+5000};
        delete hero.bossWards[a.id];
      }
      if (skill) protect(hero);
      break;
    case 'elder':
      if (a.secondBreath) { a.secondBreath=false; a.scales=0; }
      else if (a.scales >= 3) { weaken(team,a,monster,'def_down',25,at); a.secondBreath=true; }
      else a.scales=(a.scales||0)+1;
      break;
    case 'flame':
      a.embers=Math.max(0,(a.embers||0)-1);
      if (skill) { a.embers=a.advanceStage>=2?3:2; weaken(team,a,monster,'atk_down',15,at); }
      break;
    case 'fang': {
      const pct = equippedTrait(a,'fang');
      if (pct && hit.bite) mark(hit.bite*pct/100,4000,'夾擊');
    }
      if (skill && hellfangPlayerSchool(hero.equipment?.weapon?.weaponType)==='magic') weaken(team,a,monster,'def_down',22,at);
      else if (skill) weaken(team,a,monster,'companion_exposed',15,at);
      break;
    case 'turtle':
      if (a.tideUntil && a.tideUntil <= at) {
        const heal = Math.min(Math.floor(a.maxHp*.05), Math.round((a.water || 0)*equippedTrait(a,'turtle')/100));
        if (heal) tactical.heal(a,a,heal,at,events,'回潮',team,true);
        a.water=0; a.tideUntil=0;
      }
      if (skill && !a.tideUntil) a.tideUntil=at+5500;
      break;
    case 'hutao':
      if (!skill) break;
      a.wind=((a.wind??-1)+1)%4;
      for (const target of team.filter(t=>t.hp>0 && t.ownerId===a.ownerId)) {
        if (a.wind===0) protect(target);
        if (a.wind===1 || a.wind===3) bonus(target,'squad_damage',a.wind===3?25:a.advanceStage>=2?20:15,at,a);
        if (a.wind===2) bonus(target,'boss_crit_guard',20,at,a);
        if (a.wind===3) bonus(target,'boss_wind_risk',10,at,a);
      }
      if (a.wind===3) a.riichi=true;
      break;
    case 'mist': {
      const effect=tactical.cleanable(hero,at)[0];
      if (effect && !(a.cleanseAt>at)) {
        hero.statusEffects.splice(hero.statusEffects.indexOf(effect),1); protect(hero); a.cleanseAt=at+(a.advanceStage>=6?5000:8000);
        tactical.record(events,a,at,'cleanse',1,'霧衣淨化',hero.id);
      }
      break;
    }
    case 'steel':
      if (a.cannons===2) { a.cannons=null; a.attackAt=at+3000-equippedTrait(a,'steel')*1000; }
      else if (a.cannons!=null) a.cannons++;
      else if (skill) a.cannons=0;
      break;
    case 'rabbit':
      if (hit.steam) { a.savedPoke=a.advanceStage>=4 && a.pokes<5 && a.lidUntil<=at ? 1 : 0; a.pokes=0; a.lidUntil=0; }
      else if (a.lidUntil>at) a.pokes=Math.min(5,(a.pokes||0)+1);
      if (skill && !a.lidUntil) { a.lidUntil=at+9000+equippedTrait(a,'rabbit')*1000; a.pokes=1+(a.advanceStage>=2?1:0)+(a.savedPoke||0); a.savedPoke=0; }
      break;
    case 'ribbon':
      a.gifts=((a.gifts||0)+1)%3;
      if (!a.gifts) {
        const full = hero.hp >= hero.maxHp;
        tactical.heal(a,hero,hero.maxHp*tier(a,.12,.16,.20),at,events,'緞帶禮物',team);
        const bell = equippedTrait(a,'midnight');
        if (full && bell) mark(a.stats.atk*bell/100,5000,'報時追擊');
      }
      break;
    case 'midnight':
      if (skill) {
        if (!a.chime) protect(hero);
        if (a.chime===1) weaken(team,a,monster,'atk_down',18,at);
        a.chime=((a.chime||0)+1)%3;
      }
      break;
  }
}
function onLandedHit(command, main, damage, crit, remainingHp, cap, logs) {
  if (command.companionStrike) command.companionStrike.landed = true;
  const link = command.midnightBond;
  aura.hit(link,command.companionActionAt);
  const pursuit = aura.pursuit(link,damage,cap,logs);
  const hit = main && command.bossMainHit;
  if (!hit) return pursuit;
  if (!hit.landed && hit.riichiShields) {
    const wards = command.bossWardActor.bossWards ||= {};
    for (const {id, amount} of hit.riichiShields) wards['riichi:'+id] = {left:amount,initial:amount,until:command.companionActionAt+4000};
  }
  hit.landed = true;
  hit.crit = crit;
  const ratio = hit.fangs || hit.jump;
  let extra = pursuit;
  for (const mark of hit.marks || []) {
    if (mark.used) continue;
    mark.used = true;
    const damage = Math.max(0, Math.min(mark.value, remainingHp-extra, cap > 0 ? cap : Infinity));
    if (damage) { extra += damage; logs.push(mark.name+' +'+damage); }
  }
  if (!ratio || remainingHp <= extra) return extra;
  const bite = Math.min(remainingHp - extra, Math.max(1, Math.round(damage * ratio)));
  logs.push((hit.fangs ? '連牙亂舞・追牙 ' : '蒸氣跳擊 ') + bite);
  if (hit.fangs) hit.bite = bite;
  return extra + bite;
}

module.exports={onLandedHit,ownerActions,afterOwner,absorb,share,prepare,after};
