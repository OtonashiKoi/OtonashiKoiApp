"use strict";
const { normalizeZone, ZONE_BY_KEY, isEventZone } = require("../../shared/zones");
const { isWorldBossZone } = require("../worldBoss/worldBossService");

// Use the full path: some routers authenticate at mount time, before Express sets route params.
const read = [
  /^\/api\/(announcements|quests|weekly-quests|bestiary|notifications\/poll|shop\/items|worldboss\/(status|hutao\/status)|leaderboard\/level)$/,
  /^\/api\/me\/(profile|characters|stream|inventory|pass|card-dex|assets\/manifest|combat-potions|crafting|companions|pets(?:\/dex|\/feedable)?|summon(?:\/history)?|presets|bard-challenge)$/,
  /^\/api\/me\/(enhance\/[^/]+(?:\/element)?|inventory\/weapon-choice\/[^/]+)$/,
  /^\/api\/combat\/(zones|starter-companions|live-session|scene|potions|zone-emotes)$/,
  /^\/api\/chat\/(history|item-preview|boss-preview|expressions)$/,
  /^\/api\/story\/(chapters(?:\/[^/]+)?|companion-access|village-event|hub-npcs|preload)$/,
];
const write = [
  /^\/api\/me\/first-adventure\/(fight|complete)$/,
  /^\/api\/story\/(village-event|battle|grant|transfer|chapters\/[^/]+\/complete)$/,
  /^\/api\/me\/inventory\/(batch|auto-equip|equip\/[^/]+|unequip\/[^/]+|discard\/[^/]+|sell\/[^/]+|use\/[^/]+|use-bulk|[^/]+\/lock|enhance|dismantle|weapon-choice\/[^/]+)$/,
  /^\/api\/me\/(attributes\/allocate|crafting\/[^/]+|enhance\/[^/]+(?:\/element(?:\/remove)?)?|enchant\/reroll|onboarding\/(free-enhance\/[^/]+|confirm-equip)|combat-potions(?:\/threshold)?|human-check\/verify)$/,
  /^\/api\/me\/companions\/(deploy|formation-row|synthesize|allocate|give|equip|unequip|discard|enhance|skills|advance)$/,
  /^\/api\/me\/pets\/(feed|claim|active|deactivate|lock|release|rename|hatch)$/,
  /^\/api\/combat\/(leave|stance|barrier-mage\/cast|sun-spirit\/cast|battle-banner\/cast|bard\/switch|potions\/use)$/,
  /^\/api\/(shop\/buy\/[^/]+|announcements\/[^/]+\/read)$/,
];
function allows(req) {
  const path = req.originalUrl.split("?")[0];
  if (req.method === "GET") return read.some(re => re.test(path));
  if (req.method === "PUT") return path === "/api/me/combat-potions";
  if (req.method === "PATCH") return path === "/api/me/combat-potions/threshold";
  if (req.method !== "POST") return false;
  if (/^\/api\/(quests|weekly-quests)\/[^/]+\/claim$/.test(path)) return true; // claimReward checks the authored reward.
  if (path === "/api/me/summon") return req.body?.currency === "gold" && req.body.ticketId === undefined;
  if (path === "/api/combat/quick-battle") {
    const zone = normalizeZone(req.body?.zone);
    return Object.hasOwn(ZONE_BY_KEY, req.body?.zone) && !isWorldBossZone(zone) && !isEventZone(zone);
  }
  return write.some(re => re.test(path));
}
module.exports = { allows };
