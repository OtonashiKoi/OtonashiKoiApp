"use strict";
require("dotenv").config();
const { MongoClient } = require("mongodb");
const { storage } = require("../src/config");
const { maintenancePhase } = require("../src/services/access/maintenancePhase");
const TARGET_CHANNEL_ID = "1498608950671839263";
const HOTFIX_MESSAGE = "遊戲即將更新，可能會短暫斷線，請記得重新整理。";

async function readLoginState() {
  const client = new MongoClient(storage.mongoUri, { timeoutMS: 5000 });
  try {
    const state = await client.db(storage.mongoDbName).collection("maintenanceState").findOne(
      { _id: "default" }, { projection: { enabled: 1, openAt: 1, activateAt: 1 } }
    );
    // The login gate defaults to open when the settings document does not exist.
    return state ?? {};
  } finally {
    await client.close();
  }
}

async function sendRestartNotice({ token = process.env.DISCORD_TOKEN, fetchImpl = fetch, readState = readLoginState } = {}) {
  const phase = maintenancePhase(await readState());
  if (phase !== "open") {
    console.log(`[HotfixNotice] 一般玩家登入尚未開放（${phase}），略過 Discord 重啟公告。`);
    return null;
  }
  if (!token) throw new Error("DISCORD_TOKEN 未設定；停止重啟，未發公告。");
  const response = await fetchImpl(`https://discord.com/api/v10/channels/${TARGET_CHANNEL_ID}/messages`, {
    method: "POST", headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ content: HOTFIX_MESSAGE, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error(`Discord 公告發送失敗 HTTP ${response.status}；停止重啟。`);
  const message = await response.json();
  if (!message.id || message.channel_id !== TARGET_CHANNEL_ID) throw new Error("Discord 公告回應無效；停止重啟。");
  console.log(`[HotfixNotice] 已送達頻道 ${TARGET_CHANNEL_ID}，訊息 ${message.id}`);
  return message.id;
}
if (require.main === module) sendRestartNotice().catch(error => { console.error("[HotfixNotice]", error.message); process.exitCode = 1; });
module.exports = { sendRestartNotice, TARGET_CHANNEL_ID };
