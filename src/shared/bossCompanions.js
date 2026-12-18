'use strict';
const rows = require('./bossCompanionCatalog.json');
const { trainingBySlug, skillPlan } = require('./bossCompanionTraining');
const settings = {
  region: { stars: 3, chance: 10, min: 2, max: 4, cost: 20, stages: [5,5,10,10,15,15] },
  world:  { stars: 4, chance: 15, min: 3, max: 7, cost: 30, stages: [10,10,15,15,20,20] },
  event:  { stars: 4, chance: 20, min: 4, max: 8, cost: 30, stages: [10,10,15,15,20,20] },
};
const worldSources = rows.filter(row => row.group !== 'region');
const worldShardIds = new Set(worldSources.map(source => 'boss-shard-' + source.slug));
const catalog = worldSources.filter(row => !row.advancedFormOf).map(row => ({
  ...row, name: row.companionName || row.name, ...settings[row.group], key: 'boss-' + row.slug, shardId: 'boss-shard-' + row.slug,
  job: '討伐夥伴', title: row.skillName, bio: row.description, color: row.group === 'region' ? '#86c7be' : '#edc473',
  skill: { name: row.skillName, description: row.description, cooldownMs: 7000, kind: 'attack',
    scope: 'enemy', multiplier: 1.35, iconUrl: '/rpg-icons/pixel-v1/' + row.icon + '.png' },
}));
const plans = Object.fromEntries(catalog.map(boss => [boss.key, skillPlan(boss)]));
const statNames = {str:'力量',agi:'敏捷',vit:'體力',int:'智力',dex:'靈巧',luk:'幸運'};
for (const boss of catalog) {
  const { primary, secondary } = trainingBySlug[boss.slug];
  boss.bio += ' 成長主屬性為'+statNames[primary]+'，副屬性為'+statNames[secondary]+'。每 5 級主屬性 +1，每 10 級副屬性 +1。';
}
const byKey = new Map(catalog.map(c => [c.key,c]));
const byShard = new Map(catalog.map(c => [c.shardId,c]));
const byMonster = new Map();
for (const source of worldSources) {
  if (source.dropsCompanionShards === false) continue;
  const companion = byKey.get('boss-' + (source.advancedFormOf || source.slug));
  byMonster.set(source.monsterId, companion);
  (companion.sources ||= []).push({ name:source.name, monsterId:source.monsterId, zone:source.zone });
  if (companion.dropsCompanionShards === false) {
    // Keep saved companion, skill and shard IDs while using the recruiting encounter.
    for (const key of ['monsterId','zone','location','portrait','portraitThumbnail']) companion[key] = source[key];
    companion.dropsCompanionShards = true;
  } else if (source.advancedFormOf) {
    companion.advancedBossPortrait = source.portrait;
    companion.location += '、' + source.location;
  }
}
function portraitFor(companion, owned) {
  const stage = owned?.advanceStage || 0;
  return stage >= 6 && companion.advancedBossPortrait ? companion.advancedBossPortrait : companion.portrait;
}
function shardItem(c) {
  return { id: c.shardId, name: c.name + '碎片', imageUrl: c.portrait, imageThumbnailUrl: c.portraitThumbnail || c.portrait,
    itemType: 'material', tier: c.group === 'region' ? 'A' : 'S', enabled: true, seasonPersistent: false, noPetGather: true,
    description: c.location + '討伐掉落。集滿 ' + c.cost + ' 片可在夥伴倉庫合成，也可交易或進階。未使用碎片於換季時清空。' };
}
function shardCount(inventory, c) {
  return inventory.reduce((sum,i) => sum + (i.itemId === c.shardId && !i.locked ? i.stackCount ?? 1 : 0), 0);
}
function consume(inventory, c, amount) {
  if (shardCount(inventory,c) < amount) require('./ownedCompanions').fail(c.name + '可使用的碎片不足。');
  for (let i = inventory.length - 1; i >= 0 && amount > 0; i--) {
    const entry = inventory[i];
    if (entry.itemId !== c.shardId || entry.locked) continue;
    const count = entry.stackCount ?? 1, used = Math.min(count, amount);
    amount -= used;
    if (count === used) inventory.splice(i,1);
    else entry.stackCount = count - used;
  }
}
function shardRecipes(inventory, roster) {
  return catalog.map(c => {
    const owned = roster.find(r => r.key === c.key);
    return { key:c.key, name:c.name, stars:c.stars, portrait:portraitFor(c,owned), shardId:c.shardId,
    location:c.location, source: c.sources.map(s => s.name).join('、'), chance:c.chance, min:c.min, max:c.max, cost:c.cost,
    owned:owned?.id || null, quantity:shardCount(inventory,c), skill:c.skillName, description:c.description };
  });
}
const stages = ['專屬技攻擊倍率增加 15 個百分點。','專屬技冷卻縮短 0.5 秒。','專屬技攻擊倍率增加 20 個百分點。',
  '專屬技冷卻縮短 0.5 秒。','專屬技攻擊倍率增加 25 個百分點。','專屬技攻擊倍率增加 30 個百分點。'];
function advancementPlan(c) {
  return stages.map((description,i) => {
    const trait = i === 1 ? c.traits[0] : i === 5 ? c.traits[1] : i === 3 && c.slug === 'rabbit' ? '未滿五戳的蒸氣爆發，保留一戳帶到下一籠。' : null;
    if (trait) return {title:c.skillName,scope:'專屬特性',description:trait + (i === 5 && c.advancedBossPortrait ? ' 解鎖六階特殊突破。' : '')};
    return ({ title:c.skillName, scope:'第 ' + (i+1) + ' 階', description,
    match:'signature',field:i===1||i===3?'cooldownMs':'multiplier',delta:[.15,-500,.20,-500,.25,.30][i] });
  });
}
// Record the last level whose intrinsic bonuses were applied. Older saves have
// only allocated/random attributes, so the first read can safely derive the difference.
function applyGrowth(c) {
  const boss = byKey.get(c.key);
  if (!boss || c.bossGrowthLevel === c.level) return c;
  const {primary,secondary} = trainingBySlug[boss.slug];
  const initialPrimaryBonus = boss.group === 'region' ? 3 : 4;
  const prior = c.bossGrowthLevel || 0;
  const attributes = {...c.attributes};
  attributes[primary] += (prior ? 0 : initialPrimaryBonus) + Math.floor(c.level/5) - Math.floor(prior/5);
  attributes[secondary] += (prior ? 0 : initialPrimaryBonus - 1) + Math.floor(c.level/10) - Math.floor(prior/10);
  return {...c,attributes,bossGrowthLevel:c.level};
}
module.exports = { plans, portraitFor, applyGrowth, catalog, worldShardIds, byKey, byShard, byMonster, shardItem, shardCount, consume, shardRecipes, advancementPlan };
