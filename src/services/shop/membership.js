"use strict";

const { discord } = require("../../config");

// A missing guild member has no roles. A failed lookup has unknown eligibility.
async function currentRoleIds(discordId) {
  if (!discord.guildId || !discord.token) return null;
  try {
    const response = await fetch(`https://discord.com/api/v10/guilds/${discord.guildId}/members/${discordId}`, {
      headers: { Authorization: `Bot ${discord.token}` },
      signal: AbortSignal.timeout(3500),
    });
    const member = await response.json();
    if (response.status === 404 && member.code === 10007) return [];
    return response.ok && Array.isArray(member.roles) ? member.roles : null;
  } catch {
    return null;
  }
}

function canBuyTier(tier, allowedTiers) {
  return !allowedTiers?.length || (tier != null && allowedTiers.includes(tier));
}

const unavailable = "暫時無法查詢 Discord 身分組，請稍後再試。";
module.exports = { currentRoleIds, canBuyTier, unavailable };
