"use strict";

const config = require("../../config");
const { extractYoutubeVideoId } = require("./youtubeUpcomingService");
const FRESH_MS = 45000;

function channelUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
    return url.hostname.toLowerCase().replace(/^www\./, "") + decodeURIComponent(url.pathname).replace(/\/+$/, "").toLowerCase();
  } catch { return ""; }
}

// The poll contains the configured source URL as well as the current video URL.
// A video being watched in another OneComme room does not identify the broadcaster.
class FishBroadcast {
  constructor(settings = config.streamMembership) {
    this.owners = new Set([settings.youtubeChannel,settings.twitchChannel].map(channelUrl).filter(Boolean));
    this.board = extractYoutubeVideoId(settings.bindYoutubeUrl);
    this.rooms = new Map();
    this.epoch = 0;
    this.online = false;
  }
  update(services, now = Date.now(), incremental = false) {
    this.check(now);
    const rooms = incremental ? new Map(this.rooms) : new Map();
    for (const s of services) {
      if (!s.id) continue;
      const own = this.owners.has(channelUrl(s.url));
      const video = extractYoutubeVideoId(s.url);
      const board = this.board && (this.board === video || this.board === extractYoutubeVideoId(s.meta?.url));
      if (!own && !board) continue;
      const stamp = s.meta?.startTime ?? s.startTime;
      const numeric = Number(stamp);
      const start = Number.isFinite(numeric) ? (numeric < 1e12 ? numeric*1000 : numeric) : Date.parse(stamp);
      const upcoming = start > now;
      const standby = /看板|打卡專用|打卡聊天|待機中?|standby/i.test([s.name,s.meta?.title].join(" "));
      const videoId = extractYoutubeVideoId(s.meta?.url) || video;
      const old = this.rooms.get(String(s.id));
      const previous = this.online && old?.live && now-old.at < FRESH_MS ? old : null;
      const changed = (videoId && previous?.videoId && videoId !== previous.videoId) ||
        (start > 0 && previous?.start > 0 && start !== previous.start && !(videoId && videoId === previous.videoId));
      rooms.set(String(s.id), {
        at:now, channel:channelUrl(s.url), videoId:videoId || (!changed && previous?.videoId),
        start:start > 0 ? start : (!changed && previous?.start),
        live:own && !board && !standby && !upcoming && s.meta?.isLive === true
      });
    }
    // A poll can straddle two streams without ever reporting an offline interval.
    if (this.online) {
      const previous = this.sessionKeys(now);
      const active = [...rooms.values()].filter(r => r.live && now-r.at < FRESH_MS);
      const continuous = active.some(r => {
        const keys = this.roomKeys(r);
        return keys.length === 0 || keys.some(key => previous.includes(key));
      });
      const sameRoomGainedMetadata = [...rooms].some(([id,r]) => {
        const old = this.rooms.get(id);
        return r.live && old?.live && now-old.at < FRESH_MS && this.roomKeys(old).length === 0;
      });
      if (previous.length && active.length && !continuous && !sameRoomGainedMetadata) {
        this.lastEndedAt = now;
        this.epoch++;
      }
    }
    this.rooms = rooms;
    this.check(now);
  }
  ended(id) {
    const r = this.rooms.get(String(id));
    if (r) r.live = false;
    this.check();
  }
  check(now = Date.now()) {
    const live = [...this.rooms.values()].some(r => r.live && now-r.at < FRESH_MS);
    if (live !== this.online) {
      this.epoch++;
      if (!live) this.lastEndedAt = Math.min(now, this.liveUntil);
    }
    if (live) this.liveUntil = Math.max(...[...this.rooms.values()].filter(r => r.live).map(r => r.at + FRESH_MS));
    this.online = live;
    return live;
  }
  roomKeys(room) {
    const keys = [];
    if (room.videoId) keys.push("youtube:" + room.videoId);
    if (room.start) keys.push(room.channel + ":" + room.start);
    return keys;
  }
  sessionKeys(now = Date.now()) {
    return [...this.rooms.values()].filter(r => r.live && now-r.at < FRESH_MS).flatMap(r => this.roomKeys(r));
  }
  accepts(id, liveOnly = true, now = Date.now()) {
    const r = this.rooms.get(String(id));
    return !!r && now-r.at < FRESH_MS && (!liveOnly || r.live);
  }
}
module.exports = { FishBroadcast, fishBroadcast:new FishBroadcast() };
