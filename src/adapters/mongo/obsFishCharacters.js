"use strict";

const { createGameProgress } = require("../../domain/progress/createGameProgress");
const { takeCharacterSnapshot } = require("../../services/character/characterService");
const { withPlayerProgressLock } = require("../../services/progress/progressLocks");
const { expToNextLevel, MAX_LEVEL } = require("../../shared/progression");

const { LIVE_FISH_SLOT } = require("../../shared/membershipEntitlements");

function fishIdentity(platform, id) {
  platform = String(platform || "").toLowerCase();
  if (!["twitch", "youtube"].includes(platform)) return null;
  const bare = String(id || "").trim().replace(platform === "youtube" ? /^(yt-|youtube-)/i : /^(tw-|twitch-)/i, "");
  return /^[\w-]{1,128}$/.test(bare) ? platform + ":" + bare : null;
}

function addGuestExp(progress, exp, now) {
  progress.exp += exp;
  while (progress.level < MAX_LEVEL && progress.exp >= expToNextLevel(progress.level)) {
    const fromLevel = progress.level;
    progress.exp -= expToNextLevel(fromLevel);
    progress.level++;
    const attrs = Object.keys(progress.attributes);
    progress.attributes[attrs[Math.floor(Math.random() * attrs.length)]]++;
    progress.statusPoints++;
    progress.levelUpHistory.push({ fromLevel, toLevel: progress.level, reachedAt: now,
      startedAt: progress.levelStartedAt, source: "obs:fish", expGranted: exp });
    progress.levelStartedAt = progress.levelReachedAt = now;
  }
  if (progress.level === MAX_LEVEL) progress.exp = 0;
}

function createObsFishRepository(collection, invalidate = () => {}, importsPaused = () => false) {
  const guests = () => collection("obsFishCharacters");
  return {
    async loadJourney(keys) {
      const coll = await collection("obsFishJourneys");
      const last = await coll.findOne({ _id:{ $in:keys } }, { sort:{ fishMs:-1, savedAt:-1 }, projection:{fishMs:1,voyage:1} });
      return last;
    },
    async saveJourney(keys, fishMs, voyage) {
      const coll = await collection("obsFishJourneys");
      await coll.bulkWrite(keys.map(key => ({ updateOne:{
        filter:{_id:key}, update:{$max:{fishMs},$set:{voyage,savedAt:new Date()}}, upsert:true
      } })));
    },
    async dailyHonors(day, first, raiders) {
      const coll = await collection("obsFishDailyHonors");
      if (!first && !raiders.length) return coll.findOne({ _id:day });
      const fields = {};
      if (first) fields.first = { $ifNull:["$first", { $literal:first }] };
      if (raiders.length) fields.raiders = { $setUnion:[{ $ifNull:["$raiders", []] }, { $literal:raiders }] };
      return coll.findOneAndUpdate({ _id:day }, [{ $set:fields }],
        { upsert:true, returnDocument:"after", includeResultMetadata:false });
    },
    async deferred() {
      return (await guests()).find({ state: "importing" }, { projection: { owner:1 } }).limit(100).toArray();
    },
    async find(key) { return (await guests()).findOne({ _id: key }); },
    async observe(key, name) {
      const now = new Date().toISOString();
      return (await guests()).findOneAndUpdate({ _id: key }, {
        $setOnInsert: { progress: takeCharacterSnapshot(createGameProgress(key)), createdAt: now, state: "guest", battles: 0 },
        $set: { displayName: name, lastSeenAt: now }
      }, { upsert: true, returnDocument: "after", includeResultMetadata: false });
    },
    async record(key, battle) {
      await (await guests()).updateOne({ _id:key, state:"guest", lastBattle:{ $ne:battle } },
        { $set:{ lastBattle:battle }, $inc:{ battles:1 } });
    },
    async link(key, owner, displayName) {
      if (!key || !owner || importsPaused()) return false;
      return withPlayerProgressLock(owner, async () => {
        const records = await collection("progress"), coll = await guests();
        const row = await coll.findOne({ _id: key });
        const canUseGuest = row && ["guest","importing","pending_slots"].includes(row.state) && (!row.owner || row.owner === owner);
        // Only initialize an empty dedicated slot. Linking a second platform never
        // re-equips a character or replays an old inventory snapshot.
        for (let attempt = 0; attempt < 4; attempt++) {
          const p = await records.findOne({ playerId:owner }, { projection:{ characterSlots:1, activeCharacterSlot:1, updatedAt:1, seasonKey:1 } });
          if (!p || importsPaused()) return false;
          if (!p.characterSlots?.[LIVE_FISH_SLOT] && p.activeCharacterSlot !== LIVE_FISH_SLOT) {
            const snapshot = takeCharacterSnapshot(canUseGuest ? row.progress : createGameProgress(key));
            const field = "characterSlots." + LIVE_FISH_SLOT;
            const writes = p.characterSlots ? { [field]:snapshot } : { characterSlots:{ [LIVE_FISH_SLOT]:snapshot } };
            writes.updatedAt = new Date(Math.max(Date.now(), (Date.parse(p.updatedAt) || 0) + 1)).toISOString();
            const guard = {playerId:owner, [field]:null, updatedAt:p.updatedAt ?? null,
              seasonKey:p.seasonKey ?? null, activeCharacterSlot:p.activeCharacterSlot ?? null};
            if (!p.characterSlots) guard.characterSlots = null;
            if (!(await records.updateOne(guard, { $set:writes })).modifiedCount) continue;
            invalidate("progress", owner);
          }
          if (row?.state !== "linked" || row.owner !== owner) {
            await coll.updateOne({ _id:key }, { $set:{state:"linked", owner, slot:LIVE_FISH_SLOT},
              $setOnInsert:{displayName:displayName || key, createdAt:new Date().toISOString(), battles:0} }, {upsert:true});
          }
          return true;
        }
        return false;
      });
    }
  };
}

module.exports = { fishIdentity, createObsFishRepository, addGuestExp };
