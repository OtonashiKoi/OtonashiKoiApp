"use strict";
const { AppError } = require("../../shared/errors");
const { quote, drawBatch } = require("./drawRules");
const { loadStarterCatalog, starterPackView } = require("./starterCatalog");
const { prepareRewards, delivery, assertSpace } = require("./rewards");
const { withPlayerProgressLock } = require("../progress/progressLocks");
const { validateTicket, ticketBalances, isDiamondTicket } = require("../../shared/summonTickets");
const { SEASON_KEY: FIRST_SNOW } = require("../../shared/firstSnowQuests");
const backpack = require("../backpack/backpackService");
const { canSummonCompanions } = require("../story/villageSummonAccess");
const summonLockedMessage = "完成新手村劇情並領取艾妲後，即可召喚夥伴。";
const durable = { writeConcern: { w: "majority", j: true } };
const pendingView = op => op && ({ currency: op.currency, pool: op.pool, count: op.count, operationId: op.operationId, ...(op.ticketId && { ticketId: op.ticketId, seasonKey: op.seasonKey }) });
const fail = (code, message, status = 409) => { throw new AppError(code, message, status); };

async function ticketSeason(db) {
  const [game, maintenance] = await Promise.all([
    db.collection("gameSeasonState").findOne({ _id: "default" }, { projection: { activeKey: 1 } }),
    db.collection("maintenanceState").findOne({ _id: "default" }, { projection: { enabled: 1, strict: 1, openAt: 1, activateAt: 1 } }),
  ]);
  const seasonKey = game?.activeKey || null;
  const recoveryAllowed = Boolean(maintenance && !maintenance.strict);
  const now = Date.now();
  const diamondTicketsOpen = Boolean(seasonKey) && recoveryAllowed && !maintenance.enabled &&
    !(now < Date.parse(maintenance.openAt) || now >= Date.parse(maintenance.activateAt));
  return { seasonKey, diamondTicketsOpen, ticketsOpen: seasonKey === FIRST_SNOW && diamondTicketsOpen, recoveryAllowed };
}

function requireTicketSeason(season, expected, playerSeason, ticketId, recovery = false) {
  if (!expected || (!isDiamondTicket(ticketId) && expected !== FIRST_SNOW) || expected !== season.seasonKey || expected !== playerSeason)
    fail("SUMMON_TICKET_SEASON", "抽券所屬賽季已變更，請重新整理卡池。");
  if (!(isDiamondTicket(ticketId) ? season.diamondTicketsOpen : season.ticketsOpen) && !(recovery && season.recoveryAllowed))
    fail("SUMMON_TICKET_CLOSED", "休季期間暫停使用專池抽券。", 403);
}

class SummonService {
  constructor(sc, getDb, options = {}) {
    this.sc = sc;
    this.getDb = getDb;
    this.capacity = options.capacity || backpack.resolveEffectiveCapacity;
    this.prepare = options.prepare || prepareRewards;
    this.ownership = options.ownership || require("../runtime/runtimeOwnership").assertRuntimeOwnership;
  }
  async collections() {
    const db = await this.getDb();
    const orders = db.collection("summonOrders", durable);
    // One unresolved purchase per account, including a paid delivery awaiting bag space.
    if (!this.indexReady) this.indexReady = orders.createIndex({ playerId: 1 }, { unique: true, partialFilterExpression: { pending: true } })
      .catch(e => { this.indexReady = null; throw e; });
    await this.indexReady;
    return { db, orders, progress: db.collection("progress", durable) };
  }
  async state(playerId) {
    const { db, orders, progress } = await this.collections();
    const p = await progress.findOne({ playerId }, { projection: { seasonKey: 1, summonCounters: 1, companionShards: 1, "inventory.itemId": 1, "inventory.stackCount": 1, "inventory.locked": 1 } });
    if (!p) fail("SUMMON_PLAYER", "找不到玩家資料。", 404);
    const [catalog, season, pending, companionSummonUnlocked] = await Promise.all([loadStarterCatalog(db), ticketSeason(db), orders.findOne({ playerId, pending: true }), canSummonCompanions(db, playerId)]);
    return { companionSummonUnlocked, starterPack: starterPackView(catalog), seasonKey: season.seasonKey, ticketsOpen: season.ticketsOpen && p.seasonKey === season.seasonKey,
      diamondTicketsOpen: season.diamondTicketsOpen && p.seasonKey === season.seasonKey,
      tickets: ticketBalances(p.inventory), counters: p.summonCounters || {}, shards: p.companionShards || {}, pending: pendingView(pending) };
  }
  async history(playerId, before) {
    const { orders } = await this.collections();
    const filter = { playerId, pending: false, completedAt: { $type: 'date' }, 'result.prizes.0': { $exists: true } };
    if (before !== undefined) {
      if (typeof before !== 'string' || !/^[a-f0-9-]{36}$/i.test(before)) fail('SUMMON_CURSOR', '紀錄頁碼無效。', 400);
      const cursor = await orders.findOne({ ...filter, _id: playerId + ':' + before }, { projection: { completedAt: 1 } });
      if (!cursor) fail('SUMMON_CURSOR', '紀錄頁碼無效。', 400);
      filter.$or = [{ completedAt: { $lt: cursor.completedAt } }, { completedAt: cursor.completedAt, _id: { $lt: cursor._id } }];
    }
    const pageSize = 10;
    const rows = await orders.find(filter, { projection: { _id: 0, operationId: 1, completedAt: 1, currency: 1,
      pool: 1, count: 1, ticketId: 1, seasonKey: 1, 'result.prizes': 1 } }).sort({ completedAt: -1, _id: -1 }).limit(pageSize + 1).toArray();
    const entries = rows.slice(0, pageSize).map(({ result, seasonKey, ...order }) => ({ ...order, ...(order.ticketId && { seasonKey }), prizes: result.prizes }));
    return { entries, next: rows.length > pageSize ? entries.at(-1).operationId : null };
  }
  async purchase(playerId, input) {
    const { currency, pool, count, operationId, ticketId } = input;
    if (ticketId !== undefined) validateTicket(ticketId, currency, pool, count);
    if (typeof operationId !== "string" || !/^[a-f0-9-]{36}$/i.test(operationId)) fail("SUMMON_REQUEST", "召喚識別碼無效。", 400);
    return withPlayerProgressLock(playerId, async () => {
      this.ownership();
      const { db, orders, progress } = await this.collections();
      const id = playerId + ":" + operationId;
      let op = await orders.findOne({ _id: id });
      const newOrder = !op;
      if (newOrder) {
        if (pool === "companions" && !await canSummonCompanions(db, playerId))
          fail("SUMMON_COMPANION_LOCKED", summonLockedMessage, 403);
        const cost = quote(currency, pool, count, ticketId);
        if (!ticketId && currency === "gold" && input.expectedCost !== cost)
          fail("SUMMON_PRICE_CHANGED", "金幣價格已更新，請重新整理卡池後再抽。");
        const pending = await orders.findOne({ playerId, pending: true });
        if (pending) fail("SUMMON_PENDING", "請先完成上一筆召喚。");
        const p = await progress.findOne({ playerId }, { projection: { seasonKey: 1, summonCounters: 1, ...(ticketId && { "inventory.itemId": 1, "inventory.stackCount": 1, "inventory.locked": 1 }) } });
        if (!p) fail("SUMMON_PLAYER", "找不到玩家資料。", 404);
        if (ticketId) {
          requireTicketSeason(await ticketSeason(db), input.seasonKey, p.seasonKey, ticketId);
          if (!ticketBalances(p.inventory)[ticketId]) fail("SUMMON_TICKET_MISSING", "沒有可使用的專池抽券。");
        } else {
          const balance = await db.collection("wallets").findOne({ playerId }, { projection: { [currency]: 1 } });
          if (!(balance?.[currency] >= cost)) fail("INSUFFICIENT_BALANCE", "餘額不足。", 400);
        }
        const poolKey = currency + "_" + pool;
        const rolled = drawBatch({ currency, pool, count, ticketId, misses: p.summonCounters?.[poolKey] || 0 });
        op = { _id: id, operationId, playerId, currency, pool, poolKey, count, cost: ticketId ? 0 : cost, ...(ticketId && { ticketId }), seasonKey: p.seasonKey ?? null,
          misses: rolled.misses, awards: await this.prepare(db, this.sc, rolled.buckets, currency, pool), pending: true, createdAt: new Date() };
        if (ticketId) requireTicketSeason(await ticketSeason(db), input.seasonKey, p.seasonKey, ticketId);
        this.ownership();
        await orders.insertOne(op);
      }
      if (op.currency !== currency || op.pool !== pool || op.count !== count || op.ticketId !== ticketId) fail("SUMMON_CONFLICT", "交易內容不符。");
      if (ticketId && (!op.seasonKey || (!isDiamondTicket(ticketId) && op.seasonKey !== FIRST_SNOW) || input.seasonKey !== op.seasonKey))
        fail("SUMMON_TICKET_SEASON", "抽券訂單的賽季不符，請重新整理卡池。");
      if (op.result) return op.result;
      if (op.error === "SUMMON_TICKET_MISSING") fail(op.error, "沒有可使用的專池抽券。");
      if (op.error) fail(op.error, "這筆召喚未扣款。", 400);
      const p = await progress.findOne({ playerId });
      if (!ticketId && (!p || (p.seasonKey ?? null) !== op.seasonKey)) fail("SUMMON_SEASON", "召喚所屬賽季已變更，請聯絡管理員。");
      if (p?.summonReceipt?.id !== id) {
        if (!newOrder && pool === "companions" && !await canSummonCompanions(db, playerId)) {
          const paid = !ticketId && await this.sc.transactionRepository.findBySourceAndRef("summon:purchase", id);
          if (!paid) {
            await orders.updateOne({ _id: id, pending: true }, { $set: { pending: false, error: "SUMMON_COMPANION_LOCKED" } });
            fail("SUMMON_COMPANION_LOCKED", summonLockedMessage, 403);
          }
        }
        if (ticketId) requireTicketSeason(await ticketSeason(db), op.seasonKey, p?.seasonKey, ticketId, true);
        const { cap } = await this.capacity(playerId);
        assertSpace(p, op, cap);
        try {
          if (!ticketId) await this.sc.transactionRepository.grantCurrencyAtomic({ playerId, currencyType: currency, amount: -op.cost,
            source: "summon:purchase", sourceRef: id, operator: "summon" });
        } catch (e) {
          if (e.code === "INSUFFICIENT_BALANCE" || e.code === "STALE_SEASON_WRITE")
            await orders.updateOne({ _id: id, pending: true }, { $set: { pending: false, error: e.code } });
          throw e;
        }
        for (let i = 0; i < 12; i++) {
          this.ownership();
          const current = await progress.findOne({ playerId, seasonKey: op.seasonKey });
          if (current?.summonReceipt?.id === id) break;
          if (ticketId) requireTicketSeason(await ticketSeason(db), op.seasonKey, current?.seasonKey, ticketId, true);
          if (!current) fail("SUMMON_SEASON", "召喚所屬賽季已變更。");
          let update;
          try {
            update = delivery(current, op, cap);
          } catch (error) {
            if (error.code === "SUMMON_TICKET_MISSING")
              await orders.updateOne({ _id: id, pending: true }, { $set: { pending: false, error: error.code } });
            throw error;
          }
          const guard = { _id: current._id, seasonKey: op.seasonKey };
          for (const field of ["updatedAt", "summonReceipt", "ownedCompanions.revision", "pets", "inventory"]) {
            const v = field === "ownedCompanions.revision" ? current.ownedCompanions?.revision : current[field];
            guard[field] = v === undefined ? { $exists: false } : v;
          }
          const saved = await progress.updateOne(guard, update);
          if (saved.matchedCount) break;
        }
      }
      const receipt = (await progress.findOne({ playerId, "summonReceipt.id": id }, { projection: { summonReceipt: 1 } }))?.summonReceipt;
      if (!receipt) fail("SUMMON_RETRY", "資料正在更新，請再次領取這筆召喚。", 503);
      const result = { prizes: receipt.prizes, misses: op.misses, currency, pool, ...(ticketId && { ticketId, seasonKey: op.seasonKey }) };
      await orders.updateOne({ _id: id }, { $set: { result, pending: false, completedAt: new Date() }, $unset: { awards: "" } });
      require("../../adapters/mongo/requestCache").clearCurrentCache();
      require("../realtime/playerEventBus").playerEventBus.invalidateProfile(playerId, "summon");
      return result;
    });
  }
}
module.exports = { SummonService };
