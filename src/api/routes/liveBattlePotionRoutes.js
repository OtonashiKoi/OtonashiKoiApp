"use strict";
const { requireAuth } = require("./requireAuth");
const { ok } = require("../../shared/response");
const potions = require("../../services/realtime/liveBattlePotions");
const { normalLiveCombat: engine } = require("../../services/realtime/normalLiveCombat");
const { LIVE_ZONES: ZONES } = require("../../shared/encounterGroup");
const rules = require("../../shared/seasonPotions");
function activeRoom(id) {
  const actor = engine.players.get(id), zone = actor?.initial?.zone;
  const room = ZONES.has(zone) ? engine.zones.get(zone) : null;
  return actor && !actor.joining && room && !room.closed ? { actor, room, zone } : null;
}
const artCaches = new WeakMap();
async function withArtwork(sc, data) {
  if (!data) return data;
  let cached = artCaches.get(sc);
  if (!cached || Date.now() - cached.at > 60000) {
    const rows = await Promise.all(data.items.map(async item => {
      const definition = await sc.itemService.getItemById(item.itemId);
      return [item.itemId, { imageUrl: definition?.imageUrl || null, imageThumbnailUrl: definition?.imageThumbnailUrl || null }];
    }));
    cached = { at: Date.now(), art: Object.fromEntries(rows) }; artCaches.set(sc, cached);
  }
  return { ...data, items: data.items.map(item => ({ ...item, ...cached.art[item.itemId] })) };
}
function register(router, sc) {
  router.get("/api/me/combat-potions", requireAuth, async (req, res, next) => {
    try {
      const p = await sc.progressRepository.findByPlayerId(req.playerRecord.discordId);
      res.json(ok(await withArtwork(sc, { plan: rules.plan(p), items: potions.items(p), settings:rules.settings(p), starterCount:rules.starterCount(p), limit: 10 })));
    } catch (e) { next(e); }
  });
  router.patch("/api/me/combat-potions/threshold", requireAuth, async (req, res, next) => {
    try {
      const id = req.playerRecord.discordId, threshold = req.body?.threshold;
      if (!Number.isInteger(threshold) || threshold < 1 || threshold > 99)
        return res.status(400).json({ message: "補血線須介於 1% 至 99%" });
      const persist = () => require("../../services/progress/progressLocks").withPlayerProgressLock(id, async () => {
        const p = await sc.progressRepository.findByPlayerId(id);
        const settings = { ...rules.settings(p), threshold };
        await sc.progressRepository.updateFields(id, { combatPotionSettings: settings });
        return settings;
      });
      const active = activeRoom(id);
      const settings = active ? await engine.serial(active.zone, async () => {
        const prefs = await persist();
        const state = await sc.monsterService.getState(active.zone);
        const actor = state.normalLive?.actors?.[id];
        if (actor?.active && actor.id === active.actor.id && actor.potionSettings) {
          actor.potionSettings.threshold = threshold;
          if (!await sc.monsterService.saveStateIfActiveMonster(state, active.zone, active.room.seq, state.currentHp))
            throw Object.assign(new Error("戰況更新中，請重試"), { statusCode: 409 });
        }
        return prefs;
      }) : await persist();
      res.json(ok(settings));
    } catch (e) { next(e); }
  });
  router.put("/api/me/combat-potions", requireAuth, async (req, res, next) => {
    try { res.json(ok(await withArtwork(sc, await potions.configure(sc, req.playerRecord.discordId, req.body?.plan, engine, req.body?.settings)))); }
    catch (e) { next(e); }
  });
  router.get("/api/combat/potions", requireAuth, async (req, res, next) => {
    try {
      const id = req.playerRecord.discordId, active = activeRoom(id);
      if (!active) return res.json(ok(null));
      const state = await sc.monsterService.getState(active.zone);
      res.json(ok(await withArtwork(sc, potions.view(active.room, state, id, engine.now()))));
    } catch (e) { next(e); }
  });
  router.post("/api/combat/potions/use", requireAuth, async (req, res, next) => {
    try {
      const id = req.playerRecord.discordId, active = activeRoom(id);
      if (!active) throw Object.assign(new Error("本場戰鬥已結束"), { statusCode: 409 });
      const data = await engine.serial(active.zone, async () => {
        const state = await potions.use(engine, active.room, id, req.body || {});
        engine.updateScene(active.room, state, [], []);
        return potions.view(active.room, state, id, engine.now());
      });
      res.json(ok(await withArtwork(sc, data)));
    } catch (e) { next(e); }
  });
}
module.exports = { register };
