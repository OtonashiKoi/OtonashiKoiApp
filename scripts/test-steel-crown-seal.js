"use strict";
const assert = require("node:assert/strict");
const seal = require("../src/services/realtime/steelCrownSeal");

const state = {
  currentHp: 6000000,
  damageMap: { a: { damage: 100 }, b: { damage: 80 }, c: { damage: 20 } },
  normalLive: { encounterKey: "metal_throne:1:0", actors: {
    a: { active: true, hp: 100 }, b: { active: true, hp: 100 }, c: { active: true, hp: 100 },
  } },
};
assert.equal(seal.phase(4200001, 6000000), 1);
assert.equal(seal.phase(4200000, 6000000), 1);
assert.equal(seal.phase(1800000, 6000000), 2);
assert.equal(seal.phase(1799999, 6000000), 3);
state.currentHp = 4199999;
seal.crossThreshold(state, 6000000, 1000);
assert.deepEqual(state.normalLive.steelCrownSeal.snapshots[2], ["a", "b", "c"]);
assert.equal(seal.view(state, 1000).cast.status, "pending");
assert.equal(seal.view(state, 1000).cast.readyAt, 4000, "the client receives the server intro deadline");
assert.equal(seal.prepareCast(state, 3999, true, 6000000), null);
assert.equal(seal.prepareCast(state, 4000, false, 6000000), null);
const first = seal.prepareCast(state, 4000, true, 6000000);
assert.equal(first.targetId, "a");
assert.equal(first.endsAt, 34000);
assert.equal(seal.view(state, 5000).targetBasis, "第一階段傷害排名前 1/3");
assert.throws(() => seal.click(state, "a", first.id, "target-op", 5000), /隊友/);
for (let i = 0; i < 15; i++) {
  const helper = i % 2 ? "b" : "c";
  const result = seal.click(state, helper, first.id, `click-${i}`, 5000 + i * 200);
  assert.equal(result.cast.clicks, i + 1);
}
assert.equal(first.status, "released");
assert.equal(seal.click(state, "c", first.id, "click-14", 8000).duplicate, true);
assert.throws(() => seal.click(state, "b", first.id, "late-click", 8000), /已結束/);

// Phase three selects the cumulative first-plus-second phase ranking, which
// may differ from the player who led at the 70% boundary.
state.damageMap.b.damage = 210;
state.damageMap.a.damage = 150;
state.currentHp = 1799999;
seal.crossThreshold(state, 6000000, 9000);
assert.deepEqual(state.normalLive.steelCrownSeal.snapshots[3], ["b", "a", "c"]);
const third = seal.prepareCast(state, 12000, true, 6000000);
assert.equal(third.phase, 3);
assert.equal(third.targetId, "b");
assert.equal(seal.view(state, 12000).targetBasis, "第一、二階段累積傷害排名前 1/3");
seal.click(state, "c", third.id, "phase3-click-1", 12000);
assert.throws(() => seal.click(state, "c", third.id, "phase3-click-2", 12001), /點擊太快/);
const restored = structuredClone(state);
assert.equal(seal.view(restored, 12000).cast.targetId, "b");
assert.equal(seal.nextDeadline(restored), 42000);
const failure = seal.finishExpired(restored, 42000);
assert.deepEqual(failure.deaths, ["b"]);
assert.equal(seal.view(restored, 42000).cast.status, "failed");
assert.equal(restored.normalLive.actors.b.hp, 0);
assert.equal(restored.normalLive.actors.b.active, false);
assert.equal(restored.normalLiveDeath.b.kind, "steel_seal_failed");
assert.deepEqual(seal.finishExpired(restored, 43000), { changed: false, deaths: [] }, "failure cannot kill twice");
assert.equal(seal.nextDeadline(restored), Infinity);
assert.equal(state.normalLive.actors.b.hp, 100, "expiration only mutates the committed candidate");
assert.deepEqual(seal.finishExpired(state, 42000).deaths, ["b"]);
assert.equal(first.status, "released", "a completed phase-two seal never kills its target");

const ranked = Object.fromEntries(
  Array.from({ length: 10 }, (_, i) => [`p${i + 1}`, { damage: 1000 - i * 10, name: `玩家${i + 1}` }])
);
const members = Object.fromEntries(Object.keys(ranked).map(id=>[id,{active:true,hp:100,maxHp:100}]));
const group = {currentHp:4199999,damageMap:ranked,normalLive:{encounterKey:"multi:1",actors:members}};
seal.crossThreshold(group,6000000,1000);
const groupCast=seal.prepareCast(group,4000,true,6000000);
assert.deepEqual(groupCast.targetIds,["p1","p2","p3","p4"],"10 ranked participants lock the top four");
assert.deepEqual(seal.view(group,4000).cast.targetIds,groupCast.targetIds);
assert.throws(()=>seal.click(group,"p4",groupCast.id,"locked-helper",5000),/隊友/);
group.normalLive.actors.p2.hp=0;
group.normalLive.actors.p2.active=false;
assert.equal(seal.finishExpired(group,6000).changed,false,"one target falling does not release the other locks");
for(let i=0;i<15;i++) seal.click(group,"p5",groupCast.id,`group-click-${i}`,7000+i*200);
assert.equal(groupCast.status,"released","15 shared clicks release every locked teammate");
assert.equal(seal.finishExpired(group,35000).changed,false);
assert.equal(group.normalLive.actors.p1.hp,100);
assert.equal(group.normalLive.actors.p3.hp,100);
assert.equal(group.normalLive.actors.p4.hp,100);

const failed={currentHp:4199999,damageMap:ranked,normalLive:{encounterKey:"multi:2",actors:Object.fromEntries(Object.keys(ranked).map(id=>[id,{active:true,hp:100,maxHp:100}]))}};
seal.crossThreshold(failed,6000000,1000);
const failedCast=seal.prepareCast(failed,4000,true,6000000);
const deaths=seal.finishExpired(failed,34000);
assert.deepEqual(deaths.deaths,["p1","p2","p3","p4"],"timeout kills every still-locked player");
assert.deepEqual(seal.view(failed,34000).cast.deathIds,deaths.deaths);
assert.deepEqual(seal.finishExpired(failed,35000),{changed:false,deaths:[]});
console.log("PASS: ranked top third multi-lock, 30s shared seal, 15 shared clicks, partial death and lethal timeout");
