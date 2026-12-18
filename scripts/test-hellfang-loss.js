"use strict";
const assert = require("node:assert/strict");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const { recoverNormalLive } = require("../src/services/realtime/normalLiveRecovery");
const { createProgressReceiptLedger } = require("../src/adapters/mongo/progressReceiptLedger");
const book = require("../src/services/realtime/hellfangBestiary");
const wolf = require("../src/services/realtime/hellfangLiveCombat");
const zone = wolf.ZONE;
const original = Math.random;
const stats = { atk:1000,maxHp:100000,str:50,agi:40,vit:30,int:10,dex:100,luk:0,level:65,hit:100,
  dodge:0,crit:0,combo:0,def:0,flatDef:0,dmgMin:1,dmgMax:1,weaponType:"sword" };
const monster = { id:"wolf",seq:1,name:"狼王",zone,isBoss:true,entryFee:0,
  calc:{...stats,atk:315,agi:20,maxHp:4000000,flatDef:30,def:70} };

async function play() {
  let now=1000;
  let state=wolf.ensureParts({activeMonsterSeq:1,normalLiveSpawnAt:now,currentHp:4000000,damageMap:{},participants:[]},4000000);
  state.worldBossPartsHp={...state.worldBossPartsHp,head:1500};
  state.currentHp=3201500;
  const boss={getConfig:async()=>({enabled:true}),getConfigWithStatus:async()=>({status:{canChallenge:true}}),
    resolvePhase:()=>({phase:1,atkMultiplier:1,defMultiplier:1}),startBossBattleIfNeeded:async()=>({}),markBossWiped:async()=>{}};
  const sc={worldBossServiceFor:()=>boss,
    progressRepository:{findByPlayerId:async()=>({inventory:[],activeCharacterSlot:1,seasonKey:"test"}),updateFields:async()=>{}},
    monsterService:{getState:async()=>structuredClone(state),saveStateIfActiveMonster:async s=>{state=structuredClone(s);return true;}}};
  const engine=new NormalLiveCombat({now:()=>now,auto:false,starterNpcs:false,scene:new ZoneCombatScene({now:()=>now,emit:()=>{}}),emit:()=>{}});
  const pending=engine.join({sc,zone,monster,actorId:"A",actorName:"A",stats,monsterStats:monster.calc,
    options:{part:"head",playerLevel:65,zone,equipped:{job_eq:{itemId:"job_berserker_t2_v1"}},monsterEquipped:{},warGaugeCount:5}});
  await engine.queues.get(zone);
  const room=engine.zones.get(zone);
  for(let i=0;i<50 && !(state.damageMap.A?.damage>3000);i++){now+=500;await engine.advance(zone);}
  const expected=3201500-state.currentHp;
  assert(expected>3000);assert.equal(state.worldBossPartsHp.head,0);
  assert.equal(state.damageMap.A.damage,expected);
  const a=room.members.get("A");
  // 滿氣入場，破壞部位的最後一擊也消耗一回合。切換部位不重置循環。
  const hits=a.logs.filter(line=>line.includes("⚔️"));
  assert.deepEqual(hits.flatMap((line,i)=>line.includes("戰意全開")?[i+1]:[]),[1,13]);
  assert.equal(a.result.warGaugeRemaining,6);
  assert.equal(a.result.totalDamage,expected,"sum effective HP, excluding overkill on the first part");
  // Force an actual lethal enemy pulse after the part switch.
  a.hp=state.normalLive.actors.A.hp=1;
  state.normalLive.actors.A.potionSettings={autoHeal:false,autoRevive:false};
  a.monsterStats.agi=45;room.enemyAt=now;
  await engine.advance(zone);
  assert(room.wiped);assert.equal(state.currentHp,4000000);assert.deepEqual(state.damageMap,{});
  const loss=await pending;
  assert.equal(loss.outcome,"lose");assert.equal(loss.liveWiped,true);
  assert.equal(loss.totalDamage,expected);
  return {state,sc,engine,loss,expected};
}

async function test(){
  Math.random=()=>.5;
  const {state,sc,engine,loss,expected}=await play();
  Math.random=original;
  const mongo=await MongoMemoryServer.create(),client=await MongoClient.connect(mongo.getUri());
  try {
    const db=client.db("wolf_receipt_test"),col=db.collection("progress"),ledger=createProgressReceiptLedger(async name=>db.collection(name));
    await col.insertMany(["A","B"].map(playerId=>({playerId,seasonKey:"test",bestiary:{wolf:.2,other:5}})));
    const hero=state.normalLive.actors.A;
    assert.equal(hero.result.totalDamage,expected);
    const other={...structuredClone(hero),id:"B-unique",result:{totalDamage:400},
      ownedSquad:[{isOwner:true,damage:400},{isOwner:false,damage:70}]};
    assert.equal(book.recover("B",other,{normalLive:{actors:{B:other}}}).totalDamage,470);
    const update=(pid,fields,options)=>ledger.commitSession(pid,fields.normalLiveSessionReceipts.at(-1),fields,options.expectedSeasonKey,options.liveBestiary);
    sc.progressRepository={findByPlayerId:id=>col.findOne({playerId:id}),updateFields:update,
      hasLiveSessionReceipt:(pid,id)=>ledger.sessionSeen(pid,id,"test")};
    sc.monsterService.listMonsters=async()=>[monster];
    await recoverNormalLive(sc,engine,[zone],true);
    const credit=book.credit(book.target(monster),loss.totalDamage);
    await Promise.all(Array.from({length:6},()=>update("A",{normalLiveSessionReceipts:[hero.id]},{expectedSeasonKey:"test",liveBestiary:credit})));
    await recoverNormalLive(sc,engine,[zone],true);
    const doc=await col.findOne({playerId:"A"});
    assert.equal(doc.bestiary.wolf,.2+expected/4000000);
    assert.equal(doc.bestiary.other,5);
    assert.deepEqual(doc.normalLiveSessionReceipts,[hero.id]);
    assert.equal(book.credit(book.target(monster),0),undefined);
    assert.equal(book.credit(book.target(monster),5000000).gain,1);
    await Promise.all(Array.from({length:6},()=>ledger.commitSession("B",other.id,{},"test",book.credit(book.target(monster),470))));
    assert.equal((await col.findOne({playerId:"B"})).bestiary.wolf,.2+470/4000000);
    console.log("PASS part break, gauge activations on hits 1 and 13, real defeat, wipe, restart, concurrent retry, personal and companion credits",expected);
  }finally{await client.close();await mongo.stop();}
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{Math.random=original;});
