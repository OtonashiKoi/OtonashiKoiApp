'use strict';
const aura = require('./midnightAura');
const {randomUUID}=require('crypto');
// Explicitly excludes controls, seals, boss mechanics and permanent effects.
const CLEANSE_KEYS=new Set(['poison','burn','bleed','shock_dot','curse_dot','atk_down','def_down','hit_down','hit_rate_down','agi_down']);
function active(e,at){return Number(e.until)>at;}
function maximum(a,key,at){return Math.max(0,...(a.buffs||[]).filter(b=>b.key===key&&active(b,at)).map(b=>b.value));}
function adjustedStats(a,at){return {...a.stats,atk:a.stats.atk*(1+maximum(a,'atk_multiplier_up',at)/100),int:a.stats.int*(1+maximum(a,'companion_int_up',at)/100)};}
function monsterKey(m){return String(m.id??m.name)+':'+String(m.seq??'');}
function targetStore(actors,a,monster){
  const owner=actors.find(t=>t.ownerId===a.ownerId&&t.isOwner)||actors.find(t=>t.ownerId===a.ownerId);
  const key=monsterKey(monster);if(owner.targetKey!==key){owner.targetKey=key;owner.enemyDebuffs=[];}return owner;
}
function immune(monster,key){
  // Boss immunity also applies to debuffs originating from deployed companions.
  return monster.isBoss||monster.calc?.isBoss||monster.boss||monster.debuffImmune===true||monster.calc?.debuffImmune===true||
    (monster.immuneEffects||[]).includes(key)||(monster.debuffImmunities||[]).includes(key);
}
function debuffs(actors,a,at,monster){return (targetStore(actors,a,monster).enemyDebuffs||[]).filter(b=>active(b,at)&&!immune(monster,b.key));}
function monsterStats(actors,a,at,monster,base=monster.calc){
  const list=debuffs(actors,a,at,monster);const max=key=>Math.max(0,...list.filter(b=>b.key===key).map(b=>b.value));
  return {...base,atk:Math.max(0,Math.round(base.atk*(1-max('atk_down')/100)*(1+maximum(a,'boss_wind_risk',at)/100))),
    def:Math.max(0,(base.def||0)*(1-max('def_down')/100)),flatDef:Math.max(0,(base.flatDef??base.def??0)*(1-max('def_down')/100)),
    pctDef:Math.max(0,(base.pctDef||0)*(1-max('def_down')/100)),hit:Math.max(0,(base.hit||0)-max('hit_down'))};
}
function exposed(actors,a,at,monster){return Math.max(0,...debuffs(actors,a,at,monster).filter(b=>b.key==='companion_exposed').map(b=>b.value));}
function removable(e,at,round){
  if(!CLEANSE_KEYS.has(e.key)||e.uncleansable||e.params?.uncleansable||e.dispellable===false||e.sourceType==='boss_mechanic')return false;
  const mode=e.remaining?.mode||e.duration?.mode;
  if(mode==='permanent'||mode==='battle')return false;
  if(e.expiresAt!=null&&Number(e.expiresAt)<=at)return false;
  if(Number.isFinite(e.remaining?.value)&&e.remaining.value<=0)return false;
  const turns=Number(e.params?.duration);
  if(Number.isFinite(turns)&&round>Number(e.appliedAt||1)+turns)return false;
  return true;
}
function cleanable(a,at){return (a.statusEffects||[]).filter(e=>removable(e,at,Number(a.result?.nextRound||1)));}
function record(events,a,at,kind,value,text,targetId=null){events.push({id:randomUUID(),at,actorId:a.id,name:a.name,kind,value,text,targetId});}
function heal(a,target,value,at,events,name,team,alreadyScaled=false){
  const link = aura.bond(team,a);
  const scale = link && !a.isOwner && !alreadyScaled ? 1.25 : 1;
  value = Math.min(target.maxHp-target.hp, Math.max(0,Math.round(value*scale)));
  if (value <= 0) return 0;
  target.hp += value;
  a.healing += value;
  record(events,a,at,'heal',value,`${name} → ${target.name} +${value}`,target.id);
  aura.support(link,at);
  return value;
}
function pulse(actors,at,events){
  for(const t of actors){
    if(t.hp<=0){t.regen=[];continue;}
    for(const r of t.regen||[]){const source=actors.find(a=>a.id===r.sourceId&&a.ownerId===t.ownerId);if(!source)continue;
      while(r.nextAt<=at&&r.nextAt<=r.until){heal(source,t,r.value,r.nextAt,events,r.name,actors,r.alreadyScaled);r.nextAt+=r.intervalMs;}
    }
    t.regen=(t.regen||[]).filter(r=>r.nextAt<=r.until);
  }
}
module.exports={maximum,adjustedStats,monsterKey,targetStore,immune,debuffs,monsterStats,exposed,cleanable,record,heal,pulse};
