const { randomBytes, createHash } = require('crypto');
const { AppError } = require('../../shared/errors');
const { CATEGORIES, taiwanMonth, text, key, resultInput, view } = require('../../shared/divination');
const hash = (value) => createHash('sha256').update(value).digest('hex');
class DivinationService {
  constructor(repository, { now = () => new Date() } = {}) { this.repo = repository; this.now = now; }
  async issueEntry(user) {
    const token = randomBytes(32).toString('base64url');
    await this.repo.issueEntry({ _id: hash(token), ownerId: user.id,
      ownerName: String(user.displayName || user.globalName || user.username || '提問者').slice(0, 80),
      expiresAt: new Date(Date.now() + 30 * 60_000), usedAt: null });
    return token;
  }
  async consumeEntry(token) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new AppError('ENTRY_INVALID', '入口連結無效。', 401);
    const entry = await this.repo.consumeEntry(hash(token), new Date());
    if (!entry) throw new AppError('ENTRY_EXPIRED', '入口連結已使用或逾時，請回 Discord 再次使用 /問卦。', 401);
    return { id: entry.ownerId, name: entry.ownerName };
  }
  async monthlyAvailability(owner) {
    const now = this.now(), period = taiwanMonth(now);
    const [year, month] = period.split('-').map(Number);
    const nextMonth = Date.UTC(year, month, 1) - 8 * 60 * 60 * 1000;
    const existing = await this.repo.findMonthly(owner.id, period);
    return { period, available: !existing, caseId: existing?._id || null, refreshAfterMs: Math.max(1, nextMonth - now.getTime()) };
  }
  async create(owner, input, sendNotice) {
    const requestKey = key(input.requestKey);
    if (!CATEGORIES.some((c) => c.id === input.category)) throw new AppError('DIVINATION_INVALID', '請選擇問題類別。');
    if (!['private', 'public'].includes(input.visibility)) throw new AppError('DIVINATION_INVALID', '請選擇公開或私人。');
    if (input.visibility === 'public' && input.publicConsent !== true) throw new AppError('PUBLIC_CONSENT', '請確認同意公開問題、卦象與討論。');
    const question = text(input.question, 1000, '問題');
    const id = hash(`${owner.id}:${requestKey}`).slice(0, 24);
    const createdAt = this.now();
    const now = createdAt.toISOString(), monthlyPeriod = taiwanMonth(createdAt);
    let doc = await this.repo.find(id);
    if (!doc) {
      const existing = await this.repo.findMonthly(owner.id, monthlyPeriod);
      if (existing && existing._id !== id) throw new AppError('MONTHLY_ALREADY_ASKED', '本月已經問過，下個月才能再提問。', 409);
      try { doc = existing || await this.repo.insert({ _id: id, ownerId: owner.id, ownerName: owner.name,
        category: input.category, question, visibility: input.visibility, status: 'pending',
        createdAt: now, updatedAt: now, revision: 0, draft: null, result: null,
        messages: [], deliveries: [{ id: 'question', kind: 'question', status: 'pending', createdAt: now }],
        needsReply: true, monthlyPeriod, monthlyQuota: true });
      } catch (error) {
        if (error.code === 11000 && await this.repo.findMonthly(owner.id, monthlyPeriod)) {
          throw new AppError('MONTHLY_ALREADY_ASKED', '本月已經問過，下個月才能再提問。', 409);
        }
        throw error;
      }
    }
    if (doc.question !== question || doc.category !== input.category || doc.visibility !== input.visibility) {
      throw new AppError('REQUEST_CONFLICT', '這次送出編號已用於其他內容，請重新整理。', 409);
    }
    if (sendNotice && doc.deliveries?.some((event) => event.kind === 'question' && event.status === 'pending')) {
      try { doc = await sendNotice(doc); }
      catch (error) { console.error('[Divination] 提問已儲存，提醒送達狀態待核對', error.code || error.name); }
    }
    return view(doc);
  }
  async get(id, owner, admin = false) {
    const doc = await this.requireCase(id);
    if (!admin && doc.ownerId !== owner?.id) throw new AppError('NOT_FOUND', '找不到這個案件。', 404);
    return view(doc, admin);
  }
  async requireCase(id) {
    if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) throw new AppError('NOT_FOUND', '找不到這個案件。', 404);
    const doc = await this.repo.find(id);
    if (!doc) throw new AppError('NOT_FOUND', '找不到這個案件。', 404);
    return doc;
  }
  async publicCase(id) {
    const doc = await this.requireCase(id);
    if (doc.visibility !== 'public' || !doc.result) throw new AppError('NOT_FOUND', '結果尚未公開或案件為私人。', 404);
    return view(doc);
  }
  async list(owner, admin = false, filter = {}) {
    const query = admin ? {} : { ownerId: owner.id };
    if (admin && ['pending', 'draft', 'answered', 'closed'].includes(filter.status)) query.status = filter.status;
    if (admin && ['private', 'public'].includes(filter.visibility)) query.visibility = filter.visibility;
    return (await this.repo.list(query)).map((d) => {
      const item = view(d, admin); delete item.messages; delete item.result;
      if (admin) { delete item.draft; delete item.deliveries; }
      return item;
    });
  }
  async commit(doc, set) {
    const next = await this.repo.change(doc._id, doc.revision, set);
    if (!next) throw new AppError('CASE_CHANGED', '案件已有更新，請重新載入後再操作。', 409);
    return next;
  }
  async saveDraft(id, revision, input) {
    const doc = await this.requireCase(id);
    if (doc.revision !== revision) throw new AppError('CASE_CHANGED', '案件已有更新，請重新載入後再儲存。', 409);
    if (doc.result || doc.status === 'closed') throw new AppError('CASE_READ_ONLY', '已發表或已結案，請使用討論補充。', 409);
    return view(await this.commit(doc, { draft: resultInput(input), status: 'draft' }), true);
  }
  async publish(id, revision) {
    const doc = await this.requireCase(id);
    if (doc.result) return doc; // 重送同一發表請求不建立第二份結果。
    if (doc.revision !== revision) throw new AppError('CASE_CHANGED', '案件已有更新，請先重新載入預覽。', 409);
    if (doc.status === 'closed') throw new AppError('CASE_CLOSED', '此案件已結案。', 409);
    const result = resultInput(doc.draft || {}, true);
    const now = new Date().toISOString();
    const event = { id: 'result', kind: 'result', status: 'pending', createdAt: now };
    return this.commit(doc, { result: { ...result, publishedAt: now }, status: 'answered', needsReply: false,
      deliveries: [...doc.deliveries, event] });
  }
  async addMessage(id, owner, input, admin = false) {
    const messageId = key(input.requestKey);
    const body = text(input.text, 1500, '討論內容');
    const doc = await this.requireCase(id);
    if (!admin && doc.ownerId !== owner.id) throw new AppError('NOT_FOUND', '找不到這個案件。', 404);
    const existing = doc.messages.find((m) => m.id === messageId);
    if (existing) {
      if (existing.role !== (admin ? 'admin' : 'user') || existing.text !== body) throw new AppError('REQUEST_CONFLICT', '送出編號已使用。', 409);
      return doc;
    }
    if (doc.status === 'closed') throw new AppError('CASE_CLOSED', '案件已結案，無法再討論。', 409);
    if (doc.messages.length >= 100) throw new AppError('DISCUSSION_LIMIT', '此案件的討論已達上限。', 409);
    const message = { id: messageId, role: admin ? 'admin' : 'user', text: body, createdAt: new Date().toISOString() };
    const deliveries = admin ? [...doc.deliveries, { ...message, kind: 'reply', status: 'pending' }] : doc.deliveries;
    return this.commit(doc, { messages: [...doc.messages, message], deliveries, needsReply: !admin });
  }
  async setClosed(id, revision, closed) {
    const doc = await this.requireCase(id);
    if (doc.revision !== revision) throw new AppError('CASE_CHANGED', '案件已有更新，請重新載入。', 409);
    return view(await this.commit(doc, { status: closed ? 'closed' : doc.result ? 'answered' : doc.draft ? 'draft' : 'pending' }), true);
  }
}
module.exports = { DivinationService };
