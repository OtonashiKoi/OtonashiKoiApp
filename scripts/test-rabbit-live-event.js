"use strict";
const assert = require("node:assert/strict");
const r = require("../src/shared/rabbitLiveEvent");

function state(count = 1) {
  return { currentHp: 4500000, normalLive: { encounterKey: "rabbit:test:1", actors: Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`p${i}`, { active: true, hp: 10000, maxHp: 10000 }])) } };
}
function complete(s, cast, id, now) {
  for (let step = 1; step <= r.POKES_PER_PLAYER; step++) {
    const result = r.poke(s, id, cast.id, now, step);
    assert.equal(result.ok, true);
    assert.equal(result.hits, step);
  }
}
function run() {
  assert.equal(r.POKES_PER_PLAYER, 5);
  for (const [count, target] of [[1,1],[2,2],[3,3],[4,3],[6,5],[7,5],[10,7],[11,8]]) {
    const s=state(count),mark=r.nextThreshold(s,4500000);
    assert.deepEqual(mark,{mark:70,hp:3150000});
    const cast=r.startCast(s,mark.mark,100000);
    assert.equal(cast.target,target);
    assert.equal(r.poke(s,"p0",cast.id,103199,1).ok,false);
    assert.equal(r.poke(s,"p0",cast.id,103200,3).ok,false);
    for(let i=0;i<target;i++) {
      for(let step=1;step<=r.POKES_PER_PLAYER;step++) {
        const result=r.poke(s,`p${i}`,cast.id,103200,step);
        assert.equal(result.ok,true);
        assert.equal(result.interrupted,i===target-1&&step===r.POKES_PER_PLAYER);
        if(i===0&&step===2){
          assert.equal(r.poke(s,"p0",cast.id,103200,2).duplicate,true);
          assert.equal(r.view(s,103200).hits.p0,2);
        }
      }
    }
    assert.equal(r.view(s,103200).phase,"recovery");
    assert.equal(r.poke(s,"p0",cast.id,103201,5).duplicate,true);
    assert.equal(r.nextThreshold(s,4500000).mark,40);
  }
  const s=state(7),cast=r.startCast(s,70,100000);
  for(let i=2;i<7;i++)s.normalLive.actors[`p${i}`].hp=0;
  complete(s,cast,"p0",103200);
  assert.equal(r.view(s,103200).target,2);
  assert.equal(r.view(s,103200).phase,"casting");
  complete(s,cast,"p1",103200);
  assert.equal(r.view(s,103200).kind,"success");
  const f=state(2),fail=r.startCast(f,70,100000);
  f.normalLive.actors.p0.hp=50;f.normalLive.actors.p1.hp=0;
  assert.equal(r.expire(f,113200),true);
  assert.equal(f.normalLive.actors.p0.hp,50);
  assert.equal(f.normalLive.actors.p1.hp,0);
  assert.equal(r.expire(f,113201),false);
  assert.equal(r.view(f,113201).kind,"failure");
  const t=state(1);
  assert.equal(r.recordHit(t,100,100000),false);
  for(let i=1;i<=5;i++)r.recordHit(t,100,100000+i*8000);
  assert.equal(r.view(t,140000).phase,"rage");
  assert.equal(r.combatModifiers(t,140000).bossDodge,0);
  assert.equal(r.view(t,170001).phase,"small");
  console.log("rabbit live event: 8 target sizes, five ordered hits per player, duplicate, death, crush, rage passed");
}
run();
