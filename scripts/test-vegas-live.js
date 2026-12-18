"use strict";
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { MongoClient } = require("mongodb");
const { createStandaloneCurrencySettlement } = require("../src/adapters/mongo/standaloneCurrencySettlement");
const { VegasTable } = require("../src/services/casino/vegasTable");

async function run() {
  const mongo = await MongoMemoryServer.create();
  const client = new MongoClient(mongo.getUri());
  try {
    const db = client.db("vegas_test"), getDb = async () => db;
    const repo = createStandaloneCurrencySettlement({ getDb });
    const wallets = db.collection("wallets");
    const [a,b,c] = ["a","b","c"].map(discordId => ({ discordId, displayName: discordId }));
    await wallets.insertMany([a,b,c].map(p => ({ playerId:p.discordId, gold:100000, seasonKey:"test" })));
    const notices = [];
    let now = 60000000, interrupt = "";
    const options = {
      getDb, now: () => now, pick: () => 1, notify: (id,n) => notices.push([id,n]),
      walletRepository: { findByPlayerId: playerId => wallets.findOne({playerId}) },
      rewardService: { async grantCurrency({discordId, ...data}) {
        await repo.grantCurrencyAtomic({playerId:discordId,...data});
        if (interrupt === data.source) { interrupt = ""; throw Error("lost acknowledgement"); }
      } }
    };
    const table = new VegasTable(options);
    const first = await table.state(a);
    const order = number => ({number, chip:10000, roundId:first.roundId, requestId:randomUUID()});
    const win = order("32");
    interrupt = "casino:bet";
    await assert.rejects(table.bet(a,win), /lost acknowledgement/);
    await Promise.all([table.bet(a,win),table.bet(a,win)]);
    await assert.rejects(table.bet(a,{...win,number:"0"}), {code:"BET_CONFLICT"});
    await assert.rejects(table.bet(a,order("00")), {code:"INVALID_BET"});
    await assert.rejects(table.bet(a,{...order("voisins"),chip:100000}), {code:"INSUFFICIENT_BALANCE"});
    await table.bet(b,order("red")); await table.bet(b,order("black")); await table.bet(c,order("0"));
    assert.equal((await table.state(a)).balance,90000);
    assert.equal((await table.state(b)).stake,20000);
    now += 50000;
    await assert.rejects(table.bet(c,order("red")), {code:"BETS_CLOSED"});
    assert.equal((await table.state(b)).landing,"32");
    now += 10000;
    interrupt = "casino:payout";
    await assert.rejects(table.sync(), /lost acknowledgement/);
    const restarted = new VegasTable(options);
    await Promise.all([restarted.sync(),restarted.sync(),restarted.state(b)]);
    assert.equal((await restarted.state(a)).balance,450000);
    assert.equal((await restarted.state(b)).balance,100000);
    assert.equal((await restarted.state(c)).balance,90000);
    assert.equal((await restarted.state(a)).recent[0].payout,360000);
    assert.equal((await restarted.state(b)).recent[0].payout,20000);
    assert.equal((await restarted.state(c)).recent[0].payout,0);
    assert.deepEqual(notices.map(([id,n])=>[id,n.type,n.meta.payout]),[["a","vegas_round",360000]]);
    assert.equal(await db.collection("transactions").countDocuments(),6);
    console.log("PASS: shared outcome, private stakes, duplicate admission, cutoff, three outcomes, interrupted debit and payout, receipts and balances");
  } finally { await client.close(); await mongo.stop(); }
}
run().catch(e => { console.error(e); process.exitCode=1; });
