"use strict";
const { Router } = require("express");
const { requireAuth } = require("./requireAuth");
const { SummonService } = require("../../services/summon/summonService");
const { getMongoDb } = require("../../adapters/mongo/createMongoClient");
function createSummonRoutes(sc) {
  const router = Router();
  const service = new SummonService(sc, getMongoDb);
  router.use("/api/me/summon", requireAuth, (_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
  router.get("/api/me/summon", async (req, res, next) => {
    try { res.json({ data: await service.state(req.playerRecord.discordId) }); } catch (e) { next(e); }
  });
  router.get("/api/me/summon/history", async (req, res, next) => {
    try { res.json({ data: await service.history(req.playerRecord.discordId, req.query.before) }); } catch (e) { next(e); }
  });
  router.post("/api/me/summon", async (req, res, next) => {
    try { res.json({ data: await service.purchase(req.playerRecord.discordId, req.body || {}) }); } catch (e) { next(e); }
  });
  return router;
}
module.exports = { createSummonRoutes };
