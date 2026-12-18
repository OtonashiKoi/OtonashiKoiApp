'use strict';
const assert = require('node:assert/strict');
const { actor, advanceSquad } = require('../src/services/companion/squadCombat');
const { catalog } = require('../src/shared/bossCompanions');
const { skillLoadoutView } = require('../src/shared/companionSkills');
const { createCompanion } = require('../src/shared/ownedCompanions');
const bosses = require('../src/services/companion/bossCombat');

function companion(key, stage, owner) {
  const unit = createCompanion(key);
  Object.assign(unit,{level:50,advanceStage:stage,equippedSkillIds:['signature']});
  unit.equippedSkills = skillLoadoutView(unit).equippedSkills;
  const a = actor(unit,owner,0);
  a.stats = {...a.stats, atk:120,hit:180,crit:0,maxHp:10000};
  a.hp = a.maxHp = 10000;
  return a;
}
const random = Math.random;
try {
  Math.random = () => .32;
  for (const boss of catalog) for (let stage=0; stage<=6; stage++) {
    const unit = companion(boss.key,stage,'owner');
    const hero = {...companion(boss.key,stage,'owner'),id:'owner',key:null,isOwner:true,skills:[]};
    const stranger = {...hero,id:'other',ownerId:'other',buffs:[]};
    const monster = {id:'dummy',name:'演習木樁',level:1,calc:{...unit.stats,maxHp:1e6,atk:20,hit:130,dodge:0}};
    const actors = [stranger,hero,unit];
    let hp = 250000;
    for(let tick=1; tick<=24; tick++){
      const at=tick*2000;
      hero.attackAt=at;unit.attackAt=at;stranger.attackAt=Infinity;
      const result=advanceSquad({actors,monster,monsterHp:hp,monsterMaxHp:1e6,at});
      assert.ok(Number.isFinite(result.monsterHp));
      if(tick===1) assert.ok(result.events.some(e=>e.kind==='skill' && e.actorId===unit.id && e.value>0),boss.name);
      hp=result.monsterHp;
      advanceSquad({actors,monster,monsterHp:hp,monsterMaxHp:1e6,at:at+250,enemy:true});
    }
    assert.ok(unit.damage>0 && hp<250000);
    assert.equal(stranger.bossWards,undefined);
    assert.equal(stranger.buffs.length,0);
    if(boss.slug==='midnight') assert.ok(unit.chime>=0 && unit.chime<3);
    if(boss.slug==='ribbon') assert.equal(unit.gifts,0);
  }
  const helper=companion('boss-hutao',6,'owner');
  helper.riichi=true;
  const command={};
  bosses.ownerActions([helper],{ownerId:'owner'},command,0,false);
  assert.equal(command.bossMainHit.multiplier,1.9);
  const foreign={};
  bosses.ownerActions([helper],{ownerId:'other'},foreign,0,false);
  assert.equal(foreign.bossMainHit?.multiplier || 1,1);
  console.log('PASS 8 boss companions × 7 stages, live squad attacks, enemy turns and owner isolation');
} finally { Math.random=random; }
