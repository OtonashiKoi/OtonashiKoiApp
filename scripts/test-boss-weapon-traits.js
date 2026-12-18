'use strict';
const assert = require('node:assert/strict');
const { byItem } = require('../src/shared/bossCompanionWeapons');
const { createCompanion } = require('../src/shared/ownedCompanions');
const { skillLoadoutView } = require('../src/shared/companionSkills');
const { actor, advanceSquad } = require('../src/services/companion/squadCombat');
const combat = require('../src/services/companion/bossCombat');
const at = 10000, original = Math.random;
try {
  Math.random = ()=>.32;
  for(const {item,slug,value} of byItem.values()) {
    const c = createCompanion(item.companionOnly);
    c.level=40; c.equippedSkills=skillLoadoutView(c).equippedSkills;
    c.equipment.weapon={...item,itemId:item.id};
    const a=actor(c,'hero',0); a.hp=a.maxHp=1000;
    const hero={...a, key:null, id:'hero',equipment:{},skills:[],isOwner:true};
    const team=[hero,a], monster={id:'dummy',name:'木樁',level:1,calc:{...a.stats,atk:1,def:80,flatDef:80,pctDef:10,dodge:0}};
    const events=[], hit={landed:true}, command={bossMainHit:hit, companionActionAt:at};
    const after=(skill=true)=>combat.after(team,a,monster,1000,1000,skill,command,at,events);
    const ownerHit=()=>{const cmd={companionActionAt:at};combat.ownerActions(team,hero,cmd,at,false);
      return combat.onLandedHit(cmd,true,100,false,5000,0,[]);};
    switch(slug) {
      case 'turtle':
        a.hp=500;a.tideUntil=at;a.water=100;after();assert.equal(a.hp,500+value);break;
      case 'elder': {
        a.secondBreath=true;
        a.stats={...a.stats,atk:250,hit:250,crit:0};hero.attackAt=Infinity;
        function damage(armed) {
          const units=structuredClone(team);
          if(!armed) units[1].equipment.weapon.itemId='no-trait';
          return 10000-advanceSquad({actors:units,monster,monsterMaxHp:10000,monsterHp:10000,at}).monsterHp;
        }
        assert(damage(true)>damage(false),item.id);
        break;
      }
      case 'slime-king':
        hero.bossWards={[a.id]:{left:2,initial:3,until:at+10}};hit.discharge=true;after(false);
        assert.equal(combat.absorb(hero,100,at),100-value);assert.equal(combat.absorb(hero,100,at),100);break;
      case 'fang':
        hit.bite=100;after();assert.equal(ownerHit(),value);assert.equal(ownerHit(),0);break;
      case 'hutao':
        a.riichi=true;combat.ownerActions(team,hero,command,at,false);
        assert.equal(hero.bossWards,undefined);combat.onLandedHit(command,true,50,false,1000,0,[]);
        assert.equal(combat.absorb(hero,100,at),100-10*value);break;
      case 'steel':
        a.cannons=2;after();assert.equal(a.attackAt,at+3000-value*1000);break;
      case 'rabbit':
        after();assert.equal(a.lidUntil,at+9000+value*1000);break;
      case 'midnight':
        a.gifts=2;after();assert.equal(ownerHit(),Math.round(a.stats.atk*value/100));assert.equal(ownerHit(),0);break;
      default: throw Error(slug);
    }
    a.skills=[]; const disabled={};combat.prepare(team,a,monster,100,100,true,disabled,at);
    assert.equal(disabled.bossMainHit,undefined);
  }
  console.log('PASS all 40 grade-specific combat traits with signature skill, owner and effect consumption');
} finally { Math.random=original; }
