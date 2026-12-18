const { reconcilePets } = require("./progressPets");
const { randomUUID } = require("crypto");
const { lockSnapshot, reconcileEquipmentLocks } = require("./progressEquipmentLocks");
const { getMongoDb } = require("./createMongoClient");
const { mergeEquippedFromLibrary } = require("../../shared/effectEngine");
const { createStreamAccountBindingRepository } = require("../streamBindings/createStreamAccountBindingRepository");
const { createCreatorTokenRepository } = require("../creatorTokens/createCreatorTokenRepository");
const { createMahjongPredictionRepository } = require("./createMahjongPredictionRepository");
const { normalizeEnhanceGemStacks } = require("../../shared/inventoryStacking");
const { isMergeableEntry, stackCountsByItemId, reconcileStackableInventory, inventorySaveReceipt } = require("./progressInventoryStacks");
const { slimProgressForStorage, slimInventoryEntry, slimInventoryArray } = require("../../shared/inventoryStorage");
const seasonState = require("../../services/access/seasonStateStore");
const maintenance = require("../../services/access/maintenanceStore");
const { mergeCardDexFields, omitReceipts } = require("./progressReceiptLedger");
const { claimMonsterKill } = require("./claimMonsterKill");
const { saveActiveMonsterState } = require("./saveActiveMonsterState");
const { createWorldBossEventRepository } = require("./createWorldBossEventRepository");
function emitRealtimeInvalidate(type, discordId) {
  if (!discordId) return;
  try {
    // lazy require 避免循環依賴
    const { playerEventBus } = require("../../services/realtime/playerEventBus");
    if (type === "progress") {
      playerEventBus.invalidateProfile(discordId, "progress_changed");
      playerEventBus.invalidateInventory(discordId);
    } else if (type === "wallet") {
      playerEventBus.invalidateProfile(discordId, "wallet_changed");
    } else if (type === "binding") {
      playerEventBus.invalidateBindings(discordId);
      playerEventBus.invalidateProfile(discordId, "binding_changed");
    }
  } catch (_) {
    // event bus not available（例如測試環境）→ 安靜忽略
  }
}
function createMongoRepositories() {
  seasonState.ensureLoaded().catch(() => {});
  const collection = async (name) => (await getMongoDb()).collection(name);
  const receiptLedger=require("./progressReceiptLedger").createProgressReceiptLedger(collection);
  const normalizeLowLevelJobBadge = (progress) => {
    if (!progress || typeof progress !== "object") return progress;
    const level = Math.max(1, Number(progress.level) || 1);
    if (level >= 10) return progress;

    const equipment = progress.equipment;
    if (!equipment || typeof equipment !== "object") return progress;
    const jobEq = equipment.job_eq;
    if (!jobEq) return progress;

    const nextInventory = Array.isArray(progress.inventory) ? [...progress.inventory] : [];
    nextInventory.push(jobEq);

    return {
      ...progress,
      equipment: {
        ...equipment,
        job_eq: null
      },
      inventory: nextInventory
    };
  };

  const normalizeProgressItemEntry = (entry) => {
    if (!entry || typeof entry !== "object") return entry;
    if (entry.itemId === require("../../shared/christmasBosses").giftId && entry.itemEffect?.type !== "open_christmas_gift") {
      const {gift} = require("../../shared/christmasGifts");
      entry = { ...entry, itemName: gift.name, name: gift.name, itemType: gift.itemType, itemEffect: gift.effect };
    }
    const itemName = String(entry.itemName || entry.name || entry.itemId || entry.uuid || "未知道具");
    const itemId = entry.itemId || entry.id || null;
    return {
      ...entry,
      uuid: entry.uuid || randomUUID(),
      itemId,
      itemName,
      name: entry.name || itemName
    };
  };

  const normalizeProgressItemEntries = (progress) => {
    if (!progress || typeof progress !== "object") return progress;

    const nextInventory = Array.isArray(progress.inventory)
      ? progress.inventory.map((entry) => normalizeProgressItemEntry(entry))
      : progress.inventory;

    const equipment = progress.equipment && typeof progress.equipment === "object"
      ? Object.fromEntries(
        Object.entries(progress.equipment).map(([slot, entry]) => [slot, normalizeProgressItemEntry(entry)])
      )
      : progress.equipment;

    return {
      ...progress,
      inventory: nextInventory,
      equipment
    };
  };

  const normalizeProgressDocument = (progress) => normalizeProgressItemEntries(normalizeLowLevelJobBadge(progress));
  const normalizeProgressDocumentWithGemStacks = (progress) => {
    const normalized = normalizeProgressDocument(progress);
    if (!normalized || typeof normalized !== "object") return normalized;
    return {
      ...normalized,
      inventory: normalizeEnhanceGemStacks(normalized.inventory)
    };
  };

  /**
   * 背包基準戳記：讀取當下把「背包簽章 + uuid 集合」掛成不可列舉屬性。
   * save() 靠它分辨兩件事：
   *   1. 這次呼叫到底有沒有動背包 → 沒動就完全不寫 inventory 欄位
   *   2. 就算有動，哪些 entry 是「讀取之後才被別的流程原子塞進來的」→ 合併保留
   * 這是「獎勵憑空消失」的源頭修法——不再依賴每個呼叫點自律。
   */
  const INV_BASELINE_KEY = "__invBaseline";
  const stampInventoryBaseline = (doc, storedInventory = doc?.inventory) => {
    if (!doc || typeof doc !== "object") return doc;
    try {
      const slim = slimInventoryArray(Array.isArray(doc.inventory) ? doc.inventory : []);
      const uuids = [];
      const scByUuid = {}; // uuid → 讀取當下的堆疊數（消耗品競態合併用）
      // The signature describes the caller's normalized view; UUIDs/counts
      // describe the raw DB snapshot. Merged-away old stacks are not new drops.
      for (const e of Array.isArray(storedInventory) ? storedInventory : []) {
        if (!e || !e.uuid) continue;
        const u = String(e.uuid);
        uuids.push(u);
        scByUuid[u] = Math.max(1, Number(e.stackCount) || 1);
      }
      Object.defineProperty(doc, INV_BASELINE_KEY, {
        value: { sig: JSON.stringify(slim), equipmentSig: JSON.stringify(slimProgressForStorage(doc).equipment), characterSlotsSig: JSON.stringify(doc.characterSlots), locks: lockSnapshot(doc), pets: JSON.parse(JSON.stringify(doc.pets || [])), activePetUuid: doc.activePetUuid, uuids, scByUuid, stackCountsByItemId: stackCountsByItemId(storedInventory), seasonKey: String(doc.seasonKey || "legacy") },
        enumerable: false,
        writable: true,
        configurable: true
      });
    } catch (_) {
      // 戳記失敗 → save() 自動退回舊的整份覆寫路徑，行為不變
    }
    return doc;
  };

  /**
   * 背包差異合併：呼叫方的版本為準（刪除/改裝生效），但把「讀取之後」
   * 別的流程原子塞進來的東西補回來：
   *   - DB 有、基準沒有的 uuid → 讀取後新增的 entry（新掉落/寶箱）→ 保留
   *   - 同 uuid 的堆疊數比基準多 → 讀取後被 $inc 疊加（同款消耗品）→ 差額加回
   *   - 呼叫方刪光了某 entry 但期間又被疊了 N 個 → 以差額重建 entry
   */
  const mergeInventories = (outInv, dbInv, baseline) => {
    const db = Array.isArray(dbInv) ? dbInv : [];
    const reconciled = reconcileStackableInventory(outInv, db, baseline);
    outInv = reconciled.inventory;
    const base = baseline && baseline.scByUuid ? baseline.scByUuid : {};
    const known = new Set(baseline && baseline.uuids ? baseline.uuids : []);
    const outUuids = new Set();
    for (const e of outInv) if (e && e.uuid) outUuids.add(String(e.uuid));

    const dbByUuid = new Map();
    for (const d of db) if (d && d.uuid) dbByUuid.set(String(d.uuid), d);

    const merged = outInv.map((o) => {
      if (!o || !o.uuid) return o;
      const u = String(o.uuid);
      const d = dbByUuid.get(u);
      if (isMergeableEntry(o) && reconciled.managedItemIds.has(String(o.itemId))) return o;
      // 基準裡沒有 → 呼叫方自己新增的 entry，以呼叫方為準
      if (!d || !(u in base)) return o;
      const dSc = Math.max(1, Number(d.stackCount) || 1);
      const delta = dSc - base[u];
      if (delta > 0) {
        // 讀取後被別的流程疊加了 delta 個 → 加回呼叫方的版本上
        return { ...o, stackCount: Math.max(1, Number(o.stackCount) || 1) + delta };
      }
      return o;
    });

    for (const d of db) {
      if (!d || !d.uuid) continue; // 無 uuid 的舊資料視為已由呼叫方版本涵蓋
      if (isMergeableEntry(d) && reconciled.managedItemIds.has(String(d.itemId))) continue;
      const u = String(d.uuid);
      if (outUuids.has(u)) continue;
      if (!known.has(u)) {
        // 讀取後才出現的新 entry（原子發放）→ 保留
        merged.push(d);
        continue;
      }
      // 呼叫方刪掉的 entry；但若期間又被疊加過，差額不能跟著陪葬
      const dSc = Math.max(1, Number(d.stackCount) || 1);
      if (u in base && dSc > base[u]) {
        merged.push({ ...d, stackCount: dSc - base[u] });
      }
    }
    return normalizeEnhanceGemStacks(merged);
  };

  const repos = {
    liveCoins: require("./liveCoins").createLiveCoins(collection,emitRealtimeInvalidate,maintenance.isStrict),
    obsFishRepository: require("./obsFishCharacters").createObsFishRepository(collection, emitRealtimeInvalidate, maintenance.isStrict),
    companionRepository: require("./createCompanionRepository").createCompanionRepository(collection),
    accessControlRepository: {
      async get() {
        const row = await (await collection("accessControl")).findOne({ _id: "default" });
        return row?.value || {
          discord: { adminRoleIds: [], adminUserIds: [], playerRoleIds: [], playerUserIds: [] }
        };
      },
      async save(accessControl) {
        await (await collection("accessControl")).updateOne(
          { _id: "default" },
          { $set: { value: accessControl, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return accessControl;
      }
    },
    channelLayoutRepository: {
      async get() {
        const row = await (await collection("channelLayout")).findOne({ _id: "default" });
        return row?.value || { discord: { bindings: [] } };
      },
      async save(channelLayout) {
        await (await collection("channelLayout")).updateOne(
          { _id: "default" },
          { $set: { value: channelLayout, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return channelLayout;
      }
    },
    playerRepository: {
      async createIfAbsent(player) {
        return (await collection("players")).findOneAndUpdate({ discordId: player.discordId },
          { $setOnInsert: player }, { upsert: true, returnDocument: "after" });
      },
      async finishFirstAdventureEnrollment(discordId, uuid) {
        await (await collection("players")).updateOne({ discordId, pendingFirstAdventure: uuid },
          { $unset: { pendingFirstAdventure: "" } });
      },
      async findByDiscordId(discordId) {
        return (await collection("players")).findOne({ discordId });
      },
      async findByExternalId(platform, platformUserId) {
        // 格式容錯：OneComme 直播留言帶「tw-/yt-」前綴，網頁 OAuth 綁定存純 ID（無前綴），
        // 兩種格式必須互相比對得到，否則網頁綁定的人在直播打卡/抖內會配對不到（靜默失敗）。
        const raw = String(platformUserId || "").trim();
        if (!raw) return null;
        const bare = raw.replace(/^(tw-|twitch-|yt-|youtube-)/i, "");
        const idCandidates = [...new Set(
          [raw, bare, `tw-${bare}`, `twitch-${bare}`, `yt-${bare}`, `youtube-${bare}`].filter(Boolean)
        )];
        // 來源沒報平台（unknown）時，twitch / youtube 都試；同一 bare id 跨平台不可能撞號，無誤判風險。
        const platformCandidates = (platform && platform !== "unknown") ? [platform] : ["twitch", "youtube"];
        for (const p of platformCandidates) {
          for (const id of idCandidates) {
            const binding = await repos.streamAccountBindingRepository.findByPlatformAndUserId(p, id).catch(() => null);
            if (binding?.discordId) {
              const matched = await repos.playerRepository.findByDiscordId(binding.discordId);
              if (matched) return matched;
            }
          }
        }
        // 後備：舊資料把外部 ID 內嵌在玩家文件 externalIds.<platform>
        for (const p of platformCandidates) {
          const m = await (await collection("players")).findOne({ [`externalIds.${p}`]: { $in: idCandidates } });
          if (m) return m;
        }
        return null;
      },
      async save(player) {
        const { pendingFirstAdventure: _pending, _id, ...data } = player;
        await (await collection("players")).updateOne(
          { discordId: player.discordId },
          { $set: data },
          { upsert: true }
        );
        return player;
      },
      async listAll() {
        return (await collection("players")).find({}).toArray();
      }
    },
    streamAccountBindingRepository: createStreamAccountBindingRepository({ collection }),
    creatorTokenRepository: createCreatorTokenRepository({ collection }),
    walletRepository: {
      async diamondHoldings() {
        return require("./diamondSpending").readDiamondHoldings(await collection("wallets"));
      },
      async createIfAbsent(wallet) {
        if (maintenance.isStrict()) throw new Error("SEASON_RESET_WRITE_LOCKED");
        return (await collection("wallets")).findOneAndUpdate({ playerId: wallet.playerId },
          { $setOnInsert: { ...wallet, seasonKey: await seasonState.ensureLoaded() } }, { upsert: true, returnDocument: "after", projection: { _currencySettlement: 0 } });
      },
      async findByPlayerId(playerId) {
        return (await collection("wallets")).findOne({ playerId }, { projection: { _currencySettlement: 0 } });
      },
      async save(wallet) {
        // Internal settlement gates must never be restored from a stale UI snapshot.
        const { _currencySettlement, ...walletData } = wallet;
        if (maintenance.isStrict()) throw new Error("SEASON_RESET_WRITE_LOCKED");
        await (await collection("wallets")).updateOne(
          { playerId: wallet.playerId },
          { $set: walletData },
          { upsert: true }
        );
        emitRealtimeInvalidate("wallet", wallet.playerId);
        return wallet;
      },
      // 原子增減餘額：避免併發 read-modify-write 造成餘額覆寫遺失。
      // 扣款（amount<0）以 $gte 條件守住餘額，不足則回傳 null（不會扣成負數）。
      // 註：mongodb driver v6 的 findOneAndUpdate 直接回傳文件（或 null），不再包在 { value } 內。
      async incBalance(playerId, currencyType, amount) {
        const field = currencyType === "diamond" ? "diamond" : "gold";
        // 鑽石是跨季資產，外部斗內仍可入帳；金幣屬賽季資產，嚴格維護時拒寫。
        if (field === "gold" && maintenance.isStrict()) return null;
        const col = await collection("wallets");
        const filter = amount < 0
          ? { playerId, [field]: { $gte: -amount } }
          : { playerId };
        const updated = await col.findOneAndUpdate(
          filter,
          { $inc: { [field]: amount }, $set: { updatedAt: new Date().toISOString() } },
          { returnDocument: "after" }
        );
        if (!updated) return null; // 找不到錢包或餘額不足
        emitRealtimeInvalidate("wallet", playerId);
        return updated;
      },
      // 原子購買背包格：條件扣 diamondCost 顆鑽（$gte 守餘額）並加 slotsAdd 格永久背包格。
      // 鑽石不足 → 回傳 null（不會扣成負數，也不會加格）。
      async purchaseBackpackSlots(playerId, diamondCost, slotsAdd) {
        if (maintenance.isStrict()) return null;
        try {
          const result = await repos.transactionRepository.grantCurrencyAtomic({
            playerId, currencyType: "diamond", amount: -diamondCost, purchasedBackpackSlots: slotsAdd,
            source: "backpack:expand", operator: "backpack"
          });
          return result.wallet;
        } catch (error) {
          if (error.code === "INSUFFICIENT_BALANCE") return null;
          throw error;
        }
      },
      // 純發放「賽季背包格」（不扣鑽，供消耗品/圖鑑獎勵用；換季會清零，與花鑽的永久格分開）
      async grantBackpackSlots(playerId, slotsAdd) {
        if (maintenance.isStrict()) return null;
        const col = await collection("wallets");
        const updated = await col.findOneAndUpdate(
          { playerId },
          { $inc: { seasonBackpackSlots: Math.max(0, Number(slotsAdd) || 0) }, $set: { updatedAt: new Date().toISOString() } },
          { returnDocument: "after" }
        );
        if (updated) emitRealtimeInvalidate("wallet", playerId);
        return updated;
      },
      async listAll() {
        return (await collection("wallets")).find({}).toArray();
      }
    },
    progressRepository: {
      ...require("./firstAdventureProgress").createFirstAdventureProgress({ collection, emitRealtimeInvalidate }),
      async getFiveDayGiftRecord(playerId) {
        return (await collection("progress")).findOne({ playerId }, { projection: { seasonKey: 1, fiveDayGifts: 1 } });
      },
      async claimFiveDayGift(playerId, seasonKey, count, next, entry) {
        if (maintenance.isStrict()) throw new Error("SEASON_RESET_WRITE_LOCKED");
        const result = await (await collection("progress")).updateOne({
          ...seasonState.progressFilter(playerId, seasonKey || seasonState.LEGACY_KEY),
          "fiveDayGifts.count": count === 0 ? { $in: [null, 0] } : count,
          "fiveDayGifts.date": { $ne: next.date },
        }, { $set: { fiveDayGifts: next, updatedAt: new Date().toISOString() }, $push: { inventory: entry } });
        if (result.matchedCount) emitRealtimeInvalidate("progress", playerId);
        return result.matchedCount === 1;
      },
      async createIfAbsent(initial) {
        if (maintenance.isStrict()) throw new Error("SEASON_RESET_WRITE_LOCKED");
        const seasonKey = await seasonState.ensureLoaded();
        await (await collection("progress")).updateOne({ playerId: initial.playerId },
          { $setOnInsert: { ...slimProgressForStorage(initial), seasonKey } }, { upsert: true });
        return this.findByPlayerId(initial.playerId);
      },
      ...require("./normalLiveRewardInventory").createNormalLiveRewardInventory({collection,normalizeLowLevelJobBadge,emitRealtimeInvalidate}),
      async findByPlayerId(playerId, { includeLiveRewardReceipts = false } = {}) {
        // Historical reward payloads grow with every kill. Gameplay reads need
        // current inventory/state, never megabytes of old awarded item copies.
        // $set-based saves leave these omitted fields intact in MongoDB.
        const progress = await (await collection("progress")).findOne({ playerId },
          includeLiveRewardReceipts ? {} : {projection:{liveTicketGrants:0,obsFishImports:0,normalLiveDropReceipts:0,normalLiveExpResults:0,expGrantReceipts:0,normalLiveSessionReceipts:0,inventorySaveReceipts:0,ownedCompanions:0}});
        if (!progress) return progress;
        if (!progress.seasonKey) progress.seasonKey = seasonState.LEGACY_KEY;
        const normalized = normalizeProgressDocumentWithGemStacks(progress);
        if (normalized?.equipment) {
          // 永遠從 DB 讀取最新 effects，所有呼叫方自動拿到最新設計值
          normalized.equipment = await mergeEquippedFromLibrary(normalized.equipment, repos.itemRepository).catch(() => normalized.equipment);
        }
        return stampInventoryBaseline(normalized, progress.inventory);
      },
      /**
       * 原子分配自主屬性點，只讀寫六維、可用點數與自主配點紀錄。
       * 避免為了加 1 點而載入、合併裝備並回寫整份大型 progress 文件。
       */
      async allocateAttributePoints(playerId, attribute, amount, options = {}) {
        if (maintenance.isStrict()) {
          const error = new Error("SEASON_RESET_WRITE_LOCKED");
          error.code = "SEASON_RESET_WRITE_LOCKED";
          throw error;
        }

        const key = String(attribute || "");
        const points = Number(amount);
        if (!/^[a-z]+$/.test(key) || !Number.isInteger(points) || points <= 0) {
          return { ok: false, reason: "invalid_argument" };
        }

        const expectedSeasonKey = String(options.expectedSeasonKey || seasonState.getActiveKey());
        const baseFilter = seasonState.progressFilter(playerId, expectedSeasonKey);
        const coll = await collection("progress");
        const now = new Date().toISOString();
        const updated = await coll.findOneAndUpdate(
          { ...baseFilter, statusPoints: { $gte: points } },
          [{
            $set: {
              statusPoints: { $subtract: [{ $ifNull: ["$statusPoints", 0] }, points] },
              [`attributes.${key}`]: { $add: [{ $ifNull: [`$attributes.${key}`, 1] }, points] },
              [`allocatedAttrs.${key}`]: { $add: [{ $ifNull: [`$allocatedAttrs.${key}`, 0] }, points] },
              updatedAt: now,
            },
          }],
          {
            returnDocument: "after",
            projection: {
              _id: 0,
              playerId: 1,
              seasonKey: 1,
              attributes: 1,
              allocatedAttrs: 1,
              statusPoints: 1,
              updatedAt: 1,
            },
          },
        );

        if (updated) {
          emitRealtimeInvalidate("progress", String(playerId));
          return { ok: true, progress: updated };
        }

        // 原子條件未命中時只做小欄位查詢，用來區分角色不存在與點數不足。
        const state = await coll.findOne(baseFilter, { projection: { _id: 1, statusPoints: 1 } });
        if (!state) return { ok: false, reason: "not_found" };
        return { ok: false, reason: "insufficient", statusPoints: Number(state.statusPoints) || 0 };
      },
      async save(progress) {
        if (maintenance.isStrict()) {
          const error = new Error("SEASON_RESET_WRITE_LOCKED");
          error.code = "SEASON_RESET_WRITE_LOCKED";
          throw error;
        }
        // 🔬 臨時偵錯（jobExp 被洗掉事故，用完即拆）：抓「寫入的裝備徽章沒帶 jobExp」的呼叫堆疊
        try {
          if (String(progress?.playerId) === "1043389715577049138") {
            const _je = progress?.equipment?.job_eq;
            console.log("[jobExpProbe] save playerId=…9138 jobExp=" + (_je ? (_je.jobExp ?? "∅") : "無徽章")
              + " stack=" + new Error().stack.split("\n").slice(2, 6).map(l => l.trim()).join(" ← "));
          }
        } catch (_) {}
        const callerProgress = progress;
        const inventorySaveId = randomUUID();
        // 讀取當下的背包基準（findByPlayerId 蓋的戳記）；沒有就走舊路徑
        const baseline = progress ? progress[INV_BASELINE_KEY] : null;
        // 儲存前瘦身 inventory(去除可從道具庫還原的肥欄位),避免 progress 文件撐爆 16MB
        // 通關記錄只透過原子欄位更新，舊戰鬥快照不得覆蓋其他並行結算。
        // MongoDB owns _id; cloned BSON ObjectIds must never be written back as mutable fields.
        const { _id: _mongoId, accountWorldBossClears: _accountClears, chestAnnouncementKnownItemIds: _chestAnnouncementKnownItemIds, starterPotionSeason: _giftSeason, starterPotionsLeft: _giftLeft, livePotionReceipts: _potionReceipts, inventorySaveReceipts: _saveReceipts, ownedCompanions: _ownedCompanions, summonCounters: _summonCounters, summonReceipt: _summonReceipt, firstAdventure: _firstAdventure, liveTicketGrants: _liveTicketGrants, fiveDayGifts: _fiveDayGifts, companionShards: _companionShards, ...mutableProgress } = slimProgressForStorage(normalizeProgressDocumentWithGemStacks(progress));
        progress = omitReceipts(mutableProgress);
        const expectedSeasonKey = String(progress.seasonKey || baseline?.seasonKey || seasonState.getActiveKey());
        progress.seasonKey = expectedSeasonKey;
        const guarded = (extra = {}) => ({ ...seasonState.progressFilter(progress.playerId, expectedSeasonKey), ...extra });
        const outInv = Array.isArray(progress.inventory) ? progress.inventory : [];
        // 呼叫方這次到底有沒有動背包？（簽章比對讀取當下 vs 現在）
        const invUntouched = Boolean(baseline && typeof baseline.sig === "string"
          && baseline.sig === JSON.stringify(outInv));
        let lastError = null;
        const maxRetries = 5;  // 增加重試次數

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
          try {
            const coll = await collection("progress");
            const now = new Date().toISOString();
            let savedAt = now;
            let result;

            // CAS item locations and locks even when saving an EXP-only change.
            const { inventory: _omit, ...rest } = progress;
            if (!baseline || baseline.activePetUuid === progress.activePetUuid) delete rest.activePetUuid;
            if (baseline?.equipmentSig === JSON.stringify(progress.equipment)) delete rest.equipment;
            if (baseline?.characterSlotsSig === JSON.stringify(progress.characterSlots)) delete rest.characterSlots;
            let casOk = false;
            let casMatched = false;
            for (let casTry = 0; casTry < 5; casTry++) {
              const cur = await coll.findOne(guarded(), { projection: {
                inventory: 1, equipment: 1, characterSlots: 1, activeCharacterSlot: 1,
                "firstAdventure.stage": 1, "firstAdventure.swordUuid": 1, combatPotionPlan: 1, combatPotionSettings: 1, pets: 1, activePetUuid: 1, updatedAt: 1, seasonKey: 1, inventorySaveReceipts: 1, "ownedCompanions.transferred": 1
              } });
              if (!cur) break;
              require("../../shared/seasonPotions").keepNewerPreferences(rest, cur);
              casMatched = true;
              if (cur.inventorySaveReceipts?.includes(inventorySaveId)) {
                progress.inventory = cur.inventory; progress.equipment = cur.equipment;
                progress.characterSlots = cur.characterSlots; progress.pets = cur.pets; progress.activePetUuid = cur.activePetUuid;
                savedAt = cur.updatedAt; casOk = true; break;
              }
              const merged = baseline
                ? (invUntouched ? cur.inventory : mergeInventories(outInv, cur.inventory, baseline))
                : (Object.hasOwn(progress, "inventory") ? outInv : cur.inventory);
              const next = reconcileEquipmentLocks({ ...cur, ...rest, inventory: merged }, cur, baseline?.locks);
              next.pets = reconcilePets(progress.pets, cur.pets, baseline?.pets);
              // Exact item-state guards also catch two writes within the same millisecond.
              const itemGuard = Object.fromEntries(["inventory", "equipment", "characterSlots", "activeCharacterSlot", "pets", "activePetUuid"]
                .map(key => [key, cur[key] === undefined ? { $exists: false } : cur[key]]));
              const write = { ...mergeCardDexFields(rest), updatedAt: now };
              if (!invUntouched) write.inventory = next.inventory;
              if (Object.hasOwn(rest, "pets")) write.pets = next.pets;
              if (Object.hasOwn(rest, "equipment")) write.equipment = next.equipment;
              if (Object.hasOwn(rest, "characterSlots")) write.characterSlots = next.characterSlots;
              const cas = await coll.updateOne(
                guarded({ updatedAt: cur.updatedAt, "ownedCompanions.transferred": cur.ownedCompanions?.transferred === undefined ? { $exists: false } : cur.ownedCompanions.transferred, ...itemGuard }),
                { $set: write, ...inventorySaveReceipt(inventorySaveId) }, { upsert: false }
              );
              if (cas.matchedCount > 0) {
                progress.inventory = next.inventory; progress.equipment = next.equipment;
                progress.characterSlots = next.characterSlots; progress.pets = next.pets; progress.activePetUuid = next.activePetUuid;
                casOk = true; break;
              }
            }
            if (casMatched && !casOk) {
              const error = new Error(`INVENTORY_WRITE_CONFLICT:${progress.playerId}`);
              error.code = "INVENTORY_WRITE_CONFLICT";
              throw error;
            }
            result = { matchedCount: casOk ? 1 : 0, upsertedCount: 0 };
            if (!casMatched && !baseline) {
              // New documents only: never overwrite an existing player without CAS.
              result = await coll.updateOne(guarded(), { $setOnInsert: { ...progress, updatedAt: now } }, { upsert: true });
              if (!result.upsertedCount) {
                const error = new Error(`INVENTORY_WRITE_CONFLICT:${progress.playerId}`);
                error.code = "INVENTORY_WRITE_CONFLICT";
                throw error;
              }
            }

            // 有基準卻寫不到，通常代表換季已切換；禁止用 upsert 復活舊存檔。
            if (baseline && result.matchedCount === 0) {
              const error = new Error(`STALE_SEASON_WRITE:${progress.playerId}:${expectedSeasonKey}`);
              error.code = "STALE_SEASON_WRITE";
              throw error;
            }

            if (result.matchedCount === 0 && result.upsertedCount === 0) {
              console.warn(`[ProgressRepository] Save had no effect for ${progress.playerId}`);
            }
            // 成功保存時記錄
            if (attempt > 1) {
              console.info(`[ProgressRepository] Save succeeded for ${progress.playerId} on attempt ${attempt}`);
            }
            emitRealtimeInvalidate("progress", progress.playerId);
            // 回傳物件蓋上新的基準：之後若再拿同一份來 save，比對基準是「這次存進去的版本」
            progress.updatedAt = savedAt;
            // Some services save the same object again without using the return value.
            // Refresh that object's view/baseline too, or merged old stacks look like new rewards.
            callerProgress.inventory = progress.inventory;
            callerProgress.equipment = progress.equipment;
            callerProgress.characterSlots = progress.characterSlots;
            callerProgress.pets = progress.pets;
            callerProgress.activePetUuid = progress.activePetUuid;
            callerProgress.updatedAt = savedAt;
            stampInventoryBaseline(callerProgress);
            return stampInventoryBaseline(progress);
          } catch (err) {
            lastError = err;
            const isLastAttempt = attempt === maxRetries;
            console.error(`[ProgressRepository] Save failed for ${progress.playerId} (attempt ${attempt}/${maxRetries}):`, err.message);

            if (["STALE_SEASON_WRITE", "INVENTORY_STACK_CONFLICT", "INVENTORY_LOCK_CONFLICT", "FIRST_ADVENTURE_SWORD_REQUIRED", "PET_WRITE_CONFLICT", "PET_LOCKED"].includes(err?.code)) throw err;
            if (!isLastAttempt) {
              // 指數退避：10ms、20ms、40ms、80ms、160ms
              const delay = Math.pow(2, attempt) * 10;
              await new Promise(r => setTimeout(r, delay));
              continue;
            }
          }
        }

        // 重試多次仍失敗，拋出錯誤
        console.error(`[ProgressRepository] CRITICAL: Failed to save progress for ${progress.playerId} after ${maxRetries} attempts. Data loss risk!`, lastError);
        throw lastError;
      },
      /**
       * 只更新指定欄位（不碰 inventory / equipment 等）。
       *
       * 為什麼需要這個：save() 是 `$set: {...整份 progress}`，會把讀取當下的
       * inventory 整個寫回去。若在「讀取 → 運算 → 寫回」這段期間有別的流程
       * 原子塞了東西進背包（世界王寶箱、掉落、拍賣到貨…），那次整份覆寫就會
       * 把它抹掉——這是獎勵憑空消失的主因。
       * 只改單一小欄位時一律用這個，不要用 save()。
       */
      async setPetLocked(playerId, petUuid, locked) {
        if (maintenance.isStrict()) throw new Error("SEASON_RESET_WRITE_LOCKED");
        const result = await (await collection("progress")).updateOne(
          { ...seasonState.progressFilter(playerId), "pets.uuid": petUuid },
          { $set: { "pets.$.locked": locked, updatedAt: new Date().toISOString() } }
        );
        if (result.matchedCount) emitRealtimeInvalidate("progress", playerId);
        return result.matchedCount > 0;
      },
      async hasLiveSessionReceipt(playerId,id){return receiptLedger.sessionSeen(playerId,id);},
      async updateFields(playerId, fields, options = {}) {
        if (maintenance.isStrict()) return false;
        if (!playerId || !fields || typeof fields !== "object") return false;
        const expectedSeasonKey = String(options.expectedSeasonKey || seasonState.getActiveKey());
        if (Object.hasOwn(fields, "pets")) {
          if (!Array.isArray(options.expectedPets)) throw new Error("PET_BASELINE_REQUIRED");
          const coll = await collection("progress");
          const filter = seasonState.progressFilter(playerId, expectedSeasonKey);
          const current = await coll.findOne(filter, { projection: { pets: 1 } });
          if (!current) return false;
          const pets = reconcilePets(fields.pets, current.pets, options.expectedPets);
          const result = await coll.updateOne(
            { ...filter, pets: current.pets === undefined ? { $exists: false } : current.pets },
            { $set: { ...mergeCardDexFields(omitReceipts(fields)), pets, updatedAt: new Date().toISOString() } }
          );
          if (!result.matchedCount) throw new (require("../../shared/errors").AppError)("PET_WRITE_CONFLICT", "寵物資料已更新，請重試", 409);
          emitRealtimeInvalidate("progress", playerId);
          return true;
        }
        if(Array.isArray(fields.normalLiveSessionReceipts)&&fields.normalLiveSessionReceipts.length){
          const saved=await receiptLedger.commitSession(playerId,fields.normalLiveSessionReceipts.at(-1),fields,expectedSeasonKey,options.liveBestiary);
          if(saved)emitRealtimeInvalidate("progress",String(playerId));
          return saved;
        }
        const result = await (await collection("progress")).updateOne(
          seasonState.progressFilter(playerId, expectedSeasonKey),
          { $set: { ...mergeCardDexFields(omitReceipts(fields)), updatedAt: new Date().toISOString() } },
          { upsert: false }
        );
        if (result.matchedCount > 0) emitRealtimeInvalidate("progress", String(playerId));
        return result.matchedCount > 0;
      },
      async incrementFields(playerId, increments, options = {}) {
        if (maintenance.isStrict()) return false;
        if (!playerId || !increments || typeof increments !== "object") return false;
        const expectedSeasonKey = String(options.expectedSeasonKey || seasonState.getActiveKey());
        const result = await (await collection("progress")).updateOne(
          seasonState.progressFilter(playerId, expectedSeasonKey),
          { $inc: increments, $set: { updatedAt: new Date().toISOString() } },
          { upsert: false }
        );
        if (result.matchedCount > 0) emitRealtimeInvalidate("progress", String(playerId));
        return result.matchedCount > 0;
      },
      // CAS 寫入：只有 updatedAt 未被別人改過才成功，回傳是否成功
      async pendingGiftGold() {
        return (await collection("progress")).find({ "christmasGiftGold": { $exists: true, $ne: {} } }, {projection:{playerId:1, christmasGiftGold:1}}).toArray();
      },
      async clearGiftGold(playerId, id) {
        await (await collection("progress")).updateOne({ playerId }, { $unset: { ["christmasGiftGold." + id]: "" } });
      },
      async saveIfUnchanged(progress, prevUpdatedAt, giftReceipt) {
        if (maintenance.isStrict()) {
          const error = new Error("SEASON_RESET_WRITE_LOCKED");
          error.code = "SEASON_RESET_WRITE_LOCKED";
          throw error;
        }
        // 🔬 臨時偵錯（jobExp 被洗掉，用完即拆）
        try {
          if (String(progress?.playerId) === "1043389715577049138") {
            const _je = progress?.equipment?.job_eq;
            console.log("[jobExpProbe] saveIfUnchanged jobExp=" + (_je ? (_je.jobExp ?? "∅") : "無徽章")
              + " stack=" + new Error().stack.split("\n").slice(2, 6).map(l => l.trim()).join(" ← "));
          }
        } catch (_) {}
        const lockBaseline = progress?.[INV_BASELINE_KEY]?.locks;
        const petsBaseline = progress?.[INV_BASELINE_KEY]?.pets;
        // 通關記錄只透過原子欄位更新，舊戰鬥快照不得覆蓋其他並行結算。
        // MongoDB owns _id; preserve it even when a caller used structuredClone.
        const { _id: _mongoId, accountWorldBossClears: _accountClears, inventorySaveReceipts: _saveReceipts, ownedCompanions: _ownedCompanions, summonCounters: _summonCounters, summonReceipt: _summonReceipt, firstAdventure: _firstAdventure, liveTicketGrants: _liveTicketGrants, fiveDayGifts: _fiveDayGifts, companionShards: _companionShards, ...mutableProgress } = slimProgressForStorage(normalizeProgressDocumentWithGemStacks(progress));
        progress = omitReceipts(mutableProgress);
        const expectedSeasonKey = String(progress.seasonKey || seasonState.getActiveKey());
        progress.seasonKey = expectedSeasonKey;
        const now = new Date(Math.max(Date.now(), (Date.parse(prevUpdatedAt) || 0) + 1)).toISOString();
        const filter = prevUpdatedAt
          ? { ...seasonState.progressFilter(progress.playerId, expectedSeasonKey), updatedAt: prevUpdatedAt }
          : seasonState.progressFilter(progress.playerId, expectedSeasonKey);
        const coll = await collection("progress");
        if (giftReceipt?.card) filter.christmasPostcardClaimed = { $ne: true };
        const current = await coll.findOne(filter, { projection: { inventory: 1, equipment: 1, characterSlots: 1, activeCharacterSlot: 1, pets: 1, activePetUuid: 1, "firstAdventure.stage": 1, "firstAdventure.swordUuid": 1, "ownedCompanions.transferred": 1 } });
        if (!current) return false;
        filter["ownedCompanions.transferred"] = current.ownedCompanions?.transferred === undefined ? { $exists: false } : current.ownedCompanions.transferred;
        const next = reconcileEquipmentLocks({ ...current, ...progress }, current, lockBaseline);
        next.pets = reconcilePets(progress.pets ?? current.pets, current.pets, petsBaseline || current.pets || []);
        for (const key of ["inventory", "equipment", "characterSlots", "activeCharacterSlot", "pets", "activePetUuid"]) {
          filter[key] = current[key] === undefined ? { $exists: false } : current[key];
          if (Object.hasOwn(progress, key)) progress[key] = next[key];
        }
        const result = await (await collection("progress")).updateOne(
          filter,
          { $set: { ...mergeCardDexFields(progress), updatedAt: now,
            ...(giftReceipt?.card ? { christmasPostcardClaimed: true } : {}),
            ...(giftReceipt?.gold ? { ["christmasGiftGold." + giftReceipt.gold]: expectedSeasonKey } : {}) } },
          { upsert: false }
        );
        if (result.matchedCount > 0) {
          emitRealtimeInvalidate("progress", progress.playerId);
        }
        return result.matchedCount > 0;
      },
      // 只更新 PK 相關欄位，避免覆蓋玩家的 inventory/equipped 等資料
      async updatePkStats(playerId, { pkRating, pkWins, pkLosses }) {
        if (maintenance.isStrict()) return false;
        const now = new Date().toISOString();
        await (await collection("progress")).updateOne(
          seasonState.progressFilter(playerId),
          { $set: { pkRating, pkWins, pkLosses, updatedAt: now } },
          { upsert: false }
        );
        emitRealtimeInvalidate("progress", playerId);
      },
      // 原子化「加一個道具進背包」：同款 itemId 疊加 stackCount，否則 $push 新項目。
      // 不走 read-modify-write 整包背包，避免與玩家自身高頻存檔(刷怪/結算)競態，
      // 杜絕 CAS 失敗造成的「靜默吞箱」。回傳 { ok, uuid, stacked }。
      async addOrStackInventoryItem(playerId, itemId, newEntry) {
        if (maintenance.isStrict()) return { ok: false, uuid: null, stacked: false, reason: "season_reset_locked" };
        const coll = await collection("progress");
        const baseFilter = seasonState.progressFilter(playerId);
        const slimEntry = slimInventoryEntry(newEntry);

        // 只有「真正可堆疊」的道具(消耗品/寵物蛋，含寶石與寶箱)才併進既有 entry。
        // 裝備與怪物卡每一件都有自己的附魔／強化值，一旦被 $inc 併成 stackCount 會出三個問題：
        //   ① 新那件的附魔/強化被整個丟掉（只留最早那件的數值）
        //   ② 前端 groupStacks 只算 entry 數 → 玩家覺得「打到卻沒進背包」
        //   ③ _uuids 只有一個 → 分解/賣出一次就刪掉整疊（回報:分解一件消失兩件）
        // 2026-07 玩家(漢格/宇田川冰/Eric Huang)回報的根因，見 CHANGELOG #177。
        const _type = String(newEntry?.itemType || "");
        const _slot = String(newEntry?.equipSlot || "");
        const _isCard = Boolean(newEntry?.monsterCardSkill || newEntry?.monsterCardOf)
          || _type === "monster_card" || _slot.startsWith("special");
        const _stackable = !_isCard && (_type === "consumable" || _type === "pet_egg");

        if (!_stackable) {
          // 裝備/卡片：一律新增獨立 entry（保住各自的附魔與 uuid）
          const push = await coll.updateOne(
            baseFilter,
            { $push: { inventory: slimEntry }, $set: { updatedAt: new Date().toISOString() } },
            { upsert: false }
          );
          if (push.matchedCount > 0) {
            emitRealtimeInvalidate("progress", playerId);
            return { ok: true, uuid: newEntry.uuid, stacked: false };
          }
          return { ok: false, uuid: null, stacked: false };
        }

        for (let attempt = 0; attempt < 4; attempt++) {
          const now = new Date().toISOString();
          // 1) 已有同款 → 原子 +1。positional projection 不能搭 after，取 before 即可
          //    （堆疊不改 uuid，before 的 uuid 與 after 相同）
          const inc = await coll.findOneAndUpdate(
            { ...baseFilter, "inventory.itemId": itemId },
            { $inc: { "inventory.$.stackCount": 1 }, $set: { updatedAt: now } },
            { projection: { "inventory.$": 1 }, returnDocument: "before" }
          );
          const incDoc = inc && (inc.value !== undefined ? inc.value : inc);
          if (incDoc && Array.isArray(incDoc.inventory) && incDoc.inventory[0]) {
            emitRealtimeInvalidate("progress", playerId);
            return { ok: true, uuid: incDoc.inventory[0].uuid || newEntry.uuid, stacked: true };
          }
          // 2) 沒有同款 → 原子 $push（$ne 防併發重複插入；玩家不存在則 matched 0）
          //    必須顯式帶 stackCount，否則下次 $inc 在「沒有這個欄位」的 entry 上只會得到 1（0+1）
          //    → 第二個消耗品(例如世界王寶箱)會被吃掉。
          const push = await coll.updateOne(
            { ...baseFilter, "inventory.itemId": { $ne: itemId } },
            {
              $push: { inventory: { ...slimEntry, stackCount: Math.max(1, Number(newEntry?.stackCount) || 1) } },
              $set: { updatedAt: now }
            },
            { upsert: false }
          );
          if (push.matchedCount > 0) {
            emitRealtimeInvalidate("progress", playerId);
            return { ok: true, uuid: newEntry.uuid, stacked: false };
          }
          // matched 0：玩家不存在 → 直接失敗；否則是併發剛插入同款 → 下一輪回到疊加分支
          const exists = await coll.countDocuments(baseFilter, { limit: 1 });
          if (!exists) return { ok: false, uuid: null, stacked: false };
        }
        return { ok: false, uuid: null, stacked: false };
      },
      async listAll() {
        return (await collection("progress")).find({}).toArray();
      },
      async findTopByPkRating(limit = 10) {
        return (await collection("progress")).aggregate([
          { $match: {
            level: { $gte: 30 },
            excludeFromLeaderboards: { $ne: true },
            isTestAccount: { $ne: true },
            $or: [{ pkWins: { $gt: 0 } }, { pkLosses: { $gt: 0 } }]
          } },
          { $sort: { pkRating: -1 } },
          { $limit: limit },
          { $lookup: { from: "players", localField: "playerId", foreignField: "discordId", as: "_player" } },
          { $project: {
            playerId: 1,
            displayName: { $ifNull: [{ $arrayElemAt: ["$_player.displayName", 0] }, "$playerId"] },
            pkRating: 1, pkWins: 1, pkLosses: 1, level: 1,
            jobName: {
              $ifNull: [
                "$equipment.job_eq.itemName",
                { $ifNull: ["$equipment.job_eq.name", ""] }
              ]
            }
          }}
        ]).toArray();
      },
      async findTopByTowerRecord(limit = 10) {
        return (await collection("progress"))
          .find({
            "towerRecord.bestFloor": { $exists: true, $gt: 0 },
            excludeFromLeaderboards: { $ne: true },
            isTestAccount: { $ne: true }
          })
          .sort({
            "towerRecord.bestFloor": -1,
            "towerRecord.bestProgressDamagePct": -1,
            "towerRecord.bestProgressDamage": -1,
            "towerRecord.bestAt": 1
          })
          .limit(limit)
          .project({ playerId: 1, displayName: 1, towerRecord: 1 })
          .toArray();
      },
      async findRecentTowerRuns(limit = 5) {
        return (await collection("progress"))
          .aggregate([
            { $match: { "towerRecord.lastAt": { $exists: true } } },
            { $sort: { "towerRecord.lastAt": -1 } },
            {
              $group: {
                _id: { $ifNull: ["$towerRecord.lastRunId", "$playerId"] },
                doc: { $first: "$$ROOT" }
              }
            },
            { $replaceRoot: { newRoot: "$doc" } },
            { $sort: { "towerRecord.lastAt": -1 } },
            { $limit: limit },
            { $project: { playerId: 1, displayName: 1, towerRecord: 1 } }
          ])
          .toArray();
      }
    },
    transactionRepository: {
      async summonHistory(query) {
        return require("./adminSummonHistory").readAdminSummonHistory(await getMongoDb(), query);
      },
      async diamondSpending(query) {
        return require("./diamondSpending").readDiamondSpending(await collection("transactions"), query);
      },
      async grantCurrencyAtomic(input) {
        return require("./currencySettlementRuntime").grantCurrencyAtomic(input);
      },
      async append(transaction) {
        await (await collection("transactions")).insertOne(transaction);
        return transaction;
      },
      async findBySourceAndRef(source, sourceRef) {
        if (!source || !sourceRef) return null;
        return (await collection("transactions")).findOne({ source, sourceRef });
      },
      async listByPlayerId(playerId, limit = 20) {
        return (await collection("transactions"))
          .find({ playerId })
          .sort({ createdAt: -1 })
          .limit(limit)
          .toArray();
      }
    },
    adminActionLogRepository: {
      async append(entry) {
        await (await collection("adminActionLogs")).insertOne(entry);
        return entry;
      },
      async listRecent(limit = 20) {
        return (await collection("adminActionLogs"))
          .find({})
          .sort({ createdAt: -1 })
          .limit(limit)
          .toArray();
      }
    },
    checkinRepository: {
      async save(checkin) {
        await (await collection("checkins")).insertOne(checkin);
        return checkin;
      },
      async findLastByDiscordId(discordId) {
        const results = await (await collection("checkins"))
          .find({ discordId })
          .sort({ occurredAt: -1 })
          .limit(1)
          .toArray();
        return results[0] || null;
      },
      async listByDiscordId(discordId) {
        return (await collection("checkins")).find({ discordId }).toArray();
      },
      // 近期簽到（新→舊，限筆數）：連續簽到天數計算用（時間管理大師等 checkin_streak 任務）
      async listRecentByDiscordId(discordId, limit = 60) {
        return (await collection("checkins"))
          .find({ discordId })
          .sort({ occurredAt: -1 })
          .limit(Number(limit) || 60)
          .toArray();
      },
      async findLastByPlatformUserId(platform, platformUserId) {
        if (!platform || !platformUserId) return null;
        const results = await (await collection("checkins"))
          .find({ platform, platformUserId })
          .sort({ occurredAt: -1 })
          .limit(1)
          .toArray();
        return results[0] || null;
      },
      async countAllByPlayer() {
        const agg = await (await collection("checkins")).aggregate([
          { $group: { _id: "$discordId", count: { $sum: 1 } } }
        ]).toArray();
        const counts = {};
        for (const row of agg) counts[row._id] = row.count;
        return counts;
      }
    },
    shopRepository: {
      async findAll() {
        return (await collection("shopItems")).find({}).toArray();
      },
      async findById(id) {
        return (await collection("shopItems")).findOne({ id }) || null;
      },
      async save(item) {
        await (await collection("shopItems")).updateOne(
          { id: item.id },
          { $set: item },
          { upsert: true }
        );
        return item;
      },
      async delete(id) {
        await (await collection("shopItems")).deleteOne({ id });
      }
    },
    shopClaimRepository: {
      async findByDiscordOrIdentityAndItem({ discordId = null, identityKeys = [], itemId }) {
        const keys = Array.isArray(identityKeys) ? identityKeys.filter(Boolean) : [];
        const query = { itemId };
        if (discordId && keys.length) {
          query.$or = [
            { discordId },
            { identityKeys: { $in: keys } }
          ];
        } else if (discordId) {
          query.discordId = discordId;
        } else if (keys.length) {
          query.identityKeys = { $in: keys };
        } else {
          return null;
        }
        return (await collection("shopClaims")).findOne(query) || null;
      },
      async listByIdentityKeys(identityKeys) {
        const keys = Array.isArray(identityKeys) ? identityKeys.filter(Boolean) : [];
        if (!keys.length) return [];
        return (await collection("shopClaims"))
          .find({ identityKeys: { $in: keys } })
          .sort({ claimedAt: -1 })
          .toArray();
      },
      async listByPlayerId(playerId) {
        return (await collection("shopClaims"))
          .find({ playerId })
          .sort({ claimedAt: -1 })
          .toArray();
      },
      async listRecent(limit = 100) {
        return (await collection("shopClaims"))
          .find({})
          .sort({ claimedAt: -1 })
          .limit(limit)
          .toArray();
      },
      async saveClaim(claim) {
        await (await collection("shopClaims")).updateOne(
          { discordId: claim.discordId, itemId: claim.itemId },
          { $set: claim },
          { upsert: true }
        );
        return claim;
      }
    },
    // 周邊（實體商品）品項：與虛擬商店分離，含雙價(現金/鑽石)、實體庫存
    merchItemRepository: {
      async findAll() {
        return (await collection("merchItems")).find({}).sort({ sortOrder: 1, createdAt: 1 }).toArray();
      },
      async findById(id) {
        return (await collection("merchItems")).findOne({ id }) || null;
      },
      async save(item) {
        await (await collection("merchItems")).updateOne({ id: item.id }, { $set: item }, { upsert: true });
        return item;
      },
      async delete(id) {
        await (await collection("merchItems")).deleteOne({ id });
      }
    },
    // 周邊訂單：收件資訊(PII) + 付款/出貨狀態
    merchOrderRepository: {
      async findByOrderNo(orderNo) {
        return (await collection("merchOrders")).findOne({ orderNo }) || null;
      },
      async findByMerchantTradeNo(merchantTradeNo) {
        return (await collection("merchOrders")).findOne({ "ecpay.merchantTradeNo": merchantTradeNo }) || null;
      },
      async save(order) {
        await (await collection("merchOrders")).updateOne({ orderNo: order.orderNo }, { $set: order }, { upsert: true });
        return order;
      },
      async listByDiscordId(discordId, limit = 50) {
        return (await collection("merchOrders")).find({ discordId }).sort({ createdAt: -1 }).limit(limit).toArray();
      },
      async listAll({ status = null, limit = 500 } = {}) {
        const q = status ? { status } : {};
        return (await collection("merchOrders")).find(q).sort({ createdAt: -1 }).limit(limit).toArray();
      }
    },
    craftingRepository: require("./crafting/createCraftingRepository").createCraftingRepository({ emitRealtimeInvalidate }),
    itemRepository: {
      async setCollectionArticle(id, previous, article) {
        const filter = { id, itemType: { $in: ["collectible", "collection"] },
          collectionArticle: previous === "" ? { $in: [null, ""] } : previous };
        const result = await (await collection("items")).updateOne(filter, { $set: { collectionArticle: article } });
        return result.matchedCount === 1;
      },
      async setPostcardGreeting(previous, message) {
        const {card, signature} = require("../../shared/christmasGifts");
        return this.setCollectionArticle(card.id, previous + "\n\n" + signature, message + "\n\n" + signature);
      },
      async findByIds(ids) {
        if (!ids.length) return [];
        return (await collection("items")).find({ id: { $in: [...new Set(ids)] } }).toArray();
      },
      async findAll() {
        return (await collection("items")).find({}).toArray();
      },
      async findById(id) {
        return (await collection("items")).findOne({ id }) || null;
      },
      async findByExactName(name) {
        if (!name) return [];
        return (await collection("items")).find({ name }).limit(2).toArray();
      },
      async findByMonsterCardOf(monsterCardOf) {
        if (!monsterCardOf) return [];
        return (await collection("items")).find({ monsterCardOf }).toArray();
      },
      async save(item) {
        // The article editor uses a separate compare-and-set. An older item form may still be open.
        const {collectionArticle, ...fields} = item;
        await (await collection("items")).updateOne(
          { id: item.id },
          { $set: fields },
          { upsert: true }
        );
        return item;
      },
      async delete(id) {
        await (await collection("items")).deleteOne({ id });
      }
    },
    playerTierRepository: {
      async getAll() {
        const TIER_RANKS = ["E", "D", "C", "B", "A", "S", "SS"];
        const row = await (await collection("playerTiers")).findOne({ _id: "default" });
        const stored = row?.value || {};
        const result = {};
        for (const rank of TIER_RANKS) {
          result[rank] = stored[rank] || { label: `${rank}級`, roleIds: [] };
          if (!Array.isArray(result[rank].roleIds)) result[rank].roleIds = [];
        }
        return result;
      },
      async save(tiers) {
        const TIER_RANKS = ["E", "D", "C", "B", "A", "S", "SS"];
        const normalized = {};
        for (const rank of TIER_RANKS) {
          const t = tiers[rank] || {};
          normalized[rank] = {
            label: typeof t.label === "string" && t.label.trim() ? t.label.trim() : `${rank}級`,
            roleIds: Array.isArray(t.roleIds) ? t.roleIds.map(String).filter(Boolean) : []
          };
        }
        await (await collection("playerTiers")).updateOne(
          { _id: "default" },
          { $set: { value: normalized, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return normalized;
      }
    },
    battleConfigRepository: {
      async get() {
        const row = await (await collection("battleConfig")).findOne({ _id: "default" });
        return row?.value || null;
      },
      async save(config) {
        await (await collection("battleConfig")).updateOne(
          { _id: "default" },
          { $set: { value: config, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return config;
      }
    },
    effectDefinitionRepository: {
      async get() {
        const row = await (await collection("effectDefinitions")).findOne({ _id: "default" });
        return row?.value || null;
      },
      async save(config) {
        await (await collection("effectDefinitions")).updateOne(
          { _id: "default" },
          { $set: { value: config, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return config;
      }
    },
    worldBossRepository: {
      async endEventChoiceRound(bossKey, killedAt, until) {
        await (await collection("eventWorldBossChoices")).updateMany(
          { bossKey, enteredAt: { $lte: killedAt }, releaseAt: { $exists: false } },
          { $set: { releaseAt: until } }
        );
      },
      async getEventChoice(playerId) {
        return (await collection("eventWorldBossChoices")).findOne({ _id: playerId });
      },
      async replaceEventChoice(previous, row) {
        const coll = await collection("eventWorldBossChoices");
        if (previous) return Boolean((await coll.replaceOne({ _id: row._id, token: previous.token }, row)).matchedCount);
        try { await coll.insertOne(row); return true; }
        catch (error) { if (error.code === 11000) return false; throw error; }
      },
      async finishEventChoice(playerId, token, confirmed) {
        const coll = await collection("eventWorldBossChoices");
        const filter = { _id: playerId, token, pendingUntil: { $exists: true } };
        if (confirmed) await coll.updateOne(filter, { $unset: { pendingUntil: "" } });
        else await coll.deleteOne(filter);
      },
      // bossKey 區分多隻世界王（default = 大史王；其餘如 dragon_king）
      async getConfig(bossKey = "default") {
        const row = await (await collection("worldBossConfig")).findOne({ _id: bossKey });
        return row?.value || null;
      },
      async saveConfig(config, bossKey = "default") {
        await (await collection("worldBossConfig")).updateOne(
          { _id: bossKey },
          { $set: { value: config, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return config;
      },
      async getState(bossKey = "default") {
        const row = await (await collection("worldBossState")).findOne({ _id: bossKey });
        return row?.value || null;
      },
      async saveState(state, bossKey = "default") {
        if (maintenance.isStrict()) throw Object.assign(new Error("SEASON_RESET_WRITE_LOCKED"), { code: "SEASON_RESET_WRITE_LOCKED" });
        await (await collection("worldBossState")).updateOne(
          { _id: bossKey },
          { $set: { value: state, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return state;
      }
    },
    worldBossEventRepository: createWorldBossEventRepository(collection, maintenance),
    pkArenaRepository: {
      async getState() {
        const row = await (await collection("pkArenaState")).findOne({ _id: "default" });
        return row?.value || null;
      },
      async saveState(state) {
        if (maintenance.isStrict()) throw Object.assign(new Error("SEASON_RESET_WRITE_LOCKED"), { code: "SEASON_RESET_WRITE_LOCKED" });
        await (await collection("pkArenaState")).updateOne(
          { _id: "default" },
          { $set: { value: state, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return state;
      }
    },
    chatFrameRepository: {
      async findTitleHolders(ids, itemId) {
        if (!ids.length) return [];
        const progress = await collection("progress");
        const rows = await progress.find({ playerId: { $in: ids }, $or: [
          { "inventory.itemId": itemId }, { "equipment.title_eq.itemId": itemId },
          ...require("../../shared/membershipEntitlements").PLAYABLE_SLOTS.map(slot => ({ [`characterSlots.${slot}.equipment.title_eq.itemId`]: itemId })),
        ] }, { projection: { _id: 0, playerId: 1 } }).toArray();
        return rows.map(row => row.playerId);
      },
      async recordChristmasMessage(messageId, playerId) {
        const messages = await collection("christmasChatMessages");
        await messages.updateOne({ _id: messageId }, { $setOnInsert: { playerId } }, { upsert: true });
      },
      async findChristmasMessages(ids) {
        return (await collection("christmasChatMessages")).find({ _id: { $in: ids } }).toArray();
      },
    },
    weeklyQuestRepository: {
      async listQuests() {
        return (await collection("weeklyQuests")).find({}).sort({ createdAt: 1 }).toArray();
      },
      async findQuestById(id) {
        return (await collection("weeklyQuests")).findOne({ id }) || null;
      },
      async saveQuest(quest) {
        await (await collection("weeklyQuests")).updateOne(
          { id: quest.id },
          { $set: quest },
          { upsert: true }
        );
        return quest;
      },
      async deleteQuest(id) {
        await (await collection("weeklyQuests")).deleteOne({ id });
      },
      ...require("./questReceiptProgress").createQuestReceiptProgress(collection),
      async getAllProgressByPeriod(periodKey, cadence = "weekly") {
        const col = await collection("weeklyQuestProgress");
        const rows = await col.find({ cadence, periodKey }).toArray();
        const result = {};
        for (const row of rows) result[row.discordId] = row.progress || {};

        // weekly 相容：若是舊資料只有 weekLabel，補讀一次
        if (cadence === "weekly") {
          const legacyRows = await col.find({ weekLabel: periodKey, $or: [{ cadence: { $exists: false } }, { cadence: null }] }).toArray();
          for (const row of legacyRows) {
            if (!result[row.discordId]) result[row.discordId] = row.progress || {};
          }
        }
        return result;
      },
      async getAllProgressByWeek(weekLabel) {
        const rows = await (await collection("weeklyQuestProgress")).find({ weekLabel }).toArray();
        const result = {};
        for (const row of rows) result[row.discordId] = row.progress || {};
        return result;
      }
    },
    idleRepository: {
      async listZones() {
        return (await collection("idleZones")).find({}).toArray();
      },
      async findZoneById(id) {
        return (await collection("idleZones")).findOne({ id }) || null;
      },
      async saveZone(zone) {
        await (await collection("idleZones")).updateOne(
          { id: zone.id },
          { $set: zone },
          { upsert: true }
        );
        return zone;
      },
      async deleteZone(id) {
        await (await collection("idleZones")).deleteOne({ id });
      },
      async findPlayerState(playerId) {
        return (await collection("idlePlayerStates")).findOne({ playerId }) || null;
      },
      async savePlayerState(playerId, state) {
        const nextState = {
          ...state,
          playerId,
          updatedAt: new Date().toISOString()
        };
        await (await collection("idlePlayerStates")).updateOne(
          { playerId },
          { $set: nextState },
          { upsert: true }
        );
        return nextState;
      }
    },
    petRepository: {
      // 寵物「種類定義」collection（像 monsters 的設計表，非玩家實例）
      async findAll() {
        const pets = await (await collection("pets")).find({ id: { $exists: true } }).toArray();
        return pets.sort((a, b) => (a.seq || 0) - (b.seq || 0));
      },
      async findById(id) {
        return (await collection("pets")).findOne({ id }) || null;
      },
      async save(pet) {
        await (await collection("pets")).updateOne(
          { id: pet.id },
          { $set: pet },
          { upsert: true }
        );
        return pet;
      },
      async delete(id) {
        await (await collection("pets")).deleteOne({ id });
      },
    },
    liveSettlementRepository: require("./createLiveSettlementRepository").createLiveSettlementRepository(collection),
    monsterRepository: {
      async findAll() {
        // 只回傳實際的怪物文件（具有 id 欄位），state 文件使用 _id 儲存，不會被此查詢回傳
        const monsters = await (await collection("monsters")).find({ id: { $exists: true } }).toArray();
        return monsters.sort((a, b) => a.seq - b.seq);
      },
      async findById(id) {
        return (await collection("monsters")).findOne({ id }) || null;
      },
      async save(monster) {
        await (await collection("monsters")).updateOne(
          { id: monster.id },
          { $set: monster },
          { upsert: true }
        );
        return monster;
      },
      async delete(id) {
        await (await collection("monsters")).deleteOne({ id });
      },
      async getState(zoneKey = "normal") {
        // 1) 優先讀取 monsters collection 內嵌的 state 文件（_id: `monsterState:${zoneKey}`），
        // 2) 若不存在則回退到舊的 monsterState collection（維持相容性）
        const stateDocId = `monsterState:${zoneKey}`;
        const stateRow = await (await collection("monsters")).findOne({ _id: stateDocId });
        if (stateRow && stateRow.value) return stateRow.value;

        const row = await (await collection("monsterState")).findOne({ _id: zoneKey });
        if (!row && zoneKey === "normal") {
          // 向下相容：讀取舊 _id:"default" 的資料
          const legacy = await (await collection("monsterState")).findOne({ _id: "default" });
          return legacy?.value || { activeMonsterSeq: 1, currentHp: null, killCount: {} };
        }
        return row?.value || { activeMonsterSeq: 1, currentHp: null, killCount: {} };
      },
      async saveState(state, zoneKey = "normal") {
        if (maintenance.isStrict()) {
          const error = new Error("SEASON_RESET_WRITE_LOCKED");
          error.code = "SEASON_RESET_WRITE_LOCKED";
          throw error;
        }
        const stateDocId = `monsterState:${zoneKey}`;
        // 同步寫入 monsters collection（作為合併模式）與 legacy monsterState collection（維持相容性）
        try {
          await (await collection("monsters")).updateOne(
            { _id: stateDocId },
            { $set: { value: state, updatedAt: new Date().toISOString() } },
            { upsert: true }
          );
        } catch (e) {
          // 忽略寫入 monsters collection 的錯誤，接著嘗試寫入 legacy collection
        }
        await (await collection("monsterState")).updateOne(
          { _id: zoneKey },
          { $set: { value: state, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
        return state;
      },
      async saveBattleAuras(state, auras, zoneKey = "normal") {
        if (maintenance.isStrict()) return false;
        return require("./saveMonsterAuras").saveMonsterAuras({ collection, state, auras, zoneKey });
      },
      async saveStateIfActiveMonster(state, zoneKey = "normal", expectedMonsterSeq, expectedCurrentHp = null) {
        if (maintenance.isStrict()) return false;
        return saveActiveMonsterState({ collection, state, zoneKey, expectedMonsterSeq, expectedCurrentHp });
      },
      // 原子收付擊殺權：成功回 true，已被其他進程收付回 false
      // 若先前的 claim 超過 timeoutMs，允許重新 claim（回收無回應的鎖）
      async claimKill(zoneKey, monsterSeq, timeoutMs = 30 * 1000) {
        if (maintenance.isStrict()) return false;
        return claimMonsterKill({ collection, zoneKey, monsterSeq, timeoutMs });
      }
    },
    monsterEventRepository: {
      async findAll() {
        return (await collection("monsterEvents")).find({}).sort({ zone: 1, priority: 1, createdAt: 1 }).toArray();
      },
      async findById(id) {
        return (await collection("monsterEvents")).findOne({ id }) || null;
      },
      async save(event) {
        await (await collection("monsterEvents")).updateOne(
          { id: event.id },
          { $set: event },
          { upsert: true }
        );
        return event;
      },
      async delete(id) {
        await (await collection("monsterEvents")).deleteOne({ id });
      }
    },
    partyTowerRepository: require("./createPartyTowerRepository").createPartyTowerRepository({ collection }),
    towerSessionRepository: {
      async save(session) {
        if (maintenance.isStrict()) throw Object.assign(new Error("SEASON_RESET_WRITE_LOCKED"), { code: "SEASON_RESET_WRITE_LOCKED" });
        await (await collection("towerSessions")).replaceOne(
          { threadId: session.threadId },
          session,
          { upsert: true }
        );
      },
      async findAll() {
        return (await collection("towerSessions")).find({}).toArray();
      },
      async delete(threadId) {
        await (await collection("towerSessions")).deleteOne({ threadId });
      }
    },
    inviteCodeRepository: {
      async findByInviterId(inviterId) {
        return (await collection("inviteCodes")).findOne({ inviterId }) || null;
      },
      async findByCode(code) {
        return (await collection("inviteCodes")).findOne({ code }) || null;
      },
      async findAllUsedBy(playerId) {
        return (await collection("inviteCodes")).findOne({ "uses.usedBy": playerId }) || null;
      },
      async save(doc) {
        await (await collection("inviteCodes")).replaceOne(
          { inviterId: doc.inviterId },
          doc,
          { upsert: true }
        );
      }
    },
    mahjongPredictionRepository: createMahjongPredictionRepository({ collection }), divinationRepository: require("./createDivinationRepository").createDivinationRepository({ collection }),
    casinoRepository: {
      async getState() {
        const row = await (await collection("casinoState")).findOne({ _id: "default" });
        return row || null;
      },
      async saveState(state) {
        const { _id, ...rest } = state;
        await (await collection("casinoState")).updateOne(
          { _id: "default" },
          { $set: { ...rest, updatedAt: new Date().toISOString() } },
          { upsert: true }
        );
      },
      async transitionStatus(roundId, fromStatus, toStatus) {
        const result = await (await collection("casinoState")).updateOne(
          { _id: "default", "currentRound.roundId": roundId, "currentRound.status": fromStatus },
          { $set: { "currentRound.status": toStatus, updatedAt: new Date().toISOString() } }
        );
        return result.matchedCount > 0;
      },
      async incrementRoundTotals(roundId, color, amount) {
        await (await collection("casinoState")).updateOne(
          { _id: "default", "currentRound.roundId": roundId },
          {
            $inc: {
              [`currentRound.totals.${color}`]: amount,
              "currentRound.betCount": 1,
            },
            $set: { updatedAt: new Date().toISOString() }
          }
        );
      },
      async appendBet(bet) {
        const doc = { ...bet, _id: undefined, createdAt: new Date(bet.placedAt || Date.now()).toISOString() };
        delete doc._id;
        const result = await (await collection("casinoBets")).insertOne(doc);
        return result.insertedId;
      },
      async updateBetOutcome(betId, { outcome, payout, dropKey }) {
        if (!betId) return;
        await (await collection("casinoBets")).updateOne(
          { _id: betId },
          { $set: { outcome, payout, dropKey, settledAt: new Date().toISOString() } }
        );
      },
      async listBetsByRound(roundId) {
        return (await collection("casinoBets")).find({ roundId }).toArray();
      },
      async listBetsByRoundAndPlayer(roundId, discordId) {
        return (await collection("casinoBets")).find({ roundId, discordId }).toArray();
      },
      async appendRound(round) {
        await (await collection("casinoRounds")).updateOne(
          { roundId: round.roundId },
          // expireAt：賭場局紀錄保留 30 天後由 TTL 索引自動刪除，防無限膨脹(每天約 700 筆)。
          { $set: { ...round, createdAt: new Date().toISOString(), expireAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } },
          { upsert: true }
        );
      },
      async listRecentRounds(limit = 10) {
        return (await collection("casinoRounds")).find({}).sort({ roundId: -1 }).limit(limit).toArray();
      },
      async pushRecentResult(result) {
        await (await collection("casinoState")).updateOne(
          { _id: "default" },
          {
            $push: { recentResults: { $each: [result], $slice: -10 } },
            $set: { updatedAt: new Date().toISOString() }
          },
          { upsert: true }
        );
      },
      async getPlayerStats(discordId, since = null) {
        const match = { discordId };
        if (since) match.createdAt = { $gte: since };
        const agg = await (await collection("casinoBets")).aggregate([
          { $match: match },
          { $group: {
            _id: null,
            totalBet: { $sum: "$amount" },
            totalPay: { $sum: { $ifNull: ["$payout", 0] } },
            wins: { $sum: { $cond: [{ $eq: ["$outcome", "win"] }, 1, 0] } },
            count: { $sum: 1 }
          } }
        ]).toArray();
        return agg[0] || { totalBet: 0, totalPay: 0, wins: 0, count: 0 };
      },
      async getDailyStats(date = new Date()) {
        const start = new Date(date); start.setHours(0, 0, 0, 0);
        const end = new Date(start); end.setDate(end.getDate() + 1);
        const agg = await (await collection("casinoRounds")).aggregate([
          { $match: { createdAt: { $gte: start.toISOString(), $lt: end.toISOString() } } },
          { $group: {
            _id: null,
            totalBet: { $sum: "$totalBet" },
            totalPayout: { $sum: "$totalPayout" },
            houseProfit: { $sum: "$houseProfit" },
            rounds: { $sum: 1 }
          } }
        ]).toArray();
        return agg[0] || { totalBet: 0, totalPayout: 0, houseProfit: 0, rounds: 0 };
      }
    },
    // 主線故事：章節（storyChapters）+ NPC（storyNpcs）
    storyRepository: {
      async villageEventProgress(playerId) {
        return (await collection("progress")).findOne({ playerId }, {
          projection: { "firstAdventure.stage": 1, "ownedCompanions.villageEgretCompleted": 1, "ownedCompanions.roster": { $slice: 1 } }
        });
      },
      async listChapters() {
        return (await collection("storyChapters")).find({}).toArray();
      },
      async findChapterById(id) {
        return (await collection("storyChapters")).findOne({ id }) || null;
      },
      async saveChapter(doc) {
        const { _id, ...rest } = doc;
        await (await collection("storyChapters")).updateOne({ id: doc.id }, { $set: rest }, { upsert: true });
        return doc;
      },
      async deleteChapter(id) {
        await (await collection("storyChapters")).deleteOne({ id });
      },
      async listNpcs() {
        return (await collection("storyNpcs")).find({}).toArray();
      },
      async findNpcById(id) {
        return (await collection("storyNpcs")).findOne({ id }) || null;
      },
      async saveNpc(doc) {
        const { _id, ...rest } = doc;
        await (await collection("storyNpcs")).updateOne({ id: doc.id }, { $set: rest }, { upsert: true });
        return doc;
      },
      async deleteNpc(id) {
        await (await collection("storyNpcs")).deleteOne({ id });
      }
    }
  };

  const bindings = repos.streamAccountBindingRepository;
  const saveBinding = bindings.save.bind(bindings);
  bindings.save = async (binding) => {
    const saved = await saveBinding(binding);
    const key = require("./obsFishCharacters").fishIdentity(saved.platform, saved.platformUserId);
    if (key) require("../../services/chat/fishSchool").reconcileFishBinding(repos, key, saved.discordId)
      .catch(err => console.warn("[OBS fish] binding import deferred:", err.message));
    return saved;
  };
  return repos;
}

module.exports = {
  createMongoRepositories
};
