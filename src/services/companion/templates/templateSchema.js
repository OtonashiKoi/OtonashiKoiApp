'use strict';
const {gameClassifications}=require('./gameClassifications');
const {legacyEffects,validateEffects}=require('./skillEffects');
const {validateSkillPlan}=require('./skillPlan');
const ATTRS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
const error = message => Object.assign(new Error(message), { status: 400, code: 'TEMPLATE_INVALID' });
function text(v, max, label, required = false) {
  if (typeof v !== 'string' || v.length > max || (required && !v.trim())) throw error(`${label}格式不符或超過 ${max} 字`);
  return v.trim();
}
function num(v, min, max, label, optional = true, integer = true) {
  if (v === null && optional) return null;
  if (!Number.isFinite(v) || (integer && !Number.isSafeInteger(v)) || v < min || v > max) throw error(`${label}必須為 ${min}～${max} ${integer ? '整數' : '數字'}`);
  return v;
}
function choice(v, list, label) { if (!list.includes(v)) throw error(`${label}選項無效`); return v; }
function image(v) {
  const value = text(v, 1200, '圖片網址');
  if (value && !/^https:\/\//.test(value) && !/^\/(?!\/)[a-zA-Z0-9_./%-]+$/.test(value)) throw error('圖片只接受 HTTPS 或站內絕對路徑');
  return value;
}
function rows(v, max, label) { if (!Array.isArray(v) || v.length > max) throw error(`${label}最多 ${max} 筆`); return v; }
function attributes(v) { return Object.fromEntries(ATTRS.map(k => [k, num(v?.[k], 0, 1000000, k)])); }
function skillParameters(v = {}) {
  return Object.fromEntries(Object.entries({cooldownMs:[0,3600000,true],multiplier:[0,100,false],threshold:[0,1,false],durationMs:[0,3600000,true],value:[0,10000,false],healingIntScale:[0,10000,false],healingLevelScale:[0,10000,false],minimumHeal:[0,1000000,true]})
    .map(([key,[min,max,integer]])=>[key,num(v?.[key]??null,min,max,key,true,integer)]));
}
function validateSkill(skill){
  return { ...(skill.iconUrl!==undefined?{iconUrl:image(skill.iconUrl)}:{}), name: text(skill.name, 100, '技能名稱'), kind: choice(skill.kind, ['attack','heal','buff'], '技能類型'),
      description: text(skill.description, 3000, '技能說明'), cooldownMs: num(skill.cooldownMs, 0, 3600000, '冷卻毫秒'),
      multiplier: num(skill.multiplier, 0, 100, '攻擊倍率', true, false), threshold: num(skill.threshold, 0, 1, '治療門檻', true, false),
      durationMs: num(skill.durationMs, 0, 3600000, '增益毫秒'), value: num(skill.value, 0, 10000, '效果值', true, false),
      healingIntScale: num(skill.healingIntScale, 0, 10000, '治療 INT 係數', true, false), healingLevelScale: num(skill.healingLevelScale, 0, 10000, '治療等級係數', true, false), minimumHeal: num(skill.minimumHeal, 0, 1000000, '最低治療量'),
      scope: choice(skill.scope, ['enemy','owner_squad'], '作用範圍'),effects:validateEffects(legacyEffects(skill)) };
}
function validateTemplate(input, itemIds) {
  if (!input || typeof input !== 'object') throw error('缺少模板');
  if(input.schemaVersion!==1)throw error('模板版本不支援');
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(input.key||''))throw error('角色代碼只能使用英數字、底線與連字號');
  const classes=gameClassifications();
  if(input.job && !classes.jobs.some(j=>j.name===input.job))throw error('請選擇遊戲現有且已開放的職業');
  if(input.role && !classes.roles.some(r=>r.name===input.role))throw error('請選擇遊戲現有定位');
  const skill = input.skill || {}; const images = input.images || {}; const acquire = input.acquire || {}; const retention = input.retention || {};
  const starDefault=input.stars===4?0.95:input.stars===5?1.05:1;
  if(skill.kind!=='attack' && skill.scope!=='owner_squad')throw error('治療與增益的作用範圍必須是主人與自己的夥伴');
  const recipes = rows(input.recipes, 80, '培養配方').map(r => {
    const seen = new Set();
    const materials = rows(r.materials, 30, '材料').map(m => {
      const itemId = text(m.itemId, 160, '材料道具 ID', true);
      if (!itemIds.has(itemId)) throw error(`材料不存在於本機道具庫：${itemId}`);
      if (seen.has(itemId)) throw error('同一配方不可重複加入相同材料，請合併數量'); seen.add(itemId);
      return { itemId, quantity: num(m.quantity, 1, 1000000000, '材料數量', false) };
    });
    const result = r.result || {};
    return { id: text(r.id, 100, '配方識別碼', true), name: text(r.name, 100, '配方名稱', true),
      kind: choice(r.kind, ['enhance','advance','skill','reset'], '培養類型'),
      fromStage: num(r.fromStage, 0, 100, '起始階段'), toStage: num(r.toStage, 0, 100, '目標階段'),
      requiredLevel: num(r.requiredLevel, 1, 10000, '等級門檻'), requiredAdvance: num(r.requiredAdvance??0, 0, 100, '所需進階階段'), limit: num(r.limit, 1, 100000, '次數上限'),
      gold: num(r.gold, 0, 1000000000, '金幣'), diamond: num(r.diamond, 0, 1000000000, '鑽石'), materials,
      result: { exp: num(result.exp, 0, 1000000000, '獲得經驗'), statusPoints: num(result.statusPoints, 0, 1000000, '獲得配點'),
        levelCap: num(result.levelCap, 1, 10000, '新等級上限'), skillLevel: num(result.skillLevel, 1, 1000, '技能等級'),
        attributes: attributes(result.attributes), skillParameters: skillParameters(result.skillParameters), unlockAdvancedArt: result.unlockAdvancedArt === true },
      notes: text(r.notes, 2000, '配方備註') };
  });
  if (new Set(recipes.map(r => r.id)).size !== recipes.length) throw error('配方識別碼不可重複');
  for (const r of recipes) if (r.fromStage !== null && r.toStage !== null && r.toStage <= r.fromStage) throw error('目標階段必須高於起始階段');
  return { schemaVersion: 1, status: 'draft', name: text(input.name, 100, '名稱', true), key: text(input.key, 80, '角色代碼', true),
    title: text(input.title, 120, '稱號'), job: text(input.job, 80, '職業'), role: text(input.role, 80, '定位'),
    stars: num(input.stars, 1, 10, '原生星級'), bagCapacity: num(input.bagCapacity, 1, 100, '背包容量'), maxLevel: num(input.maxLevel, 1, 10000, '初始等級上限'),
    baseAttributes: attributes(input.baseAttributes), notes: text(input.notes, 4000, '管理備註'),
    powerBalance: {hpMultiplier:num(input.powerBalance?.hpMultiplier??starDefault,0.1,3,'HP 係數',false,false),attackMultiplier:num(input.powerBalance?.attackMultiplier??starDefault,0.1,3,'攻擊係數',false,false),defenseMultiplier:num(input.powerBalance?.defenseMultiplier??starDefault,0.1,3,'防禦係數',false,false),reference:'same_level_attributes_equipment'},
    skill: validateSkill(skill), ...validateSkillPlan(input,validateSkill),
    images: { base: image(images.base), advanced: image(images.advanced), portrait: image(images.portrait), skillIcon: image(images.skillIcon), hideAdvancedUntilUnlocked: true },
    story: { bio: text(input.story?.bio, 10000, '背景故事'), quote: text(input.story?.quote, 1000, '角色台詞'),
      chapters: rows(input.story?.chapters, 30, '故事章節').map(c => ({ title: text(c.title, 120, '章節名稱', true), text: text(c.text, 10000, '章節內文'), requiredStage: num(c.requiredStage, 0, 100, '章節進階條件') })) },
    acquire: { source: text(acquire.source, 2000, '取得方式'), poolKey: text(acquire.poolKey, 100, '卡池代碼'), duplicatePolicy: 'independent' },
    retention: { body: true, ...Object.fromEntries(['level','advance','skill','equipment','bag'].map(k => [k, choice(retention[k], ['unset','keep','reset'], '跨季政策')])) },
    future: { affinity: 'coming_soon', gifts: 'coming_soon', bonds: 'coming_soon' }, recipes };
}
function readiness(t) {
  const missing = [];
  if (!t.job) missing.push('職業'); if (!t.skill.name || t.skill.cooldownMs === null) missing.push('技能設定');
  if (!t.images.base || !t.images.advanced) missing.push('基礎／進階立繪');
  if (!t.recipes.length) missing.push('培養配方');
  for (const r of t.recipes) {
    if ([r.requiredLevel,r.gold,r.diamond].includes(null)) missing.push(`${r.name}：門檻或費用`);
    if (r.kind === 'advance' && (r.fromStage === null || r.toStage === null)) missing.push(`${r.name}：進階階段`);
    if (!r.materials.length) missing.push(`${r.name}：未選材料`);
  }
  if (Object.values(t.retention).includes('unset')) missing.push('跨季規則');
  return missing;
}
module.exports = { validateTemplate, validateSkill, readiness, error };
