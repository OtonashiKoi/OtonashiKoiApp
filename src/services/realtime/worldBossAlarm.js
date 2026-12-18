"use strict";
const { escapeMarkdown } = require("discord.js");

function discordStartNotice(monsterName, starterName) {
  const text = value => escapeMarkdown(String(value).replace(/\s+/gu, " ").trim()).slice(0, 140);
  return {
    content: `⏰ **${text(starterName || "有玩家")}** 開始討伐 **${text(monsterName)}**。`,
    allowedMentions: { parse: [] },
  };
}

// A guild's member cache may be incomplete after a restart. Page the current
// roster once per opening, then recheck membership just before each DM.
async function subscribers(guild, roleId) {
  const ids = new Set();
  let after = "0";
  for (;;) {
    const page = await guild.members.list({ limit: 1000, after, cache: false });
    for (const member of page.values()) {
      if (!member.user.bot && member.roles.cache.has(roleId)) ids.add(member.id);
    }
    if (page.size < 1000) return ids;
    const next = page.lastKey();
    if (!next || next === after) throw Error("World boss subscriber pagination stalled");
    after = next;
  }
}

async function notifySubscribers(client, guildId, roleId, notice) {
  if (!client?.isReady?.() || !guildId || !roleId || guildId === roleId) return;
  const guild = client.guilds?.cache.get(guildId) || await client.guilds?.fetch(guildId);
  if (!guild || guild.id !== guildId) return;
  const ids = await subscribers(guild, roleId);
  let sent = 0, blocked = 0, failed = 0;
  for (const id of ids) {
    try {
      const member = await guild.members.fetch({ user: id, force: true });
      if (!member || member.user.bot || !member.roles.cache.has(roleId)) continue;
      await member.send(notice);
      sent++;
    } catch (error) {
      if (error.code === 50007) blocked++;
      else failed++;
    }
  }
  if (failed || blocked) console.warn("[WorldBossAlarm] DM totals", { sent, blocked, failed });
  return { sent, blocked, failed };
}
module.exports = { discordStartNotice, notifySubscribers, subscribers };
