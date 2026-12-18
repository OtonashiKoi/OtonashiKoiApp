'use strict';

// Weights are item weights in the existing chest draw, not percentages or a second draw.
const tiers = ['D', 'C', 'B', 'A', 'S'];
const weights = [5, 8, 9, 6, 2];
const retiredItemIds = new Set(tiers.map(tier => 'companion-weapon-ribbon-' + tier.toLowerCase()));
const rows = [
  ['turtle', 'event-island-turtle', '島背潮甲', 'shield', 'mace_1h', 'vit', '回潮', [4,6,8,10,12], n => '退潮時回復本輪分攤傷害的'+n+'%，最多自身生命上限的5%。'],
  ['elder', 'dragon-king-boss', '焚天逆鱗', 'dragon', 'axe_2h', 'str', '穿鱗', [5,8,11,15,20], n => '第二口雷焰額外穿透剩餘防禦的'+n+'%。'],
  ['slime-king', 'elite-daishi-king', '蓄雷王冠', 'crown', 'staff_1h', 'int', '麻痺電光', [3,4,5,6,8], n => '膠盾受擊後的落雷使敵人5秒內首次直接命中主人的傷害降低'+n+'%。'],
  ['fang', '0393acee-9851-4bcb-a8f5-fdb60a9968f1', '獄焰牙套', 'wolf', 'dagger', 'agi', '夾擊', [10,15,20,25,30], n => '追牙留下4秒牙印，主人主攻命中同一目標時追加追牙傷害的'+n+'%。'],
  ['hutao', 'event-northwind-hutao', '四風雀牌', 'card', 'dice', 'luk', '和牌護身', [1,1.5,2,2.5,3], n => '主人和牌一擊獲得4秒護盾，盾量為主人生命上限的'+n+'%。'],
  ['steel', 'metal-steel-crown', '爐心鋼槌', 'hammer', 'mace_2h', 'str', '洩壓', [.2,.4,.6,.8,1], n => '過載重擊後的散熱時間縮短'+n+'秒。'],
  ['rabbit', 'event-mantou-rabbit', '五戳蒸籠', 'meat', 'dagger', 'agi', '添柴', [.4,.8,1.2,1.6,2], n => '開籠後可集滿五戳的時間延長'+n+'秒。'],
  ['midnight', 'christmas-midnight-maiden', '午夜銀鈴', 'bell', 'staff_1h', 'int', '報時追擊', [20,30,40,50,60], n => '主人滿血時拆禮留下5秒鈴印，主人下次主攻命中追加少女攻擊力的'+n+'%。'],
];
const byItem = new Map(), byOwner = new Map(), byMonster = new Map(), combatTypes = new Map();
const primary = [5,8,12,17,24];
for (const [slug, monster, name, icon, type, stat, trait, values, describe] of rows) {
  const owner = 'boss-' + (slug === 'midnight' ? 'ribbon' : slug);
  const drops = [];
  const weaponType = 'boss_' + slug.replaceAll('-', '_');
  combatTypes.set(weaponType, { family:type, stat });
  const binding = byOwner.get(owner) || {type:weaponType, label:name, itemIds:[]};
  if (byOwner.has(owner)) binding.label += '／' + name;
  for (const [index, tier] of tiers.entries()) {
    const id = 'companion-weapon-' + slug + '-' + tier.toLowerCase();
    const item = {id, name, tier, itemType:'equipment', equipSlot:'weapon', weaponType,
      isTwoHanded:['axe_2h','mace_2h','dice'].includes(type), atkStat:stat, equipStats:{[stat]:primary[index]},
      description:trait+'・'+describe(values[index]), imageUrl:'/rpg-icons/pixel-v1/'+icon+'.png',
      companionOnly:owner, enabled:true, noPetGather:true, enhanceLevel:0};
    byItem.set(id, {item, value:values[index], slug, trait});
    binding.itemIds.push(id);
    drops.push({itemId:id,itemName:name,chance:weights[index]});
    if (!binding.starterId) binding.starterId=id;
  }
  byOwner.set(owner,binding);
  byMonster.set(monster,drops);
}

function equippedTrait(actor, slug) {
  const spec = byItem.get(actor.equipment?.weapon?.itemId);
  return spec?.slug === slug && spec.item.companionOnly === actor.key ? spec.value : 0;
}
module.exports = { byItem, byOwner, byMonster, combatTypes, equippedTrait, retiredItemIds };
