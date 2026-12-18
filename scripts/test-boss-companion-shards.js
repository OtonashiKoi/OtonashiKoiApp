'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { catalog, shardItem, shardCount } = require('../src/shared/bossCompanions');
const { createCompanionRepository } = require('../src/adapters/mongo/createCompanionRepository');
const { CompanionService } = require('../src/services/companion/companionService');

async function main() {
  const server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri(); process.env.MONGODB_DB_NAME = 'qa_boss_shards';
  const { getMongoDb, closeMongoClient } = require('../src/adapters/mongo/createMongoClient');
  const { roll, grantKillShards } = require('../src/services/battle/bossCompanionDrops');
  const { createMongoRepositories } = require('../src/adapters/mongo/createMongoRepositories');
  const { buildProgressResetUpdate } = require('../src/services/admin/seasonResetPolicy');
  const { AuctionService } = require('../src/services/auction/auctionService');
  const db = await getMongoDb(), repos = createMongoRepositories();
  const service = new CompanionService(createCompanionRepository(n=>db.collection(n)),{itemRepository:repos.itemRepository});
  const sc = {progressRepository:repos.progressRepository};
  const progress = db.collection('progress');
  try {
    assert.deepEqual(catalog.reduce((counts,r)=>(counts[r.group]++,counts),{region:0,world:0,event:0}),{region:0,world:4,event:4});
    await db.collection('items').insertMany([...require('../src/shared/bossCompanionWeapons').byItem.values()].map(s=>s.item));
    const accounts=['seller','buyer','helper','tank','idle','fallen'];
    for(const playerId of accounts) {
      await progress.insertOne({playerId,level:1,inventory:[],updatedAt:new Date().toISOString()});
      await db.collection('wallets').insertOne({playerId,gold:200,diamond:0});
    }
    const auction = new AuctionService(repos.progressRepository,repos.walletRepository,{resolveHighestTier:async()=>'S'},repos.transactionRepository);
    for (const b of catalog) {
      await db.collection('items').insertOne(shardItem(b));
      const playerId='test-'+b.key;
      const stack=(n,locked=false)=>({uuid:randomUUID(),itemId:b.shardId,itemName:b.name+'碎片',itemType:'material',stackCount:n,locked});
      const total=b.cost+b.stages.reduce((a,n)=>a+n,0);
      await progress.insertOne({playerId,level:1,inventory:[stack(2,true),stack(b.cost-1)],companionShards:{[b.key]:999}});
      const buy=(id=randomUUID())=>service.command(playerId,'synthesize',{key:b.key,confirm:true,operationId:id});
      await assert.rejects(buy(),/不足/);
      await progress.updateOne({playerId},{$push:{inventory:stack(total-b.cost+1)}});
      const op=randomUUID(); await Promise.all([buy(op),buy(op)]);
      await assert.rejects(buy(),/已持有/);
      const [c]=(await service.view(playerId)).roster;
      assert.ok(c.equipment.weapon?.uuid); assert.equal(c.shards,total-b.cost);
      await service.command(playerId,'deploy',{ids:[c.id],operationId:randomUUID()});
      for(let stage=1;stage<=6;stage++) {
        const operationId=randomUUID();
        const up=()=>service.command(playerId,'advance',{stage,companionId:c.id,operationId});
        const [next]=await Promise.all([up(),up()]);
        assert.equal(next.roster[0].advancement.stage,stage);
        const expectedArt = stage === 6 && b.advancedBossPortrait ? b.advancedBossPortrait : b.portrait;
        assert.equal(next.roster[0].avatarUrl,expectedArt);
        assert.equal(next.bossRecipes.find(r=>r.key===b.key).portrait,expectedArt);
        assert.equal((await service.deployedForBattle(playerId))[0].avatarUrl,expectedArt);
        assert.equal(next.roster[0].shards,b.stages.slice(stage).reduce((n,v)=>n+v,0));
      }
      await assert.rejects(service.command(playerId,'advance',{stage:7,companionId:c.id,operationId:randomUUID()}));
      await assert.rejects(service.command(playerId,'skills',{companionId:c.id,ids:[b.slug+'-lv50'],operationId:randomUUID()}));
      const { EXP_REQUIREMENTS } = require('../src/shared/progression');
      const exp = EXP_REQUIREMENTS.reduce((sum,n)=>sum+n,0);
      const receipt = randomUUID();
      await service.awardExp(playerId,[c.id],exp,receipt);
      await service.awardExp(playerId,[c.id],exp,receipt);
      const trained = (await service.view(playerId)).roster[0];
      assert.equal(trained.level,50);
      assert.equal(trained.statusPoints,49);
      assert.equal(trained.learnableSkills.filter(s=>s.learned&&s.supported).length,7);
      const ids=[b.slug+'-lv50',b.slug+'-lv30','signature',b.slug+'-lv5'];
      await service.command(playerId,'skills',{companionId:c.id,ids,operationId:randomUUID()});
      await service.command(playerId,'deploy',{ids:[c.id],operationId:randomUUID()});
      assert.deepEqual((await service.view(playerId)).roster[0].equippedSkillIds,ids);
      assert.deepEqual((await service.deployedForBattle(playerId))[0].equippedSkills.map(s=>s.id),ids);
      const old=await progress.findOne({playerId});
      for (const item of old.inventory) item.seasonPersistent = true;
      const kept=buildProgressResetUpdate(old, undefined, {persistentItemIds:new Set([b.shardId])}).$set;
      assert.equal(kept.inventory.length,0); assert.equal(kept.ownedCompanions.roster[0].appearanceStage,6); assert.equal(kept.ownedCompanions.roster[0].advanceStage,b.group==='region'?0:6);
      assert.equal(roll(b,()=>b.chance/100).length,0);
      for(const [random,expected] of [[0,b.min],[.999999,b.max]]) {
        let first=true; assert.equal(roll(b,()=>{ if(first){first=false;return 0;}return random; })[0].stackCount,expected);
      }
    }
    const boss=catalog.find(b=>b.slug==='slime-king');
    const context=b=>({sc,zoneKey:b.zone,monster:{id:b.monsterId,isBoss:true,seq:3},progressCache:{},discordId:'seller',
      rewardLines:[],perPidRewards:{}, state:{participants:accounts,killCount:{},normalLive:{encounterKey:'first-'+b.key},
      damageMap:{seller:{damage:1},helper:{assist:5},tank:{taken:12},idle:{},fallen:{damage:1,rewardHp:0}}}});
    const rng=Math.random;
    try {
      Math.random=()=>0;
      for(const b of [boss,catalog.find(c=>c.slug==='ribbon')]) {
        const ctx=context(b);
        await grantKillShards(ctx); await grantKillShards(ctx);
        for (const id of ['seller','helper','idle','tank','fallen']) {
          const eligible = ['seller','helper'].includes(id) || ['tank','fallen'].includes(id);
          assert.equal(shardCount((await progress.findOne({playerId:id})).inventory,b),eligible?b.min:0);
        }
      }
      const christmas = catalog.find(b => b.slug === 'ribbon');
      assert.deepEqual(christmas.sources.map(s=>s.monsterId),['christmas-midnight-maiden']);
      const low=context({...christmas,monsterId:'christmas-ribbon-maiden',zone:'event_boss_christmas_ribbon'});
      low.state.normalLive.encounterKey='christmas-low';
      await grantKillShards(low); assert.deepEqual(low.perPidRewards,{});
      assert.equal(shardCount((await progress.findOne({playerId:'seller'})).inventory,christmas),christmas.min);
      const removed = require('../src/shared/bossCompanionCatalog.json').filter(r=>r.group==='region');
      for (const region of removed) {
        const rejected=context(region); await grantKillShards(rejected); assert.deepEqual(rejected.perPidRewards,{});
        await assert.rejects(service.command('seller','synthesize',{key:'boss-'+region.slug,confirm:true,operationId:randomUUID()}));
      }
      await assert.rejects(service.command('seller','synthesize',{key:'boss-midnight',confirm:true,operationId:randomUUID()}));
      const ctx=context(boss); ctx.state.normalLive.encounterKey='miss-then-retry';
      Math.random=()=>.99; await grantKillShards(ctx);
      Math.random=()=>0; await grantKillShards(ctx);
      assert.equal(shardCount((await progress.findOne({playerId:'seller'})).inventory,boss),boss.min);
    } finally { Math.random=rng; }
    const inventory=(await progress.findOne({playerId:'seller'})).inventory;
    const listing=await auction.listItem({sellerId:'seller',itemUuid:inventory.find(i=>i.itemId===boss.shardId).uuid,currency:'gold',price:10,hours:1,quantity:1});
    await progress.updateOne({playerId:'buyer'},{$push:{inventory:{uuid:randomUUID(),itemId:boss.shardId,itemType:'material',stackCount:5,locked:true}}});
    await auction.buyItem('buyer',listing.id); await auction.buyItem('buyer',listing.id);
    assert.equal(shardCount((await progress.findOne({playerId:'seller'})).inventory,boss),boss.min-1);
    assert.equal(shardCount((await progress.findOne({playerId:'buyer'})).inventory,boss),1);
    await progress.updateOne({playerId:'buyer'},{$push:{inventory:{itemId:boss.shardId,uuid:randomUUID(),itemType:'material',stackCount:boss.cost-1}}});
    const buyer=await service.command('buyer','synthesize',{key:boss.key,confirm:true,operationId:randomUUID()});
    assert.equal(buyer.roster[0].key,boss.key); assert.equal(buyer.roster[0].shards,0);
    const escrow = db.collection('auctions');
    for (const [id,status,stackCount] of [['listed','active',3],['expired','expired',4],['sold','sold',5]]) {
      await escrow.insertOne({id,sellerId:'seller',status,item:{itemId:boss.shardId,uuid:'same',stackCount,itemType:'material'}});
    }
    const { seasonResetPlayer } = require('../src/services/admin/seasonResetService');
    const reset = () => seasonResetPlayer('seller',{runId:'qa',seasonKey:'qa-next'});
    await reset(); await reset();
    assert.equal(shardCount((await progress.findOne({playerId:'seller'})).inventory,boss),0);
    for (const id of ['listed','expired']) assert.equal((await escrow.findOne({id})).status,'season_cancelled');
    console.log('PASS 8 syntheses, 48 stage upgrades, concurrent retries, locked and traded stacks, season retention, independent drops and receipt replay');
  } finally { await closeMongoClient(); await server.stop(); }
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
