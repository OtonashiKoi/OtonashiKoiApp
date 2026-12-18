"use strict";
// Run against the isolated copy of the game catalog with no external integrations.
const assert = require("node:assert/strict");
if (!/^mongodb:\/\/127\.0\.0\.1[:/]/.test(process.env.MONGODB_URI||"") || !/^potion_stage/.test(process.env.MONGODB_DB_NAME||"")) throw Error("isolated potion_stage database required");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const { grantKillCurrencyAndExp } = require("../src/services/battle/grantKillCurrencyAndExp");
const { calcPlayerStats } = require("../src/shared/combatStats");
const { starterCount } = require("../src/shared/seasonPotions");
const { spawnState } = require("../src/shared/encounterGroup");
const { createServiceContext } = require("../src/services/createServiceContext");
const reports = require("../src/services/battle/battlePresentation");
reports._announceLevelMilestone = async () => {};
async function main() {
  let seed=48113; Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const sc=createServiceContext(), zone="beginner", at=Date.now();
  const monsters=(await sc.monsterService.listMonsters({zone})).filter(m=>m.zone===zone&&!m.isBoss&&!m.allZones);
  assert.equal(monsters.length,4);
  for (const party of [1,2]) {
    let survived=0, fights=0, used=0, gold=0;
    for(let g=0;g<10;g++) {
      const ids=Array.from({length:party},(_,i)=>`potion-sim-${at}-${party}-${g}-${i}`);
      for(const id of ids) await sc.playerService.ensurePlayer(id,id);
      const openingGold=await Promise.all(ids.map(async id=>(await sc.walletRepository.findByPlayerId(id))?.gold||0));
      for(let n=0;n<10;n++) {
        let weight=Math.random()*monsters.reduce((sum,m)=>sum+m.spawnRate,0);
        const monster=monsters.find(m=>(weight-=m.spawnRate)<0)||monsters.at(-1);
        let now=Date.now(),state=spawnState({activeMonsterSeq:monster.seq,normalLiveSpawnAt:now,participants:[],damageMap:{},killCount:{[monster.id]:n+1}},monster);
        const service=Object.create(sc.monsterService);
        service.getState=async()=>structuredClone(state);
        service.saveStateIfActiveMonster=async(s,z,seq,hp)=>{if(seq!==monster.seq||state.currentHp!==hp)return false;state=structuredClone(s);return true;};
        const local={...sc,monsterService:service,liveSettlementRepository:null,questService:null,weeklyQuestService:null};
        const engine=new NormalLiveCombat({auto:false,now:()=>now,scene:new ZoneCombatScene({now:()=>now,emit:()=>{}}),emit:()=>{}});
        engine.settleKill=async(room,s)=>{
          await grantKillCurrencyAndExp({sc:local,state:s,monster,zoneKey:zone,discordId:ids[0],displayName:ids[0],session:{},rewardLines:[],totalDamage:0});
          engine.finishRoom(room,s,"win");
        };
        const pending=[];
        for(const id of ids) {
          const p=await sc.progressRepository.findByPlayerId(id);
          const stats=calcPlayerStats(p.attributes,p.equipment,[],[],{zone});
          if(n===0){assert.equal(p.level,1);assert.equal(stats.maxHp,225);assert.equal(starterCount(p),5);}
          const promise=engine.join({sc:local,zone,monster,stats,actorId:id,actorName:id,monsterStats:monster.calc,
            options:{playerName:id,playerLevel:p.level,equipped:p.equipment,inventory:p.inventory,monsterEquipped:monster.equipment||{},monsterElement:monster.element,monsterElementLevel:monster.elementLevel,encounterCount:state.encounterCount,encounterUnitHp:monster.calc.maxHp}});
          promise.catch(()=>{});pending.push(promise);await engine.queues.get(zone);
        }
        for(let t=0;t<4500&&engine.players.size;t++){now+=100;await engine.advance(zone);}
        assert.equal(engine.players.size,0);
        for(const result of await Promise.all(pending)){fights++;survived+=Number(result.finalPlayerHp>0&&result.outcome==="win");}
      }
      for(const [i,id] of ids.entries()){used+=5-starterCount(await sc.progressRepository.findByPlayerId(id));gold+=((await sc.walletRepository.findByPlayerId(id))?.gold||0)-openingGold[i];}
    }
    console.log(JSON.stringify({party,groups:10,playerFights:fights,survived,used,receivedGold:gold,equivalentCost:used*40,share:used*40/gold}));
    assert(survived/fights>=0.9);assert(gold>0&&used*40/gold<=0.2);
  }
}
main().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1);});
