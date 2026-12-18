const assert = require('node:assert/strict');
const { fixture } = require('./test-divination');
const { taiwanMonth, CATEGORIES } = require('../src/shared/divination');
const { DivinationService } = require('../src/services/divination/divinationService');
async function run() {
  assert.equal(taiwanMonth(new Date('2026-10-31T15:59:59.999Z')), '2026-10');
  assert.equal(taiwanMonth(new Date('2026-10-31T16:00:00.000Z')), '2026-11');
  assert.equal(taiwanMonth(new Date('2026-12-31T16:00:00.000Z')), '2027-01');
  assert.equal(CATEGORIES.length, 6); assert.equal(CATEGORIES.some(c => c.id === 'monthly'), false);
  const f = await fixture();
  let now = new Date('2026-10-31T15:59:59.999Z'); f.service.now = () => now;
  const call = f.call, owner = { id: 'alice', name: '測試提問者' };
  try {
    const alice = await f.login(), bob = await f.login('bob');
    assert.equal((await call('/api/divination/monthly')).status, 401);
    let state = (await call('/api/divination/monthly', 'GET', undefined, alice)).data.data;
    assert.equal(state.period, '2026-10'); assert.equal(state.available, true); assert.equal(state.refreshAfterMs, 1);
    const inputs = Array.from({ length: 12 }, (_, i) => ({ category: CATEGORIES[i % CATEGORIES.length].id,
      visibility: i % 2 ? 'public' : 'private', publicConsent: true, question: '這個月想問的方向。',
      requestKey: `monthly_concurrent_${String(i).padStart(3, '0')}`, monthlyPeriod: '2099-01', monthlyQuota: false }));
    const races = await Promise.all(inputs.map((body) => call('/api/divination/cases', 'POST', body, alice)));
    assert.equal(races.filter((r) => r.status === 200).length, 1);
    assert.equal(races.filter((r) => r.status === 409 && r.data.code === 'MONTHLY_ALREADY_ASKED').length, 11);
    const winner = races.findIndex((r) => r.status === 200), first = races[winner].data.data;
    assert.equal(first.monthlyPeriod, '2026-10');
    assert.equal(await f.db.collection('divinationCases').countDocuments({ ownerId: 'alice' }), 1);
    const replay = await call('/api/divination/cases', 'POST', inputs[winner], alice);
    assert.equal(replay.status, 200); assert.equal(replay.data.data.id, first.id);
    state = (await call('/api/divination/monthly', 'GET', undefined, alice)).data.data;
    assert.equal(state.available, false); assert.equal(state.caseId, first.id);
    const doc = await f.service.requireCase(first.id); await f.service.setClosed(first.id, doc.revision, true);
    assert.equal((await call('/api/divination/monthly', 'GET', undefined, alice)).data.data.available, false);
    for (const category of CATEGORIES) assert.equal((await call('/api/divination/cases', 'POST', { ...inputs[0], category: category.id, requestKey: `blocked_category_${category.id}` }, alice)).status, 409);
    assert.equal((await call('/api/divination/cases', 'POST', { ...inputs[0], requestKey: 'different_owner_october' }, bob)).status, 200);
    const legacyOwner = { id: 'legacy', name: '舊紀錄' };
    for (const [i, category] of ['love', 'career'].entries()) await f.db.collection('divinationCases').insertOne({
      _id: String(i + 1).repeat(24), ownerId: legacyOwner.id, ownerName: legacyOwner.name, category,
      createdAt: '2026-10-02T00:00:00.000Z', question: '舊版已成立的提問', visibility: 'private', messages: [], status: 'pending', revision: 0
    });
    assert.equal((await f.service.monthlyAvailability(legacyOwner)).available, false);
    await assert.rejects(() => f.service.create(legacyOwner, { ...inputs[0], requestKey: 'legacy_record_blocked' }), error => error.code === 'MONTHLY_ALREADY_ASKED');
    assert.equal((await f.service.get('1'.repeat(24), legacyOwner)).monthlyPeriod, '2026-10');
    assert.equal(await f.db.collection('divinationCases').countDocuments({ ownerId: 'legacy' }), 2);
    now = new Date('2026-10-31T16:00:00.000Z');
    assert.equal((await call('/api/divination/monthly', 'GET', undefined, alice)).data.data.available, true);
    assert.equal((await call('/api/divination/monthly', 'GET', undefined, alice)).data.data.period, '2026-11');
    const oldRetry = await call('/api/divination/cases', 'POST', inputs[winner], alice);
    assert.equal(oldRetry.data.data.id, first.id); assert.equal(oldRetry.data.data.monthlyPeriod, '2026-10');
    assert.equal((await f.service.monthlyAvailability(owner)).available, true);
    const novemberInput = { ...inputs[0], requestKey: 'november_question_001' };
    const november = await Promise.all([call('/api/divination/cases', 'POST', novemberInput, alice), call('/api/divination/cases', 'POST', novemberInput, alice)]);
    assert.equal(november[0].status, 200); assert.equal(november[1].status, 200);
    assert.equal(november[0].data.data.id, november[1].data.data.id); assert.equal(november[0].data.data.monthlyPeriod, '2026-11');
    const restarted = new DivinationService(f.repo, { now: () => now });
    assert.equal((await restarted.monthlyAvailability(owner)).available, false);
    await assert.rejects(() => restarted.create(owner, { ...novemberInput, requestKey: 'new_process_request01' }), error => error.code === 'MONTHLY_ALREADY_ASKED');
    assert.equal(await f.db.collection('divinationCases').countDocuments({ ownerId: 'alice' }), 2);
    console.log('PASS: six categories, month stored independently, one question across ALL categories and privacy modes, 12-way race, Taiwan month/year rollover, retries, closure, legacy records counted without deletion, different owners, client month ignored, next month allowed, restart persistence.');
  } finally { await f.close(); }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
