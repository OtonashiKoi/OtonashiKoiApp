'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { byItem, byMonster } = require('../src/shared/bossCompanionWeapons');

async function main() {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB_NAME = 'isolated_companion_weapons';
  process.env.JWT_SECRET = 'isolated-companion-test-01234567890123456789';
  const { getMongoDb, closeMongoClient } = require('../src/adapters/mongo/createMongoClient');
  const { createGameProgress } = require('../src/domain/progress/createGameProgress');
  const { buildWorldBossChestPool } = require('../src/services/battle/worldBossChestWeights');
  const { ShopService } = require('../src/services/shop/shopService');
  const { EnhanceService } = require('../src/services/enhance/enhanceService');
  const { CompanionService } = require('../src/services/companion/companionService');
  const { createCompanionRepository } = require('../src/adapters/mongo/createCompanionRepository');
  const { createCraftingRepository } = require('../src/adapters/mongo/crafting/createCraftingRepository');
  const orig = Math.random;
  try {
    const db = await getMongoDb();
    await require('../src/services/access/seasonStateStore').activate('qa-companions');
    let monsters = [...byMonster.keys()].map(id=>({id,name:id,drops:[{itemId:'gem-s-tier',chance:23}]}));
    let items = [{id:'gem-s-tier',name:'S 階寶石',itemType:'consumable'}, ...monsters.map(m=>({
      id:'chest-'+m.id,name:'世界王寶箱',itemType:'consumable',effect:{type:'open_world_boss_chest',monsterId:m.id}
    }))];
    if (process.argv[2]) {
      const read = name => require('bson').deserialize(require('node:fs').readFileSync(
        require('node:path').join(process.argv[2],name+'.bson'))).rows;
      items = read('items'); monsters = read('monsters');
    }
    await db.collection('items').insertMany(items.filter(i=>!byItem.has(i.id)).concat([...byItem.values()].map(s=>s.item)));
    await db.collection('monsters').insertMany(monsters);
    const repos = require('../src/adapters/mongo/createMongoRepositories').createMongoRepositories();
    const shop = new ShopService(null,null,null,repos.progressRepository,null,repos.itemRepository,null);
    const forge = {engine:new EnhanceService(repos.progressRepository,repos.itemRepository),journal:createCraftingRepository({rollPercent:()=>99})};
    const companions = new CompanionService(createCompanionRepository(n=>db.collection(n)),{forge,itemRepository:repos.itemRepository});
    const playerId='chest-test', p=createGameProgress(playerId);
    p.level=50; p.seasonKey='qa-companions';
    await repos.progressRepository.save(p);
    await db.collection('wallets').insertOne({playerId,gold:100000,diamond:0});
    const get=()=>db.collection('progress').findOne({playerId});
    const lowId='christmas-ribbon-maiden', highId='christmas-midnight-maiden';
    assert.equal(byMonster.has(lowId),false);
    assert.equal(byItem.size,40);
    assert.deepEqual(byMonster.get(highId).map(d=>d.itemId),['d','c','b','a','s'].map(t=>'companion-weapon-midnight-'+t));
    if (process.argv[2]) {
      const low=monsters.find(m=>m.id===lowId);
      const materialPool=await buildWorldBossChestPool(shop,low);
      assert.deepEqual(materialPool.map(d=>d.itemId).sort(),['christmas-bell-shard','christmas-ribbon-spool']);
      const chest=items.find(i=>i.effect?.monsterId===lowId);
      const uuid=randomUUID();
      await db.collection('progress').updateOne({playerId},{$push:{inventory:{uuid,itemId:chest.id,itemName:chest.name,itemType:'consumable',itemEffect:chest.effect,stackCount:2}}});
      for (const [index,random] of [0,.999999].entries()) {
        Math.random=()=>random;
        const opened=await shop.useItem(playerId,uuid,'QA');
        assert.equal(opened.chestReward.rewardItemId,materialPool[index].itemId);
        assert.equal((await get()).inventory.find(i=>i.uuid===uuid)?.stackCount||0,1-index);
      }
      Math.random=orig;
    }
    const startCount=(await get()).inventory.filter(i=>i.source==='world_boss_chest').length;
    let opens=startCount;
    for(const [monsterId,exclusive] of byMonster) {
      const mon=monsters.find(m=>m.id===monsterId), chest=items.find(i=>i.effect?.type==='open_world_boss_chest'&&i.effect.monsterId===monsterId);
      const pool=await buildWorldBossChestPool(shop,mon), total=pool.reduce((n,d)=>n+d.chance,0);
      assert.deepEqual(pool.filter(d=>byItem.has(d.itemId)).map(d=>[d.itemId,d.chance]),exclusive.map(d=>[d.itemId,d.chance]));
      const uuid=randomUUID();
      await db.collection('progress').updateOne({playerId},{$push:{inventory:{uuid,itemId:chest.id,itemName:chest.name,itemType:'consumable',itemEffect:chest.effect,stackCount:5}}});
      for (const [index,drop] of exclusive.entries()) {
        const pos=pool.findIndex(d=>d.itemId===drop.itemId);
        const weight=pool.slice(0,pos).reduce((s,d)=>s+d.chance,0)+drop.chance/2;
        Math.random=()=>weight/total;
        const result=await shop.useItem(playerId,uuid,'QA'); Math.random=orig;
        assert.equal(result.chestReward.rewardItemId,drop.itemId);
        const saved=await get();
        assert.equal(saved.inventory.filter(i=>i.source==='world_boss_chest').length,++opens);
        assert.equal(saved.inventory.find(i=>i.uuid===uuid)?.stackCount||0,4-index);
      }
    }
    assert.equal(opens-startCount,40);
    const christmas=(await companions.grant('chest-test','boss-ribbon',randomUUID())).roster[0];
    assert.equal(christmas.equipment.weapon.itemId,'companion-weapon-midnight-d');
    assert.equal(christmas.weaponBinding.itemIds.length,5);
    const c=(await companions.grant(playerId,'boss-turtle',randomUUID())).roster.find(c=>c.key==='boss-turtle');
    await db.collection('progress').updateOne({playerId},{$set:{'ownedCompanions.roster.1.level':30},$push:{inventory:{uuid:'gems',itemId:'gem-s-tier',stackCount:20}}});
    const reward=(await get()).inventory.find(i=>i.itemId==='companion-weapon-turtle-s');
    const cmd=(act,args)=>companions.command(playerId,act,{companionId:c.id,operationId:randomUUID(),...args});
    await cmd('give',{uuid:reward.uuid,confirm:true});
    const req={uuid:reward.uuid,level:0,operationId:randomUUID()};
    const first=await cmd('enhance',req);
    assert.match(first.message,/強化成功/);
    await cmd('enhance',req);
    const equipped=(await cmd('equip',{uuid:reward.uuid})).roster.find(c=>c.key==='boss-turtle').equipment.weapon;
    assert.equal(equipped.enhanceLevel,1);assert(equipped.equipStats.vit>reward.equipStats.vit);
    assert.equal((await get()).inventory.find(i=>i.uuid==='gems').stackCount,18);
    assert.equal((await db.collection('wallets').findOne({playerId})).gold,94000);
    const fail=await cmd('enhance',{uuid:reward.uuid,level:1});assert.match(fail.message,/強化失敗/);
    assert.equal(fail.roster.find(c=>c.key==='boss-turtle').equipment.weapon.enhanceLevel,1);
    assert.equal((await get()).inventory.find(i=>i.uuid==='gems').stackCount,13);
    await db.collection('wallets').updateOne({playerId},{$set:{gold:0}});
    const before=await get();
    await assert.rejects(cmd('enhance',{uuid:reward.uuid,level:1}),/金幣不足/);
    assert.deepEqual((await get()).ownedCompanions,before.ownedCompanions);
    assert.deepEqual((await get()).inventory,before.inventory);
    console.log('PASS eight exclusive weapon pools, 40 exact single-item opens, transfer, equip, stored and worn gear enhancement, replay, fees and failure');
  } finally { Math.random=orig; await closeMongoClient(); await mongo.stop(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
