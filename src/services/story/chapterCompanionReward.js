"use strict";
const { chapterReceiptId } = require("./villageSummonAccess");
const { AppError } = require("../../shared/errors");
const { definition, maxDeployed } = require("../../shared/ownedCompanions");
const { acquireCompanion } = require("../companion/companionStarterWeapon");
const village = require("./villageEgret");

// Complete the chapter and change the roster in the same guarded player write.
async function settleChapterReward(service, playerId, chapter, skipped) {
  if (!service) throw new AppError("COMPANION_UNAVAILABLE", "夥伴系統暫時無法使用，請稍後重試。", 503);
  const isVillage = chapter.id === village.chapterId;
  const key = chapter.completionCompanionKey;
  const bindings = key ? await service.bindings(playerId) : null;
  const receiptId = chapterReceiptId(chapter.id);
  const { result } = await service.repo.mutate(playerId, receiptId, "chapter-completion", async (state, inventory, progress) => {
    if (isVillage && !village.eligible(progress)) throw new AppError("STORY_LOCKED", "請先完成新手教學。", 403);
    if (isVillage ? state.villageEgretCompleted : progress.storyProgress?.completed?.[chapter.id]) return null;
    let reward = null;
    if (key) {
      const { name } = definition(key);
      let member = state.roster.find(m => m.key === key && state.deployed.includes(m.id)) || state.roster.find(m => m.key === key);
      const owned = Boolean(member);
      const firstCompanion = state.roster.length === 0;
      if (!member) {
        member = await acquireCompanion(key, service.items);
        state.roster.push(member);
      }
      if (!state.deployed.includes(member.id) && state.deployed.length < maxDeployed(progress, bindings)) {
        if (service.battleActive(playerId) || state.battle?.status === "active") {
          throw new AppError("BATTLE_ACTIVE", "請在目前戰鬥結束後再完成章節。", 409);
        }
        state.deployed.push(member.id);
      }
      reward = { key, name, owned, firstCompanion, deployed: state.deployed.includes(member.id) };
    }
    if (isVillage) {
      state.villageEgretCompleted = true;
      if (reward?.key === "egret") state.villageEgretReceived = true;
    }
    else {
      progress.storyProgress ??= {};
      progress.storyProgress.completed ??= {};
      progress.storyProgress.completed[chapter.id] = { at: new Date().toISOString(), skipped };
    }
    return reward;
  });
  return result;
}
module.exports = { settleChapterReward };
