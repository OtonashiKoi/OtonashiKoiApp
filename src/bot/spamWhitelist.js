"use strict";

const config = require("../config");

console.info(`[SpamGuard] account whitelist loaded for guild ${config.discord.guildId || "(unset)"}: ${config.moderation.whitelistUserIds.join(",") || "(empty)"}`);

// Explicit account exemptions apply only in this bot's configured guild.
// They grant no Discord or game administrator permissions.
function isSpamWhitelisted(member) {
  if (!config.discord.guildId || member?.guild?.id !== config.discord.guildId) return false;
  const userId = member.id || member.user?.id;
  return Boolean(userId && config.moderation.whitelistUserIds.includes(userId));
}

module.exports = { isSpamWhitelisted };
