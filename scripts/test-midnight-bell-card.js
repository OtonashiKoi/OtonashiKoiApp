'use strict';

const assert = require('node:assert/strict');
const { actor, advanceSquad } = require('../src/services/companion/squadCombat');
const aura = require('../src/services/companion/midnightAura');
const { createCompanion } = require('../src/shared/ownedCompanions');
const { heal, pulse } = require('../src/services/companion/tacticalState');
const { bell } = require('../src/services/companion/advancementCombat');
const { intercept } = require('../src/services/companion/skillCombat');
const { action } = require('../src/services/realtime/normalLiveAction');
const { cardFor } = require('./configure-midnight-bell-card');
const { monsters } = require('./configure-christmas-bosses');
const { buildMonsterDropPool } = require('../src/services/battle/battleRewardRules');
const { capCardWeights } = require('../src/services/battle/worldBossChestWeights');

const liveCardFile = process.argv.find(arg => arg.startsWith('--card='))?.slice(7);
const card = liveCardFile ? JSON.parse(require('node:fs').readFileSync(liveCardFile, 'utf8')) : cardFor(monsters[1]);
assert.equal(card.monsterCardSkill.key, aura.skillKey);
const enemy = {id:'test', name:'木樁', level:50, calc:{maxHp:100000,atk:100,hit:180,agi:2,crit:0,dodge:0,def:0,flatDef:0}};
function team(slot) {
  const record = createCompanion('egret');
  record.level = 50;
  record.equippedSkills = [];
  const pet = actor(record,'one',0);
  pet.stats = {...pet.stats, atk:100, hit:200, maxHp:1000, crit:0, combo:0, dodge:0, def:0, flatDef:0};
  pet.hp = pet.maxHp = 1000;
  const hero = {...structuredClone(pet), id:'one', isOwner:true, equipment:slot ? {[slot]:card} : {}};
  return [hero,pet];
}
function turn(units, unit, at, enemyAttack=false) {
  for (const member of units) member.attackAt = member === unit ? at : Infinity;
  const result = advanceSquad({actors:units, monster:enemy, monsterHp:100000, monsterMaxHp:100000, at, enemy:enemyAttack});
  return 100000-result.monsterHp;
}
function ownerTurn(units, at, incoming=false) {
  const hero=units[0];
  const player={actorId:'one',actorName:'主人',stats:hero.stats,monsterStats:enemy.calc,hp:hero.hp,maxHp:1000,
    attackAt:at,options:{equipped:hero.equipment,playerLevel:50},session:{}};
  const state={currentHp:100000,normalLive:{actors:{one:{hp:hero.hp,maxHp:1000,ownedSquad:units}}}};
  const room={zone:'normal',monster:enemy,members:new Map([['one',player]]),companions:[]};
  return action({now:()=>at,partyEffects:()=>[]},room,player,state,incoming,{cooldowns:{},triggerCounts:{}});
}
async function main(){
  const plain=team(), base=turn(plain,plain[1],1000);
  assert.ok(base>0);
  for(const slot of ['special_1','special_2','special_3']){
    const units=team(slot), [hero,pet]=units;
    const damage=turn(units,pet,1000);
    assert.ok(Math.abs(damage-base*1.25)<=1,[damage,base]);
    assert.equal(hero.midnightAura.pursuit,true);
    // Keep pending charge across a persisted squad snapshot; a miss must not spend it.
    const resumed=structuredClone(units);
    const dodge=enemy.calc.dodge;
    const hit=hero.stats.hit;
    enemy.calc.dodge=1000;resumed[0].stats.hit=0;
    const rng=Math.random; Math.random=()=>.51;
    try {assert.equal(ownerTurn(resumed,1100).totalDamage,0);} finally {Math.random=rng;enemy.calc.dodge=dodge;}
    resumed[0].stats.hit=hit;
    assert.equal(resumed[0].midnightAura.pursuit,true);
    const ownerBase=ownerTurn(plain,1200).totalDamage;
    assert.equal(ownerTurn(resumed,1200).totalDamage,ownerBase+Math.round(ownerBase*.30));
    assert.equal(ownerTurn(resumed,1300).totalDamage,ownerBase);
    turn(resumed,resumed[1],8999); assert.equal(resumed[0].midnightAura.pursuit,false);
    turn(resumed,resumed[1],9000); assert.equal(resumed[0].midnightAura.pursuit,true);
    assert.equal(heal(pet,hero,80,1000,[],'測試',units),0);
    assert.equal(hero.midnightAura.shield,undefined);
    pet.hp=500;
    assert.equal(heal(pet,pet,80,1000,[],'測試',units),100);
    assert.equal(hero.midnightAura.shield,100);
    const bareTaken=ownerTurn(plain,1100,true).damageTaken;
    assert.ok(bareTaken>0);
    assert.equal(ownerTurn(units,1100,true).damageTaken,Math.max(0,bareTaken-100));
    assert.equal(ownerTurn(units,7000,true).damageTaken,bareTaken);
    assert(bell(units,pet,pet,80,3000,'鈴盾',8999,[]));
    assert.equal(pet.bellShield.remaining,100);
    assert.equal(hero.midnightAura.supportReadyAt,9000);
    pet.regen=[{sourceId:pet.id,name:'再生',value:8,nextAt:9000,until:9000,intervalMs:1000}];
    pulse(units,9000,[]); assert.equal(hero.midnightAura.shield,100);
    assert.equal(pet.hp,610);
    const link=aura.bond(units,pet);
    aura.wounded(link,400,17000); assert.equal(hero.midnightAura.guardUntil,undefined);
    pet.skills=[{id:'guard',kind:'intercept',supported:true,value:100,cooldownMs:1000}];
    pet.hp=450;
    const result={finalPlayerHp:900,damageTaken:100,roundLogs:[]};
    intercept(units,1000,result,17000);
    pet.skills=[];
    assert.equal(pet.hp,365);assert.equal(result.finalPlayerHp,1000);
    assert.equal(hero.midnightAura.guardUntil,22000);
    assert.equal(ownerTurn(units,18000,true).damageTaken,Math.round(bareTaken*.75));
    assert.equal(ownerTurn(units,22000,true).damageTaken,bareTaken);
    assert.equal(aura.damageTaken(link,100,18000),64);
    aura.wounded(link,390,36999);assert.equal(hero.midnightAura.guardUntil,22000);
    aura.wounded(link,390,37000);assert.equal(hero.midnightAura.guardUntil,42000);
    assert.equal(aura.bond(units,{...pet,ownerId:'other'}),null);
  }
  const repo={itemRepository:{findById:async id=>id===card.id?card:null}};
  const pool=await buildMonsterDropPool(repo,monsters[1]);
  assert.deepEqual(pool.filter(d=>d.itemId===card.id).map(d=>d.chance),[1]);
  assert(!(await buildMonsterDropPool(repo,monsters[0])).some(d=>d.itemId===card.id));
  const weights=capCardWeights(pool.map(drop=>({drop,item:drop.itemId===card.id?card:{}})));
  assert(weights.find(d=>d.itemId===card.id)?.chance>0);
  console.log('PASS all three slots, companion attacks, live owner hit/miss/ward, self heal, regen, shield, cooldown boundaries, shared damage, owner isolation and both reward pools');
}
const rng=Math.random; Math.random=()=>.32;
main().finally(()=>{Math.random=rng;}).catch(e=>{console.error(e);process.exitCode=1;});
