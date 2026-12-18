'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {MongoMemoryServer}=require('mongodb-memory-server');
const {MongoClient}=require('mongodb');
const {SummonService}=require('../src/services/summon/summonService');
async function run(){
  const server=await MongoMemoryServer.create(); const client=new MongoClient(server.getUri());
  try{
    const db=client.db('summon_history_test'),orders=db.collection('summonOrders');
    const service=new SummonService({},async()=>db);
    const make=(player,n,when)=>{const operationId=randomUUID();return {_id:player+':'+operationId,playerId:player,operationId,
      pending:false,completedAt:new Date(when),currency:'gold',pool:'companions',count:1,result:{prizes:[{key:'egret',kind:'companion',shards:1}]},internalTestNumber:n};};
    const rows=Array.from({length:24},(_,i)=>make('same',i,1000+Math.floor(i/3)));
    const other=make('other',0,2000);
    await orders.insertMany([...rows,other,{...make('same',0,3000),pending:true,result:null},{...make('same',0,3000),error:'INSUFFICIENT_BALANCE',result:null}]);
    await orders.createIndex({playerId:1,completedAt:-1,_id:-1},{partialFilterExpression:{pending:false}});
    const first=await service.history('same');assert.equal(first.entries.length,10);assert.ok(first.next);
    const added=make('same',25,4000);await orders.insertOne(added);
    const second=await service.history('same',first.next),third=await service.history('same',second.next);
    const ordered=rows.sort((a,b)=>b.completedAt-a.completedAt||(a._id<b._id?1:-1));
    assert.deepEqual([...first.entries,...second.entries,...third.entries].map(r=>r.operationId),ordered.map(r=>r.operationId));
    assert.equal(third.next,null);assert.deepEqual(first.entries[0].prizes,[{kind:'companion',key:'egret',shards:1}]);
    assert.deepEqual(Object.keys(first.entries[0]).sort(),['completedAt','count','currency','operationId','pool','prizes'].sort());
    assert.equal((await service.history('same')).entries[0].operationId,added.operationId);
    assert.deepEqual(await service.history('empty'),{entries:[],next:null});
    for(const bad of [other.operationId,randomUUID(),{$gt:''},'']) await assert.rejects(service.history('same',bad),e=>e.code==='SUMMON_CURSOR');
    assert.equal((await service.history('other')).entries.length,1);
    // A real purchase through the service is visible once, including after a duplicate POST.
    await db.collection('progress').insertOne({playerId:'buyer',seasonKey:'s',inventory:[],pets:[]});
    await db.collection('wallets').insertOne({playerId:'buyer',gold:1_100_000});
    const checkout=new SummonService({transactionRepository:{grantCurrencyAtomic:async({playerId,currencyType,amount})=>db.collection('wallets').updateOne({playerId},{$inc:{[currencyType]:amount}})}},async()=>db,{
      ownership:()=>{},capacity:async()=>({cap:100}),prepare:async(_db,_sc,buckets)=>buckets.map((_,i)=>({kind:'gear',key:'gear-'+i,value:{itemType:'equipment',itemId:'gear-'+i,uuid:randomUUID()},display:{name:'測試裝備 '+i,tier:'D',label:'裝備'}}))});
    const order={currency:'gold',pool:'companions',count:11,expectedCost:1_000_000,operationId:randomUUID()};
    for (const currency of ['gold','diamond']) {
      await assert.rejects(checkout.purchase('buyer',{...order,currency}),{code:'SUMMON_COMPANION_LOCKED'});
    }
    assert.equal(await orders.countDocuments({playerId:'buyer'}),0);
    await db.collection('progress').updateOne({playerId:'buyer'},{$set:{ownedCompanions:{
      ...require('../src/shared/ownedCompanions').freshState(),villageEgretCompleted:true,villageEgretReceived:true
    }}});
    await assert.rejects(checkout.purchase('buyer',{...order,expectedCost:300_000}),e=>e.code==='SUMMON_PRICE_CHANGED');
    await assert.rejects(checkout.purchase('buyer',{...order,currency:'diamond',pool:'pets'}),e=>e.code==='SUMMON_CLOSED');
    assert.equal(await orders.countDocuments({playerId:'buyer'}),0);
    const [one,two]=await Promise.all([checkout.purchase('buyer',order),checkout.purchase('buyer',order)]);
    assert.deepEqual(one,two);const page=await checkout.history('buyer');assert.equal(page.entries.length,1);
    assert.deepEqual(page.entries[0].prizes,one.prizes);assert.equal(one.prizes[10].name,'測試裝備 10');
    assert.equal((await db.collection('wallets').findOne({playerId:'buyer'})).gold,100_000);
    await checkout.purchase('buyer',{...order,pool:'pets',count:1,expectedCost:100_000,operationId:randomUUID()});
    assert.equal((await db.collection('wallets').findOne({playerId:'buyer'})).gold,0);
    await db.collection('wallets').updateOne({playerId:'buyer'},{$set:{gold:30_000,diamond:3}});
    for(const legacy of [{currency:'gold',pool:'companions',count:1,cost:30_000},{currency:'diamond',pool:'pets',count:5,cost:1}]){
      const operationId=randomUUID(),key='buyer:'+operationId;
      await orders.insertOne({...legacy,_id:key,operationId,playerId:'buyer',poolKey:legacy.currency+'_'+legacy.pool,
        pending:true,seasonKey:'s',misses:0,awards:[{kind:'gear',key:'old',value:{uuid:randomUUID()},display:{name:'原訂單獎品'}}]});
      const result=await checkout.purchase('buyer',{...legacy,operationId});
      assert.equal(result.prizes[0].name,'原訂單獎品');
      assert.deepEqual(await checkout.purchase('buyer',{...legacy,operationId}),result);
    }
    const wallet=await db.collection('wallets').findOne({playerId:'buyer'});
    assert.equal(wallet.gold,0);assert.equal(wallet.diamond,2);
    const { rollGoldPetTier }=require('../src/services/summon/rewards');
    const tiers=Array.from({length:89},(_,i)=>rollGoldPetTier(limit=>{assert.equal(limit,89);return i;}));
    assert.equal(tiers.filter(t=>t==='D').length,60);
    assert.equal(tiers.filter(t=>t==='C').length,29);
    console.log('PASS stable pagination, isolation, legacy receipts, failed/pending exclusion, one charge and one 11-prize receipt after retry');
  }finally{await client.close(); await server.stop();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
