"use strict";
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const { getMongoDb } = require("../../adapters/mongo/createMongoClient");
const { createPlayer } = require("../../domain/player/createPlayer");
const { isBlocked } = require("./webBanStore");
const maintenance = require("./maintenanceStore");
const { isWebBattleActive } = require("../progress/battleLock");

const COOKIE = "otonashi_guest";
const active = new Map();
const promoting = new Set();
const tokenHash = value => crypto.createHash("sha256").update(value).digest("hex");
const sessionKey = () => crypto.createHmac("sha256", process.env.JWT_SECRET).update("guest-game-session-v1").digest();
const isGuestId = value => /^guest_[0-9a-f]{32}$/.test(value || "");
const { AppError } = require("../../shared/errors");
const error = (status, code, message) => new AppError(code, message, status);
const memberRequired = () => error(403, "MEMBER_REQUIRED", "綁定 Discord 後即可使用這個功能。");
const sessionClosed = () => error(403, "GUEST_CLOSED", "訪客進度已綁定，請使用 Discord 登入。");
function cookieValue(req) {
  return (req.headers.cookie || "").split(";").map(s => s.trim()).find(s => s.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
}
function checkOpen(id) {
  if (maintenance.isActive()) throw error(403, "SEASON_ENDED", maintenance.getPublicInfo().message);
  if (isBlocked(id)) throw error(403, "WEB_BLOCKED", "這個帳號目前無法登入。");
}
async function account(req) {
  const secret = cookieValue(req);
  if (!/^[a-f0-9]{64}$/.test(secret || "")) return null;
  return (await getMongoDb()).collection("guestAccounts").findOne({ _id: tokenHash(secret) });
}
async function start(req, res, sc) {
  checkOpen("");
  let guest = await account(req);
  if (!guest && req.body?.resume) throw error(409, "GUEST_MISSING", "找不到試玩憑證，請回到原本的瀏覽器。");
  if (guest?.status === "linked") {
    if (req.body?.resume) throw sessionClosed();
    guest = null;
  }
  if (guest?.status === "transferring") throw error(409, "GUEST_RESUME_LINK", "請重新授權 Discord 以完成轉移。");
  if (!guest) {
    const secret = crypto.randomBytes(32).toString("hex");
    const playerId = "guest_" + crypto.randomUUID().replaceAll("-", "");
    guest = { _id: tokenHash(secret), playerId, displayName: "旅人" + playerId.slice(-5), status: "creating", createdAt: new Date() };
    await (await getMongoDb()).collection("guestAccounts").insertOne(guest);
    res.cookie(COOKIE, secret, { httpOnly: true, secure: req.secure || req.headers.host?.split(":")[0] !== "127.0.0.1" && req.hostname !== "localhost", sameSite: "lax", path: "/", maxAge: 365 * 86400000 });
  }
  checkOpen(guest.playerId);
  if (guest.status === "creating") {
    await sc.playerService.ensurePlayer(guest.playerId, guest.displayName);
    await (await getMongoDb()).collection("progress").updateOne({playerId:guest.playerId},{$set:{excludeFromLeaderboards:true}});
    await (await getMongoDb()).collection("guestAccounts").updateOne({_id:guest._id,status:"creating"},{$set:{status:"active"}});
  }
  const token = jwt.sign({ discordId: guest.playerId, displayName: guest.displayName, accountType: "guest" }, sessionKey(), { expiresIn: "7d", algorithm: "HS256" });
  return { token, discordId: guest.playerId, displayName: guest.displayName };
}
function credentials(token) {
  return jwt.verify(token, sessionKey(), { algorithms: ["HS256"] });
}
async function authorize(req, res, record) {
  const id = record.discordId;
  checkOpen(id);
  if (!isGuestId(id) || promoting.has(id)) throw error(409, "GUEST_BUSY", "帳號正在綁定，請稍候。");
  active.set(id, (active.get(id) || 0) + 1);
  let done = false;
  function release() {
    if (done) return;
    done = true;
    const n = active.get(id) - 1;
    if (n) active.set(id, n); else active.delete(id);
  }
  res.once("finish", release);
  if (req.method === "GET") res.once("close", release);
  else {
    const end = res.end;
    res.end = function(...args) { try { return end.apply(this,args); } finally { release(); } };
  }
  const row = await account(req);
  if (!row || row.playerId !== id || row.status !== "active") throw sessionClosed();
  if (!require("./guestPermissions").allows(req)) throw memberRequired();
  if (req.originalUrl.split("?")[0] === "/api/me/stream") release();
}
async function beginLink(req) {
  const guest = await account(req);
  if (!guest || guest.status === "linked") throw sessionClosed();
  checkOpen(guest.playerId);
  const state = "guest." + crypto.randomBytes(24).toString("hex");
  const updated = await (await getMongoDb()).collection("guestAccounts").updateOne({_id:guest._id,status:{$ne:"linked"}},{$set:{stateHash:tokenHash(state),stateExpires:new Date(Date.now()+600000)}});
  if (!updated.matchedCount) throw sessionClosed();
  return state;
}
async function linkIntent(req, state) {
  const guest = await account(req);
  if (!guest || guest.status === "linked" || guest.stateHash !== tokenHash(state) || guest.stateExpires <= new Date()) throw error(403,"GUEST_LINK_EXPIRED","請回到原本的瀏覽器，重新點「綁定 Discord」。");
  checkOpen(guest.playerId);
  return guest;
}
const conflict = () => error(409, "DISCORD_HAS_CHARACTER", "這個 Discord 已有角色。你可以登入原角色，或留在這裡繼續試玩。");
async function promote(req, state, discordId, displayName) {
  const guest = await linkIntent(req, state);
  const from = guest.playerId;
  const engine = require("../realtime/normalLiveCombat").normalLiveCombat;
  if (promoting.has(from) || active.get(from) || isWebBattleActive(from) || engine.players.has(from) || engine.status(from)?.liveReportPending)
    throw error(409,"GUEST_BUSY","請結束戰鬥並待操作完成，再綁定 Discord。");
  promoting.add(from);
  try {
    const db = await getMongoDb(), guests = db.collection("guestAccounts"), players = db.collection("players");
    const unresolved = await Promise.all([
      db.collection("summonOrders").findOne({playerId:from,pending:true},{projection:{_id:1}}),
      db.collection("craftingOperations").findOne({playerId:from,status:{$nin:["completed","aborted","rolled"]}},{projection:{_id:1}}),
      db.collection("normalLiveSettlements").findOne({status:{$ne:"complete"},"rewardProgress.playerId":from},{projection:{_id:1}}),
    ]);
    if (unresolved.some(Boolean)) throw error(409,"GUEST_BUSY","請先回遊戲完成召喚、鍊金或戰鬥結算，再來綁定。");
    const current = await players.findOne({discordId});
    if (current && current.guestImport !== from) throw conflict();
    if (!current && (await db.collection("progress").findOne({playerId:discordId}) || await db.collection("wallets").findOne({playerId:discordId}))) throw conflict();
    const lock = await guests.updateOne({_id:guest._id,stateHash:tokenHash(state),status:{$in:["active","transferring"]},$or:[{target:{$exists:false}},{target:discordId}]},{$set:{status:"transferring",target:discordId}});
    if (!lock.matchedCount) throw error(409,"GUEST_LINK_CHANGED","請使用原先選擇的 Discord 完成綁定。");
    const reserved = await players.findOneAndUpdate({discordId},{$setOnInsert:{...createPlayer(discordId,displayName),guestImport:from}},{upsert:true,returnDocument:"after"});
    if (reserved.guestImport !== from) {
      await guests.updateOne({_id:guest._id,target:discordId},{$set:{status:"active"},$unset:{target:""}});
      throw conflict();
    }
    // Each move is idempotent on standalone MongoDB. A restart resumes with the same target.
    await players.updateOne({discordId:from},{$set:{status:"disabled"}});
    await require("../../adapters/mongo/guestProgressTransfer").transferGuestProgress(db,from,discordId,displayName);
    if (!await db.collection("progress").findOne({playerId:discordId}) || !await db.collection("wallets").findOne({playerId:discordId})) throw error(503,"GUEST_RETRY","角色資料仍在轉移，請重新綁定。");
    await players.updateOne({discordId,guestImport:from},{$set:{guestImportComplete:true}});
    await guests.updateOne({_id:guest._id,target:discordId},{$set:{status:"linked",linkedAt:new Date()},$unset:{stateHash:"",stateExpires:""}});
  } finally { promoting.delete(from); }
}
// A newly invited member can receive the player role before returning from Discord.
// Leave room for the verified trial save instead of creating an empty character in that window.
async function expectRoleGrant(discordId, guestId) {
  const db = await getMongoDb();
  await db.collection("guestDiscordIntents").updateOne({_id:discordId},{$set:{guestId,expiresAt:new Date(Date.now()+86400000)}},{upsert:true});
}
async function awaitsGuestLink(discordId) {
  const db = await getMongoDb();
  return Boolean(await db.collection("guestDiscordIntents").findOne({_id:discordId,expiresAt:{$gt:new Date()}},{projection:{_id:1}}));
}
module.exports = { expectRoleGrant, awaitsGuestLink, isGuestId, start, beginLink, linkIntent, promote, authorize, credentials, memberRequired };
