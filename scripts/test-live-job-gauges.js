"use strict";
const assert = require("node:assert/strict");
const { action } = require("../src/services/realtime/normalLiveAction");
const wolf = require("../src/services/realtime/hellfangLiveCombat");
const midnight = require("../src/services/realtime/midnightLiveCombat");
const gauges = require("../src/services/realtime/liveJobGauges");
const berserk = require("../src/shared/berserkGauge");
const jobs = require("../src/shared/jobAdvancement");
const stats = { atk:1000,maxHp:100000,str:50,agi:40,vit:30,int:10,dex:100,luk:0,level:65,hit:100,
  dodge:0,crit:0,combo:0,def:0,flatDef:0,dmgMin:1,dmgMax:1,weaponType:"sword" };
const zones = ["metal_throne", midnight.ZONE, wolf.ZONE, "event_boss_rabbit_preview", "event_boss_hutao_preview"];
function fight(zone, job, fields = {}) {
  const calc = { ...stats, atk:315, agi:20, maxHp:4000000, flatDef:30, def:70 };
  const monster = { id:"qa", name:"Boss", zone, isBoss:true, calc };
  const room = { zone, monster, sc:{worldBossServiceFor:()=>({resolvePhase:()=>({phase:1,atkMultiplier:1,defMultiplier:1})})} };
  const job_eq = {itemId:"job_"+job+"_t2_v1"};
  const options = {part:"head",equipped:{job_eq},playerLevel:65,zone,monsterIsBoss:true,monsterEquipped:{},...fields};
  const player = {...stats};
  if (job === "dicegod") Object.assign(player,{weaponType:"dice",faceMultipliers:[1,1,1,1,1,1],attackSegments:2});
  const actor = {actorId:"A",options,part:"head",stats:player,monsterStats:{...calc},hp:stats.maxHp,session:{},attackAt:0};
  const state = {currentHp:4000000,normalLive:{actors:{A:{hp:actor.hp,part:"head"}}},
    worldBossPartsHp:{head:800000,upper_body:3200000},worldBossPartsMaxHp:{head:800000,upper_body:3200000}};
  let now=1000;
  const step = (enemy=false,locked=false) => {
    const r=action({now:()=>now,partyEffects:()=>[]},room,actor,state,enemy,{zone,enemy,liveHpLocked:locked});
    actor.result=r.cumulative;
    now+=1000;
    return r;
  };
  return {actor,state,step,view:()=>gauges.view(options,actor.result)};
}
const original=Math.random;
try {
  Math.random=()=>.24;
  for (const zone of zones) {
    const ready=fight(zone,"berserker",{warGaugeCount:5});
    const base=fight(zone,"berserker",{warGaugeCount:0});
    assert.equal(ready.view().berserkGauge.full,true);
    assert.equal(base.view().berserkGauge.full,false);
    const first=ready.step(true);
    assert.equal(first.warGaugeActive,false);
    assert.equal(gauges.settleWar({count:1},true,5,first.warGaugeActive).count,5);
    base.step(true);
    assert.equal(ready.view().berserkGauge.burstRounds,7);
    // 同種子兩條時間線。空氣條在第 6～12 個命中回合享有加成，滿氣在 1～7、13。
    let plainDamage;
    for (let n=1;n<=12;n++) {
      const hot=ready.step(), cold=base.step();
      if (n===1) plainDamage=cold.totalDamage;
      for(const [hit, charged, remaining, applies, starts] of [
        [hot, Math.max(0,n-7), Math.max(0,7-n), n<=7, n===1],
        [cold, n<=5?n:0, n<=5?0:12-n, n>5, n===6],
      ]) {
        assert.equal(hit.totalDamage>plainDamage*1.9,applies,zone+" crit damage on hit "+n);
        assert.equal(hit.roundLogs.filter(s=>s.includes("戰意全開")).length,starts?1:0);
        if (starts) assert.match(hit.roundLogs.join(""),/7 個命中回合/);
        assert.deepEqual(gauges.pulse(hit),{warGaugeActive:remaining>0,warGaugeCount:charged,warGaugeRemaining:remaining});
      }
      assert.equal(ready.view().berserkGauge.unleashed,true);
      assert.equal(base.view().berserkGauge.full,n===5);
      assert.equal(ready.view().berserkGauge.full,n===12);
      assert.deepEqual(gauges.pulse(ready.step(true)),gauges.pulse(hot));
      assert.deepEqual(gauges.pulse(base.step(true)),gauges.pulse(cold));
    }
    const restart=base.step();
    assert.equal(restart.warGaugeCount,1);
    assert.equal(restart.totalDamage,plainDamage);
    const next=ready.step();
    assert.equal(next.warGaugeRemaining,6);
    assert.match(next.roundLogs.join(""),/戰意全開/);
    const saved=berserk.settle(next,{count:5},1234);
    assert.deepEqual(saved,{count:0,remaining:6,updatedAt:1234});
    const carry=fight(zone,"berserker",{warGaugeCount:saved.count,warGaugeRemaining:saved.remaining});
    assert.equal(carry.view().berserkGauge.remaining,6);
    carry.actor.stats.hit=0;carry.actor.monsterStats.dodge=100;
    Math.random=()=>.65;
    assert.equal(carry.step().warGaugeRemaining,6);
    carry.actor.stats.hit=100;carry.actor.monsterStats.dodge=0;
    Math.random=()=>.24;
    const cont=carry.step();
    assert.equal(cont.warGaugeRemaining,5);
    assert.doesNotMatch(cont.roundLogs.join(""),/戰意全開/);
    assert.equal(cont.totalDamage,next.totalDamage);
    for(const [job,key] of [["swordoni","oniGauge"],["sniper","sniperGauge"],["sage","sageGauge"],["dicegod","diceGauge"]]){
      const f=fight(zone,job,{[key+"Grids"]:1});
      assert.equal(f.view()[key].grids,1);
      assert.equal(gauges.pulse(f.step()).gaugeGrids,2,zone+" "+job);
      assert.equal(gauges.pulse(f.step(true)).gaugeGrids,2);
      assert.equal(f.view()[key].grids,2);
    }
    const shadow=fight(zone,"shadowdancer",{shadowGaugeGrids:5});
    shadow.actor.stats.hit=0;shadow.actor.monsterStats.dodge=100;
    Math.random=()=>.65;
    assert.equal(shadow.step().shadowGauge,5,zone+" miss must preserve burst");
    Math.random=()=>.24;
    shadow.actor.stats.hit=100;shadow.actor.monsterStats.dodge=0;
    assert.match(shadow.step().roundLogs.join(""),/殘影亂舞/);
    assert.equal(shadow.view().shadowGauge.grids,0);
  }
  for (const [job,key,max,pattern] of [
    ["swordoni","oniGauge",3,/氣力滿溢/],["sniper","sniperGauge",4,/震盪射擊/],["sage","sageGauge",3,/兵聖施計/],
  ]) {
    const f=fight(wolf.ZONE,job,{[key+"Grids"]:max-1});
    f.state.worldBossPartsHp.head=1;
    const hit=f.step();
    assert.equal(hit.actionComplete,false);
    wolf.applyDamage(f.state,f.actor,hit,1000);
    assert.equal(f.state.worldBossPartsHp.head,0);
    assert.equal(f.view()[key].grids,max);
    assert.equal(f.step(true)[key],max);
    assert.match(f.step().roundLogs.join(""),pattern);
    assert.doesNotMatch(f.step().roundLogs.join(""),pattern);
  }
  for(const zone of zones.filter(z=>z.startsWith("event_"))){
    const f=fight(zone,"berserker",{warGaugeCount:5});
    f.actor.stats.atk=100000000;
    const hit=f.step(false,zone!==midnight.ZONE);
    assert.equal(hit.actionComplete,false,zone);
    if(zone===midnight.ZONE){
      midnight.applyDamage(f.state,f.actor,hit,1000);
      assert.equal(f.state.currentHp,2800000);
      f.state.normalLive.midnight.rain=null;
    }
    f.actor.stats.atk=1000;
    const resumed=f.step();
    assert(resumed.warGaugeActive);
    assert.doesNotMatch(resumed.roundLogs.join(""),/戰意全開/);
  }
  const badge={itemId:"job_berserker_t2_v1"};
  const cfg=jobs.getGauge(badge);
  const {runCombatLoop}=require("../src/shared/combatLoop");
  function regular(count,hp=10000000,rounds=16,combo=0) {
    return runCombatLoop({...stats,combo},{...stats,def:0,maxHp:hp,atk:1},"測試怪",hp,rounds,{
      equipped:{job_eq:badge},warGaugeCount:count,skipMonsterAttack:true,playerLevel:65,
      playerActiveEffects:berserk.sacrificeBuffs({atkUpPct:25}),
    });
  }
  assert.equal(berserk.view({berserkGauge:{count:5}},cfg).full,true);
  const normal=regular(5);
  assert.equal(normal.warGaugeHistory.length,normal.roundLogs.length + 1);
  assert.deepEqual(normal.warGaugeHistory.slice(0,17).map(h=>h.remaining),[0,6,5,4,3,2,1,0,0,0,0,0,0,6,5,4,3]);
  assert.equal(normal.warGaugeHistory[12].count,5);
  assert.equal(normal.roundLogs.filter(log=>log.includes("戰意全開")).length,2);
  assert.ok(normal.playerActiveEffects.some(e=>e.sourceType==="blood_sacrifice"));
  assert.ok(!normal.playerActiveEffects.some(e=>e.sourceType==="berserk_gauge"));
  assert.equal(regular(2.5,1).warGaugeCount,3.5); // 舊存量保留半格
  const multi=regular(4.5,10000000,1,100);
  assert.ok(multi.combatStats.comboCount>0);
  assert.equal(multi.warGaugeCount,5);
  assert.equal(multi.warGaugeTriggered,false);
  const finisher=regular(5,1);
  assert.equal(finisher.warGaugeRemaining,6);
  assert.equal(finisher.outcome,"win");
  assert.equal(regular(0,1).warGaugeCount,1);
  assert.equal(gauges.settleWar({count:1},false,5,true).count,1);
  assert.equal(gauges.settleWar({count:1},true,5,true).count,0);
  console.log("PASS six live jobs, five bosses, actual crit, gated hits, first miss and reconnect");
} finally { Math.random=original; }
