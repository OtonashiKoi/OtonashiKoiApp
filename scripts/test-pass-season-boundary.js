"use strict";

// Real player routes, JWT middleware, Mongo repositories, and the standalone
// wallet journal. Each invocation creates its own Mongo process and HTTP port.
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { randomUUID } = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");
const { MongoMemoryServer } = require("mongodb-memory-server");

const oldSeason = "pass-boundary-autumn";
const newSeason = "first-snow-wishes";
const whitelist = "999000000000000001";
const ordinary = "999000000000000002";

function latch() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

async function main() {
  const mem = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mem.getUri();
  process.env.MONGODB_DB_NAME = "test_pass_season_boundary";
  process.env.JWT_SECRET = "pass-boundary-local-fixture-only";
  const { getMongoDb, closeMongoClient } = require("../src/adapters/mongo/createMongoClient");
  const { createMongoRepositories } = require("../src/adapters/mongo/createMongoRepositories");
  const { createStandaloneCurrencySettlement } = require("../src/adapters/mongo/standaloneCurrencySettlement");
  const { RewardService } = require("../src/services/reward/rewardService");
  const { PassService, buildLevels } = require("../src/services/pass/passService");
  const { createPlayerAppRoutes } = require("../src/api/routes/playerAppRoutes");
  const { createGameProgress } = require("../src/domain/progress/createGameProgress");
  const { fail } = require("../src/shared/response");
  const maintenance = require("../src/services/access/maintenanceStore");
  const season = require("../src/services/access/seasonStateStore");
  let server;
  let releaseFault;
  try {
    const db = await getMongoDb();
    assert.equal(db.databaseName, "test_pass_season_boundary");
    const repos = createMongoRepositories();
    const { progressRepository, walletRepository, itemRepository } = repos;
    let walletFault = async () => {};
    const journal = createStandaloneCurrencySettlement({ getDb: () => db, fault: point => walletFault(point) });
    const identity = { ensurePlayer: async discordId => ({ player: { discordId } }) };
    const rewardService = new RewardService(identity, walletRepository, journal);
    const pass = new PassService({ progressRepository, itemRepository, rewardService });
    const app = express();
    app.use(express.json());
    app.use(createPlayerAppRoutes({ ...repos, passService: pass }, null));
    const { createSummonRoutes } = require("../src/api/routes/summonRoutes");
    app.use(createSummonRoutes({ progressRepository, itemRepository, transactionRepository: journal }));
    app.use((err, req, res, next) => res.status(err.status || 500).json(fail(err.code || "INTERNAL", err.message)));
    server = await new Promise(resolve => {
      const http = app.listen(0, "127.0.0.1", () => resolve(http));
    });
    const base = "http://127.0.0.1:" + server.address().port;
    async function call(id, route = "", body) {
      const token = jwt.sign({ discordId: id, displayName: "Season boundary test" }, process.env.JWT_SECRET);
      const res = await fetch(base + (route.startsWith("/api/") ? route : "/api/me/pass" + route), {
        method: body === undefined ? "GET" : "POST",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      const result = await res.json();
      return { http: res.status, ...result };
    }
    const claim = (id, seasonKey, level, track = "free") => call(id, "/claim", { seasonKey, level, track });
    const unlock = (id, seasonKey) => call(id, "/unlock", { seasonKey });
    function expect(result, http, code) {
      assert.equal(result.http, http, JSON.stringify(result));
      assert.equal(result.code, code, JSON.stringify(result));
      return result.data;
    }
    async function economicState(id) {
      const [wallet, state, player, transactions] = await Promise.all([
        db.collection("wallets").findOne({ playerId: id }),
        db.collection("passState").findOne({ _id: id }),
        db.collection("progress").findOne({ playerId: id }),
        db.collection("transactions").countDocuments({ playerId: id }),
      ]);
      return { gold: wallet.gold, diamonds: wallet.diamond, unlocked: state.unlocked,
        pendingUnlock: state.unlocked ? null : state.unlockOperation ?? null, pendingClaims: state.pendingClaims || [],
        seasonKey: state.seasonKey, points: state.points, free: state.claimedFree, paid: state.claimedPaid,
        inventory: player.inventory, receipts: player.passRewardReceipts || [], transactions };
    }
    async function setPhase(phase) {
      await maintenance.setState({ enabled: false, strict: false, openAt: null, activateAt: null, whitelist: [whitelist], ...phase });
    }
    async function switchSeason(key) {
      await season.activate(key);
      await pass.resetSeason(key);
      // Use the same persisted boundaries as the reset job. The separate reset
      // integration test covers the full reset, backups, and recovery loop.
      await db.collection("wallets").updateMany({}, { $set: { seasonKey: key, gold: 0 } });
      await db.collection("progress").updateMany({}, { $set: { seasonKey: key, inventory: [], passRewardReceipts: [] } });
    }
    await setPhase({});
    await switchSeason(oldSeason);
    const gem = buildLevels()[0].free.items[0].itemId;
    const { NPC_CHANCES, PACK_ID } = require("../src/shared/starterPack");
    const snapshot = process.argv.find(arg => arg.startsWith("--items-snapshot="))?.slice("--items-snapshot=".length);
    let catalog;
    if (snapshot) {
      const bytes = require("node:fs").readFileSync(snapshot);
      const raw = snapshot.endsWith(".gz") ? require("node:zlib").gunzipSync(bytes) : bytes;
      catalog = [];
      for (let offset = 0; offset < raw.length;) {
        const length = raw.readInt32LE(offset);
        assert(length >= 5 && offset + length <= raw.length, "invalid snapshot BSON length");
        catalog.push(require("mongodb").BSON.deserialize(raw.subarray(offset, offset + length)));
        offset += length;
      }
    } else {
      catalog = [{ id: PACK_ID, name: "新手卡包" },
        { id: "4a7c2dd6-1d33-4613-a5aa-913924d12eed", name: "木盾", itemType: "equipment", equipSlot: "shield", tier: "D" },
        ...Object.keys(NPC_CHANCES).map(id => ({ id, name: id, isNpcCard: true, itemType: "equipment", equipSlot: "special", tier: "D" }))];
    }
    const knownItems = new Set(catalog.map(item => item.id));
    const catalogIds = new Set(buildLevels(newSeason).flatMap(row =>
      [row.free, row.paid].flatMap(track => track.items.map(item => item.itemId))));
    for (const id of catalogIds) if (!knownItems.has(id)) catalog.push({ id, name: id, itemType: "consumable" });
    await db.collection("items").insertMany(catalog);
    for (const id of [ordinary, whitelist]) {
      const progress = createGameProgress(id);
      await db.collection("progress").insertOne({ ...progress, seasonKey: oldSeason });
      await db.collection("wallets").insertOne({ playerId: id, seasonKey: oldSeason, gold: 0, diamond: 20 });
      await pass.adminAddPoints(id, 1000, { set: true });
    }
    const previousPage = expect(await call(whitelist), 200, "OK");
    assert.equal(previousPage.seasonKey, oldSeason);
    assert.equal(previousPage.rewardsOpen, true);
    for (const phase of [
      { enabled: true }, { enabled: true, strict: true },
      { openAt: new Date(Date.now() + 3600000).toISOString() },
      { activateAt: new Date(Date.now() - 3600000).toISOString() },
    ]) {
      await setPhase(phase);
      for (const id of [whitelist, ordinary]) {
        const before = await economicState(id);
        if (id === whitelist) assert.equal(expect(await call(id), 200, "OK").rewardsOpen, false);
        else expect(await call(id), 403, "SEASON_ENDED");
        const code = id === whitelist ? "PASS_REWARDS_CLOSED" : "SEASON_ENDED";
        expect(await unlock(id, oldSeason), 403, code);
        expect(await claim(id, oldSeason, 1), 403, code);
        expect(await claim(id, oldSeason, 1, "paid"), 403, code);
        assert.deepEqual(await economicState(id), before, "closed phase mutated player");
      }
    }
    console.log("PASS: offline, strict, scheduled opening, scheduled closure; ordinary and whitelisted accounts");
    await setPhase({});
    // During the reset window the pass and active-game keys can briefly differ.
    const initial = await economicState(whitelist);
    await season.activate(newSeason);
    const changing = expect(await call(whitelist), 200, "OK");
    assert.equal(changing.rewardsOpen, false);
    for (const key of [oldSeason, newSeason]) {
      expect(await unlock(whitelist, key), 409, "PASS_SEASON_CHANGED");
      expect(await claim(whitelist, key, 1), 409, "PASS_SEASON_CHANGED");
    }
    assert.deepEqual(await economicState(whitelist), initial);
    const noPass = "999000000000000003";
    expect(await call(noPass), 200, "OK");
    assert.equal(await db.collection("passState").countDocuments({ _id: noPass }), 0, "GET cannot create or reset a pass");
    await season.activate(oldSeason);
    console.log("PASS: split game/pass keys fail closed, including read-only GET for a player without pass state");
    for (const invalid of [undefined, "", "not-this-season"]) {
      expect(await unlock(whitelist, invalid), 409, "PASS_SEASON_CHANGED");
      expect(await claim(whitelist, invalid, 1), 409, "PASS_SEASON_CHANGED");
    }
    assert.deepEqual(await economicState(whitelist), initial);
    // First reward succeeds; the remaining entries in this page's batch carry the same old key.
    expect(await claim(whitelist, previousPage.seasonKey, 1), 200, "OK");
    assert.equal((await economicState(whitelist)).gold, 1650);
    await switchSeason(newSeason);
    await pass.adminAddPoints(whitelist, 1000, { set: true });
    const nextPage = expect(await call(whitelist), 200, "OK");
    assert.equal(nextPage.seasonKey, newSeason);
    assert.equal(nextPage.rewardsOpen, true);
    // Check the entire published table, including all original currencies and items.
    const ticketLevels = [
      [5, "free", "starter", "single"], [15, "free", "pets", "single"], [25, "free", "companions", "single"],
      [10, "paid", "starter", "ten"], [20, "paid", "pets", "ten"], [30, "paid", "companions", "ten"],
    ];
    const tickets = ticketLevels.map(([level, track, pool, count]) => ({ level, track, itemId: `summon-ticket-gold-${pool}-${count}` }));
    const starTen = "summon-ticket-diamond-companions-ten";
    const starLevels = [5, 10, 20, 30];
    for (const row of previousPage.levels) {
      const next = nextPage.levels.find(candidate => candidate.level === row.level);
      assert(next);
      for (const track of ["free", "paid"]) {
        const isTicket = item => item.itemId.startsWith("summon-ticket-");
        assert.equal(row[track].items.some(isTicket), false);
        const expected = tickets.filter(ticket => ticket.track === track && ticket.level === row.level).map(ticket => ({ itemId: ticket.itemId, qty: 1 }));
        if (track === "free" && row.level === 30) expected.push({ itemId: starTen, qty: 1 });
        if (track === "paid" && starLevels.includes(row.level)) expected.push({ itemId: starTen, qty: 1 });
        assert.deepEqual(next[track].items.filter(isTicket).map(({ itemId, qty }) => ({ itemId, qty })), expected);
        const { diamond: oldDiamond, ...originalRewards } = row[track];
        assert.equal(oldDiamond || 0, track === "paid" && row.level % 10 === 0 ? 1 : 0);
        assert.deepEqual({ ...next[track], items: next[track].items.filter(item => !isTicket(item)) }, originalRewards);
      }
    }
    const afterCutover = await economicState(whitelist);
    const staleRequests = [unlock(whitelist, previousPage.seasonKey),
      ...[1, 2, 3, 4].map(level => claim(whitelist, previousPage.seasonKey, level))];
    for (const response of await Promise.all(staleRequests)) expect(response, 409, "PASS_SEASON_CHANGED");
    assert.deepEqual(await economicState(whitelist), afterCutover);
    console.log("PASS: missing and stale keys; partially completed batch cannot claim in a populated new season");

    // Legitimate older wallets without a season are bound only to their owner's
    // matching progress. Explicitly old wallets cannot be retagged by a claim.
    await db.collection("wallets").updateOne({ playerId: whitelist }, { $set: { seasonKey: oldSeason } });
    expect(await unlock(whitelist, newSeason), 409, "PASS_SEASON_CHANGED");
    assert.equal((await db.collection("wallets").findOne({ playerId: whitelist })).seasonKey, oldSeason);
    assert.deepEqual(await economicState(whitelist), afterCutover);
    expect(await claim(whitelist, newSeason, 1), 409, "PASS_SEASON_CHANGED");
    assert.deepEqual(await economicState(whitelist), afterCutover);
    await db.collection("wallets").updateOne({ playerId: whitelist }, { $unset: { seasonKey: "" } });
    const unlocks = await Promise.all(Array.from({ length: 5 }, () => unlock(whitelist, newSeason)));
    assert.equal(unlocks.filter(r => r.http === 200).length, 1);
    const claims = await Promise.all(Array.from({ length: 8 }, () => claim(whitelist, newSeason, 1)));
    assert.equal(claims.filter(r => r.http === 200).length, 1);
    expect(await claim(whitelist, newSeason, 1, "paid"), 200, "OK");
    const current = await economicState(whitelist);
    assert.equal(current.unlocked, true);
    assert.equal(current.diamonds, 15);
    assert.equal(current.gold, 4950);
    assert.equal(current.transactions - afterCutover.transactions, 3);
    assert.deepEqual(current.free, [1]);
    assert.deepEqual(current.paid, [1]);
    assert.equal(current.inventory.find(item => item.itemId === gem).stackCount, 3);
    console.log("PASS: correctly keyed new-season unlock, free and paid; concurrent repeated requests settle once");

    await pass.adminAddPoints(whitelist, 7500, { set: true });
    tickets.push({ level: 5, track: "paid", itemId: starTen });
    let starCount = 0;
    for (const ticket of tickets) {
      const before = await economicState(whitelist);
      expect(await claim(whitelist, newSeason, ticket.level, ticket.track), 200, "OK");
      const awarded = await economicState(whitelist);
      const count = awarded.inventory.filter(entry => entry.itemId === ticket.itemId)
        .reduce((sum, entry) => sum + (entry.stackCount || 1), 0);
      if (ticket.track === "paid" && starLevels.includes(ticket.level)) starCount++;
      assert.equal(count, ticket.itemId === starTen ? starCount : 1);
      assert.equal(require("../src/shared/summonTickets").ticketBalances(awarded.inventory)[starTen], starCount);
      assert(awarded.transactions > before.transactions);
      assert.equal((await claim(whitelist, newSeason, ticket.level, ticket.track)).http, 400);
      assert.deepEqual(await economicState(whitelist), awarded, "retry duplicated " + ticket.itemId);
    }
    assert.equal(starCount, 4);
    const afterMilestones = await economicState(whitelist);
    assert.equal(afterMilestones.diamonds, current.diamonds);
    for (const row of nextPage.levels) {
      if (!afterMilestones.paid.includes(row.level)) expect(await claim(whitelist, newSeason, row.level, "paid"), 200, "OK");
    }
    const fullPaid = await economicState(whitelist);
    assert.equal(fullPaid.paid.length, 30);
    assert.equal(fullPaid.diamonds, current.diamonds);
    assert.equal(require("../src/shared/summonTickets").ticketBalances(fullPaid.inventory)[starTen], 4);
    console.log("PASS: first-snow premium unlock costs 5 diamonds; claiming all 30 paid levels returns zero diamonds");
    console.log("PASS: all 60 old-season rewards preserved; six first-snow-only gold tickets granted and retried through HTTP");

    // Redeem the SAME tickets granted above through the actual starter pool.
    // The ten-draw action awards its normal bonus draw for eleven total prizes.
    const summonRoute = "/api/me/summon";
    const summon = await call(whitelist, summonRoute);
    assert.equal(summon.http, 200, JSON.stringify(summon));
    assert.equal(summon.data.seasonKey, newSeason);
    assert.equal(summon.data.ticketsOpen, true);
    const eligibleItems = new Map(summon.data.starterPack.entries.map(item => [item.key, item]));
    const { ticketBalances } = require("../src/shared/summonTickets");
    const beforeRedemption = await economicState(whitelist);
    const blockedDraw = { seasonKey: oldSeason, ticketId: "summon-ticket-gold-starter-single", operationId: randomUUID(), currency: "gold", pool: "starter", count: 1 };
    expect(await call(whitelist, summonRoute, blockedDraw), 409, "SUMMON_TICKET_SEASON");
    await setPhase({ enabled: true });
    assert.equal((await call(whitelist, summonRoute)).data.ticketsOpen, false);
    expect(await call(whitelist, summonRoute, { ...blockedDraw, seasonKey: newSeason }), 403, "SUMMON_TICKET_CLOSED");
    assert.deepEqual(await economicState(whitelist), beforeRedemption);
    assert.equal(await db.collection("summonOrders").countDocuments({ playerId: whitelist }), 0);
    await setPhase({});
    let totalRewards = 0;
    for (const [suffix, count] of [["single", 1], ["ten", 11]]) {
      const ticketId = "summon-ticket-gold-starter-" + suffix;
      assert.equal(summon.data.tickets[ticketId], 1);
      const input = { seasonKey: newSeason, ticketId, operationId: randomUUID(), currency: "gold", pool: "starter", count };
      const initialInventory = (await economicState(whitelist)).inventory;
      const previousUuids = new Set(initialInventory.map(item => item.uuid));
      const redeemed = await call(whitelist, summonRoute, input);
      assert.equal(redeemed.http, 200, JSON.stringify(redeemed));
      const prizes = redeemed.data.prizes;
      assert.equal(prizes.length, count);
      assert.equal(redeemed.data.ticketId, ticketId);
      const inventory = (await economicState(whitelist)).inventory;
      assert.equal(ticketBalances(inventory)[ticketId], 0);
      const additions = inventory.filter(item => !previousUuids.has(item.uuid));
      assert.deepEqual(additions.map(item => item.itemId).sort(), prizes.map(prize => prize.key).sort());
      for (const prize of prizes) {
        const library = eligibleItems.get(prize.key);
        assert(library, "reward is absent from the real starter pool");
        assert.equal(prize.kind, library.kind);
        assert(prize.kind === "card" || (prize.kind === "gear" && library.tier === "D"));
      }
      const persisted = await economicState(whitelist);
      assert.equal(persisted.gold, beforeRedemption.gold);
      assert.equal(persisted.diamonds, beforeRedemption.diamonds);
      assert.equal(persisted.transactions, beforeRedemption.transactions);
      const order = await db.collection("summonOrders").findOne({ playerId: whitelist, operationId: input.operationId });
      assert.equal(order.cost, 0);
      assert.equal(order.pending, false);
      assert.deepEqual(order.result.prizes, prizes);
      const retries = await Promise.all(Array.from({ length: 3 }, () => call(whitelist, summonRoute, input)));
      for (const retry of retries) {
        assert.equal(retry.http, 200);
        assert.deepEqual(retry.data, redeemed.data);
      }
      assert.deepEqual(await economicState(whitelist), persisted);
      totalRewards += prizes.length;
    }
    assert.equal(totalRewards, 12);
    assert.equal(await db.collection("summonOrders").countDocuments({ playerId: whitelist, pending: false }), 2);
    console.log("PASS: earned free single + premium ten-draw tickets redeemed at original starter pool; 1 + 11 real awards persisted, zero wallet change and idempotent replays");

    await pass.adminAddPoints(ordinary, 7499, { set: true });
    assert.equal((await claim(ordinary, newSeason, 30)).http, 400);
    const freeBefore = await economicState(ordinary);
    assert.equal(freeBefore.unlocked, false);
    await pass.adminAddPoints(ordinary, 1);
    const freeFinalClaims = await Promise.all([claim(ordinary, newSeason, 30), claim(ordinary, newSeason, 30)]);
    assert.deepEqual(freeFinalClaims.map(r => r.http).sort(), [200, 400]);
    const freeAfter = await economicState(ordinary);
    assert.equal(ticketBalances(freeAfter.inventory)[starTen], 1);
    assert.equal(freeAfter.diamonds, freeBefore.diamonds);
    assert.equal(freeAfter.unlocked, false);

    if (snapshot) {
      const villageCleared = { ownedCompanions: { ...require("../src/shared/ownedCompanions").freshState(), villageEgretCompleted: true, villageEgretReceived: true } };
      await db.collection("progress").updateMany({ playerId: { $in: [ordinary, whitelist] } }, { $set: villageCleared });
      const freeUse = { currency: "diamond", pool: "companions", count: 10, ticketId: starTen, seasonKey: newSeason, operationId: randomUUID() };
      const freeDraw = await call(ordinary, summonRoute, freeUse);
      assert.equal(freeDraw.http, 200, JSON.stringify(freeDraw));
      assert.equal(freeDraw.data.prizes.length, 10);
      assert.deepEqual((await call(ordinary, summonRoute, freeUse)).data, freeDraw.data);
      const freeRedeemed = await economicState(ordinary);
      assert.equal(ticketBalances(freeRedeemed.inventory)[starTen], 0);
      assert.equal(freeRedeemed.diamonds, freeBefore.diamonds);
      console.log("PASS: free level 30 requires 7500 points, grants one voucher and redeems exactly ten draws without premium");
      const beforeStars = await economicState(whitelist);
      for (let i = 0; i < 4; i++) {
        const use = { currency: "diamond", pool: "companions", count: 10, ticketId: starTen, seasonKey: newSeason, operationId: randomUUID() };
        const drawn = await call(whitelist, summonRoute, use);
        assert.equal(drawn.http, 200, JSON.stringify(drawn));
        assert.equal(drawn.data.prizes.length, 10);
        assert.deepEqual((await call(whitelist, summonRoute, use)).data, drawn.data);
      }
      const afterStars = await economicState(whitelist);
      assert.equal(ticketBalances(afterStars.inventory)[starTen], 0);
      assert.equal(afterStars.diamonds, beforeStars.diamonds);
      console.log("PASS: four premium ten-draw vouchers earned at separate levels and redeemed for 40 diamond companion draws");
      const voucherPlayer = "999000000000000099";
      const vouchers = require("../src/shared/summonTickets").SUMMON_TICKETS.filter(t => t.currency === "diamond");
      const { drawBatch } = require("../src/services/summon/drawRules");
      // A different open season can redeem persistent vouchers, with no diamond balance.
      await season.activate(oldSeason);
      await db.collection("progress").insertOne({...createGameProgress(voucherPlayer), seasonKey: oldSeason, inventory:
        vouchers.map(t => ({uuid: randomUUID(), itemId: t.id, stackCount: 1})), summonCounters: {diamond_companions: 59}});
      await db.collection("wallets").insertOne({playerId: voucherPlayer, seasonKey: oldSeason, diamond: 0, gold: 0});
      await db.collection("progress").updateOne({ playerId: voucherPlayer }, { $set: villageCleared });
      const state = (await call(voucherPlayer, summonRoute)).data;
      assert.equal(state.diamondTicketsOpen, true);
      assert.equal(state.ticketsOpen, false);
      for (const t of vouchers) {
        const input = {currency: t.currency, pool: t.pool, count: t.count, ticketId: t.id, seasonKey: oldSeason, operationId: randomUUID()};
        expect(await call(voucherPlayer, summonRoute, {...input, pool: "pets"}), 400, "SUMMON_TICKET_INVALID");
        expect(await call(voucherPlayer, summonRoute, {...input, count: 11}), 400, "SUMMON_TICKET_INVALID");
        const draws = await Promise.all([call(voucherPlayer, summonRoute, input), call(voucherPlayer, summonRoute, input)]);
        assert.equal(draws[0].http, 200, JSON.stringify(draws[0]));
        assert.deepEqual(draws[0].data, draws[1].data);
        assert.equal(draws[0].data.prizes.length, t.count);
        const order = await db.collection("summonOrders").findOne({playerId: voucherPlayer, operationId: input.operationId});
        assert.equal(order.cost, 0);
        assert.equal(order.pending, false);
        if (t.count === 5) assert.equal(order.result.prizes[0].kind, "companion");
        if (t.count === 10) assert.equal(drawBatch({...input, misses: 0}, () => 99).buckets[9], "fourStar");
        expect(await call(voucherPlayer, summonRoute, {...input, operationId: randomUUID()}), 409, "SUMMON_TICKET_MISSING");
      }
      expect(await call(voucherPlayer, summonRoute, {currency: "diamond", pool: "companions", count: 10, operationId: randomUUID()}), 400, "INVALID_ARGUMENT");
      assert.equal((await db.collection("wallets").findOne({playerId: voucherPlayer})).diamond, 0);
      const history = (await call(voucherPlayer, summonRoute + "/history")).data.entries;
      assert.deepEqual(history.map(r => r.ticketId).sort(), vouchers.map(t => t.id).sort());
      await season.activate(newSeason);
      console.log("PASS: both star vouchers in another season, zero diamonds, exact five/ten, shared pity, history and concurrent replays");
    }

    // An admitted order can finish in the same season after closing the doors.
    // A later eligible request from the SAME whitelisted player must be denied.
    {
      const entered = latch(), resume = latch();
      releaseFault = resume.resolve;
      walletFault = async point => {
        if (point === "before-wallet") { entered.resolve(); await resume.promise; }
      };
      const alreadyAccepted = claim(whitelist, newSeason, 2);
      await Promise.race([entered.promise, alreadyAccepted.then(r => { throw Error("not admitted: " + JSON.stringify(r)); })]);
      const before = await economicState(whitelist);
      await setPhase({ enabled: true });
      const later = claim(whitelist, newSeason, 3);
      resume.resolve();
      expect(await alreadyAccepted, 200, "OK");
      expect(await later, 403, "PASS_REWARDS_CLOSED");
      const after = await economicState(whitelist);
      assert.equal(after.gold - before.gold, 1800);
      assert.equal(after.transactions - before.transactions, 1);
      assert(after.free.includes(2));
      assert(!after.free.includes(3));
      assert.deepEqual(after.pendingClaims, []);
      await setPhase({});
      walletFault = async () => {};
      releaseFault = null;
      console.log("PASS: admitted same-season order completes during closure; subsequent whitelisted order blocked");
    }
    // A genuine crash between wallet and bag leaves a named, recoverable claim.
    // Manual claims remain closed, while recovery can only finish that exact row.
    {
      const save = progressRepository.saveIfUnchanged;
      const before = await economicState(whitelist);
      progressRepository.saveIfUnchanged = async () => { throw Error("simulated bag interruption"); };
      try {
        const broken = await claim(whitelist, newSeason, 3);
        assert(broken.http >= 400);
      } finally { progressRepository.saveIfUnchanged = save; }
      const interrupted = await economicState(whitelist);
      assert.deepEqual(interrupted.pendingClaims, ["free:3"]);
      assert.equal(interrupted.gold - before.gold, 1950);
      const { preflight } = require("../src/services/admin/seasonResetCoordinator");
      assert.equal((await preflight()).pending.passClaims, 1, "reset preflight counts the admitted incomplete claim");
      const untouched = await economicState(ordinary);
      const stalePending = { _id: "old-pending", seasonKey: oldSeason, points: 1000, pendingClaims: ["free:1"] };
      await db.collection("passState").insertOne(stalePending);
      const recoverInFreshProcess = () => promisify(execFile)(process.execPath, [__filename, "--recover-once"], {
        env: { ...process.env, PASS_TEST_MONGO_URI: mem.getUri() }, timeout: 17000,
      });
      await setPhase({ enabled: true, strict: true });
      await recoverInFreshProcess();
      assert.deepEqual(await economicState(whitelist), interrupted, "recovery ran during strict reset");
      await setPhase({ enabled: true });
      expect(await claim(whitelist, newSeason, 3), 403, "PASS_REWARDS_CLOSED");
      await recoverInFreshProcess();
      const recovered = await economicState(whitelist);
      assert.deepEqual(recovered.pendingClaims, []);
      assert(recovered.free.includes(3));
      assert.deepEqual(recovered.receipts, [...before.receipts, `pass:${newSeason}:${whitelist}:free:3`]);
      assert.equal(recovered.gold, interrupted.gold);
      assert.equal(recovered.transactions, interrupted.transactions);
      await recoverInFreshProcess();
      assert.deepEqual(await economicState(ordinary), untouched, "startup must ignore a player without a pending order");
      assert.deepEqual(await db.collection("passState").findOne({ _id: stalePending._id }), stalePending, "startup must ignore old-season pending rows");
      assert.deepEqual(await economicState(whitelist), recovered, "recovery repeated rewards");
      await setPhase({});
      console.log("PASS: fresh-process runtime recovery pauses for strict reset and restores only an admitted current-season order, once");
    }
    // Freeze actual wallet execution just before it persists, with a second HTTP
    // request queued for the same player, then advance the authoritative season.
    // Both the wallet and service-level guards must survive this boundary.
    const phases = [
      { name: "diamond debit", submit: key => unlock(ordinary, key), settlement: 1 },
      { name: "gold grant", submit: key => claim(ordinary, key, 1), settlement: 1 },
      { name: "paid reward diamond credit", submit: key => claim(ordinary, key, 10, "paid"), settlement: 2, paid: true },
    ];
    let from = newSeason;
    for (const { name, submit, paid, settlement } of phases) {
      const next = from + "-next";
      await pass.adminAddPoints(ordinary, 5000, { set: true });
      if (paid) expect(await unlock(ordinary, from), 200, "OK");
      const entered = latch(), resume = latch();
      releaseFault = resume.resolve;
      let settlementNumber = 0;
      walletFault = async point => {
        if (point === "before-wallet" && ++settlementNumber === settlement) { entered.resolve(); await resume.promise; }
      };
      const inFlight = submit(from);
      await Promise.race([entered.promise, inFlight.then(r => { throw Error("wallet hook was not reached: " + JSON.stringify(r)); })]);
      const queued = claim(ordinary, from, 2);
      await switchSeason(next);
      const before = await economicState(ordinary);
      resume.resolve();
      assert.deepEqual(before.pendingClaims, [], "new season inherited an old pending claim");
      const results = await Promise.all([inFlight, queued]);
      for (const result of results) expect(result, 409, "PASS_SEASON_CHANGED");
      assert.deepEqual(await economicState(ordinary), before, "old " + name + " reached new season");
      walletFault = async () => {};
      releaseFault = null;
      from = next;
      console.log("PASS: delayed " + name + " and queued claim superseded at season cutover");
    }
    // Pause the item-bearing claim after gold is journaled but before the bag CAS.
    {
      await pass.adminAddPoints(ordinary, 500, { set: true });
      const entered = latch(), resume = latch(), original = progressRepository.saveIfUnchanged;
      releaseFault = resume.resolve;
      progressRepository.saveIfUnchanged = async (...args) => {
        entered.resolve();
        await resume.promise;
        return original(...args);
      };
      try {
        const delivery = claim(ordinary, from, 1);
        await Promise.race([entered.promise, delivery.then(r => { throw Error("inventory hook not reached: " + JSON.stringify(r)); })]);
        assert.equal((await economicState(ordinary)).gold, 1650);
        await switchSeason(from + "-bag");
        const before = await economicState(ordinary);
        resume.resolve();
        expect(await delivery, 409, "PASS_SEASON_CHANGED");
        assert.deepEqual(await economicState(ordinary), before);
        assert.deepEqual(before.receipts, []);
        assert.deepEqual(before.inventory, []);
        console.log("PASS: delayed bag update cannot add an old gem or receipt to the new inventory");
      } finally {
        resume.resolve();
        progressRepository.saveIfUnchanged = original;
      }
    }
  } finally {
    releaseFault?.();
    if (server) await new Promise(resolve => server.close(resolve));
    await closeMongoClient();
    await mem.stop();
  }
}

if (process.argv.includes("--recover-once")) {
  // This entry point is launched exclusively by the harness against its private
  // test database. It runs precisely the service invoked on gameplay runtime startup.
  assert.equal(process.env.MONGODB_DB_NAME, "test_pass_season_boundary");
  assert.match(process.env.PASS_TEST_MONGO_URI || "", /^mongodb:\/\/127\.0\.0\.1:\d+\/$/);
  assert.equal(process.env.MONGODB_URI, process.env.PASS_TEST_MONGO_URI);
  const { serviceContext } = require("../src/bot/runtimeContext");
  const { closeMongoClient } = require("../src/adapters/mongo/createMongoClient");
  serviceContext.passService.recoverPending().finally(closeMongoClient).then(
    () => process.exit(0), error => { console.error(error); process.exit(1); });
} else {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
