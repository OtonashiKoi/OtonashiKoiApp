"use strict";
const assert = require("node:assert/strict");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");
const midnight = require("../src/services/realtime/midnightLiveCombat");
const multipart = require("../src/services/realtime/hellfangLiveCombat");
const { ZONE } = midnight;
const maxHp = 4500000;
let now = 1000, state = { activeMonsterSeq: 1, currentHp: maxHp, damageMap: {}, participants: [] };
const players = {}, payments = [];
const base = { atk: 20000000, maxHp: 10000, str: 50, agi: 20, vit: 30, int: 10, dex: 100, luk: 20,
  level: 50, hit: 100, dodge: 0, crit: 0, combo: 0, def: 0, flatDef: 0, dmgMin: 1, dmgMax: 1, weaponType: "sword" };
const monster = { id:"christmas-midnight-maiden", name:"午夜鈴姬", seq:1, zone:ZONE, isBoss:true, entryFee:1500, calc:{...base, atk:20, maxHp} };
const boss = { getConfig:async()=>({}),getConfigWithStatus:async()=>({state:{},config:{enabled:true},status:{canChallenge:true}}),
  resolvePhase:()=>({phase:3,atkMultiplier:1,defMultiplier:1}),startBossBattleIfNeeded:async()=>({}) };
const sc = { worldBossRepository:{getEventChoice:async()=>null,replaceEventChoice:async()=>true,finishEventChoice:async()=>{}}, worldBossServiceFor:()=>boss, progressRepository:{
  findByPlayerId:async id=>structuredClone(players[id]),updateFields:async(id, fields)=>Object.assign(players[id],fields) },
  rewardService:{grantCurrency:async op=>payments.push(op)},monsterService:{
    getState:async()=>structuredClone(state),saveStateIfActiveMonster:async(next,zone,seq,hp)=>{
      if(zone!==ZONE || seq!==1 || hp!==state.currentHp) return false;
      state=structuredClone(next);return true;
    }
  } };
const scene = new ZoneCombatScene({now:()=>now,emit:()=>{}});
const engine = new NormalLiveCombat({now:()=>now,scene,emit:()=>{},auto:false});
const joins = [];
async function join(id,part) {
  players[id] = {playerId:id,activeCharacterSlot:1,inventory:[]};
  joins.push(engine.join({sc,zone:ZONE,monster,actorId:id,actorName:id,stats:base,monsterStats:monster.calc,
    options:{playerName:id,playerLevel:50,monsterIsBoss:true,zone:ZONE,equipped:{},part}}).catch(()=>{}));
  await engine.queues.get(ZONE);
  assert.ok(engine.players.get(id)?.initial?.livePending);
}
async function run() {
  Math.random = () => .5;
  const rules = require("../src/services/battle/bossMechanics");
  assert.deepEqual(rules.getWorldBossPartKeys("future-world-boss"),["body"]);
  const legacy = multipart.ensureParts({currentHp:3100000,worldBossPartsHp:{head:0,body:1750000,legs:1350000}},maxHp,ZONE);
  assert.deepEqual(legacy.worldBossPartsHp,{body:3100000});
  assert.deepEqual(legacy.worldBossPartsMaxHp,{body:maxHp});
  assert.equal(multipart.ensureParts({...legacy, currentHp:0},maxHp,ZONE).worldBossPartsHp.body,0);
  await join("A"); await join("B","head");
  assert.deepEqual(state.worldBossPartsHp,{body:maxHp});
  assert.equal(engine.players.get("A").initial.parts,undefined);
  assert.equal(engine.players.get("B").initial.part,"body");
  assert.equal(scene.publicSnapshot(scene.scenes.get(ZONE)).midnightRain,null);
  const room=engine.zones.get(ZONE);
  async function pulse(enemy=false) {
    now+=2000;
    for (const actor of room.members.values()) actor.attackAt=enemy?Infinity:now;
    room.enemyAt=enemy?now:Infinity;
    await engine.advance(ZONE);
  }
  await pulse();
  const first=state.normalLive.midnight.rain;
  assert.equal(first.mark,70);assert.equal(state.currentHp,3150000);
  assert.equal(Object.values(state.damageMap).reduce((s,row)=>s+row.damage,0),1350000);
  await pulse();assert.equal(state.currentHp,3150000);
  await join("C","body");
  assert.equal(engine.status("C").sharedScene.midnightRain.id,first.id);
  assert.equal(payments.filter(p=>p.amount===-1500).length,3);
  await assert.rejects(midnight.tap(engine,"spectator",first.id,first.pieces[0].id),/加入/);
  async function collect(rain) {
    for (const piece of rain.pieces.filter(p=>p.kind==="gift").slice(0,15)) {
      now=Math.max(now,rain.startedAt+piece.at);
      const responses=await Promise.all(["A","B"].map(id=>midnight.tap(engine,id,rain.id,piece.id)));
      assert.equal(responses[0].gifts,responses[1].gifts);
    }
    assert.equal(state.normalLive.midnight.lastRain.status,"won");
  }
  // Return to the start of the current wave for the first test clicks.
  now=first.startedAt+2000;
  await collect(first);
  assert.equal(state.normalLive.midnight.interrupts,1);
  for(let i=0;i<3;i++) await pulse(true);
  assert.equal(state.normalLive.midnight.move.name,"鐘擺失拍");
  assert.equal(state.normalLive.midnight.interrupts,0);
  await pulse();
  const second=state.normalLive.midnight.rain;
  assert.equal(second.mark,30);assert.equal(state.currentHp,1350000);
  assert.notEqual(second.id,first.id);
  const expired=structuredClone(state.normalLive.midnight);
  assert.ok(midnight.settle(expired,second.endsAt));
  assert.equal(expired.lastRain.status,"expired");assert.equal(expired.interrupts,0);
  await collect(second);
  for(let i=0;i<3;i++)await pulse(true);
  assert.equal(state.normalLive.midnight.move.name,"鐘擺失拍");
  for(let i=0;i<3;i++)await pulse(true);
  assert.equal(state.normalLive.midnight.move.name,"十二點終鳴");
  assert.deepEqual(state.normalLive.midnight.marks,[70,30]);
  const last=structuredClone(state),result={totalDamage:maxHp,roundLogs:[],combatStats:{fireCircleDamage:maxHp}};
  midnight.applyDamage(last,room.members.get("A"),result,now);
  assert.equal(last.currentHp,0);assert.equal(last.normalLive.midnight.rain,null);
  const mirror=multipart.ensureParts({currentHp:maxHp,normalLive:{actors:{A:{part:"head"}}}},maxHp,ZONE);
  midnight.applyDamage(mirror,{actorId:"A"},{...result,totalDamage:100},now);
  assert.equal(mirror.currentHp,maxHp-100);assert.equal(mirror.normalLive.midnight.rain,null);
  const reset=engine.wipeState(room,state,now);
  assert.equal(reset.currentHp,maxHp);assert.deepEqual(midnight.ensure(reset).marks,[]);
  let settlements = 0;
  engine.settleKill = async (defeatedRoom, defeated) => {
    settlements++;
    assert.equal(defeatedRoom,room);
    assert.equal(defeated.currentHp,0);
    assert.deepEqual(state.worldBossPartsHp,{body:0});
    assert.equal(Object.values(state.damageMap).reduce((sum,row)=>sum+row.damage,0),maxHp);
  };
  await pulse();
  assert.equal(settlements,1);
  engine.failRoom(room,new Error("test complete"));await Promise.all(joins);
  console.log("PASS: 3 participants, 70/30 CAS stops, concurrent gift taps, join during rain, two real chime interrupts, expiry, single body damage without splash duplication, defeat and wipe");
}
run().catch(err=>{console.error(err);process.exitCode=1;});
