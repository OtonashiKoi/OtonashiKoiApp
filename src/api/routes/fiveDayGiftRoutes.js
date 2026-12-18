"use strict";
const { requireAuth } = require("./requireAuth");
const { ok } = require("../../shared/response");
const { fiveDayGifts } = require("../../services/checkin/fiveDayGifts");

const maintenance = require("../../services/access/maintenanceStore");
function register(router, services) {
  router.get("/api/me/five-day-gifts", requireAuth, async (req, res, next) => {
    try {
      const state = await fiveDayGifts(services, req.playerRecord.discordId);
      res.json(ok({ ...state, canClaim: state.canClaim && !maintenance.isActive() }));
    }
    catch (error) { next(error); }
  });
  router.post("/api/me/five-day-gifts/claim", requireAuth, async (req, res, next) => {
    if (maintenance.isActive()) return res.status(403).json({ status: "error", code: "SEASON_ENDED", message: "開季後可簽到" });
    try { res.json(ok(await fiveDayGifts(services, req.playerRecord.discordId, req.body || {}))); }
    catch (error) { next(error); }
  });
}
module.exports = { register };
