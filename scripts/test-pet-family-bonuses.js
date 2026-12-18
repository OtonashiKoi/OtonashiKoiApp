"use strict";

const assert = require("node:assert/strict");
const { calcPlayerStats } = require("../src/shared/combatStats");
const { runCombatLoop } = require("../src/shared/combatLoop");
const { familyBonuses, petCombatOptions } = require("../src/shared/petFamilyBonuses");
const catalog = require("../src/shared/petFamilyCatalog.json");
const { scaleSupportPartyEffect } = require("../src/shared/supportAuraScaling");
const attributes = { str: 180, agi: 18, vit: 120, int: 60, dex: 22, luk: 40 };
const equipped = { weapon: { weaponType: "sword_1h" }, shield: { equipSlot: "shield" } };
const monster = { maxHp: 80000, atk: 800, def: 0, flatDef: 0, agi: 18, dex: 30, hit: 65, dodge: 25, critRate: 0 };
const effect = key => ({ key, params: { value: 10, mode: "pct", duration: { mode: "turns", value: 3 } } });
function account(family, stage, count) {
  return { activePetUuid: "active", pets: [{ uuid: "active", stage: "grown", petId: family.forms[stage-1][0], rarity: "D", satiety: 100 }],
    petDex: Object.fromEntries(family.forms.slice(0,count).map(([id]) => [id+":D", true])) };
}
const stats = (p, gear = equipped) => calcPlayerStats(attributes, gear, [], [], petCombatOptions(p));
function roll(player, seed, options) {
  const original = Math.random;
  Math.random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
  try { return runCombatLoop({...player}, monster, "驗收木樁", monster.maxHp, 1, { equipped, ...options }); }
  finally { Math.random = original; }
}
const result = [];
for (const family of catalog) {
  for (const tier of ["D","C","B","A"]) for (let stage=1;stage<=5;stage++) {
    const p = account(family,stage,0); p.pets[0].rarity=tier;
    assert.equal(familyBonuses(p).totals[family.stat],stage*4/10);
  }
  for (let count=0;count<=5;count++) {
    const p=account(family,5,count);
    const want=count===5?1:count>=3?0.5:0;
    for(const [id] of family.forms.slice(0,count)) p.petDex[id+":A"]=true;
    assert.equal(familyBonuses(p).totals[family.stat],2+want);
    p.pets[0].lastSatietyAt=Date.now()-17*3600000;
    assert.equal(familyBonuses(p).totals[family.stat]||0,want);
    p.pets[0].stage="egg";assert.equal(familyBonuses(p).totals[family.stat]||0,want);
    p.pets=[];p.activePetUuid=null;assert.equal(familyBonuses(p).totals[family.stat]||0,want);
  }
  const p=account(family,5,5), base=stats({}), withPet=stats(p), options={};
  const incoming=["dodge","physical","flatDef","block","magic"].includes(family.stat);
  const field=incoming||["maxHp","healing"].includes(family.stat)?"finalPlayerHp":"totalDamage";
  if(incoming) options.skipPlayerAttack=true;
  else options.skipMonsterAttack=true;
  if(family.stat==="healing") Object.assign(options,{startPlayerHp:100,partyEffects:[{key:"party_heal",target:"party",isSelfAura:true,params:{mode:"flat",value:500}}]});
  if(family.stat==="magic") options.playerActiveEffects=[effect("burn")];
  if(family.stat==="dot") options.monsterActiveEffects=[effect("poison"),effect("burn"),effect("bleed")];
  if(family.stat==="boss") options.monsterIsBoss=true;
  let sample=null;
  for(let i=0;i<3000;i++){
    const seed=(937451+i*987763)>>>0;
    const before=roll(base,seed,options),after=roll(withPet,seed,options);
    if(after[field]>before[field]){sample={family:family.name,field,seed,before:before[field],after:after[field]};break;}
  }
  assert.ok(sample,family.stat+" must improve its actual combat result");result.push(sample);
}
const block=catalog.find(f=>f.stat==="block");
assert.equal(stats(account(block,5,5),{}).blockChance,0);
const healing=catalog.find(f=>f.stat==="healing");
const aura=scaleSupportPartyEffect({key:"party_heal",target:"party",isSelfAura:false,params:{value:500,mode:"flat"}},{providerStats:stats(account(healing,5,5))});
assert.equal(roll(stats({}),1,{partyEffects:[aura],startPlayerHp:100,skipMonsterAttack:true}).finalPlayerHp,615);
assert.equal(roll(stats(account(healing,5,5)),1,{partyEffects:[aura],startPlayerHp:100,skipMonsterAttack:true}).finalPlayerHp,615);
for (const key of ["poison","burn","bleed"]) {
  const p=account(catalog.find(f=>f.stat==="dot"),5,5), opts={skipMonsterAttack:true,skipBasicPlayerAttack:true,monsterActiveEffects:[effect(key)]};
  assert(roll(stats(p),1,opts).totalDamage>roll(stats({}),1,opts).totalDamage,key);
}
console.log(JSON.stringify(result,null,2));
