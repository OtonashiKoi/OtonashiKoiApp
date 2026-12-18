'use strict';
const SUPPORTED_KEYS=['companion_intercept','companion_riposte','companion_attack','companion_heal','party_damage_up','atk_multiplier_up','companion_int_up','damage_reduction','party_damage_reduction','atk_down','def_down','hit_down','companion_exposed','companion_self_heal','companion_regen','companion_cleanse'];
const CATEGORY_LABELS={self:'自己加成',attack:'攻擊技能',support:'隊友輔助',debuff:'敵方減益'};
function category(skill) {
  const effect = skill.effects?.[0];
  if (effect?.target === 'self') return 'self';
  if (effect?.key === 'companion_attack' || effect?.key === 'companion_riposte') return 'attack';
  return effect?.target === 'enemy' ? 'debuff' : 'support';
}
// Deliberately narrow execution contract: authoring any other combination remains disabled.
function compileTactical(skill,e){
  const p=e.params||{},condition=e.condition||{},seconds=e.duration?.mode==='seconds',instant=e.duration?.mode==='instant';
  if(e.trigger!=='on_cooldown_ready'||!['always','self_hp_below','target_hp_below','target_has_debuff'].includes(condition.type))return null;
  if(condition.type.includes('_hp_')&&(!Number.isFinite(condition.value)||condition.value<0||condition.value>100))return null;
  const base={name:skill.name,description:skill.description||'',cooldownMs:skill.cooldownMs,supported:true,category:category(skill),target:e.target,
    condition:condition.type,threshold:(condition.value??100)/100,value:p.value,durationMs:seconds?e.duration.value*1000:0};
  const noHeal=[p.intScale,p.levelScale,p.minimum].every(v=>v==null);
  const timed=seconds&&Number.isFinite(e.duration.value)&&e.duration.value>0&&Number.isFinite(p.value)&&p.value>0&&p.value<=100&&noHeal&&p.interval==null&&p.cap==null;
  if(timed&&['always','self_hp_below','target_hp_below'].includes(condition.type)){
    if(e.target==='self'&&['atk_multiplier_up','companion_int_up','damage_reduction'].includes(e.key))return {...base,kind:'buff',effectKey:e.key};
    if(e.target==='owner_squad'&&e.key==='party_damage_reduction')return {...base,kind:'buff',effectKey:'damage_reduction'};
    if(e.target==='enemy'&&condition.type==='always'&&['atk_down','def_down','hit_down','companion_exposed'].includes(e.key))return {...base,kind:'debuff',effectKey:e.key};
  }
  if(instant&&e.target==='self'&&e.key==='companion_self_heal'&&condition.type==='self_hp_below'&&noHeal&&p.interval==null&&p.cap==null&&p.value>0&&p.value<=100)
    return {...base,kind:'self_heal'};
  if(instant&&e.target==='self'&&e.key==='companion_heal'&&condition.type==='self_hp_below'&&p.interval==null&&p.cap==null){
    const values=[p.value??0,p.intScale??0,p.levelScale??0,p.minimum??1];
    if(values.every(v=>Number.isFinite(v)&&v>=0))return {...base,kind:'heal',fixedHeal:values[0],healingIntScale:values[1],healingLevelScale:values[2],minimumHeal:values[3]};
  }
  if(seconds&&e.key==='companion_regen'&&e.target==='lowest_hp_owner_squad'&&condition.type==='target_hp_below'&&p.interval>0&&e.duration.value/p.interval<=100&&Number.isInteger(e.duration.value/p.interval)&&p.cap==null){
    const values=[p.value??0,p.intScale??0,p.levelScale??0,p.minimum??1];
    if(values.every(v=>Number.isFinite(v)&&v>=0))return {...base,kind:'regen',intervalMs:p.interval*1000,fixedHeal:values[0],healingIntScale:values[1],healingLevelScale:values[2],minimumHeal:values[3]};
  }
  if(instant&&e.key==='companion_cleanse'&&e.target==='owner_squad'&&condition.type==='target_has_debuff'&&p.value===1&&noHeal&&p.interval==null&&p.cap==null)return {...base,kind:'cleanse'};
  return null;
}
module.exports={CATEGORY_LABELS,SUPPORTED_KEYS,category,compileTactical};
