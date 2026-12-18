"use strict";
const { Router } = require("express");
const { requireAuth } = require("./requireAuth");
const { ok, fail } = require("../../shared/response");

function createVegasRoutes(serviceContext) {
  const router = Router();
  router.use(requireAuth, (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  // Private-build clients must never spend real gold on a practice-button click.
  router.all(["/state", "/bet", "/layout"], (_req, res) => res.status(410).json(fail("TABLE_RETIRED", "測試桌已關閉，請重新整理。")));
  router.get("/live/layout", (_req, res) => res.json(ok(require("../../services/casino/vegasBets").layout)));
  router.get("/live/state", async (req, res, next) => {
    try { res.json(ok(await serviceContext.casinoService.vegas.state(req.playerRecord))); } catch (error) { next(error); }
  });
  router.post("/live/bet", async (req, res, next) => {
    try { res.json(ok(await serviceContext.casinoService.vegas.bet(req.playerRecord, req.body || {}))); } catch (error) { next(error); }
  });
  return router;
}
module.exports = { createVegasRoutes };
