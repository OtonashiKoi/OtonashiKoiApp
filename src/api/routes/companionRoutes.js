"use strict";
const { Router } = require('express');
const { requireAuth } = require('./requireAuth');
function createCompanionRoutes(service, auth = requireAuth) {
  const router = Router(); const base = '/api/me/companions';
  const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  router.use(base, auth, (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
  router.get(base, wrap(async (req, res) => res.json({ data: await service.view(req.playerRecord.discordId) })));
  router.post(`${base}/:action`, wrap(async (req, res) => {
    res.json({ data: await service.command(req.playerRecord.discordId, req.params.action, req.body) });
  }));
  return router;
}
module.exports = { createCompanionRoutes };
