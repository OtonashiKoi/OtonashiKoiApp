"use strict";
const assert = require("node:assert/strict");
const { rollDice, absorb } = require("../src/services/companion/personalSkills");
const { actor, advanceSquad, useSupport } = require("../src/services/companion/squadCombat");
const { equipSkills, skillLoadoutView } = require("../src/shared/companionSkills");
const { createCompanion, gainExp } = require("../src/shared/ownedCompanions");
const { keyDice, keyBell } = require("../src/shared/fiveStarCompanions");
const { runCombatLoop } = require("../src/shared/combatLoop");
const { expToNextLevel } = require("../src/shared/progression");

function seeded(seed, fn) {
  const original = Math.random;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  try { return fn(); } finally { Math.random = original; }
}
const values = [];
for (let a=1;a<=6;a++) for (let b=1;b<=6;b++) {
  const faces = [a,b];
  values.push(rollDice("giftDice",()=>faces.shift()).multiplier);
}
assert.equal(Math.min(...values),1.8);assert.equal(Math.max(...values),3.3);
assert.ok(Math.abs(values.reduce((a,b)=>a+b,0)/36-2.3)<1e-9);
assert.deepEqual([1,2,3,4,5,6].map(n=>rollDice("midnightDice",()=>n).multiplier),[2.6,2.6,2.6,3.3,3.3,4.8]);
const avatar = (key, type) => {
  const c=createCompanion(key);
  c.equipment.weapon={itemType:"equipment",weaponType:type,equipSlot:"weapon",tier:"D",equipStats:{atk:1}};
  return c;
};
const bell=avatar(keyBell,"staff_1h"), dice=avatar(keyDice,"dice");
for(const c of [bell,dice]){
  for(let level=1;level<=50;level++){
    const list=skillLoadoutView(c).learnableSkills;
    assert.equal(list.length,9);assert.ok(list.every(s=>s.supported && s.learned===(level>=s.unlockLevel)));
    if(level<50) gainExp(c,expToNextLevel(level),"level:"+level);
  }
  equipSkills(c,skillLoadoutView(c).learnableSkills.slice(-4).map(s=>s.id));
  assert.equal(skillLoadoutView(c).equippedSkills.length,4);
  equipSkills(c,["signature"]);
}
const healer=actor(bell,"owner",0), hero={...actor(dice,"owner",0),id:"owner",isOwner:true};
hero.hp=Math.floor(hero.maxHp/3);
const enemies={name:"訓練目標",id:"dummy",calc:{...hero.stats,atk:60,maxHp:100000}};
const events=[];
useSupport([healer,hero],healer,1000,events,enemies);
assert.equal(hero.bellShield.initial,healer.stats.int*2+healer.level*2);
const amount=hero.bellShield.initial, sh={...hero.bellShield};
assert.deepEqual(absorb(sh,amount-1,1001),{damage:0,heal:0});
assert.deepEqual(absorb(sh,3,1002),{damage:2,heal:amount});
assert.deepEqual(absorb(sh,3,1003),{damage:3,heal:0});
assert.deepEqual(absorb({...hero.bellShield},6,6000),{damage:6,heal:0});

function damage(seed,hp,shield,at=1200){
  const stats={...hero.stats,flatDef:0,pctDef:0,def:0,dodge:0,maxHp:5000};
  return seeded(seed,()=>runCombatLoop(stats,{...enemies.calc,atk:180,hit:150,crit:0},'訓練目標',100000,1,{
    playerLevel:10,monsterLevel:10,liveNormalCombat:true,skipPlayerAttack:true,skipMonsterAttack:false,
    partyActorId:"probe",actionSession:{},startPlayerHp:hp,startMonsterHp:100000,
    companionBellShield:shield,companionActionAt:at
  }));
}
let hit=false;
for(let seed=1;seed<1000 && !hit;seed++){
 const base=damage(seed,3000,null),loss=3000-base.finalPlayerHp;
 if(loss<30||loss>1000)continue;
 const shield={initial:10,remaining:10,until:6200};
 const guarded=damage(seed,3000,{...shield});
 assert.equal(guarded.finalPlayerHp,base.finalPlayerHp+20);
 assert.equal(damage(seed,3000,{...shield},6200).finalPlayerHp,base.finalPlayerHp);
 assert.equal(damage(seed,1,{...shield}).finalPlayerHp,0);
 assert.equal(guarded.roundLogs.filter(x=>x.includes("破盾回復")).length,1);hit=true;
}
assert.ok(hit,"must exercise the damage path");
for(const level of [1,20,50]){
 const c=avatar(keyDice,"dice");while(c.level<level)gainExp(c,expToNextLevel(c.level),"benchmark:"+level+":"+c.level);
 for(const key of level===50?["signature","midnight"]:["signature"]){
  equipSkills(c,[key]);let recorded=0;
  for(let seed=1;seed<=60;seed++){
    const a=actor(c,"owner",0);const e=[];
    const res=seeded(seed,()=>advanceSquad({actors:[a],monster:enemies,monsterHp:100000,monsterMaxHp:100000,at:1000,events:e}));
    assert.ok(Number.isFinite(res.monsterHp));
    assert.ok(e.some(x=>x.kind==="skill" && x.text.includes("%")));if(res.monsterHp<100000)recorded++;
  }assert.ok(recorded>0);
 }
}
console.log("Verified nine unlocks per companion, dice outcomes, live damage, shield expiry, overflow and lethal hits.");
