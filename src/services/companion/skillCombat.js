'use strict';
const {definition}=require('../../shared/ownedCompanions');
const {compileSkill,skillLoadoutView}=require('../../shared/companionSkills');
const aura = require('./midnightAura');
const state=require('./tacticalState');
const traits=require('./advancementCombat');
const {supportChoice, attackBlock} = require('./skillEligibility');
function actorSkills(c){return Array.isArray(c.equippedSkills)?c.equippedSkills.slice(0,4):skillLoadoutView(c).equippedSkills;}
function skills(a){return Array.isArray(a.skills)?a.skills:[{id:'signature',...compileSkill(definition(a.key).skill)}];}
function ready(a,s,at){return s.supported&&(a.skillCooldowns?.[s.id]??a.skillReadyAt??0)<=at;}
function consume(a,s,at){
  a.skillCooldowns??=Object.fromEntries(skills(a).map(s=>[s.id,a.skillReadyAt]));
  a.skillCooldowns[s.id]=at+s.cooldownMs;a.lastSkillName=s.name;a.lastSkillId=s.id;a.lastSkillAt=at;
  a.skillReadyAt=Math.min(...skills(a).map(s=>a.skillCooldowns[s.id]??at));
}
function priority(s){return ['heal','self_heal'].includes(s.kind)?((s.threshold??1)<=.4?0:4):s.kind==='cleanse'||s.effectKey==='damage_reduction'?1:s.kind==='debuff'?2:3;}
function useSupport(actors,a,at,events,monster=null){
  if(a.isOwner||a.hp<=0)return null;
  for(const skill of skills(a).map((s,i)=>({s,i})).sort((x,y)=>priority(x.s)-priority(y.s)||x.i-y.i).map(v=>v.s)){
    if(!ready(a,skill,at)||skill.kind==='attack')continue;
    const choice = supportChoice(actors, a, skill, at, monster);
    if (choice.reason) continue;
    if(skill.kind==='shield'){
      const {target, value: initial} = choice;
      if(!traits.bell(actors,a,target,initial,skill.durationMs ?? 5000,skill.name,at,events))continue;
      if(a.advanceStage >= 2) state.heal(a,target,initial*.35,at,events,'雙鈴相應',actors);
      consume(a,skill,at);return skill;
    }
    if(['heal','self_heal','regen'].includes(skill.kind)){
      const {target, value} = choice;
      if(skill.kind==='regen'){
        target.regen=[{value,name:skill.name,iconUrl:skill.iconUrl,sourceId:a.id,intervalMs:skill.intervalMs,nextAt:at+skill.intervalMs,until:at+skill.durationMs}];
        state.record(events,a,at,'buff',value,`${skill.name} → ${target.name} 持續回復`,target.id);
      }else {
        const direct=skill.kind==='heal' && skill.target!=='self';
        const herbs=direct && a.key==='healer' && a.advanceStage>=4 ? (a.herbs||0) : 0;
        const healed=state.heal(a,target,value+herbs*target.maxHp*.08,at,events,skill.name,actors);
        if(!healed)continue;
        if(herbs)a.herbs=0;
        if(direct)traits.afterDirectHeal(actors,a,target,healed,at,events);
      }
      consume(a,skill,at);return skill;
    }
    if(skill.kind==='cleanse'){
      const {target: unit, effect} = choice;
      unit.statusEffects.splice(unit.statusEffects.indexOf(effect),1);
      if(a.key==='otonashi-wisteria-healer' && a.advanceStage>=2) traits.lesserBell(actors,a,unit,at,events);
      consume(a,skill,at);state.record(events,a,at,'cleanse',1,`${skill.name} → ${unit.name} 解除 ${effect.key}`,unit.id);return skill;
    }
    if(skill.kind==='debuff'){
      const store=state.targetStore(actors,a,monster),list=store.enemyDebuffs||[];
      store.enemyDebuffs=[...list.filter(b=>b.key!==skill.effectKey&&b.until>at),{key:skill.effectKey,value:skill.value,until:at+skill.durationMs,name:skill.name,sourceId:a.id}];
      consume(a,skill,at);state.record(events,a,at,'debuff',skill.value,`${skill.name} → ${monster.name}`,store.targetKey);return skill;
    }
    if(skill.kind==='buff'){
      const {key, targets} = choice;
      for(const target of targets){
        target.buffs=[...(target.buffs||[]).filter(b=>b.key!==key&&b.until>at),{key,name:skill.name,iconUrl:skill.iconUrl,value:skill.value,until:at+skill.durationMs,sourceId:a.id}];}
      consume(a,skill,at);state.record(events,a,at,'buff',skill.value,`${skill.name}・${key==='squad_damage'?'己方傷害 +'+skill.value+'%':'效果生效'}`);return skill;
    }
  }
  return null;
}
function useAttack(a,at){
  if(a.isOwner||a.hp<=0)return null;
  const skill=skills(a).find(s=>(s.kind==='attack'||s.kind==='riposte')&&!attackBlock(a,s)&&ready(a,s,at));
  if(skill?.kind==='riposte')a.riposteArmed=false;
  if(skill)consume(a,skill,at);return skill||null;
}
function intercept(team, beforeHp, result, at) {
  const loss = beforeHp - result.finalPlayerHp;
  if (!team || loss < 1 || result.finalPlayerHp <= 0) return;
  for (const guard of team) {
    if (guard.isOwner || guard.hp <= 1) continue;
    const skill = skills(guard).find(s => s.kind === 'intercept' && ready(guard,s,at));
    if (!skill) continue;
    const amount = Math.min(guard.hp - 1, Math.round(loss * skill.value / 100));
    if (!amount) continue;
    const link = aura.bond(team,guard);
    guard.hp -= aura.damageTaken(link,amount,at);
    aura.wounded(link,guard.hp,at);
    traits.onHurt(guard,at);
    if(guard.key==='maren' && guard.advanceStage>=2) {
      const heal=state.heal(guard,guard,guard.maxHp*.08,at,[],'回潮',team);
      if(heal)result.roundLogs.push(guard.name+'・回潮 +'+heal+' HP');
    }
    result.finalPlayerHp += amount;
    result.damageTaken = Math.max(0, (result.damageTaken || 0) - amount);
    result.roundLogs.push(guard.name + '・' + skill.name + ' 分攤 ' + amount + ' 傷害');
    consume(guard,skill,at);
    return true;
  }
}
module.exports={actorSkills,useSupport,useAttack,intercept};
