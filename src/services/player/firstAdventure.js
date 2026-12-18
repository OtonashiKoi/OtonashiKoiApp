"use strict";
const { calcPlayerStats } = require("../../shared/combatStats");
const { runCombatLoop } = require("../../shared/combatLoop");
const { WOODEN_SWORD_ID } = require("../../domain/progress/createGameProgress");
const { AppError } = require("../../shared/errors");

const MONSTER_IMAGE = "https://res.cloudinary.com/dxcbxpqmj/image/upload/v1775897916/equipment-game/monsters/mgpoztcqdk3fcfrw0teo.png";
const MONSTER_HP = 10;

function firstAdventureView(progress) {
  const tutorial = progress?.firstAdventure;
  if (!tutorial || !["battle", "inventory"].includes(tutorial.stage)) return null;
  const weapon = progress.equipment?.weapon;
  const equipped = weapon?.itemId === WOODEN_SWORD_ID && weapon.uuid === tutorial.swordUuid;
  return {
    stage: tutorial.stage === "inventory" && equipped ? "map" : tutorial.stage,
    swordUuid: tutorial.swordUuid,
    monsterImageUrl: MONSTER_IMAGE,
  };
}

function fightSlime(progress) {
  const { attributes, equipment, inventory, activeEffects, level } = progress;
  const stats = calcPlayerStats(attributes, equipment, activeEffects, inventory, { level });
  const rounds = [];
  const result = runCombatLoop(stats, { level: 1, atk: 1, def: 0, agi: 1, dodge: 0 }, "小史", MONSTER_HP, 30, {
    playerLevel: level, equipped: equipment, inventory,
    onRoundStart(playerHp, monsterHp) { rounds.push({ playerHp, monsterHp }); },
  });
  // The first start is the initial scene. Every later start is the previous round's real endpoint.
  rounds.shift();
  rounds.push({ playerHp: result.finalPlayerHp, monsterHp: result.finalMonsterHp });
  return {
    outcome: ["win", "lose"].includes(result.outcome) ? result.outcome : "draw",
    playerMaxHp: result.playerMaxHp, monsterMaxHp: MONSTER_HP,
    rounds, roundLogs: result.roundLogs,
  };
}

function requireEnrollment(progress) {
  if (!progress?.firstAdventure) throw new AppError("FIRST_ADVENTURE_UNAVAILABLE", "此帳號沒有進行中的新手教學。", 403);
}

async function fight(repository, playerId) {
  let progress = await repository.findByPlayerId(playerId);
  requireEnrollment(progress);
  if (progress.firstAdventure.stage === "battle") {
    const battle = fightSlime(progress);
    if (battle.outcome !== "win") return { firstAdventure: firstAdventureView(progress), battle };
    await repository.settleFirstAdventureVictory(progress, battle);
    progress = await repository.findByPlayerId(playerId);
  }
  if (!progress?.firstAdventure?.battle) throw new AppError("FIRST_ADVENTURE_CHANGED", "教學進度已更新，請重新載入。", 409);
  return { firstAdventure: firstAdventureView(progress), battle: progress.firstAdventure.battle };
}

async function complete(repository, playerId, zone) {
  if (zone !== "beginner") throw new AppError("INVALID_ARGUMENT", "請選擇新手村地圖。", 400);
  const progress = await repository.findByPlayerId(playerId);
  requireEnrollment(progress);
  if (progress.firstAdventure.stage !== "complete") {
    const done = await repository.finishFirstAdventure(progress);
    if (!done && (await repository.findByPlayerId(playerId))?.firstAdventure?.stage !== "complete") {
      throw new AppError("FIRST_ADVENTURE_EQUIP_REQUIRED", "請先裝備小史掉落的木劍。", 409);
    }
  }
  return { firstAdventure: null, firstAdventureCompleted: true };
}

module.exports = { firstAdventureView, fightSlime, fight, complete };
