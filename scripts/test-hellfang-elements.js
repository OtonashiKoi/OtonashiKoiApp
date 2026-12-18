"use strict";
const assert = require("node:assert/strict");
const {runCombatLoop} = require("../src/shared/combatLoop");
const {COUNTERS, getElementMultiplier} = require("../src/shared/elementSystem");
const stages = require("../src/services/realtime/hellfangStages");
const wolf = require("../src/services/realtime/hellfangLiveCombat");
const stats = { str:20, agi:20, vit:15, int:5, dex:100, luk:0, atk:10000, maxHp:1000000,
  level:50, hit:100, dodge:0, crit:0, combo:0, def:0, flatDef:0, dmgMin:1, dmgMax:1, weaponType:"sword" };
function fixture(elements, armor={}) {
  const equipped={weapon:{elements},armor:{elements:armor}};
  const actionSession={};
  return (monsterElement,enemy=false,adaptive=true)=>{
    const options={liveNormalCombat:true,zone:wolf.ZONE,actionSession,equipped,monsterEquipped:{},monsterElement,monsterElementLevel:4,
      hellfangAdaptive:adaptive,playerLevel:50,monsterLevel:50,liveMonsterStats:stats,livePlayerStats:stats,
      startMonsterHp:stats.maxHp,startPlayerHp:stats.maxHp,skipPlayerAttack:enemy,skipMonsterAttack:!enemy};
    return runCombatLoop({...stats},{...stats},"狼王",stats.maxHp,15,options);
  };
}
function partState() {
  return {currentHp:950,worldBossPartsHp:{head:150,upper_body:800},worldBossPartsMaxHp:{head:200,upper_body:800},
    normalLive:{actors:{A:{part:"head"}}}};
}
const original=Math.random;
try {
  Math.random=()=>.5;
  const neutral=fixture({})("fire").totalDamage;
  assert(neutral>0);
  for(const [el,counter] of Object.entries({wood:"metal",earth:"wood",fire:"water",water:"earth",metal:"fire",sun:"moon",moon:"sun"})){
    assert.equal(COUNTERS[counter],el);
    assert.equal(stages.counterFor({[el]:20}),counter);
    const hit=fixture({[el]:5})(counter);
    assert.equal(hit.combatStats.battleElement.relation,"disadvantage");
    assert.equal(hit.combatStats.battleElement.multiplier,.6);
    assert(Math.abs(hit.totalDamage-neutral*.6)<=1,`${el} damage ${hit.totalDamage} versus neutral ${neutral}`);
    const state=partState();
    wolf.applyDamage(state,{actorId:"A"},hit,100);
    assert.deepEqual(state.normalLive.hellfangStages.elementDamage,{[el]:150},"overkill");
    assert.equal(stages.view(state,200).nextElement,counter);
    assert.equal(state.currentHp,800);
    assert.equal(state.normalLive.actors.A.part,"upper_body");
  }
  assert.equal(getElementMultiplier("sun","moon",5,4),1.5,"other bosses retain priority");
  assert.equal(getElementMultiplier("moon","sun",3,4),1.3);
  assert.equal(fixture({sun:4,water:1})("moon").combatStats.battleElement.playerElement,"water");
  const act=fixture({water:5,wood:2},{fire:5});
  const hit=act("fire",false,false),attacked=act("fire",true,false);
  assert.equal(hit.combatStats.battleElement.playerElement,"water");
  const switched=act("earth"), next=act("earth",true);
  assert.equal(switched.combatStats.battleElement.playerElement,"wood");
  assert.equal(switched.combatStats.battleElement.multiplier,1.2);
  assert.equal(hit.combatStats.battleElement.playerElement,"water","past hit remains immutable");
  assert(attacked.damageTaken>0 && next.damageTaken>attacked.damageTaken,"armor follows boss");
  for(const damage of [{}, {fire:4,water:4}, {neutral:81}]) {
    const state=partState();state.currentHp=300;
    Object.assign(stages.ensure(state),{element:"moon",phase:2,elementDamage:damage});
    stages.chooseFinal(state,1000);
    assert.equal(stages.current(state),"moon");
    assert.deepEqual(stages.ensure(state).elementDamage,{});
  }
  const state=partState();
  stages.recordDamage(state,{combatStats:{battleElement:{playerElement:"water",playerElementLevel:4},wolfHit_sun:15,wolfHit_fire:10,wolfHit_neutral:5}},80,30,0,1000);
  assert.deepEqual(stages.ensure(state).elementDamage,{water:50,sun:15,fire:40});
  const legacy={normalLive:{hellfangStages:{phase:2,damage:{physical:55},resistance:"physical",cast:{status:"resolved"}}}};
  assert.equal(stages.ensure(legacy).phase,2);
  assert.deepEqual(stages.ensure(legacy).elementDamage,{});
  console.log("PASS seven counters, day/moon priority, dynamic weapons and armor, ties, mixed hits, overkill and legacy data",neutral,fixture({moon:4})("sun").totalDamage);
} finally {Math.random=original}
