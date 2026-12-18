'use strict';
const assert = require('node:assert/strict');
const { catalog, applyGrowth } = require('../src/shared/bossCompanions');
const { lessonLevels, trainingBySlug } = require('../src/shared/bossCompanionTraining');
const { CATALOG, createCompanion, gainExp, companionView } = require('../src/shared/ownedCompanions');
const { equipSkills, skillLoadoutView } = require('../src/shared/companionSkills');
const { expToNextLevel } = require('../src/shared/progression');
const { actor, advanceSquad } = require('../src/services/companion/squadCombat');

const summonPlans = require('../src/services/companion/skillPlans.json');
const schedules = new Set();
for (const definition of CATALOG) {
  const member = createCompanion(definition.key);
  member.level = 50;
  const { learnableSkills } = skillLoadoutView(member, summonPlans[member.key]);
  const levels = learnableSkills.map(skill => skill.unlockLevel);
  assert.deepEqual(levels, [...new Set(levels)].sort((a, b) => a - b));
  assert.equal(levels[0], 1);
  assert.ok(learnableSkills.every(skill => skill.learned && skill.supported && skill.iconUrl));
  assert.equal(new Set(learnableSkills.map(skill => skill.iconUrl)).size, levels.length, member.key);
  assert.ok(!schedules.has(levels.join(',')), member.key);
  schedules.add(levels.join(','));
  if (definition.job === '討伐夥伴') {
    for (const oldLevel of [5, 10, 20, 30, 40, 50]) {
      const skill = learnableSkills.find(s => s.id === definition.slug + '-lv' + oldLevel);
      assert.ok(skill && skill.unlockLevel <= oldLevel, 'Existing saved skill must stay available');
    }
  }
}

const rand = Math.random;
let executed = 0;
try {
  Math.random = () => .32;
  for (const b of catalog) {
    const c = createCompanion(b.key,'qa-'+b.slug);
    const old = {...c,attributes:{str:4,agi:1,vit:3,int:1,dex:1,luk:1},level:24,statusPoints:7};
    delete old.bossGrowthLevel;
    const projected = applyGrowth(old);
    const {primary,secondary} = trainingBySlug[b.slug];
    assert.equal(projected.attributes[primary],old.attributes[primary]+(b.group==='region'?3:4)+4);
    assert.equal(projected.attributes[secondary],old.attributes[secondary]+(b.group==='region'?2:3)+2);
    assert.deepEqual(applyGrowth(projected),projected);
    assert.deepEqual(companionView(old).stats,companionView(projected).stats);
    assert.equal(old.statusPoints,7);
    for(let level=1;level<=50;level++) {
      const { learnableSkills } = skillLoadoutView(c);
      const learned = learnableSkills.filter(s=>s.learned);
      assert.equal(learned.length,1+lessonLevels[b.slug].filter(n=>n<=level).length);
      assert.ok(learnableSkills.every(s=>s.supported));
      assert.equal(new Set(learnableSkills.map(s=>s.id)).size,7);
      const locked = learnableSkills.find(s=>!s.learned);
      if(locked) assert.throws(()=>equipSkills(c,[locked.id]),/尚未學會/);
      if(level<50) gainExp(c,expToNextLevel(level),'training-'+level);
    }
    assert.equal(c.statusPoints,49);
    assert.equal(c.bossGrowthLevel,50);
    const all = skillLoadoutView(c).learnableSkills;
    assert.throws(()=>equipSkills(c,all.slice(0,5).map(s=>s.id)),/四個/);
    for (const skill of all.slice(1)) {
      equipSkills(c,[skill.id]);
      const a = actor(c,'owner',0);
      const owner = actor({attributes:c.attributes,level:50,equipment:{},inventory:[]},'owner',0,true);
      a.hp=Math.max(1,Math.round(a.maxHp*.30));
      owner.hp=Math.max(1,Math.round(owner.maxHp*.20));
      owner.statusEffects=[{key:'burn',duration:{mode:'seconds',value:10},expiresAt:10300}];
      a.stats.hit=220; a.stats.atk=150;
      const monster={id:'dummy',name:'演習標靶',level:1,calc:{...a.stats,def:0,dodge:0,maxHp:1e6}};
      const turn=at=>advanceSquad({actors:[owner,a],monster,monsterHp:1e6,monsterMaxHp:1e6,at,skipOwner:true});
      const {events}=turn(300);
      assert.equal(a.lastSkillId,skill.id,skill.name);
      assert.equal(a.skillCooldowns[skill.id],300+skill.cooldownMs);
      const spec=a.skills[0];
      switch(spec.kind) {
        case 'attack': assert.ok(events.some(e=>e.kind==='skill'&&e.value>0)); break;
        case 'heal': case 'self_heal': assert.ok(events.some(e=>e.kind==='heal'&&e.value>0)); break;
        case 'cleanse': assert.equal(owner.statusEffects.length,0); break;
        case 'debuff': assert.ok(owner.enemyDebuffs.some(e=>e.key===spec.effectKey&&e.value===spec.value)); break;
        case 'regen': assert.ok(turn(2300).events.some(e=>e.kind==='heal'&&e.value>0));break;
        case 'buff': assert.ok([a,owner].some(t=>t.buffs.some(v=>v.key===(spec.effectKey||'squad_damage')&&v.value===spec.value)));break;
        default: assert.fail('Unhandled skill '+skill.name);
      }
      executed++;
    }
    const options=all.filter(s=>s.kind==='attack' && s.id!=='signature');
    const main = options[0];
    equipSkills(c,[main.id,'signature']);
    const a=actor(c,'one',0),owner=actor({attributes:c.attributes,level:50},'one',0,true);
    const monster={id:'dummy',name:'木樁',level:1,calc:{...a.stats,maxHp:1e6,def:0,dodge:0}};
    advanceSquad({actors:[owner,a],monster,monsterHp:1e6,monsterMaxHp:1e6,at:300,skipOwner:true});
    assert.equal(a.lastSkillId,main.id);
    if(b.slug==='midnight')assert.equal(a.chime,undefined);
    if(b.slug==='rabbit')assert.equal(a.lidUntil,undefined);
  }
  console.log('PASS 8 level trajectories, 48 individual combat effects, old-roster growth, move order and signature gating');
  assert.equal(executed,48);
} finally {Math.random=rand;}
