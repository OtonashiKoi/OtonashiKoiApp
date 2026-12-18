"use strict";

const path = require("path");
const os = require("os");
const fs = require("fs");
const crypto = require("crypto");
const { getMongoDb } = require("../../adapters/mongo/createMongoClient");
const maintenance = require("../access/maintenanceStore");
const seasonState = require("../access/seasonStateStore");
const webPresence = require("../realtime/webPresence");
const { makeSeasonKey, listAllPlayerIds, seasonResetAllPlayers, writeFullSeasonBackup } = require("./seasonResetService");
const { createSeasonResetBackupWriter } = require("./seasonResetBackupWriter");
const { validateSeasonReset } = require("./seasonResetValidationService");

const RUNS = "seasonResetRuns";
const CHECKPOINTS = "seasonResetRunPlayers";
const LOCKS = "seasonResetLocks";
const LOCK_ID = "global";
const LEASE_MS = 10 * 60_000;
const DRAIN_MS = 3_000;
let localJobs = new Map();

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function seasonBackupDirectory() {
  return path.resolve(process.env.SEASON_BACKUP_DIR || path.join(os.homedir(), "Documents", "game-backups", "season-reset"));
}

async function pendingOperations(db) {
  const [summons, currency, auctions, crafting, passUnlocks, passClaims, liveSettlements, cardDexClaims] = await Promise.all([
    db.collection("summonOrders").countDocuments({ pending: true }),
    db.collection("currencyOperations").countDocuments({ status: "pending" }),
    db.collection("auctions").countDocuments({ status: { $in: ["escrowing", "settling", "returning"] } }),
    db.collection("craftingOperations").countDocuments({ status: { $nin: ["completed", "aborted", "rolled"] } }),
    db.collection("passState").countDocuments({ unlocked: { $ne: true }, unlockOperation: { $type: "string" } }),
    db.collection("passState").countDocuments({ "pendingClaims.0": { $exists: true } }),
    db.collection("normalLiveSettlements").countDocuments({ status: "pending" }),
    db.collection("progress").countDocuments({ "cardDexPending.0": { $exists: true } }),
  ]);
  return { summons, currency, auctions, crafting, passUnlocks, passClaims, liveSettlements, cardDexClaims };
}

function requireSettled(operations) {
  const pending = Object.entries(operations).filter(([, count]) => count > 0);
  if (pending.length) throw new Error(`換季前仍有未完成交易，請先依原單結算：${pending.map(([name, count]) => `${name} ${count}`).join("、")}`);
}

async function preflight() {
  const db = await getMongoDb();
  const [players, activeAuctions, activeBuffs, quests, checkins, invalidPlayerIds, duplicatePlayerIds, orphanWallets, pending] = await Promise.all([
    db.collection("progress").countDocuments({}),
    db.collection("auctions").countDocuments({ status: { $in: ["active", "expired"] } }),
    db.collection("serverBuffs").countDocuments({ endsAt: { $gt: new Date().toISOString() } }),
    db.collection("weeklyQuestProgress").countDocuments({}),
    db.collection("checkins").countDocuments({}),
    db.collection("progress").countDocuments({ $or: [{ playerId: { $exists: false } }, { playerId: null }, { playerId: "" }] }),
    db.collection("progress").aggregate([
      { $match: { playerId: { $type: "string", $gt: "" } } },
      { $group: { _id: "$playerId", count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: "count" },
    ]).toArray().then((rows) => rows[0]?.count || 0),
    db.collection("wallets").aggregate([
      { $lookup: { from: "progress", localField: "playerId", foreignField: "playerId", as: "progressRows" } },
      { $match: { progressRows: { $size: 0 } } },
      { $count: "count" },
    ]).toArray().then((rows) => rows[0]?.count || 0),
    pendingOperations(db),
  ]);
  const online = webPresence.list();
  return { players, activeAuctions, activeBuffs, quests, checkins, invalidPlayerIds, duplicatePlayerIds, orphanWallets, pending, onlinePlayers: online.length, online };
}

async function acquireLock(runId, ownerId = crypto.randomUUID()) {
  const db = await getMongoDb();
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + LEASE_MS);
  try {
    await db.collection(LOCKS).insertOne({ _id: LOCK_ID, runId, ownerId, status: "running", acquiredAt: now, leaseUntil });
    return true;
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }
  const claimed = await db.collection(LOCKS).findOneAndUpdate(
    { _id: LOCK_ID, $or: [{ status: { $ne: "running" } }, { leaseUntil: { $lt: now } }] },
    { $set: { runId, ownerId, status: "running", acquiredAt: now, leaseUntil } },
    { returnDocument: "after" }
  );
  return Boolean(claimed);
}

async function renewLock(runId, ownerId) {
  const db = await getMongoDb();
  const result = await db.collection(LOCKS).updateOne(
    { _id: LOCK_ID, runId, ownerId, status: "running" },
    { $set: { leaseUntil: new Date(Date.now() + LEASE_MS) } }
  );
  if (!result.matchedCount) throw new Error("換季執行鎖已遺失");
}

async function updateRun(runId, patch) {
  const db = await getMongoDb();
  await db.collection(RUNS).updateOne({ _id: runId }, { $set: { ...patch, updatedAt: new Date().toISOString() } });
}

async function finishLock(runId, ownerId, status) {
  const db = await getMongoDb();
  await db.collection(LOCKS).updateOne({ _id: LOCK_ID, runId, ownerId }, { $set: { status, leaseUntil: new Date(), finishedAt: new Date() } });
}

async function runReset(runId, serviceContext = {}) {
  const db = await getMongoDb();
  const ownerId = crypto.randomUUID();
  if (!await acquireLock(runId, ownerId)) {
    if (!await db.collection(LOCKS).findOne({ _id: LOCK_ID, runId, status: "running" })) {
      await updateRun(runId, { status: "blocked", error: "另一個全服換季正在執行" });
    }
    localJobs.delete(runId);
    return;
  }
  let previousMaintenance = null;
  let leaseTimer = null;
  let mutationStarted = false;
  try {
    const run = await db.collection(RUNS).findOne({ _id: runId });
    if (!run) throw new Error("找不到換季工作");
    leaseTimer = setInterval(() => { renewLock(runId, ownerId).catch(() => {}); }, 60_000);
    leaseTimer.unref?.();
    const seasonKey = String(run.seasonKey || makeSeasonKey());
    const active = await db.collection("gameSeasonState").findOne({ _id: "default" });
    const completedSeason = await db.collection(RUNS).findOne({ seasonKey, status: "completed" }, { projection: { _id: 1 } });
    if (completedSeason || (active?.activeKey === seasonKey && active.activatedByRunId !== runId)) {
      throw new Error("指定的賽季已生效，禁止建立另一筆重置工作");
    }
    if (active?.activatedByRunId && active.activatedByRunId !== runId &&
        await db.collection(RUNS).findOne({ _id: active.activatedByRunId, status: { $ne: "completed" } })) {
      throw new Error("目前賽季尚有未完成的換季工作，請先續跑原工作");
    }
    mutationStarted = active?.activeKey === seasonKey && active.activatedByRunId === runId;
    if (!mutationStarted && run.sourceSeasonKey && run.sourceSeasonKey !== (active?.activeKey || seasonState.LEGACY_KEY)) {
      throw new Error("換季來源已變更，無法續跑舊工作");
    }
    await maintenance.refresh();
    previousMaintenance = run.previousMaintenance || maintenance.getRawState();
    await updateRun(runId, { status: "maintenance", previousMaintenance, sourceSeasonKey: run.sourceSeasonKey || active?.activeKey || seasonState.LEGACY_KEY, startedAt: run.startedAt || new Date().toISOString() });
    await maintenance.setState({ enabled: true, strict: true, whitelist: [], title: "賽季資料更新中", message: "換季作業進行中，完成並驗證後會重新開放。" });
    serviceContext._broadcastMaintenance?.("換季資料處理中，系統將暫停操作。", 3);
    await delay(DRAIN_MS);

    const preflightResult = await preflight();
    await updateRun(runId, { status: "preflight", seasonKey, preflight: preflightResult });
    if (preflightResult.invalidPlayerIds || preflightResult.duplicatePlayerIds || preflightResult.orphanWallets) {
      throw new Error(`換季前資料檢查未通過：無效玩家 ${preflightResult.invalidPlayerIds}、重複玩家 ${preflightResult.duplicatePlayerIds}、孤立錢包 ${preflightResult.orphanWallets}`);
    }

    requireSettled(preflightResult.pending);
    const ids = await listAllPlayerIds();
    const completedRows = await db.collection(CHECKPOINTS).find({ runId, status: "completed" }, { projection: { playerId: 1 } }).toArray();
    const completed = new Set(completedRows.map((row) => String(row.playerId)));
    const latest = await db.collection(RUNS).findOne({ _id: runId });
    let backupWriter = null;
    if (mutationStarted && (!latest?.backupPath || !fs.existsSync(latest.backupPath))) {
      throw new Error("切換前的備份遺失，請先恢復原備份檔");
    }
    if (!mutationStarted) {
      const root = run.backupDir || seasonBackupDirectory();
      const dir = run.resumedAt ? path.join(root, `retry-${Date.parse(run.resumedAt)}`) : root;
      backupWriter = createSeasonResetBackupWriter({
        backupDir: dir, runId, seasonKey,
      });
      if (fs.existsSync(backupWriter.finalPath)) {
        await updateRun(runId, { backupCompletedAt: new Date().toISOString(), backupPath: backupWriter.finalPath, backupRecovered: true });
        backupWriter = null;
      }
    }
    await updateRun(runId, { status: backupWriter ? "backing_up" : "resetting_players", total: ids.length, processed: completed.size });
    if (backupWriter) {
      const backup = await writeFullSeasonBackup(backupWriter, ids);
      await updateRun(runId, { backupCompletedAt: new Date().toISOString(), backupPath: backup.path, status: "resetting_players" });
    }

    await renewLock(runId, ownerId);
    requireSettled(await pendingOperations(db));
    mutationStarted = true;
    await seasonState.activate(seasonKey, { runId });
    // 讓其他 PM2 worker 的快取刷新後才開始改 progress。
    await delay(seasonState.REFRESH_MS + 500);

    const summary = await seasonResetAllPlayers({
      dryRun: false,
      monsterService: serviceContext.monsterService,
      passService: serviceContext.passService,
      seasonKey,
      runId,
      keepLedger: run.keepLedger === true,
      resumeCompletedIds: completed,
      onPlayerComplete: async (playerId, playerSummary) => {
        await db.collection(CHECKPOINTS).updateOne(
          { runId, playerId },
          { $set: { status: "completed", summary: playerSummary, completedAt: new Date().toISOString() } },
          { upsert: true }
        );
        completed.add(playerId);
        await updateRun(runId, { status: "resetting_players", processed: completed.size, currentPlayerId: playerId });
        await renewLock(runId, ownerId);
      },
    });
    if (!summary.completed) throw new Error(summary.finalizationSkipped || summary.globalResetError || "換季未完整完成");

    await updateRun(runId, { status: "validating", summary });
    const validation = await validateSeasonReset({ seasonKey, keepLedger: run.keepLedger === true });
    if (!validation.ok) throw new Error(`換季驗證失敗（${validation.failures.length} 項）`);
    await updateRun(runId, { status: "opening", validation, summary, currentPlayerId: null });
    await maintenance.setState(previousMaintenance);
    serviceContext._broadcastForceReload?.("season_reset_completed", "force", "新賽季資料已完成更新。");
    await updateRun(runId, { status: "completed", completedAt: new Date().toISOString() });
    await finishLock(runId, ownerId, "completed");
  } catch (error) {
    // A replacement process owns the maintenance gate once this lease is taken over.
    if (!await db.collection(LOCKS).findOne({ _id: LOCK_ID, runId, ownerId })) return;
    await updateRun(runId, { status: "failed", failedAt: new Date().toISOString(), error: String(error?.stack || error?.message || error) });
    // 尚未開始資料切換（例如預檢/備份失敗）可恢復原狀；開始後失敗則維持鎖定。
    if (!mutationStarted && previousMaintenance) {
      await maintenance.setState(previousMaintenance).catch(() => {});
    } else if (mutationStarted) {
      await maintenance.setState({ enabled: true, strict: true, whitelist: [], title: "賽季資料維護中", message: "換季驗證尚未完成，請等待管理員處理。" }).catch(() => {});
    }
    await finishLock(runId, ownerId, "failed").catch(() => {});
  } finally {
    if (leaseTimer) clearInterval(leaseTimer);
    localJobs.delete(runId);
  }
}

async function createRun({ seasonKey = null, keepLedger = false, backupDir = null, serviceContext = {} } = {}) {
  const db = await getMongoDb();
  const runId = `season_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const doc = {
    _id: runId,
    status: "queued",
    seasonKey: String(seasonKey || makeSeasonKey()),
    keepLedger: keepLedger === true,
    backupDir: backupDir ? path.resolve(backupDir) : null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await db.collection(RUNS).insertOne(doc);
  const job = new Promise((resolve) => setImmediate(() => runReset(runId, serviceContext).finally(resolve)));
  localJobs.set(runId, job);
  return doc;
}

async function resumeRun(runId, { serviceContext = {} } = {}) {
  const db = await getMongoDb();
  const run = await db.collection(RUNS).findOne({ _id: String(runId) });
  if (!run) throw new Error("找不到換季工作");
  if (run.status === "completed") throw new Error("已完成的換季工作不能再次執行");
  if (localJobs.has(run._id)) return run;
  if (!["failed", "blocked"].includes(run.status)) {
    const lock = await db.collection(LOCKS).findOne({ _id: LOCK_ID });
    const leased = lock?.status === "running" && lock.leaseUntil > new Date();
    if (leased || Date.now() - Date.parse(run.updatedAt) < LEASE_MS) {
      throw new Error("換季工作仍在執行，請等待原工作或其租約到期");
    }
  }
  const now = new Date().toISOString();
  const claim = await db.collection(RUNS).updateOne(
    { _id: run._id, status: run.status, updatedAt: run.updatedAt },
    { $set: { status: "queued", error: null, resumedAt: now, updatedAt: now } }
  );
  if (!claim.modifiedCount) throw new Error("換季工作狀態已變更，請重新查詢");
  const job = new Promise((resolve) => setImmediate(() => runReset(run._id, serviceContext).finally(resolve)));
  localJobs.set(run._id, job);
  return { ...run, status: "queued" };
}

async function getRun(runId) {
  const db = await getMongoDb();
  return db.collection(RUNS).findOne({ _id: String(runId) });
}

module.exports = { seasonBackupDirectory, preflight, createRun, resumeRun, getRun, runReset, acquireLock };
