"use strict";

async function deliverTownChat(client, context, message, options = {}) {
  if (!client?.isReady?.()) return { discordSent: false, reason: "discord-not-ready" };
  try {
    const layout = await context.channelLayoutRepository.get();
    const binding = (layout?.discord?.bindings || []).find(b => b.featureKey === "town_chat" && b.enabled);
    if (!binding?.channelId) return { discordSent: false, reason: "missing-binding" };
    const channel = client.channels.cache.get(binding.channelId)
      || await client.channels.fetch(binding.channelId);
    if (!channel?.send) return { discordSent: false, reason: "missing-channel" };
    const sent = await channel.send({
      content: `📢 **系統公告**：${message}`,
      components: options.jobBadgeId ? require("../../bot/announcementInteractions").jobNoticeComponents(options.jobBadgeId) : [],
      allowedMentions: { parse: [], users: (options.mentionUserIds || []).map(String).filter(id => /^\d{17,20}$/.test(id)).slice(0, 1) },
    });
    return { discordSent: true, messageId: sent.id, channelId: binding.channelId };
  } catch (error) {
    console.warn("[TownChat] Discord 公告失敗：", error?.message || error);
    return { discordSent: false, reason: "send-failed" };
  }
}

module.exports = { deliverTownChat };
