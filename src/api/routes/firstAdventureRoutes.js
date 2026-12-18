"use strict";
const { requireAuth } = require("./requireAuth");
const { ok } = require("../../shared/response");
const { fight, complete } = require("../../services/player/firstAdventure");

function register(router, { progressRepository }) {
  router.post("/api/me/first-adventure/fight", requireAuth, async (req, res, next) => {
    try { res.json(ok(await fight(progressRepository, req.playerRecord.discordId))); }
    catch (error) { next(error); }
  });
  router.post("/api/me/first-adventure/complete", requireAuth, async (req, res, next) => {
    try { res.json(ok(await complete(progressRepository, req.playerRecord.discordId, req.body?.zone))); }
    catch (error) { next(error); }
  });
}

module.exports = { register };
