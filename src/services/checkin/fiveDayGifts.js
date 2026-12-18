"use strict";
const { DIAMOND_FIVE, SUMMON_TICKETS } = require("../../shared/summonTickets");
const { buildEnhanceGemEntry } = require("../../shared/inventoryStacking");
const { slimInventoryEntry } = require("../../shared/inventoryStorage");
const { AppError } = require("../../shared/errors");

const companionTen = "summon-ticket-gold-companions-ten";
const schedule = [
  companionTen,
  DIAMOND_FIVE,
  "summon-ticket-gold-pets-ten",
  companionTen,
  "summon-ticket-diamond-companions-ten",
];

async function fiveDayGifts({ progressRepository, itemRepository }, playerId, claim, now = new Date()) {
  const today = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
  const [progress, catalog] = await Promise.all([
    progressRepository.getFiveDayGiftRecord(playerId),
    itemRepository.findByIds(schedule),
  ]);
  if (!progress) throw new AppError("PLAYER_NOT_FOUND", "查不到角色資料", 404);
  const items = new Map(catalog.map(item => [item.id, item]));
  const days = schedule.map((itemId, i) => {
    const item = items.get(itemId);
    if (!item || item.enabled === false) throw new AppError("GIFT_UNAVAILABLE", "簽到獎品準備中，請稍後再試", 503);
    const draws = SUMMON_TICKETS.find(ticket => ticket.id === itemId).count;
    return { day: i + 1, itemId, quantity: 1, draws, name: item.name, image: item.imageThumbnailUrl || item.imageUrl || null };
  });
  let record = progress.fiveDayGifts || { count: 0 };
  const canClaim = () => record.count < days.length && record.date !== today;
  if (claim !== undefined) {
    if (!canClaim() || claim?.day !== record.count + 1 || claim?.date !== today)
      throw new AppError("GIFT_CHANGED", "簽到進度已更新，請查看獎勵冊", 409);
    const gift = days[record.count];
    const entry = slimInventoryEntry(buildEnhanceGemEntry(items.get(gift.itemId), gift.quantity));
    const next = { count: gift.day, date: today };
    const saved = await progressRepository.claimFiveDayGift(playerId, progress.seasonKey, record.count, next, entry);
    if (!saved) throw new AppError("GIFT_CHANGED", "簽到進度已更新，請查看獎勵冊", 409);
    record = next;
  }
  return { days, claimed: record.count, date: today, canClaim: canClaim(),
    resetAt: Date.parse(today + "T00:00:00+08:00") + 86400000 };
}
module.exports = { fiveDayGifts };
