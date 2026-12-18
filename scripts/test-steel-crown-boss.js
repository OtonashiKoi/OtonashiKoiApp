"use strict";
const assert = require("node:assert/strict");
const { phaseAt, attacks, splitAttacks } = require("../src/shared/steelCrownBoss");
const { runCombatLoop } = require("../src/shared/combatLoop");
const p = { maxHp:100000, atk:100, def:0, flatDef:0, str:10, agi:25, vit:10, int:10, dex:10, luk:10,
  hit:100, dodge:0, crit:0, combo:0, comboDamageMultiplier:1, dmgMin:1, dmgMax:1, weaponType:"sword_1h" };
const m = { maxHp:1500000, atk:165, def:55, flatDef:0, agi:20, dex:10, luk:10, hit:100, dodge:0, critRate:0 };
const opts = { zone:"metal_throne", monsterIsBoss:true, skipPlayerAttack:true };
function battle(hp, rounds, options = opts, stats = p, monster = m) {
  const saved = Math.random; Math.random = () => .5;
  try { return runCombatLoop({ ...stats }, { ...monster }, "赫鋼", hp, rounds, { ...options }); }
  finally { Math.random = saved; }
}
assert.equal(phaseAt(1050000,1500000),1); assert.equal(phaseAt(1049999,1500000),2);
assert.equal(phaseAt(450000,1500000),2); assert.equal(phaseAt(449999,1500000),3);
for (const [phase,hp] of [[1,1400000],[2,800000],[3,300000]]) {
  const r = battle(hp,6,opts,{...p,agi:20});
  assert.equal(r.steelCrownEvents.length,6);
  for (const e of r.steelCrownEvents) assert.deepEqual(e.hits,attacks(phase,e.action));
}
assert.deepEqual(attacks(3,6).map(x=>x.factor),[3.5,1.25,1.25]);
const segments = splitAttacks(attacks(3,6),165,1,1,100,3);
assert.ok(Math.abs(segments.reduce((s,x)=>s+x.factor,0)-6)<1e-10);
for (const [diff,count] of [[5,8],[6,7],[15,7],[16,4]]) {
  const r=battle(300000,8,opts,{...p,agi:20+diff});
  assert.equal(r.steelCrownEvents.length,count);
  assert.deepEqual(r.steelCrownEvents.map(x=>x.action),Array.from({length:count},(_,i)=>i+1));
}
assert.equal(battle(300000,8,{...opts,skipMonsterAttack:true}).steelCrownEvents.length,0);
assert.equal(battle(300000,6,{...opts,zone:"dragon_king_lair"}).steelCrownEvents,undefined);
assert.equal(battle(300000,6,{...opts,monsterIsBoss:false}).steelCrownEvents,undefined);
const crossed = battle(4300,15,{...opts,skipPlayerAttack:false},{...p,atk:1000,agi:20},{...m,maxHp:6000,def:0});
assert.ok(crossed.steelCrownEvents.some(x=>x.phase===2));
assert.ok(crossed.steelCrownEvents.some(x=>x.phase===3));
const log=battle(300000,6,opts,{...p,agi:20}).roundLogs.join("\n");
assert.ok(log.includes("爐心過載") && log.includes("浮游兵裝"));
assert.ok(!log.includes("發動【"));
for (const [hp, phase, factors] of [[1400000,1,[2]],[800000,2,[1.25,1.25]],[300000,3,[3.5,1.25,1.25]]]) {
  const live = battle(hp, 15, {...opts, liveNormalCombat:true, actionSession:{}, startMonsterHp:hp,
    startPlayerHp:p.maxHp, steelCrownAction:6, skipPlayerAttack:true}, {...p,agi:20});
  assert.equal(live.steelCrownEvents.length,1);
  assert.equal(live.steelCrownEvents[0].phase,phase);
  assert.deepEqual(live.steelCrownEvents[0].hits.map(hit=>hit.factor),factors);
}
const pressure = battle(1000000, 15, {...opts, liveNormalCombat:true, actionSession:{},
  startMonsterHp:1000000, startPlayerHp:10000, steelCrownAction:6, playerLevel:50},
  {...p,maxHp:10000,def:54.5,flatDef:3,agi:20,dodge:0},
  {...m,maxHp:6000000,atk:345,level:65,agi:90,defIgnorePct:15,int:20,hit:100});
assert.equal(pressure.steelCrownEvents[0].segments,7);
assert.ok(pressure.damageTaken >= 1300 && pressure.damageTaken <= 1625,
  `phase 3 stack should threaten a geared defender, got ${pressure.damageTaken}`);
const dotEffects = ["poison", "burn", "bleed", "shock_dot", "curse_dot"].map(key => ({
  key, params: { value: 100, damagePercent: 100, duration: { mode: "turns", value: 100 } }, appliedAt: 1
}));
dotEffects.push({ key: "shield", params: { value: 25, amount: 25, duration: { mode: "turns", value: 100 } }, appliedAt: 1 });
const immune = battle(1000000, 15, { ...opts, liveNormalCombat: true, actionSession: {},
  startPlayerHp: 1, startMonsterHp: 1000000, skipMonsterAttack: true, steelCrownSealImmune: true,
  playerActiveEffects: dotEffects, equipped: {} });
assert.equal(immune.finalPlayerHp, 1, "seal immunity blocks every persistent damage type");
assert.equal(immune.damageTaken, 0);
assert.equal(immune.playerActiveEffects.find(e => e.key === "shield").params.amount, 25, "immunity cannot consume shields");
console.log("PASS: 赫鋼階段與招式、拆段、AGI計數、狙鎖持續傷害免疫與護盾保留");
