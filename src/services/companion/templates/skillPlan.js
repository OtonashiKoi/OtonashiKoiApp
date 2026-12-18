'use strict';
const DEFAULT_LEVELS=[1,5,10,20,30,40,50];
function defaultLearnset(){return DEFAULT_LEVELS.map(level=>({id:`learn-${level}`,level,skillId:level===1?'signature':null}));}
function validateSkillPlan(input,validateSkill){
  const fail=message=>{throw Object.assign(new Error(message),{status:400,code:'TEMPLATE_INVALID'});};
  const library=input.skillLibrary===undefined?[]:input.skillLibrary;
  const learnset=input.learnset===undefined?defaultLearnset():input.learnset;
  if(!Array.isArray(library)||library.length>50)fail('技能庫最多 50 招');
  if(!Array.isArray(learnset)||learnset.length>100)fail('學招表最多 100 筆');
  const ids=new Set(['signature']);const rowIds=new Set();const learned=new Set();
  const identifier=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
  const skills=library.map(s=>{if(!s||!identifier(s.id)||ids.has(s.id))fail('技能 ID 無效或重複');ids.add(s.id);const value=validateSkill(s);if(!value.name)fail('技能名稱不可留白');return {id:s.id,...value};});
  const plan=learnset.map(r=>{
    if(!r||!identifier(r.id)||rowIds.has(r.id))fail('學招節點 ID 無效或重複');rowIds.add(r.id);
    if(!Number.isInteger(r.level)||r.level<1||r.level>50)fail('學招等級必須為 1～50');
    const skillId=r.skillId===null||r.skillId===''?null:r.skillId;
    if(skillId!==null&&(!ids.has(skillId)||learned.has(skillId)))fail('學招技能不存在或已重複安排');
    if(skillId!==null)learned.add(skillId);
    return {id:r.id,level:r.level,skillId};
  });
  return {skillLibrary:skills,learnset:plan,maxEquippedSkills:4};
}
module.exports={defaultLearnset,validateSkillPlan};
