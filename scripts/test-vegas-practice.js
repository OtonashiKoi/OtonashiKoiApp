"use strict";
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { MongoClient } = require("mongodb");
const { VegasPractice, permitted } = require("../src/services/casino/vegasPractice");

const { layout, rules, pockets, payoutFor } = require("../src/services/casino/vegasBets");
function checkLayout() {
  for (const {id, units, numbers} of layout) {
    assert(numbers.length>0 && numbers.every(n=>pockets.includes(n)));
    const wager = { [id]: { amount:units*10000 } };
    assert.equal(pockets.reduce((total,n)=>total+payoutFor(wager,n),0),36*units*10000,id);
  }
  for(const id of ["red","black","even","odd","low","high","column-0","dozen-0"])
    assert(!rules.get(id).numbers.includes("0"));
  assert.deepEqual(rules.get("near-0").numbers,["3","26","0","32","15"]);
  assert.equal(rules.get("orphelins").returns.get("17"),36);
  assert.deepEqual(["voisins","tiers","orphelins","zero-game"].map(id=>rules.get(id).units),[9,6,5,4]);
  assert(!rules.has("split-3-4"));
  assert(!rules.has("00"));
}
async function run() {
  checkLayout();
  const mongo = await MongoMemoryServer.create();
  const client = new MongoClient(mongo.getUri());
  try {
    const collection = client.db("isolated").collection("vegasPracticeTables");
    const start = (Math.floor(Date.now()/60000)+2)*60000;
    let now = start;
    const table = new VegasPractice(collection, () => now, () => 1); // 32
    assert.equal(await table.current(false), null);
    const fresh = await table.state();
    assert.deepEqual(fresh.chips,[10000,50000,100000]);
    assert.equal(new Set(fresh.pockets).size,37);
    assert.equal(fresh.landing,null);
    assert.equal(fresh.balance,3000000);
    assert(!("winner" in fresh));
    assert(permitted("865264891991425055")); assert(!permitted("音無恋"));
    const order = { roundId:fresh.roundId, chip:50000, number:"32", requestId:randomUUID() };
    await Promise.all(Array.from({length:6},()=>table.bet(order)));
    assert.equal((await table.state()).balance,2950000);
    await assert.rejects(table.bet({...order,number:"0"}),{code:"BET_CONFLICT"});
    for(const args of [{chip:0},{chip:100001},{number:0},{number:"37"},{number:"00"},{number:"00."},{requestId:"x"}])
      await assert.rejects(table.bet({...order,...args}),{code:"INVALID_BET"});
    await Promise.all([10000,100000].map(chip=>table.bet({...order,number:"0",chip,requestId:randomUUID()})));
    assert.deepEqual((await table.state()).bets["0"],{amount:110000,count:2});
    now=start+50000;assert.equal((await table.state()).landing,"32");
    await assert.rejects(table.bet({...order,requestId:randomUUID()}),{code:"BETS_CLOSED"});
    now=start+59999;assert.equal((await table.state()).recent.length,0);
    now=start+60000;
    const restarted=new VegasPractice(collection,()=>now,()=>0);
    const reads=await Promise.all(Array.from({length:5},()=>restarted.state()));
    for(const read of reads){
      assert.equal(read.balance,4640000);assert.equal(read.stake,0);assert.equal(read.recent.length,1);
      assert.deepEqual(read.recent[0],{wheelVersion:2,roundId:fresh.roundId,number:"32",stake:160000,payout:1800000});
    }
    await assert.rejects(restarted.bet(order),{code:"BETS_CLOSED"});
    await collection.updateOne({_id:"865264891991425055"},{$set:{balance:10000}});
    const next={...order,roundId:fresh.roundId+1,number:"1",chip:10000,requestId:randomUUID()};
    await restarted.bet(next);
    await assert.rejects(restarted.bet({...next,requestId:randomUUID()}),{code:"INSUFFICIENT_CHIPS"});
    now+=60000;assert.equal((await restarted.state()).balance,3000000);
    const combined = { ...next, roundId:(await restarted.state()).roundId, number:"near-0", requestId:randomUUID() };
    await Promise.all([restarted.bet(combined),restarted.bet(combined)]);
    assert.equal((await restarted.state()).stake,50000);
    for (const number of ["red","corner-0-1-2-3","voisins","zero-game"]) {
      await restarted.bet({...combined,number,requestId:randomUUID()});
    }
    now+=60000;
    const settled=await restarted.state();
    assert.equal(settled.recent.at(-1).stake,200000);
    assert.equal(settled.recent.at(-1).payout,(36+9+24+18)*10000);
    // An already accepted double-zero wager receives the exact payout of its original wheel.
    await collection.updateOne({_id:"865264891991425055"},{$unset:{wheelVersion:""},$set:{
      winner:"00",bets:{"00":{amount:50000,count:1}},stake:50000, balance:2500000
    }});
    now+=60000;
    const migrated=await restarted.state();
    assert.equal(migrated.balance,4300000); assert.equal(migrated.recent.at(-1).wheelVersion,1);
    assert.equal(migrated.wheelVersion,2);assert(!migrated.pockets.includes("00"));
    for (let round=0; round<12; round++) {
      now += 60000;
      await restarted.state();
    }
    const history = (await restarted.state()).recent;
    assert.deepEqual(history.map(r=>r.roundId), Array.from({length:10}, (_,i)=>Math.floor(now/60000)-10+i));
    assert(history.every(result=>result.number==="0")); // Repeated numbers are distinct rounds.
    assert.deepEqual((await client.db("isolated").listCollections().toArray()).map(x=>x.name),["vegasPracticeTables"]);
    console.log("PASS single-zero layout, mixed payouts, legacy handover, ownership, 37 pockets, chip denominations, stacking, concurrent retries, cutoff, recovery, single payout and practice refill");
  } finally { await client.close(); await mongo.stop(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
