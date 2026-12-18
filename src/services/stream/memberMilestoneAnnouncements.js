"use strict";
const { randomUUID } = require("node:crypto");

function buildMessage(m) {
  const parts = [];
  if (m.dropPct > 0) parts.push(`掉寶 +${m.dropPct}%`);
  if (m.goldPct > 0) parts.push(`金幣 +${m.goldPct}%`);
  if (m.expPct > 0) parts.push(`經驗 +${m.expPct}%`);
  return `🔓 綁定會員達 ${m.count} 人！解鎖「${m.label || "會員里程碑"}」：全服 ${parts.join("、")}（本季保留）！`;
}

async function flush(db, cfg, context) {
  if (!cfg.announce || typeof context?._announceTownChat !== "function") return [];
  const collection = db.collection("memberEventsState");
  const state = await collection.findOne({ _id: "default" });
  if (!state) return [];
  const announced = [];
  for (const m of cfg.milestones || []) {
    if (!state.claimedMilestoneIds?.includes(m.id)) continue;
    // Use an encoded key so administrator-defined IDs cannot become Mongo field paths.
    const key = Buffer.from(String(m.id)).toString("hex");
    const receiptPath = `milestoneAnnouncementReceipts.${key}`;
    const lockPath = `milestoneAnnouncementLocks.${key}`;
    const token = randomUUID();
    const now = new Date().toISOString();
    const claim = await collection.updateOne({
      _id: "default", startedAt: state.startedAt, claimedMilestoneIds: m.id,
      [receiptPath]: { $exists: false },
      $or: [{ [lockPath]: { $exists: false } }, { [`${lockPath}.expiresAt`]: { $lt: now } }],
    }, { $set: { [lockPath]: { token, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() } } });
    if (!claim.modifiedCount) continue;
    try {
      const latest = await latestBoundMember(db);
      const message = buildMessage(m) + (latest ? `\n感謝 <@${latest}> 加入綁定，一起達成這次里程碑！` : "");
      const delivery = await context._announceTownChat(message, { mentionUserIds: latest ? [latest] : [] });
      if (delivery?.discordSent && delivery.messageId) {
        await collection.updateOne({ _id: "default", startedAt: state.startedAt, [`${lockPath}.token`]: token }, {
          $set: { [receiptPath]: { milestoneId: m.id, messageId: delivery.messageId, channelId: delivery.channelId, sentAt: new Date().toISOString() } },
          $unset: { [lockPath]: "" },
        });
        announced.push(m.id);
      } else {
        await collection.updateOne({ _id: "default", [`${lockPath}.token`]: token }, { $unset: { [lockPath]: "" } });
      }
    } catch (error) {
      await collection.updateOne({ _id: "default", [`${lockPath}.token`]: token }, { $unset: { [lockPath]: "" } });
      console.warn("[MemberEvents] 公告待重試：", error?.message || error);
    }
  }
  return announced;
}

async function latestBoundMember(db) {
  const [bindings, roles] = await Promise.all([
    db.collection("streamAccountBindings").find({}, { projection: { discordId: 1, linkedAt: 1, isMember: 1, linkedSupportAtLink: 1, playerTierAtLink: 1 } }).toArray(),
    db.collection("membershipStatus").find({ isMember: true }, { projection: { discordId: 1, firstJoinedAt: 1 } }).toArray(),
  ]);
  const roleDates = new Map(roles.map(r => [String(r.discordId), r.firstJoinedAt]));
  const candidates = bindings.filter(b => /^\d{17,20}$/.test(String(b.discordId)) &&
    (b.isMember || b.linkedSupportAtLink || b.playerTierAtLink || roleDates.has(String(b.discordId))));
  const joined = b => Math.max(Date.parse(b.linkedAt) || 0, Date.parse(roleDates.get(String(b.discordId))) || 0);
  candidates.sort((a, b) => joined(b) - joined(a));
  return candidates[0]?.discordId ? String(candidates[0].discordId) : null;
}

module.exports = { flush, buildMessage, latestBoundMember };
