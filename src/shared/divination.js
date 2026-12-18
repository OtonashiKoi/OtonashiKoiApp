const { AppError } = require('./errors');
const CHANNEL_ID = '1314063039523328081';
const CATEGORIES = [
  { id: 'love', label: '感情' }, { id: 'career', label: '工作／學業' },
  { id: 'finance', label: '財務' }, { id: 'relations', label: '人際' },
  { id: 'choice', label: '生活抉擇' }, { id: 'other', label: '其他' }
];
function taiwanMonth(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit' }).formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}`;
}
function text(value, max, label, required = true) {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) {
    throw new AppError('DIVINATION_INVALID', `${label}${required ? '必填，' : ''}最多 ${max} 字。`);
  }
  return value.trim();
}
function key(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(value)) {
    throw new AppError('DIVINATION_INVALID', '請重新整理後再送出。');
  }
  return value;
}
function resultInput(input = {}, complete = false) {
  return {
    hexagram: text(input.hexagram ?? '', 100, '卦象', complete),
    changedHexagram: text(input.changedHexagram ?? '', 100, '變卦', false),
    changingLines: text(input.changingLines ?? '', 150, '動爻', false),
    explanation: text(input.explanation ?? '', 2500, '解釋', complete),
    advice: text(input.advice ?? '', 800, '建議', false)
  };
}
function view(doc, admin = false) {
  if (!doc) return null;
  const out = {
    id: doc._id, ownerName: doc.ownerName, visibility: doc.visibility,
    category: doc.category === 'monthly' ? 'other' : doc.category, question: doc.question, status: doc.status,
    createdAt: doc.createdAt, updatedAt: doc.updatedAt, result: doc.result,
    messages: doc.messages, needsReply: doc.needsReply, discordUrl: doc.discordUrl || null,
    revision: doc.revision, monthlyPeriod: doc.monthlyPeriod || (doc.createdAt ? taiwanMonth(new Date(doc.createdAt)) : null)
  };
  if (admin) Object.assign(out, { ownerId: doc.ownerId, draft: doc.draft, deliveries: doc.deliveries });
  return out;
}
module.exports = { CHANNEL_ID, CATEGORIES, taiwanMonth, text, key, resultInput, view };
