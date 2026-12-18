'use strict';
const { byMonster, shardItem } = require('../../shared/bossCompanions');
const { buildEnhanceGemEntry } = require('../../shared/inventoryStacking');
const { eligibleUnits } = require('../../shared/livingMonsterRewards');
const { encounterKey, grantInventoryBatch } = require('../realtime/normalLiveJournal');
const { toWebDrop } = require('./battleRewardView');

function roll(boss, random = Math.random) {
  if (random() * 100 >= boss.chance) return [];
  const quantity = boss.min + Math.floor(random() * (boss.max - boss.min + 1));
  return [buildEnhanceGemEntry(shardItem(boss), quantity, { source:'boss_companion', sourceRef:boss.name })];
}

async function grant(sc, boss, spawn, players) {
  const grants = players.map(({playerId,seasonKey}) => ({ playerId, seasonKey,
    id:'boss-shard:' + spawn + ':' + playerId, entries:roll(boss) }));
  const receipts = await grantInventoryBatch(sc, grants);
  return grants.flatMap(g => receipts[g.playerId][g.id].map(entry => ({playerId:g.playerId, entry})));
}

async function grantKillShards({sc,state,monster,zoneKey,perPidRewards,progressCache,rewardLines,discordId}) {
  const boss = byMonster.get(monster.id);
  if (!boss || !boss.sources.some(s => s.monsterId === monster.id && s.zone === zoneKey) || !monster.isBoss) return;
  const players = Object.entries(state.damageMap || {}).filter(([pid,r]) =>
    (r.damage > 0 || r.assist > 0 || (boss.group !== 'region' && r.taken > 0)) &&
    eligibleUnits(state,monster,zoneKey,pid) > 0
  ).map(([playerId]) => ({playerId,seasonKey:progressCache[playerId]?.seasonKey || state.seasonKey}));
  const spawn = state.normalLive?.encounterKey || encounterKey(zoneKey,monster.seq,state);
  const { MIDNIGHT } = require('../../shared/christmasBosses');
  if (zoneKey === MIDNIGHT) {
    const { SEASON_KEY } = require('../../shared/firstSnowQuests');
    const quests = sc.questService || sc.weeklyQuestService;
    await Promise.all(players.filter(p => p.seasonKey === SEASON_KEY).map(p =>
      quests.recordProgressBatch(p.playerId, { christmas_boss_clear: 1 }, { operationId: 'christmas-clear:' + spawn })
    ));
  }
  for (const {playerId,entry} of await grant(sc,boss,spawn,players)) {
    const reward = perPidRewards[playerId] ||= {gold:0,exp:0,drops:[]};
    const label = entry.itemName + ' ×' + entry.stackCount;
    reward.drops.push(label);
    (reward.dropEntries ||= []).push(toWebDrop(entry));
    if (playerId === discordId) rewardLines.push('討伐夥伴碎片：' + label);
  }
}
module.exports = { roll, grant, grantKillShards };
