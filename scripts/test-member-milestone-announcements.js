"use strict";
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { MongoClient } = require("mongodb");
const { flush } = require("../src/services/stream/memberMilestoneAnnouncements");
const { deliverTownChat } = require("../src/services/chat/townChatDelivery");
(async () => {
  const server = await MongoMemoryServer.create();
  const client = await new MongoClient(server.getUri()).connect();
  try {
    const db = client.db("test");
    const col = db.collection("memberEventsState");
    const cfg = { announce: true, milestones: [{ id: "mem25", count: 75, label: "會員獎勵 I", goldPct: 3 }] };
    await col.insertOne({ _id: "default", high: 75, claimedMilestoneIds: ["mem25"], startedAt: "season-one" });
    assert.deepEqual(await flush(db, cfg, {}), []);
    assert.deepEqual(await flush(db, cfg, { _announceTownChat: async () => ({ discordSent: false }) }), []);
    assert.deepEqual(await flush(db, cfg, { _announceTownChat: async () => { throw new Error("offline"); } }), []);
    await db.collection("streamAccountBindings").insertMany([
      { discordId: "557925721729925120", linkedAt: "2026-10-08" },
      { discordId: "520043264775159809", linkedAt: "2026-10-09", linkedSupportAtLink: true },
      { discordId: "697830354823676046", linkedAt: "2026-10-10", linkedSupportAtLink: false },
    ]);
    await db.collection("membershipStatus").insertOne({ discordId: "557925721729925120", isMember: true, firstJoinedAt: "2026-10-10" });
    let sends = 0;
    const context = { _announceTownChat: async (message, options) => {
      assert.deepEqual(options.mentionUserIds, ["557925721729925120"]);
      assert.match(message, /<@557925721729925120>/);
      sends++; assert.match(message, /75 人/); assert.match(message, /金幣 \+3%/);
      await new Promise(resolve => setTimeout(resolve, 10));
      return { discordSent: true, messageId: `receipt-${sends}`, channelId: "town" };
    } };
    const results = await Promise.all([flush(db, cfg, context), flush(db, cfg, context)]);
    assert.equal(results.flat().length, 1); assert.equal(sends, 1);
    assert.deepEqual(await flush(db, cfg, context), []);
    assert.equal(sends, 1);
    const key = Buffer.from("mem25").toString("hex");
    assert.equal((await col.findOne({ _id: "default" })).milestoneAnnouncementReceipts[key].messageId, "receipt-1");
    await col.updateOne({ _id: "default" }, { $set: { milestoneAnnouncementReceipts: {}, milestoneAnnouncementLocks: { [key]: { token: "abandoned", expiresAt: "2000-01-01" } } } });
    assert.deepEqual(await flush(db, cfg, context), ["mem25"]);
    assert.deepEqual(await flush(db, { ...cfg, announce: false }, context), []);
    // Exercise the service itself with an unchanged/lower count and an existing award.
    await col.updateOne({ _id: "default" }, { $set: { milestoneAnnouncementReceipts: {}, lastCelebratedMultiple: 75 } });
    const dependencies = [
      ["../src/adapters/mongo/createMongoClient", { getMongoDb: async () => db }],
      ["../src/services/stream/streamRecordsService", { countActiveMembers: async () => 70 }],
      ["../src/services/stream/streamEventConfig", { getConfig: async () => ({ memberEvents: { ...cfg, enabled: true } }) }],
      ["../src/services/stream/globalBuffService", { applyBuff: async () => { throw new Error("must not regrant"); } }],
    ];
    const previous = dependencies.map(([name]) => [require.resolve(name), require.cache[require.resolve(name)]]);
    try {
      for (const [name, exports] of dependencies) require.cache[require.resolve(name)] = { id: require.resolve(name), filename: require.resolve(name), loaded: true, exports };
      const service = require("../src/services/stream/memberEventsService");
      const result = await service.check(context);
      assert.deepEqual(result.unlocked, []);
      assert.deepEqual(result.announced, ["mem25"]);
      assert.equal((await col.findOne({ _id: "default" })).high, 75);
      assert.deepEqual((await service.check(context)).announced, []);
    } finally {
      delete require.cache[require.resolve("../src/services/stream/memberEventsService")];
      for (const [id, cached] of previous) { if (cached) require.cache[id] = cached; else delete require.cache[id]; }
    }

    assert.equal((await deliverTownChat({ isReady: () => false }, {}, "hello")).discordSent, false);
    const delivered = await deliverTownChat({ isReady: () => true, channels: { cache: new Map(), fetch: async () => ({ send: async payload => {
      assert.deepEqual(payload.allowedMentions, { parse: [], users: [] }); return { id: "fetched-channel-receipt" };
    } }) } }, { channelLayoutRepository: { get: async () => ({ discord: { bindings: [{ featureKey: "town_chat", enabled: true, channelId: "town" }] } }) } }, "hello");
    assert.equal(delivered.messageId, "fetched-channel-receipt");
    console.log("PASS member milestone: startup retry, failed delivery retry, legacy backfill, concurrency, receipt deduplication, expired lock, disabled announcements, channel fetch");
  } finally { await client.close(); await server.stop(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
