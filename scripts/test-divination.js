// 隔離 MongoDB + 模擬 Discord；不讀 .env、不接正式 DB、不登入機器人。
process.env.JWT_SECRET = 'divination-isolated-test-secret';
process.env.ADMIN_PASSWORD = 'divination-test-password';
process.env.PUBLIC_BASE_URL = 'https://divination.example';
const assert = require('node:assert/strict');
const express = require('express');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');
const { createDivinationRepository, ensureDivinationIndexes } = require('../src/adapters/mongo/createDivinationRepository');
const { DivinationService } = require('../src/services/divination/divinationService');
const { createDivinationRoutes } = require('../src/api/routes/divinationRoutes');
const { createAdminSessionRoutes, adminSessionBridge } = require('../src/api/adminSession');
const { handleDivinationCommand } = require('../src/bot/divinationCommand');
const { CHANNEL_ID } = require('../src/shared/divination');
async function fixture() {
  const memory = await MongoMemoryServer.create();
  const mongo = await MongoClient.connect(memory.getUri()); const db = mongo.db('divination_qa');
  await ensureDivinationIndexes(db);
  const repo = createDivinationRepository({ collection: async (name) => db.collection(name) });
  const service = new DivinationService(repo);
  const deliveries = [], channels = new Map(); let failure = null, threadFailure = false;
  const makeChannel = (id) => {
    const ch = { id, messages: { fetch: async () => new Map(deliveries.filter((m) => m.channelId === id).map((m) => [m.id, m])) },
      async send(payload) {
        if (failure) { const error = failure; failure = null; throw error; }
        const message = { id: String(deliveries.length + 1), channelId: id, url: `https://discord.com/channels/qa/${id}/${deliveries.length + 1}`,
          author: { id: 'bot' }, nonce: payload.nonce, embeds: payload.embeds, payload,
          async startThread() { if (threadFailure) throw new Error('no thread permission'); return makeChannel(`thread-${this.id}`); } };
        deliveries.push(message); return message;
      } }; channels.set(id, ch); return ch;
  };
  makeChannel(CHANNEL_ID);
  const bot = { user: { id: 'bot' }, channels: { fetch: async (id) => channels.get(id) },
    users: { fetch: async (id) => ({ createDM: async () => channels.get(`dm-${id}`) || makeChannel(`dm-${id}`) }) } };
  const app = express(); app.use(express.json()); app.use('/static', express.static(require('path').resolve(__dirname, '../src/web/public')));
  app.use(createAdminSessionRoutes()); app.use('/admin', adminSessionBridge);
  app.use(createDivinationRoutes({ divinationService: service }, bot));
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ status: 'error', code: error.code, message: error.message }));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function call(path, method = 'GET', body, cookie, headers = {}) {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-Divination-Request': '1', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: r.status, data: (await r.json()), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  }
  async function login(id = 'alice') {
    const token = await service.issueEntry({ id, displayName: id === 'alice' ? '測試提問者' : '另一位提問者' });
    const r = await call('/api/divination/entry', 'POST', { token }); assert.equal(r.status, 200); return r.cookie;
  }
  const admin = (await call('/api/admin/session/login', 'POST', { password: 'divination-test-password' })).cookie;
  return { memory, mongo, db, repo, service, bot, app, server, base, call, login, admin, deliveries,
    failNext(error) { failure = error; }, setThreadFailure(value) { threadFailure = value; },
    async close() { await new Promise((r) => server.close(r)); await mongo.close(); await memory.stop(); } };
}
async function run() {
  const f = await fixture(); const { call, login, admin, deliveries } = f;
  try {
    const token = await f.service.issueEntry({ id: 'once', username: 'Once' });
    const races = await Promise.all([call('/api/divination/entry', 'POST', { token }), call('/api/divination/entry', 'POST', { token })]);
    assert.deepEqual(races.map((r) => r.status).sort(), [200, 401]);
    const expired = await f.service.issueEntry({ id: 'expired', username: 'Expired' });
    await f.db.collection('divinationEntries').updateOne({ ownerId: 'expired' }, { $set: { expiresAt: new Date(0) } });
    assert.equal((await call('/api/divination/entry', 'POST', { token: expired })).status, 401);
    const alice = await login(), bob = await login('bob');
    const body = { category: 'career', visibility: 'private', question: '我想轉換工作的方向。', requestKey: 'private_request_0001' };
    assert.equal((await call('/api/divination/cases', 'POST', body)).status, 401);
    assert.equal((await call('/api/divination/cases', 'POST', body, alice, { Origin: 'https://evil.example' })).status, 403);
    const created = await Promise.all([call('/api/divination/cases', 'POST', body, alice), call('/api/divination/cases', 'POST', body, alice)]);
    const id = created[0].data.data.id; assert.equal(created[1].data.data.id, id);
    assert.equal(await f.db.collection('divinationCases').countDocuments(), 1);
    assert.equal((await call(`/api/divination/cases/${id}`, 'GET', undefined, bob)).status, 404);
    assert.equal((await call(`/api/divination/public/${id}`)).status, 404);
    assert.equal((await call('/admin/divination/api/cases', 'GET', undefined, alice)).status, 401);
    function assertAnonymousNotice(message) {
      assert.equal(message.channelId, CHANNEL_ID);
      const { nonce, ...visible } = message.payload;
      assert.match(nonce, /^[a-f0-9]{24}$/);
      assert.deepEqual(visible, { content: '有人發問', allowedMentions: { parse: [], users: [], roles: [], repliedUser: false }, enforceNonce: true });
    }
    assert.equal(deliveries.length, 1);
    assertAnonymousNotice(deliveries[0]);
    assert.equal(created[0].data.data.discordUrl, null);
    const path = `/admin/divination/api/cases/${id}`;
    const draft = { hexagram: '風火家人', changedHexagram: '風山漸', changingLines: '二爻動', explanation: '先整理目前的條件，逐步確認下一個方向。', advice: '可以先探索，再決定轉換的時機。' };
    let saved = await call(`${path}/draft`, 'PUT', { revision: (await f.repo.find(id)).revision, draft }, admin); assert.equal(saved.status, 200);
    assert.equal((await call(`${path}/draft`, 'PUT', { revision: 0, draft }, admin)).status, 409);
    const hiddenDraft = (await call(`/api/divination/cases/${id}`, 'GET', undefined, alice)).data.data;
    assert.equal(hiddenDraft.draft, undefined); assert.equal(hiddenDraft.result, null); assert.equal(hiddenDraft.deliveries, undefined);
    let sent = await call(`${path}/publish`, 'POST', { revision: saved.data.data.revision }, admin);
    assert.equal(sent.status, 200); assert.equal(sent.data.data.deliveries.find(e => e.id === 'result').status, 'sent');
    assert.equal(deliveries.length, 2); assert.equal(deliveries[1].channelId, 'dm-alice');
    assert.equal(deliveries[1].payload.allowedMentions.parse.length, 0);
    await call(`${path}/publish`, 'POST', { revision: 0 }, admin); assert.equal(deliveries.length, 2);
    assert.equal((await call(`/api/divination/public/${id}`)).status, 404);
    const msg = { text: '如果先從兼職開始呢？', requestKey: 'followup_request_0001' };
    assert.equal((await call(`/api/divination/cases/${id}/messages`, 'POST', msg, bob)).status, 404);
    assert.equal((await call(`/api/divination/cases/${id}/messages`, 'POST', msg, alice)).status, 200);
    assert.equal((await call(`/api/divination/cases/${id}/messages`, 'POST', msg, alice)).data.data.messages.length, 1);
    const reply = { text: '可以，先觀察自己的時間與負擔。', requestKey: 'admin_reply_request_01' };
    await call(`${path}/messages`, 'POST', reply, admin); await call(`${path}/messages`, 'POST', reply, admin);
    assert.equal(deliveries.length, 3); assert.equal(deliveries[2].channelId, 'dm-alice');
    const publicBody = { ...body, visibility: 'public', requestKey: 'public_request_00001' };
    assert.equal((await call('/api/divination/cases', 'POST', publicBody, alice)).status, 400);
    const pub = (await call('/api/divination/cases', 'POST', { ...publicBody, publicConsent: true }, bob)).data.data;
    assert.equal((await call(`/api/divination/public/${pub.id}`)).status, 404);
    assertAnonymousNotice(deliveries[3]);
    assert.equal(deliveries.length, 4);
    const pp = `/admin/divination/api/cases/${pub.id}`;
    const pd = (await call(`${pp}/draft`, 'PUT', { revision: pub.revision, draft }, admin)).data.data;
    const ps = await call(`${pp}/publish`, 'POST', { revision: pd.revision }, admin);
    assert.equal(ps.data.data.deliveries.find(e => e.id === 'result').status, 'sent'); assert.equal(deliveries[4].channelId, CHANNEL_ID);
    assert.ok(ps.data.data.deliveries.find(e => e.id === 'result').threadId);
    const publicResult = (await call(`/api/divination/public/${pub.id}`)).data.data;
    assert.equal(publicResult.result.hexagram, draft.hexagram); assert.equal(publicResult.ownerId, undefined);
    assert.equal(publicResult.draft, undefined); assert.equal(publicResult.deliveries, undefined);
    await call(`${pp}/messages`, 'POST', { ...reply, requestKey: 'public_reply_request01' }, admin);
    assert.equal(deliveries[5].channelId, ps.data.data.deliveries.find(e => e.id === 'result').threadId);
    f.failNext(Object.assign(new Error('DM blocked'), { code: 50007 }));
    const blocked = await call(`${path}/messages`, 'POST', { ...reply, requestKey: 'blocked_reply_request1' }, admin);
    assert.equal(blocked.data.data.deliveries.at(-1).status, 'failed');
    const retried = await call(`${path}/delivery`, 'POST', { eventId: 'blocked_reply_request1', action: 'retry' }, admin);
    assert.equal(retried.data.data.deliveries.at(-1).status, 'sent');
    f.failNext(new Error('socket timeout'));
    const uncertain = await call(`${path}/messages`, 'POST', { ...reply, requestKey: 'uncertain_reply_req01' }, admin);
    assert.equal(uncertain.data.data.deliveries.at(-1).status, 'uncertain'); const before = deliveries.length;
    await call(`${path}/delivery`, 'POST', { eventId: 'uncertain_reply_req01', action: 'retry' }, admin); assert.equal(deliveries.length, before);
    assert.equal((await call(`${path}/delivery`, 'POST', { eventId: 'uncertain_reply_req01', action: 'reconcile' }, admin)).status, 409);
    const e = uncertain.data.data.deliveries.at(-1);
    deliveries.push({ id: 'recovered', channelId: 'dm-alice', author: { id: 'bot' }, url: 'https://discord.com/channels/qa/dm-alice/recovered', embeds: [{ footer: { text: `問卦 ${id} / ${e.id}` } }] });
    const recovered = await call(`${path}/delivery`, 'POST', { eventId: e.id, action: 'reconcile' }, admin);
    assert.equal(recovered.data.data.deliveries.at(-1).status, 'sent');
    const current = (await call(path, 'GET', undefined, admin)).data.data;
    const closed = await call(`${path}/close`, 'POST', { revision: current.revision, closed: true }, admin);
    assert.equal(closed.data.data.status, 'closed');
    assert.equal((await call(`/api/divination/cases/${id}/messages`, 'POST', { ...msg, requestKey: 'closed_message_req01' }, alice)).status, 409);
    const thirdOwner = await login('third-owner');
    f.failNext(Object.assign(new Error('send forbidden'), { code: 50013 }));
    const third = await call('/api/divination/cases', 'POST', body, thirdOwner);
    assert.equal(third.status, 200);
    const noticePath = `/admin/divination/api/cases/${third.data.data.id}/delivery`;
    assert.equal((await f.repo.find(third.data.data.id)).deliveries[0].status, 'failed');
    const beforeRetry = deliveries.length;
    await Promise.all([1, 2].map(() => call(noticePath, 'POST', { eventId: 'question', action: 'retry' }, admin)));
    assert.equal(deliveries.length, beforeRetry + 1);
    assertAnonymousNotice(deliveries.at(-1));
    await f.repo.deliveryState(third.data.data.id, 'question', ['sent'], { status: 'uncertain' });
    const recoveredNotice = await call(noticePath, 'POST', { eventId: 'question', action: 'reconcile' }, admin);
    assert.equal(recoveredNotice.data.data.deliveries[0].messageId, deliveries.at(-1).id);
    assert.equal(recoveredNotice.data.data.discordUrl, null);
    const response = await fetch(f.base + '/divination'); assert.equal(response.status, 200);
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.match(await response.text(), /會員問卦區/);
    const refused = [];
    await handleDivinationCommand({ channelId: 'wrong', guildId: 'guild', reply: async (p) => refused.push(p) }, f.service);
    assert.equal(refused.length, 1); assert.match(refused[0].content, /1314063039523328081/);
    console.log('PASS: single-use entry, expired entry, owner isolation, admin auth, CSRF, concurrent submit, draft privacy, CAS, private DM, public result/thread, no pings, duplicate delivery, follow-ups, failed retry, uncertain recovery, closed case, page CSP, channel restriction.');
  } finally { await f.close(); }
}
if (require.main === module) run().catch((error) => { console.error(error); process.exitCode = 1; });
module.exports = { fixture };
