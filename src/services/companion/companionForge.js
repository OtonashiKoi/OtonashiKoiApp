'use strict';
const { ENHANCE_GEMS, MAX_ENHANCE_LEVEL, getEnhanceCost } = require('../../shared/enhanceConfig');
const { requireCompanion, fail } = require('../../shared/ownedCompanions');
const { serialize, deserialize } = require('bson');
const season = require('../access/seasonStateStore');

function quote(engine, progress, gear) {
  const level = gear.enhanceLevel || 0;
  if (!(gear.tier in ENHANCE_GEMS) || level >= MAX_ENHANCE_LEVEL || !engine._buildEnhancePreview(gear,gear.tier,level)) return null;
  const cost = getEnhanceCost(gear.tier,level);
  return { ...cost, successRate:engine.effectiveSuccessRate(progress,cost.successRate), level };
}

async function enhance(service, playerId, input) {
  const {journal,engine} = service.forge || {};
  if (!journal || !/^[\w:-]{8,180}$/.test(input.operationId || '') || !Number.isInteger(input.level)) fail('無效的裝備強化請求。');
  const id = 'companion-forge:'+playerId+':'+input.operationId;
  const recipeId = JSON.stringify([input.companionId,input.uuid,input.level]);
  await journal.recoverPlayerOperations(playerId);
  const previous = await journal.findPlayerTransaction(playerId,id);
  if (previous) {
    if (previous.recipeId !== recipeId) fail('操作識別碼已用於不同裝備。');
    return previous.message;
  }
  const progress = await service.repo.read(playerId);
  if (!progress?.ownedCompanions) fail('找不到夥伴。');
  const state = deserialize(serialize(progress.ownedCompanions));
  const c = requireCompanion(state,input.companionId);
  const gear = [...c.inventory,...Object.values(c.equipment)].find(i=>i && i.uuid===input.uuid);
  if (!gear || gear.itemType !== 'equipment') fail('找不到這位夥伴的裝備。');
  if (service.battleActive(playerId) || state.battle?.status==='active') fail('戰鬥中無法強化夥伴裝備。');
  const cost = quote(engine,progress,gear);
  if (!cost || cost.level !== input.level) fail('裝備強化等級已變更或已達上限。');
  const gemId = ENHANCE_GEMS[gear.tier];
  const inventory = (progress.inventory || []).map(i=>({...i}));
  if (engine._countGemsInInventory(inventory,gemId)<cost.gemsRequired) fail('對應品階的強化寶石不足。');
  const expectedSeasonKey = progress.seasonKey || season.getActiveKey();
  const transaction = { id, playerId, seasonKey:expectedSeasonKey, recipeId, quantity:1 };
  const success = await journal.reserveCraftOutcome(transaction,cost.successRate);
  engine._consumeGemsFromInventory(inventory,gemId,cost.gemsRequired);
  if (success) {
    engine._applyEnhanceStats(gear,gear.tier);
    gear.enhanceLevel = cost.level+1;
    gear.itemName = gear.itemName.replace(/ \+\d+$/, '')+' +'+gear.enhanceLevel;
  }
  state.revision++;
  const message = success ? '強化成功，'+gear.itemName : '強化失敗，裝備維持 +'+cost.level+'。';
  try {
    const result = await journal.executeCraftAtomic({playerId,expectedSeasonKey,expectedUpdatedAt:progress.updatedAt,
      nextInventory:inventory, goldCost:cost.goldRequired, transaction:{...transaction,greatSuccess:success,message},
      companionChange:{guard:{ownedCompanions:progress.ownedCompanions,inventory:progress.inventory || []},next:state}});
    if (!result.ok) fail('背包資料已更新，請重試。');
    return result.transaction?.message || message;
  } catch (error) {
    if (error.code==='INSUFFICIENT_CRAFTING_GOLD') fail('強化所需金幣不足。');
    throw error;
  }
}
module.exports = {quote,enhance};
