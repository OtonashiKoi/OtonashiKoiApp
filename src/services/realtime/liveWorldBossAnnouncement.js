"use strict";
const { shouldBroadcastZoneActivity } = require("../../shared/zones");
const { isWorldBossZone } = require("../worldBoss/worldBossService");
const CHANNEL_ID = "1498608950671839263";

const { discordStartNotice, notifySubscribers } = require("./worldBossAlarm");

// Saved with admission CAS: failed/duplicate joins never claim an announcement.
// Wolf retries announce once per attempt; other bosses retain one notice per spawn.
function claim(state, zone, monster, actorId, actorName, now) {
  if (!isWorldBossZone(zone) || !monster.isBoss || !shouldBroadcastZoneActivity(zone)) return null;
  const live = state.normalLive, previous = live.worldBossStartAnnouncement;
  if (previous && (zone !== "hellfire_depths" || previous.encounterKey === live.encounterKey)) return null;
  const announcement = { monsterName: monster.name, starterId: actorId, starterName: actorName, at: now,
    encounterKey: live.encounterKey };
  state.normalLive.worldBossStartAnnouncement = announcement;
  return announcement;
}

async function deliver(sc, announcement, {
  client = require("../../bot/runtimeContext").getBotClient(),
  guildId = require("../../config").discord?.guildId,
  alarmRoleId = require("../../config").discord?.worldBossAlarmRoleId,
} = {}) {
  const { monsterName, starterName, starterId } = announcement;
  try { await sc._broadcastWorldBossStart?.(monsterName, starterName, starterId); }
  catch (error) { console.warn("[LiveWorldBossStart] web", error.message); }
  // DMs are independent of the public settlement switch. Never fall back to a channel.
  return notifySubscribers(client, guildId, alarmRoleId, discordStartNotice(monsterName, starterName))
    .catch(error => console.warn("[WorldBossAlarm] subscriber lookup failed", error.code || error.name));
}

// Do not hold the battle lock during Discord rate limits or closed inboxes.
function announceStart(...args) {
  void deliver(...args).catch(error => console.warn("[WorldBossAlarm] dispatch failed", error.code || error.name));
}

async function sendDiscordNotice(payload, client) {
  if (!require("../../config").discord.worldBossNoticesEnabled || !client?.isReady?.()) return;
  const channel = await client.channels.fetch(CHANNEL_ID);
  if (!channel?.isTextBased?.()) throw new Error("World boss announcement channel unavailable");
  await channel.send(payload);
}
module.exports = { claim, deliver, announceStart, discordStartNotice, sendDiscordNotice };
