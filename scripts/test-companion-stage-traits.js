'use strict';
const assert = require('node:assert/strict');
const {actor,advanceSquad} = require('../src/services/companion/squadCombat');
const {skillLoadoutView} = require('../src/shared/companionSkills');
const {createCompanion} = require('../src/shared/ownedCompanions');
const traits = require('../src/services/companion/advancementCombat');
const state = require('../src/services/companion/tacticalState');
const {useSupport, intercept} = require('../src/services/companion/skillCombat');
const {rollDice, absorb} = require('../src/services/companion/personalSkills');
const plans = require('../src/services/companion/skillPlans.json');
function unit(key, stage, ids=[], owner='one') {
  const c=createCompanion(key); c.level=50; c.advanceStage=stage; c.equippedSkillIds=ids;
  c.equippedSkills=skillLoadoutView(c,plans[key]).equippedSkills;
  const a=actor(c,owner,0); a.hp=a.maxHp=1000;
  a.stats={...a.stats,atk:120,hit:180,crit:0,int:20,maxHp:1000,def:0,flatDef:0,pctDef:0,dodge:0};
  return a;
}
const monster={id:'dummy',name:'木樁',level:1,calc:{...unit('egret',0).stats,maxHp:1e6,atk:20,hit:160}};
function turn(team,a,at,enemy=false) {
  for(const t of team) if (t!==a)t.attackAt=Infinity;
  a.attackAt=at;
  const result=advanceSquad({actors:team,monster,monsterHp:1e6,monsterMaxHp:1e6,at,enemy});
  return result.events.find(e=>['skill','attack'].includes(e.kind) && e.actorId===a.id)?.value;
}
const original=Math.random;Math.random=()=>.32;
try {
  // No signature equipped. Consecutive real attacks prove charge, overflow, and exchange in the combat core.
  for(const stage of [0,2,4,6]){
    const a=unit('egret',stage,['egret_gate_thrust']);const team=[a];
    const first=turn(team,a,300), second=turn(team,a,1300), third=turn(team,a,2300);
    assert.ok(first>0 && second>0 && third>0);
    if(stage===2)assert.ok(third>second*1.45);
    if(stage===4)assert.ok(second>third*1.45);
    if(stage===6)assert.ok(first>second*1.9);
  }
  const bow=unit('ilse',6,['ilse_trail','ilse_fletch']);
  turn([bow],bow,300);assert.equal(bow.aim,2);
  const reference=unit('ilse',6,['ilse_fletch']);const plain=turn([reference],reference,1000);
  assert.ok(turn([bow],bow,1000)>plain*2.3);assert.equal(bow.aim,1);
  const archer=unit('ilse',2);turn([archer],archer,300);turn([archer],archer,1300);assert.equal(archer.aim,2);
  const hammer=unit('brant',6);hammer.hp=500;hammer.buffs=[{key:'damage_reduction',value:12,until:5000}];
  turn([hammer],hammer,300,true);assert.equal(hammer.shock,2);const hurt=hammer.hp;
  const bonus=turn([hammer],hammer,1000);
  assert.equal(hammer.shock,0);assert.equal(hammer.hp,hurt+60);
  assert.ok(bonus>turn([hammer],hammer,2000)*2.4);
  const scout=unit('brant',2);turn([scout],scout,300,true);assert.equal(scout.shock,1);
  const captain=unit('tactician',6,['tactician_steady_plan']);captain.hp=400;
  const friendly=unit('egret',0),foreign=unit('egret',0,[],'two');
  turn([captain,friendly,foreign],captain,300);
  assert.equal(state.debuffs([captain,friendly],captain,300,monster).length,2);
  assert.equal(state.maximum(friendly,'squad_damage',300),0);
  turn([captain,friendly,foreign],captain,1300);
  assert.equal(state.maximum(friendly,'squad_damage',1300),35);
  assert.equal(state.maximum(foreign,'squad_damage',1300),0);
  const immune={...monster,id:'protected',isBoss:true};
  traits.afterSupport([captain],captain,{kind:'buff'},immune,1400,[]);
  assert.equal(state.debuffs([captain],captain,1400,immune).length,0);
  for(const stage of [2,4,6]){
    const m=unit('maren',stage,['maren_brace']);m.hp=500;
    const low=unit('egret',0);low.hp=100;
    const peer=unit('healer',0);peer.hp=600;
    const other=unit('egret',0,[],'two');other.hp=10;
    turn([m,low,peer,other],m,300);
    assert.equal(state.maximum(low,'damage_reduction',300),stage===6?40:stage===4?25:0);
    assert.equal(m.hp,stage===6?780:580);assert.equal(peer.hp,stage===6?800:600);assert.equal(other.hp,10);
    const before=low.hp;turn([m,low,peer],m,1300);assert.equal(low.hp,before);
  }
  const guard=unit('maren',2,['signature']);guard.hp=500;
  const incoming={finalPlayerHp:200,damageTaken:100,roundLogs:[]};intercept([guard],300,incoming,300);
  assert.equal(guard.hp,535);assert.equal(incoming.finalPlayerHp,245);
  for(const stage of [2,4,6]){
    const h=unit('healer',stage,['healer_herbal_aid']),a=unit('egret',0),b=unit('egret',0),c=unit('egret',0);
    turn([h],h,300);turn([h],h,1300);
    a.hp=10;b.hp=120;c.hp=200;
    const dead=unit('egret',0);dead.hp=0;
    const stranger=unit('egret',0,[],'two');stranger.hp=1;
    const party=[h,a,b,c,dead,stranger];turn(party,h,2300);
    assert.ok(a.hp>10);const got=a.hp-10;
    assert.equal(b.hp-120,Math.round(got*(stage===6?1:.5)));assert.equal(c.hp,stage===6?200+got:200);
    assert.equal(dead.hp,0);assert.equal(stranger.hp,1);
    if(stage>=4){assert.equal(h.herbs,0);assert.ok(got>=160);}
  }
  const key='little-otonashi-christmas';
  const forced=(seq,personal,st,chips)=>rollDice(personal,()=>{assert.ok(seq.length);return seq.shift();},{advanceStage:st,chips});
  assert.deepEqual(forced([2,3,6],'giftDice',2,0).faces,[6,3]);assert.deepEqual(forced([3,1],'midnightDice',2,0).faces,[3]);
  assert.deepEqual(forced([],'giftDice',6,2),{faces:[6,6],multiplier:5.7});
  assert.deepEqual(forced([],'midnightDice',6,2),{faces:[6],multiplier:7.95});
  assert.deepEqual(forced([3,4],'giftDice',6,1),{faces:[3,4],multiplier:2.45});
  const opener=unit(key,6,['signature']);
  opener.equipment.weapon={weaponType:'dice',equipStats:{atk:1},equipSlot:'weapon'};
  assert.equal(opener.chips,2);
  turn([opener],opener,300);
  assert.equal(opener.chips,0);
  turn([opener],opener,1300);
  assert.equal(opener.chips,1);
  const d=unit(key,6,['test-roll']);d.equipment.weapon={weaponType:'dice',equipStats:{atk:1},equipSlot:'weapon'};
  turn([d],d,300);turn([d],d,1300);assert.equal(d.chips,2);
  d.skills=unit(key,6,['midnight']).skills;d.skillReadyAt=0;
  turn([d],d,2300);assert.equal(d.chips,0);
  for(const stage of [2,4,6]){
    const bell=unit('otonashi-wisteria-healer',stage,['first-bell']),low=unit('egret',0),peer=unit('healer',0),dead=unit('maren',0);
    low.hp=50;dead.hp=0;const team=[bell,low,peer,dead];
    turn(team,bell,300);assert.equal(low.bellShield.initial,70);assert.equal(low.bellShield.until,5300);
    assert.equal(!!peer.bellShield,stage===6);assert.equal(dead.bellShield,undefined);
    assert.deepEqual(absorb(low.bellShield,72,400),{damage:2,heal:stage===6?105:70});
    turn(team,bell,1400);assert.equal(low.bellShield.remaining,stage>=4?70:0);
    if(stage>=4){absorb(low.bellShield,70,1500);turn(team,bell,2000);assert.equal(low.bellShield.remaining,0);}
  }
  console.log('PASS all eight roles, staged traits, secondary skills and basic attacks, shielding, injured/dead/foreign targets, cooldown and charge consumption');
}finally{Math.random=original;}
