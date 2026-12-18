'use strict';
const {EFFECT_DEFINITIONS,TRIGGER_KEYS}=require('../../../shared/effectDefinitions');
const {EFFECT_NAME_ZH}=require('../../../shared/effectDisplayNames');
const {STAT_EFFECT_MAP}=require('../../../shared/effectEngine');
const {SUPPORTED_KEYS}=require('../../../shared/companionTacticalSkills');
const {ELEMENTS,ELEMENT_LABELS}=require('../../../shared/elementSystem');
const CATEGORIES={direct:'直接攻擊／治療',stat:'能力增減',party:'小隊支援',dot:'持續效果',control:'控制',defense:'防禦／護盾',reactive:'反應／回復',conditional:'條件效果',economy:'收益',proc:'機率觸發',reference:'其他既有效果'};
const TARGETS=[['self','施術夥伴自己'],['enemy','敵方單體'],['all_enemies','敵方全體'],['owner','主人'],['own_companion','自己的一位夥伴'],['lowest_hp_owner_squad','主人小隊中血量比例最低者'],['owner_squad','主人與自己的夥伴']];
const TRIGGERS=[['on_cooldown_ready','冷卻完成時自動施放'],...TRIGGER_KEYS.map(k=>[k,({passive:'被動常駐',on_battle_start:'戰鬥開始',on_battle_end:'戰鬥結束',on_attack:'攻擊時',on_hit:'命中時',on_crit:'暴擊時',on_kill:'擊殺時',on_take_damage:'受傷時',on_low_hp:'低血量時',on_evade:'閃避時',on_equip:'裝備時',on_unequip:'卸裝時',on_npc_event:'NPC 事件時',on_round_start:'回合開始',on_round_end:'回合結束'})[k]||k])];
const DURATIONS=[['instant','立即生效'],['seconds','秒'],['turns','回合'],['battle','整場戰鬥'],['permanent','永久'],['count','次數']];
const STACKS=[['highest','取最高值，不疊加'],['refresh','刷新時間'],['replace','新效果覆蓋'],['stack','可以疊加'],['ignore','已有時忽略']];
const CONDITIONS=[['always','無額外條件'],['self_hp_below','自身血量低於'],['target_hp_below','對象血量低於'],['self_hp_above','自身血量高於'],['target_hp_above','對象血量高於'],['target_is_boss','對象為 BOSS'],['target_has_debuff','對象有負面狀態']];
const PERCENT=new Set(['party_damage_up','crit_rate_up','crit_rate_down','hit_up','hit_down','dodge_up','dodge_down','block_chance_up','combo_up','stun_chance_up','execute_chance_up','execute_threshold_up']);
function effectCatalog(){
  const all=new Map(EFFECT_DEFINITIONS.map(d=>[d.key,d]));
  for(const key of [...Object.keys(EFFECT_NAME_ZH),...Object.keys(STAT_EFFECT_MAP)])if(!all.has(key))all.set(key,{key,category:key.startsWith('party_')?'party':'reference',referenceOnly:true});
  const definitions=[
    {key:'companion_attack',label:'直接攻擊',category:'direct',unit:'倍 ATK',legacy:true},
    {key:'companion_heal',label:'直接治療',category:'direct',unit:'固定 HP',legacy:true},
    ...[['companion_intercept','主人受傷時分攤','%'],['companion_riposte','受傷後反攻','倍 ATK'],['companion_self_heal','自身最大 HP 比例治療','%'],['companion_int_up','自身 INT 百分比提高','%'],['companion_regen','定時持續治療','固定 HP／跳'],['companion_cleanse','淨化一項可解除狀態','項'],['companion_exposed','揭露破綻（限自家傷害）','%']].map(([key,label,unit])=>({key,label,unit,category:'direct',legacy:false})),
    ...[...all.values()].map(d=>({key:d.key,label:EFFECT_NAME_ZH[d.key]||d.name||d.key,category:d.category,unit:STAT_EFFECT_MAP[d.key]?.mode==='mul'||PERCENT.has(d.key)||d.key.startsWith('party_')?'%':STAT_EFFECT_MAP[d.key]?'點':'依效果定義',legacy:d.key==='party_damage_up',reserved:d.reserved===true,referenceOnly:d.referenceOnly===true,equipmentOnly:!!d.sourceTypes&&!d.sourceTypes.includes('skill'),notes:d.notes||''}))
  ];
  const units={atk_down:'%',def_down:'%',hit_down:'點（命中數值）',damage_reduction:'%'};
  return {definitions:definitions.map(d=>({...d,unit:units[d.key]||d.unit,runtimeSupported:SUPPORTED_KEYS.includes(d.key)})),categories:Object.entries(CATEGORIES),targets:TARGETS,triggers:TRIGGERS,durations:DURATIONS,stacks:STACKS,conditions:CONDITIONS,elements:[['none','不指定'],...ELEMENTS.map(k=>[k,ELEMENT_LABELS?.[k]||k])]};
}
function legacyEffects(skill){
  if(Array.isArray(skill.effects))return skill.effects;
  if(!skill.name)return [];
  const kind=skill.kind;return [{id:'legacy-'+kind,key:kind==='attack'?'companion_attack':kind==='heal'?'companion_heal':'party_damage_up',target:kind==='attack'?'enemy':kind==='heal'?'lowest_hp_owner_squad':'owner_squad',trigger:kind==='heal'?'on_low_hp':'on_cooldown_ready',chance:100,
    duration:{mode:kind==='buff'?'seconds':'instant',value:kind==='buff'?(skill.durationMs??0)/1000:0},stackMode:'highest',maxStacks:1,condition:{type:kind==='heal'?'target_hp_below':'always',value:kind==='heal'?(skill.threshold??0.7)*100:null},
    params:{value:kind==='attack'?skill.multiplier:kind==='buff'?skill.value:0,intScale:kind==='heal'?skill.healingIntScale??2:null,levelScale:kind==='heal'?skill.healingLevelScale??3:null,minimum:kind==='heal'?skill.minimumHeal??1:null,element:'none',interval:null,cap:null}}];
}
function validateEffects(raw){
  const fail=m=>{throw Object.assign(new Error(m),{status:400,code:'TEMPLATE_INVALID'});};
  const catalog=effectCatalog();const ids=new Set();
  const number=(n,min,max,label,nullable=false)=>{if(n===null&&nullable)return null;if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)fail(`${label}無效`);return n;};
  const choice=(v,options,label)=>{if(!options.some(([key])=>key===v))fail(`${label}選項無效`);return v;};
  if(!Array.isArray(raw)||raw.length>30)fail('一個技能最多 30 項效果');
  return raw.map(e=>{
    if(!e||typeof e!=='object'||!catalog.definitions.some(d=>d.key===e.key))fail('未知的技能效果');
    if(typeof e.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(e.id)||ids.has(e.id))fail('效果 ID 無效或重複');ids.add(e.id);
    const p=e.params||{};const mode=choice(e.duration?.mode,DURATIONS,'持續方式');const type=choice(e.condition?.type,CONDITIONS,'觸發條件');
    if(['companion_attack','companion_heal'].includes(e.key)&&p.value!==null)number(p.value,0,e.key==='companion_attack'?100:1e9,'攻擊／治療數值');
    const maxStacks=number(e.maxStacks,1,99,'疊加上限');if(!Number.isInteger(maxStacks))fail('疊加上限必須為整數');
    return {id:e.id,key:e.key,target:choice(e.target,TARGETS,'效果對象'),trigger:choice(e.trigger,TRIGGERS,'觸發時機'),chance:number(e.chance,0,100,'觸發機率'),duration:{mode,value:['seconds','turns','count'].includes(mode)?number(e.duration.value,0.001,1000000,'持續時間／次數'):0},stackMode:choice(e.stackMode,STACKS,'疊加方式'),maxStacks,
      condition:{type,value:type.includes('_hp_')?number(e.condition.value,0,100,'血量條件'):null},
      params:{value:number(p.value??null,-1e9,1e9,'效果數值',true),intScale:number(p.intScale??null,0,10000,'INT 係數',true),levelScale:number(p.levelScale??null,0,10000,'等級係數',true),minimum:number(p.minimum??null,0,1e9,'最低治療量',true),element:choice(p.element??'none',catalog.elements,'元素'),interval:number(p.interval??null,0.001,1000000,'觸發間隔',true),cap:number(p.cap??null,0,1e9,'效果上限',true)}};
  });
}
module.exports={effectCatalog,legacyEffects,validateEffects};
