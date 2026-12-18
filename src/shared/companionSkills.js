'use strict';
const {definition,fail}=require('./ownedCompanions');
const {legacyEffects}=require('../services/companion/templates/skillEffects');
const {defaultLearnset}=require('../services/companion/templates/skillPlan');
const {category,compileTactical}=require('./companionTacticalSkills');
const {resolveSkillIcon}=require('./companionSkillIcons');
const MAX_SKILLS=4;
// Only these exact single-effect shapes are executable. Every other authoring
// combination remains visible in the library with a reason and cannot be equipped.
function compileSkill(skill){
  const unsupported=reason=>({supported:false,reason});
  if(!skill||!skill.name||!Number.isFinite(skill.cooldownMs)||skill.cooldownMs<0)return unsupported('名稱或冷卻尚未設定');
  if (['giftDice','midnightDice','bellShield'].includes(skill.personal)) {
    const shield = skill.personal === 'bellShield';
    return { name:skill.name, description:skill.description, cooldownMs:skill.cooldownMs, supported:true,
      category:shield?'support':'attack', kind:shield?'shield':'attack', personal:skill.personal, threshold:shield ? 0.55 : undefined };
  }
  const effects=legacyEffects(skill);
  if(effects.length!==1)return unsupported('目前先支援單項攻擊、治療或增傷效果');
  const e=effects[0],p=e.params||{};
  if(e.chance!==100||!['on_take_damage','on_cooldown_ready','on_attack','on_low_hp'].includes(e.trigger))return unsupported('此觸發機率／時機尚待接入');
  if(e.stackMode!=='highest'||e.maxStacks!==1)return unsupported('此疊加方式尚待接入');
  if(p.element&&p.element!=='none')return unsupported('此元素效果尚待接入');
  if(e.trigger==='on_take_damage'){
    const value=p.value;
    if(e.duration?.mode!=='instant'||e.condition?.type!=='always'||!Number.isFinite(value)||value<=0||
       [p.intScale,p.levelScale,p.minimum,p.interval,p.cap].some(v=>v!=null))return unsupported('受傷反應參數無效');
    const base={name:skill.name,description:skill.description,cooldownMs:skill.cooldownMs,supported:true};
    if(e.key==='companion_intercept'&&e.target==='owner'&&value<=100)return {...base,kind:'intercept',value,category:'support'};
    if(e.key==='companion_riposte'&&e.target==='enemy'&&value<=100)return {...base,kind:'riposte',multiplier:value,category:'attack'};
    return unsupported('尚未支援此受傷反應');
  }
  const tactical=compileTactical(skill,e);if(tactical)return tactical;
  if((p.element&&p.element!=='none')||p.interval!=null||p.cap!=null)return unsupported('元素、週期或上限參數尚待接入');
  const base={name:skill.name,description:skill.description||'',cooldownMs:skill.cooldownMs,supported:true,category:category({...skill,effects})};
  if(e.key!=='companion_heal'&&[p.intScale,p.levelScale,p.minimum].some(v=>v!=null))return unsupported('非治療效果的額外治療參數不適用');
  if(e.key==='companion_attack'&&e.target==='enemy'&&e.duration?.mode==='instant'&&e.condition?.type==='always'&&['on_cooldown_ready','on_attack'].includes(e.trigger)&&Number.isFinite(p.value)&&p.value>0)
    return {...base,kind:'attack',multiplier:p.value,scope:'enemy'};
  if(e.key==='companion_heal'&&e.target==='lowest_hp_owner_squad'&&e.duration?.mode==='instant'&&e.condition?.type==='target_hp_below'&&Number.isFinite(e.condition.value)&&e.condition.value>=0&&e.condition.value<=100&&['on_cooldown_ready','on_low_hp'].includes(e.trigger)){
    const values=[p.value??0,p.intScale??0,p.levelScale??0,p.minimum??1];
    if(values.every(n=>Number.isFinite(n)&&n>=0))return {...base,kind:'heal',threshold:e.condition.value/100,fixedHeal:values[0],healingIntScale:values[1],healingLevelScale:values[2],minimumHeal:values[3],scope:'owner_squad'};
  }
  if(e.key==='party_damage_up'&&e.target==='owner_squad'&&e.trigger==='on_cooldown_ready'&&e.duration?.mode==='seconds'&&e.duration.value>0&&e.condition?.type==='always'&&e.stackMode==='highest'&&Number.isFinite(p.value)&&p.value>0)
    return {...base,kind:'buff',value:p.value,durationMs:e.duration.value*1000,scope:'owner_squad'};
  return unsupported('此效果、對象、條件或疊加組合尚待接入');
}
function skillLoadoutView(c,template){
  template ??= require('./bossCompanions').plans[c.key] || require('./fiveStarCompanions').plans[c.key];
  const signature=template?.skill||definition(c.key).skill;
  const library=[{...signature,id:'signature'},...(template?.skillLibrary||[])];
  const plan=template?.learnset??defaultLearnset();
  const skills=library.map(skill=>{
    const rows=plan.filter(r=>r.skillId===skill.id);const unlockLevel=rows.length?Math.min(...rows.map(r=>r.level)):null;
    const iconUrl=resolveSkillIcon(c.key,skill.id,skill.iconUrl);
    const compiled={...compileSkill(skill),iconUrl};
    if(c.advanceStage) require('./companionAdvancement').enhanceSkill(c,skill.id,compiled);
    return {...skill,description:compiled.description ?? skill.description,cooldownMs:compiled.cooldownMs ?? skill.cooldownMs,iconUrl,category:compiled.category || category({...skill,effects:legacyEffects(skill)}),kind:compiled.kind||skill.kind,unlockLevel,learned:unlockLevel!==null&&unlockLevel<=c.level,supported:compiled.supported,unavailableReason:compiled.reason||'',runtime:compiled};
  }).sort((a,b)=>(a.unlockLevel??Infinity)-(b.unlockLevel??Infinity));
  const ids=Array.isArray(c.equippedSkillIds)?c.equippedSkillIds:['signature'];
  const equippedSkillIds=[...new Set(ids)].filter(id=>skills.some(s=>s.id===id&&s.learned&&s.supported)).slice(0,MAX_SKILLS);
  return {maxEquippedSkills:MAX_SKILLS,learnableSkills:skills,equippedSkillIds,equippedSkills:equippedSkillIds.map(id=>{const s=skills.find(s=>s.id===id);return {id:s.id,...s.runtime};})};
}
function equipSkills(c,ids,template){
  if(!Array.isArray(ids)||ids.length>MAX_SKILLS||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)fail('最多攜帶四個不同技能。');
  const {learnableSkills}=skillLoadoutView(c,template);
  for(const id of ids){const skill=learnableSkills.find(s=>s.id===id);if(!skill||!skill.learned)fail('尚未學會這個技能。');if(!skill.supported)fail(`${skill.name}：${skill.unavailableReason}`);}
  c.equippedSkillIds=[...ids];
}
module.exports={MAX_SKILLS,compileSkill,skillLoadoutView,equipSkills};
