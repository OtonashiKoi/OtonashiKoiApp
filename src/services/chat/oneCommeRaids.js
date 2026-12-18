"use strict";

const { fishIdentity } = require("../../adapters/mongo/obsFishCharacters");

const {avatar, raidDetail} = require("./fishNotices");

function readRaids(packet) {
  const {type, data} = packet;
  if (!data || !["events","systemComment","comments"].includes(type)) return [];
  const records = data[type] ?? data;
  const result = [];
  for (const row of Array.isArray(records) ? records : [records]) {
    if (!row) continue;
    const native = type === "events";
    const d = native ? row : row.data;
    if (!d || d.isTest || d.test || d._onecommeHistory || d._onecommeReplay) continue;
    const legacy = !native && d.meta?.type === "system" && /^tw\.raid-/.test(d.id);
    const platform = legacy ? "twitch" : (native ? row.serviceType : d.fromService || row.service);
    const kind = legacy ? "raid" : d.event?.kind;
    if (!(platform === "twitch" && kind === "raid" || platform === "youtube" && kind === "redirect")) continue;
    const sender = native ? row.user : d;
    const key = fishIdentity(platform,sender?.userId);
    if (!key || /:(undefined|null|system)$/i.test(key)) continue;
    const room = native ? row.service?.id : row.id;
    const name = String(sender.displayName || sender.name || sender.screenName || "").trim().slice(0,120);
    if (room && name) result.push({key,platform,id:sender.userId,name,room,avatar:avatar(sender),detail:raidDetail(d),eventId:native ? row.id || row.event?.id : d.id,timestamp:d.timestamp});
  }
  return result;
}
module.exports = {readRaids};
