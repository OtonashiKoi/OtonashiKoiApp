const { Router } = require('express');
const path = require('path');
const config = require('../../config');
const { AppError } = require('../../shared/errors');
const { ok } = require('../../shared/response');
const { CATEGORIES, view } = require('../../shared/divination');
const { readOwner, sessionCookie, requireOwner, protectMutation } = require('../divinationSession');
const { DiscordDivinationDelivery } = require('../../services/divination/discordDelivery');
function createDivinationRoutes(context, client) {
  const router = Router();
  const service = context.divinationService;
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  for (const [url, file] of [['/divination', 'divination.html'], ['/admin/divination', 'admin-divination.html']]) {
    router.get(url, (_req, res) => {
      res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" });
      res.sendFile(path.resolve(__dirname, '../../web/public', file));
    });
  }
  router.use(['/api/divination', '/admin/divination/api'], (_req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }); next();
  }, protectMutation);
  router.post('/api/divination/entry', wrap(async (req, res) => {
    const owner = await service.consumeEntry(req.body.token);
    res.setHeader('Set-Cookie', sessionCookie(owner, req)); res.json(ok(owner));
  }));
  router.get('/api/divination/session', requireOwner, (req, res) => res.json(ok(req.divinationOwner)));
  router.get('/api/divination/monthly', requireOwner, wrap(async (req, res) => res.json(ok(await service.monthlyAvailability(req.divinationOwner)))));
  router.get('/api/divination/categories', (_req, res) => res.json(ok(CATEGORIES)));
  router.get('/api/divination/public/:id', wrap(async (req, res) => res.json(ok(await service.publicCase(req.params.id)))));
  router.get('/api/divination/cases', requireOwner, wrap(async (req, res) => res.json(ok(await service.list(req.divinationOwner)))));
  router.post('/api/divination/cases', requireOwner, wrap(async (req, res) => res.json(ok(await service.create(
    req.divinationOwner, req.body, (doc) => delivery(req).send(doc, 'question')
  )))));
  router.get('/api/divination/cases/:id', requireOwner, wrap(async (req, res) => res.json(ok(await service.get(req.params.id, req.divinationOwner)))));
  router.post('/api/divination/cases/:id/messages', requireOwner, wrap(async (req, res) => {
    const doc = await service.addMessage(req.params.id, req.divinationOwner, req.body);
    res.json(ok(view(doc)));
  }));
  router.use('/admin/divination/api', (req, _res, next) => {
    if (!req.adminActor || req.adminActor.role !== 'owner') return next(new AppError('ADMIN_UNAUTHORIZED', '請先登入管理後台。', 401));
    next();
  });
  const delivery = (req) => new DiscordDivinationDelivery(service.repo, client,
    String(config.api.publicBaseUrl || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, ''));
  router.get('/admin/divination/api/cases', wrap(async (req, res) => res.json(ok(await service.list(null, true, req.query)))));
  router.get('/admin/divination/api/cases/:id', wrap(async (req, res) => res.json(ok(await service.get(req.params.id, null, true)))));
  router.put('/admin/divination/api/cases/:id/draft', wrap(async (req, res) => {
    res.json(ok(await service.saveDraft(req.params.id, req.body.revision, req.body.draft)));
  }));
  router.post('/admin/divination/api/cases/:id/publish', wrap(async (req, res) => {
    const doc = await service.publish(req.params.id, req.body.revision);
    res.json(ok(view(await delivery(req).send(doc, 'result'), true)));
  }));
  router.post('/admin/divination/api/cases/:id/messages', wrap(async (req, res) => {
    const doc = await service.addMessage(req.params.id, null, req.body, true);
    res.json(ok(view(await delivery(req).send(doc, req.body.requestKey), true)));
  }));
  router.post('/admin/divination/api/cases/:id/delivery', wrap(async (req, res) => {
    const doc = await service.requireCase(req.params.id);
    const result = req.body.action === 'reconcile'
      ? await delivery(req).reconcile(doc, req.body.eventId)
      : await delivery(req).send(doc, req.body.eventId);
    res.json(ok(view(result, true)));
  }));
  router.post('/admin/divination/api/cases/:id/close', wrap(async (req, res) => {
    if (typeof req.body.closed !== 'boolean') throw new AppError('DIVINATION_INVALID', '請指定結案狀態。');
    res.json(ok(await service.setClosed(req.params.id, req.body.revision, req.body.closed)));
  }));
  return router;
}
module.exports = { createDivinationRoutes };
