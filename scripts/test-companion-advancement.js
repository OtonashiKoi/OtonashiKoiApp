'use strict';
const assert = require('node:assert/strict');
const { MongoClient } = require('mongodb');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createCompanionRepository } = require('../src/adapters/mongo/createCompanionRepository');
const { CompanionService } = require('../src/services/companion/companionService');
const { CATALOG, createCompanion, freshState } = require('../src/shared/ownedCompanions');
const { actor } = require('../src/services/companion/squadCombat');
const { useSupport, useAttack, intercept } = require('../src/services/companion/skillCombat');
const { rollDice } = require('../src/services/companion/personalSkills');
const plans = require('../src/services/companion/skillPlans.json');
const { randomUUID } = require('node:crypto');
async function run() {
  const server = await MongoMemoryServer.create();
  const client = new MongoClient(server.getUri());
  try {
    const db = client.db('advancement_test');
    const service = new CompanionService(createCompanionRepository(name => db.collection(name)), {skillPlans:async()=>plans});
    for (const entry of CATALOG.filter(c => !c.shardId)) {
      const player = 'owner-'+entry.key;
      const c = createCompanion(entry.key); c.level=50;
      if(entry.job==='賭徒') c.equipment.weapon={weaponType:'dice',equipSlot:'weapon',equipStats:{}};
      const price = entry.stars===5?1:2;
      const state = freshState(); state.roster=[c]; state.deployed=[c.id];
      const coll = db.collection('progress');
      await coll.insertOne({playerId:player,ownedCompanions:state,inventory:[],companionShards:{[c.key]:0}});
      const buy=(stage,operationId=randomUUID())=>service.command(player,'advance',{companionId:c.id,stage,operationId});
      await assert.rejects(buy(1)); await coll.updateOne({playerId:player},{$set:{['companionShards.'+c.key]:6*price}});
      await assert.rejects(buy(2));
      let previous;
      for(let stage=0;stage<=6;stage++){
        if(stage){
          const id=randomUUID();
          await Promise.all([buy(stage,id),buy(stage,id)]);
          await assert.rejects(buy(stage));
        }
        const stored=(await service.view(player)).roster[0];
        assert.equal(stored.advancement.stage,stage);assert.equal(stored.shards,(6-stage)*price);
        const [unit]=await service.deployedForBattle(player);
        const a=actor(unit,player,0), target=actor(unit,player,0,true), events=[];
        target.maxHp=1000;target.hp=100;a.hp=a.maxHp;
        const signature=a.skills[0];
        assert.equal(a.advanceStage,stage);
        assert.equal(stored.advancement.details.length,6);
        const compiled=stored.learnableSkills.map(s=>s.runtime);
        if(stage % 2 === 1) {
          const row=require('../src/shared/companionAdvancementPlans')[c.key][stage-1];
          const changes=compiled.map((s,i)=>[s,previous[i]]).filter(([s,old])=>s[row.field]!==old[row.field]);
          assert.ok(changes.length, c.key+' stage '+stage+' must change a real skill');
          for(const [s,old] of changes) {
            const base=old[row.field]??(row.field==='durationMs' && s.kind==='shield'?5000:0);
            assert.ok(Math.abs(s[row.field]-base-row.delta)<1e-6);
          }
        }
        previous=compiled;
        if(['shield','heal','buff'].includes(signature.kind)){
          assert.equal(useSupport([target,a],a,300,events)?.id,'signature');
          if(signature.kind==='shield') assert.equal(target.bellShield.until,300+(signature.durationMs??5000));
          if(signature.kind==='heal') assert.equal(target.hp,100+Math.round(a.stats.int*signature.healingIntScale+a.level*signature.healingLevelScale));
          if(signature.kind==='buff') assert.equal(target.buffs[0].until,300+signature.durationMs);
        }else if(signature.kind==='intercept'){
          const result={finalPlayerHp:80,roundLogs:[]};intercept([a],100,result,300);assert.equal(result.finalPlayerHp,80+Math.round(20*signature.value/100));
        }else{
          a.riposteArmed=true;assert.equal(useAttack(a,300)?.id,'signature');
          if(signature.personal==='giftDice') assert.ok(Math.abs(rollDice('giftDice',()=>1,signature).multiplier-(2.3+(signature.pairBonus||0)+(signature.diceBonus||0)))<1e-9);
        }
        assert.equal(a.skillCooldowns.signature,300+signature.cooldownMs);
      }
      await assert.rejects(buy(7));
    }
    console.log('PASS eight companions, 48 persistent upgrades, retry/concurrency, costs, final cap and combat execution');
  } finally { await client.close();await server.stop(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
