const { AppError, ERROR_CODES } = require("../../shared/errors");
const { expToNextLevel, MAX_LEVEL } = require("../../shared/progression");
const { isValidExpSource } = require("../../shared/sources");
const { withPlayerProgressLock } = require("./progressLocks");

const ATTR_KEYS = ["str", "agi", "vit", "int", "dex", "luk"];
const ATTR_LABEL_ZH = {
  str: "力量 STR",
  agi: "敏捷 AGI",
  vit: "體質 VIT",
  int: "智力 INT",
  dex: "靈巧 DEX",
  luk: "幸運 LUK"
};
const CAS_MAX_RETRIES = 8;

// Shared economy conversion, separate from ordinary monster gold pools.
const { MAX_LEVEL_EXP_TO_GOLD_DIVISOR } = require("../../shared/normalEconomy");

class ProgressService {
  constructor(playerService, progressRepository, rewardService = null) {
    this.playerService = playerService;
    this.progressRepository = progressRepository;
    this.rewardService = rewardService; // 滿等溢出經驗轉金幣用；未注入則跳過轉換
  }

  async _saveProgressWithFallback(progress, prevUpdatedAt) {
    if (typeof this.progressRepository?.saveIfUnchanged === "function") {
      return this.progressRepository.saveIfUnchanged(progress, prevUpdatedAt);
    }

    if (typeof this.progressRepository?.save === "function") {
      console.warn("[grantExp] progressRepository.saveIfUnchanged missing, falling back to save()");
      await this.progressRepository.save(progress);
      return true;
    }

    throw new AppError(ERROR_CODES.INTERNAL_ERROR, "progressRepository does not support save/saveIfUnchanged", 500);
  }

  async grantExp({ discordId, displayName, amount, source, operationId = null, rewardCharacter = null }) {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new AppError(ERROR_CODES.INVALID_ARGUMENT, "exp amount must be a positive integer", 400);
    }
    if (!isValidExpSource(source)) {
      throw new AppError(ERROR_CODES.INVALID_ARGUMENT, `unsupported exp source: ${source}`, 400);
    }

    // 使用玩家級別的鎖序列化操作，防止並發的 CAS 衝突
    return withPlayerProgressLock(discordId, async () => {
      return await this._grantExpInternal({ discordId, displayName, amount, source, operationId, rewardCharacter });
    });
  }

  async _grantExpInternal({ discordId, displayName, amount, source, operationId = null, rewardCharacter = null }) {
    const overflowRef = operationId ? operationId + ":overflow" : null;
    const compact=operationId&&this.progressRepository.findExpRewardProgress&&this.progressRepository.saveExpRewardIfUnchanged&&this.playerService.playerRepository;
    // CAS 重試：讀取 → 計算 → 條件寫入（只在 updatedAt 未變時才寫）
    // 若被其他寫入搶先，重新讀取最新狀態再試，確保屬性絕對不會重複給
    for (let attempt = 0; attempt < CAS_MAX_RETRIES; attempt++) {
      let profile;
      if(compact){
        const [player,progress]=await Promise.all([this.playerService.playerRepository.findByDiscordId(discordId),this.progressRepository.findExpRewardProgress(discordId,operationId)]);
        if(!player||!progress)throw new AppError(ERROR_CODES.INTERNAL_ERROR,"Live EXP reward player or current-season progress missing",409);
        profile={player,progress};
      }
      const { player, progress } = profile||await this.playerService.ensurePlayer(discordId, displayName);
      if(rewardCharacter&&((rewardCharacter.seasonKey&&progress.seasonKey!==rewardCharacter.seasonKey)||(progress.activeCharacterSlot||1)!==rewardCharacter.slot))throw new AppError(ERROR_CODES.INTERNAL_ERROR,"Live EXP reward character changed",409);
      if (operationId && (progress.expGrantReceipts || []).includes(operationId)) {
        const receipt=(progress.normalLiveExpResults||[]).find(r=>r.id===operationId)||{};
        // Older non-live receipts paid overflow without a reference and cannot be replayed safely.
        const replayRef = receipt.overflowSourceRef || (operationId.startsWith("normal-live:") ? overflowRef : null);
        if(receipt.overflowGold>0 && replayRef)await this.rewardService.grantCurrency({discordId,displayName,currencyType:"gold",amount:receipt.overflowGold,source:"level:exp-overflow",sourceRef:replayRef,...(compact?{existingProgress:progress}:{})});
        return {player,progress,levelUps:receipt.levelUps||0,levelUpDetails:receipt.levelUpDetails||[],overflowGold:receipt.overflowGold||0,duplicate:true};
      }
      const prevUpdatedAt = progress.updatedAt;

      // ⚠️ 關鍵：必須深拷貝 attributes，否則 next.attributes[key]++ 會污染快取裡的原物件
      // 導致 CAS 重試時讀到的 progress.attributes 已經被前一輪加過，造成屬性點重複累加
      const next = {
        ...progress,
        attributes: { ...(progress.attributes || { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }) }
      };
      if (operationId) next.expGrantReceipts = [...(progress.expGrantReceipts || []), operationId];
      next.exp = (next.exp || 0) + amount;

      let levelUps = 0;
      const levelUpDetails = [];
      while (next.level < MAX_LEVEL && next.exp >= expToNextLevel(next.level)) {
        next.exp -= expToNextLevel(next.level);
        next.level += 1;
        levelUps += 1;
        // 1+1 制：每級隨機 1 點，自主 1 點。只影響此後的升等，不改已領點數。
        const randKey = ATTR_KEYS[Math.floor(Math.random() * ATTR_KEYS.length)];
        next.attributes[randKey] = (next.attributes[randKey] || 1) + 1;
        const gainedAttrs = [randKey];
        // 玩家自行分配（走既有 statusPoints 池 → allocateAttribute）
        next.statusPoints = (next.statusPoints || 0) + 1;
        levelUpDetails.push({
          level: next.level,
          attrs: gainedAttrs,
          attrsZh: gainedAttrs.map((key) => ATTR_LABEL_ZH[key] || key.toUpperCase()),
          freePoints: 1
        });
      }
      // 滿等：溢出經驗不再丟掉，依共用經濟除數轉金幣（存檔成功後才實際發放，避免 CAS 重試重複發）
      let overflowExp = 0;
      let overflowGold = 0;
      if (next.level >= MAX_LEVEL) {
        overflowExp = Math.max(0, next.exp || 0);
        overflowGold = Math.floor(overflowExp / MAX_LEVEL_EXP_TO_GOLD_DIVISOR);
        next.exp = 0;
      }
      next.updatedAt = new Date(Math.max(Date.now(),(Date.parse(prevUpdatedAt)||0)+1)).toISOString();
      // 等級排行榜「達成時間」：只在本次真的升等時，記下抵達「目前等級」的時刻。
      // 同級比誰先達成 → 越早排越前。未升等(只加經驗)不動此欄，保留最初達成該級的時間。
      if (levelUps > 0) {
        const history = Array.isArray(progress.levelUpHistory) ? [...progress.levelUpHistory] : [];
        const start = progress.levelStartedAt || progress.levelReachedAt || null;
        let previousAt = start && Number.isFinite(Date.parse(start)) ? start : null;
        for (const detail of levelUpDetails) {
          const elapsedMs = previousAt === null ? null : Math.max(0, Date.parse(next.updatedAt) - Date.parse(previousAt));
          history.push({
            fromLevel: detail.level - 1,
            toLevel: detail.level,
            startedAt: previousAt,
            reachedAt: next.updatedAt,
            elapsedMs,
            source,
            expGranted: amount,
            timingBasis: previousAt === null ? "unknown_start" : previousAt === next.updatedAt ? "same_reward" : "wall_clock",
          });
          previousAt = next.updatedAt;
        }
        next.levelUpHistory = history;
        next.levelReachedAt = next.updatedAt;
        next.levelStartedAt = next.updatedAt;
      } else if (!progress.levelStartedAt) {
        // 舊角色沒有起點；從第一次觀測到的經驗獲得開始計時。
        next.levelStartedAt = next.updatedAt;
      }

      if(operationId)next.normalLiveExpResults=[...(progress.normalLiveExpResults||[]),{id:operationId,levelUps,levelUpDetails,overflowGold,...(overflowGold>0 ? {overflowSourceRef:overflowRef} : {})}];
      const saved = compact&&profile
        ? await this.progressRepository.saveExpRewardIfUnchanged(next, prevUpdatedAt, operationId)
        : await this._saveProgressWithFallback(next, prevUpdatedAt);
      if (saved) {
        // 升級 → 透過玩家事件 bus 推播,讓網頁不論在哪個畫面都能彈出升級視窗
        if (levelUps > 0) {
          try {
            const { playerEventBus } = require("../realtime/playerEventBus");
            const prevLevel = next.level - levelUps;
            // 彙總本次升級總共加了哪些屬性(跨多級累加)
            const gained = {};
            for (const lv of levelUpDetails) {
              for (const key of (lv.attrs || [])) gained[key] = (gained[key] || 0) + 1;
            }
            playerEventBus.emit(String(discordId), {
              type: "level_up",
              data: {
                eventId: operationId || require("node:crypto").randomUUID(),
                characterSlot: next.activeCharacterSlot || 1,
                seasonKey: next.seasonKey || null,
                prevLevel,
                newLevel: next.level,
                levelUps,
                attributes: { ...next.attributes },
                freePointsGained: levelUps,                 // 1+1 制：本次升級獲得的自主點
                statusPoints: next.statusPoints || 0,       // 目前可分配的自主點總數
                gained,
                gainedZh: Object.entries(gained).map(([key, n]) => ({
                  key,
                  label: ATTR_LABEL_ZH[key] || key.toUpperCase(),
                  amount: n
                })),
                attributesZh: ATTR_KEYS.map((key) => ({
                  key,
                  label: ATTR_LABEL_ZH[key] || key.toUpperCase(),
                  value: next.attributes[key] || 0,
                  gained: gained[key] || 0
                })),
                ts: new Date().toISOString()
              }
            });
          } catch (_) { /* 推播失敗不影響經驗結算 */ }
        }
        // 滿等溢出經驗 → 金幣（存檔已成功，這裡發放一次；失敗只記 log 不影響經驗結算）
        if (overflowGold > 0 && typeof this.rewardService?.grantCurrency === "function") {
          try {
            await this.rewardService.grantCurrency({
              discordId, displayName, currencyType: "gold", amount: overflowGold, source: "level:exp-overflow", ...(overflowRef ? {sourceRef:overflowRef} : {}),...(compact?{existingProgress:progress}:{})
            });
          } catch (err) {
            if(overflowRef)throw err;
            console.warn(`[grantExp] 滿等溢出轉金幣發放失敗 ${discordId}: ${err?.message || err}`);
          }
        }
        return { player, progress: next, levelUps, levelUpDetails, overflowExp, overflowGold };
      }

      // 文件已被其他操作修改，等一下重試
      if (attempt < CAS_MAX_RETRIES - 1) {
        await new Promise(r => setTimeout(r, 10 * (attempt + 1)));
        console.warn(`[grantExp] CAS retry ${attempt + 1} for ${discordId}`);
      }
    }
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, `grantExp CAS failed after ${CAS_MAX_RETRIES} retries for ${discordId}`, 500);
  }

  async allocateAttribute({ discordId, attribute, amount = 1 }) {
    // 驗證 attribute key（不需要讀取 DB 就能確認）
    if (!ATTR_KEYS.includes(attribute)) {
      throw new AppError(ERROR_CODES.INVALID_ARGUMENT, `invalid attribute: ${attribute}`, 400);
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new AppError(ERROR_CODES.INVALID_ARGUMENT, "attribute amount must be a positive integer", 400);
    }

    return withPlayerProgressLock(discordId, async () => {
      // Mongo 正式儲存層走單次原子小欄位更新，不再載入／覆寫整份角色進度。
      if (typeof this.progressRepository?.allocateAttributePoints === "function") {
        const result = await this.progressRepository.allocateAttributePoints(discordId, attribute, amount);
        if (result?.ok) return result.progress;
        if (result?.reason === "not_found") {
          throw new AppError(ERROR_CODES.NOT_FOUND, `progress not found for player: ${discordId}`, 404);
        }
        if (result?.reason === "insufficient") {
          throw new AppError(ERROR_CODES.PRECONDITION_FAILED, "insufficient status points", 400);
        }
        throw new AppError(ERROR_CODES.INVALID_ARGUMENT, "invalid attribute allocation", 400);
      }

      // 測試／替代儲存層相容路徑：保留既有 CAS 行為。
      for (let attempt = 0; attempt < CAS_MAX_RETRIES; attempt++) {
        const progress = await this.progressRepository.findByPlayerId(discordId);
        if (!progress) {
          throw new AppError(ERROR_CODES.NOT_FOUND, `progress not found for player: ${discordId}`, 404);
        }

        if (!progress.attributes) {
          progress.attributes = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
        }

        if ((progress.statusPoints || 0) < amount) {
          throw new AppError(ERROR_CODES.PRECONDITION_FAILED, "insufficient status points", 400);
        }

        const prevUpdatedAt = progress.updatedAt;
        const next = {
          ...progress,
          attributes: { ...progress.attributes },
          // 自主分配紀錄：與隨機成長分開記，屬性重製藥水只重骰隨機部分時要靠這份保留自主配點
          allocatedAttrs: { ...(progress.allocatedAttrs || {}) }
        };
        next.statusPoints = (next.statusPoints || 0) - amount;
        next.attributes[attribute] = (next.attributes[attribute] || 1) + amount;
        next.allocatedAttrs[attribute] = (next.allocatedAttrs[attribute] || 0) + amount;
        next.updatedAt = new Date().toISOString();

        const saved = await this._saveProgressWithFallback(next, prevUpdatedAt);
        if (saved) return next;

        if (attempt < CAS_MAX_RETRIES - 1) {
          await new Promise(r => setTimeout(r, 10 * (attempt + 1)));
          console.warn(`[allocateAttribute] CAS retry ${attempt + 1} for ${discordId}`);
        }
      }
      throw new AppError(ERROR_CODES.INTERNAL_ERROR, `allocateAttribute CAS failed after ${CAS_MAX_RETRIES} retries for ${discordId}`, 500);
    });
  }
}

module.exports = {
  ProgressService
};
