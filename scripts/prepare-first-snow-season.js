"use strict";

const assert = require("node:assert/strict");
const { SEASON_KEY, GROUP_KEY, quests, titleItem, christmasTitle } = require("../src/shared/firstSnowQuests");
const { isUnavailableEquipment } = require("../src/shared/equipmentAvailability");
const PREVIOUS_SEASON = "s20261001";
const PREVIOUS_GROUP = "autumn_202610_v1";
const CADENCES = ["daily", "weekly", "season"];

const { SUMMON_TICKETS } = require("../src/shared/summonTickets");
const ticketItems = SUMMON_TICKETS.map(({ id, name, count, currency }) => ({
  id, name, itemType: "consumable", enabled: true, seasonPersistent: currency === "diamond",
  description: currency === "diamond" ? `在鑽石夥伴池使用一張可免費召喚 ${count} 次，與該池共用機率及保底。可跨季保留。` : `在抽卡區選擇${name}，使用 1 張可抽取 ${count} 次。限對應金幣池與本季使用。`,
  effect: { type: "none", value: 0 }, useEffects: [], imageUrl: currency === "diamond" ? `/uploads/items/summon/star-portrait-${count}.webp` : `/uploads/items/first-snow-v1/${id}.webp`,
  imageThumbnailUrl: currency === "diamond" ? `/uploads/items/summon/star-portrait-${count}-thumb.webp` : `/uploads/items/first-snow-v1/${id}-thumb.webp`,
}));

function checkDefinition(saved, expected) {
  for (const [key, value] of Object.entries(expected)) {
    assert.deepEqual(saved[key], value, `定義已有異動，請核對 ${expected.id}.${key}`);
  }
}

const christmasSlot = quests.find(q => q.type === "christmas_boss_clear");
const oldGem = { itemId: require("../src/shared/enhanceConfig").ENHANCE_GEMS.A, qty: 3 };
const dualBossSlot = { ...christmasSlot, description: "參與擊敗偷禮千金或午夜鈴姬，兩王合計 10 場，可重複討伐。領取稱號後解鎖聖誕聊天框。",
  rewardGold: 10000, rewardItems: [oldGem, { itemId: christmasTitle.id, qty: 1, oncePerAccount: true }] };
const oldChristmasSlot = { ...dualBossSlot, type: "battle_win", title: "長夜守望", target: 1500,
  description: "擊敗 1,500 隻怪物。", rewardItems: [oldGem] };
const dailyComplete = quests.find(q => q.type === "daily_score" && q.target === 100);
const priorDaily = { ...dailyComplete, type: "daily_complete_count", target: 3, sortOrder: 40,
  description: "完成全部每日任務，領取樂園星願券・五抽 1 張。" };
const oldDailyComplete = { ...priorDaily, description: "完成上述全部每日任務，領取 C 階強化寶石 1 顆。",
  rewardItems: [{ itemId: require("../src/shared/enhanceConfig").ENHANCE_GEMS.C, qty: 1 }] };
const scoringUpgrades = quests.filter(q => q.dailyPoints && q.sortOrder <= 30).map(current => {
  const { dailyPoints, ...previous } = current;
  return [{ ...previous, rewardGold: 1000 }, current];
});
scoringUpgrades.push([priorDaily, dailyComplete]);
const stagedUpgrades = [[oldChristmasSlot, christmasSlot], [dualBossSlot, christmasSlot], [oldDailyComplete, dailyComplete]];

async function inspect(db, allowStagedUpgrade = false) {
  const [game, pass, maintenance, rows, title] = await Promise.all([
    db.collection("gameSeasonState").findOne({ _id: "default" }),
    db.collection("serverEventConfig").findOne({ _id: "default" }, { projection: { passSeasonKey: 1 } }),
    db.collection("maintenanceState").findOne({ _id: "default" }),
    db.collection("weeklyQuests").find({ $or: [{ cadence: { $in: CADENCES } }, { id: { $in: quests.map(q => q.id) } }, { groupKey: GROUP_KEY }] }).toArray(),
    db.collection("items").findOne({ id: titleItem.id }),
  ]);
  const planned = new Set(quests.map(q => q.id));
  const winter = rows.filter(q => planned.has(q.id) || q.groupKey === GROUP_KEY);
  for (const q of winter) {
    const spec = quests.find(s => s.id === q.id);
    assert(spec && winter.filter(row => row.id === q.id).length === 1, `任務 ID 或群組衝突 ${q.id}`);
    const mayUpdate = allowStagedUpgrade && game?.activeKey === PREVIOUS_SEASON;
    const candidates = mayUpdate ? [...scoringUpgrades, ...(q.enabled === false ? stagedUpgrades : [])] : [];
    const previous = candidates.find(([old]) => old.id === q.id && old.type === q.type &&
      old.rewardGold === q.rewardGold && old.description === q.description && q.dailyPoints == null);
    checkDefinition(q, previous ? previous[0] : spec);
  }
  if (title) checkDefinition(title, titleItem);
  return {
    activeKey: game?.activeKey, passKey: pass?.passSeasonKey, rewardKey: game?.preparedRewardSeasonKey || pass?.passSeasonKey, runId: game?.activatedByRunId,
    closed: !!(maintenance?.enabled || Date.now() >= Date.parse(maintenance?.activateAt) || Date.now() < Date.parse(maintenance?.openAt)),
    staged: winter.length, enabled: winter.filter(q => q.enabled !== false).length, titleReady: !!title,
    previousEnabled: rows.filter(q => q.groupKey === PREVIOUS_GROUP && q.enabled !== false).length,
    otherEnabled: rows.filter(q => ![GROUP_KEY, PREVIOUS_GROUP].includes(q.groupKey) && q.enabled !== false).map(q => q.id),
  };
}

const previousBellsDescription = "本季參與擊敗聖誕世界王合計 10 場的永久稱號。持有時，聊天大廳的發言會使用聖誕信封外觀。";

const dualBossTitleDescription = christmasTitle.description.replace("進階聖誕世界王午夜鈴姬 10 場", "聖誕世界王合計 10 場");

async function checkRewards(db, allowPreviousBells = false) {
  const { buildLevels } = require("../src/services/pass/passService");
  const passLevels = buildLevels(SEASON_KEY);
  const specs = [...quests.flatMap(q => q.rewardItems), ...passLevels.flatMap(l => [...l.free.items, ...l.paid.items])];
  const ids = [...new Set([...specs.map(r => r.itemId), ...ticketItems.map(t => t.id)])].filter(id => id !== titleItem.id);
  const items = await db.collection("items").find({ id: { $in: ids } }).toArray();
  for (const ticket of ticketItems) {
    const existing = items.find(item => item.id === ticket.id);
    if (existing) checkDefinition(existing, ticket);
  }
  const ticketIds = new Set(ticketItems.map(t => t.id));
  for (const id of ids) {
    const matches = items.filter(i => i.id === id);
    if (id === christmasTitle.id) {
      if (matches.length) {
        const old = allowPreviousBells && [previousBellsDescription, dualBossTitleDescription].includes(matches[0].description);
        checkDefinition(matches[0], old ? { ...christmasTitle, description: matches[0].description } : christmasTitle);
      }
      continue;
    }
    if (!matches.length && ticketIds.has(id)) continue;
    assert(matches.length === 1 && matches[0].name && matches[0].enabled !== false && !isUnavailableEquipment(matches[0]), `獎勵道具不可發放 ${id}`);
  }
  assert(specs.every(r => Number.isSafeInteger(r.qty) && r.qty > 0), "獎勵數量無效");
  return { passLevels: passLevels.length, existingRewardItems: items.length, ticketsReady: items.filter(item => ticketIds.has(item.id)).length };
}

async function requireClosedNewSeason(db, state) {
  assert(state.activeKey === SEASON_KEY && state.passKey === SEASON_KEY, "遊戲與通行證必須已切換至星願初雪");
  assert(state.closed, "啟用前須維持入口關閉");
  assert(state.runId && await db.collection("seasonResetRuns").findOne({
    _id: state.runId, seasonKey: SEASON_KEY, status: "completed", "validation.ok": true,
  }), "對應的換季工作須已完成並通過驗證");
  assert.equal(state.staged, quests.length, "請先備妥全部任務");
  assert.deepEqual(state.otherEnabled, [], "有其他啟用中的任務，請先核對");
}

async function prepare(db, mode = "status") {
  assert(["status", "stage", "connect", "activate"].includes(mode), "使用 --status、--stage、--connect 或 --activate");
  let rewards = await checkRewards(db, mode === "stage");
  const state = await inspect(db, mode === "stage");
  const definitions = db.collection("weeklyQuests");
  const now = new Date().toISOString();
  if (mode === "stage") {
    assert([PREVIOUS_SEASON, SEASON_KEY].includes(state.activeKey) && state.activeKey === state.passKey, "季鍵不符或換季尚在進行");
    if (state.activeKey === PREVIOUS_SEASON && state.rewardKey !== SEASON_KEY) assert.equal(state.enabled, 0, "舊季不得有啟用中的新任務");
    if (state.activeKey === PREVIOUS_SEASON) {
      if (state.closed || !state.enabled) {
        for (const [old, current] of scoringUpgrades) {
          await definitions.updateOne({ ...old, ...(state.closed ? {} : { enabled: false }) }, { $set: { ...current, updatedAt: now } });
        }
      }
      for (const [old, current] of stagedUpgrades) {
        await definitions.updateOne({ ...old, enabled: false }, { $set: { ...current, updatedAt: now } });
      }
    }
    await db.collection("items").updateOne({ id: christmasTitle.id, description: { $in: [previousBellsDescription, dualBossTitleDescription] } },
      { $set: { description: christmasTitle.description, updatedAt: now } });
    for (const ticket of [...ticketItems, christmasTitle]) {
      await db.collection("items").updateOne({ id: ticket.id }, { $setOnInsert: { _id: ticket.id, ...ticket, createdAt: now, updatedAt: now } }, { upsert: true });
    }
    rewards = await checkRewards(db);
    for (const q of quests) {
      await definitions.updateOne({ id: q.id }, { $setOnInsert: { _id: q.id, ...q, enabled: false, createdAt: now, updatedAt: now } }, { upsert: true });
    }
  }
  if (mode === "activate" || mode === "connect") {
    checkDefinition(await db.collection("items").findOne({ id: christmasTitle.id }), christmasTitle);
    assert.equal(rewards.ticketsReady, ticketItems.length, "請先預置通行證與星願抽券");
    if (state.enabled === quests.length && !state.previousEnabled && state.titleReady && state.activeKey === SEASON_KEY && state.passKey === SEASON_KEY) {
      assert.deepEqual(state.otherEnabled, []);
      return { ...state, ...rewards };
    }
    if (mode === "connect") {
      assert(state.closed && state.activeKey === PREVIOUS_SEASON && state.passKey === PREVIOUS_SEASON, "接上獎勵前須關閉入口且仍在原季");
      assert.equal(state.staged, quests.length);
      assert.deepEqual(state.otherEnabled, []);
      const prepared = await db.collection("gameSeasonState").updateOne({
        _id: "default", activeKey: PREVIOUS_SEASON, preparedRewardSeasonKey: { $in: [null, SEASON_KEY] },
      }, { $set: { preparedRewardSeasonKey: SEASON_KEY } });
      assert.equal(prepared.matchedCount, 1, "準備中的獎勵季鍵已變更");
    } else {
      await requireClosedNewSeason(db, state);
    }
    await db.collection("items").updateOne({ id: titleItem.id }, {
      $setOnInsert: { _id: titleItem.id, ...titleItem, createdAt: now, updatedAt: now },
    }, { upsert: true });
    await definitions.updateMany({ groupKey: PREVIOUS_GROUP, cadence: { $in: CADENCES }, enabled: { $ne: false } }, {
      $set: { enabled: false, disabledReason: "replaced_by_first_snow", updatedAt: now },
    });
    // Standalone MongoDB: a retry completes the same prepared definitions after interruption.
    await definitions.updateMany({ groupKey: GROUP_KEY, id: { $in: quests.map(q => q.id) }, enabled: false }, {
      $set: { enabled: true, updatedAt: now },
    });
  }
  const result = mode === "status" ? state : await inspect(db);
  if (mode === "stage") assert.equal(result.staged, quests.length);
  if (mode === "activate" || mode === "connect") assert(result.rewardKey === SEASON_KEY && result.enabled === quests.length && result.previousEnabled === 0 && result.titleReady);
  return { ...result, ...rewards };
}

async function main() {
  const args = process.argv.slice(2);
  assert(args.length <= 1 && args.every(a => ["--status", "--stage", "--connect", "--activate"].includes(a)), "參數錯誤");
  require("dotenv").config({ quiet: true });
  const config = require("../src/config");
  const { MongoClient } = require("mongodb");
  const client = await MongoClient.connect(config.storage.mongoUri);
  try { console.log(JSON.stringify(await prepare(client.db(config.storage.mongoDbName), args[0]?.slice(2) || "status"), null, 2)); }
  finally { await client.close(); }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { prepare };
