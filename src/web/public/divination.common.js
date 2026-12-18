window.Divination = (() => {
  const labels = { pending: '等待解卦', draft: '解卦中', answered: '已回覆', closed: '已結案',
    private: '私人', public: '公開', sending: '發送中／待確認', pendingDelivery: '等待發送',
    sent: '已送達', failed: '發送失敗', uncertain: '送達狀態待核對' };
  const categories = { love: '感情', career: '工作／學業', finance: '財務', relations: '人際', choice: '生活抉擇', other: '其他' };
  const $ = (id) => document.getElementById(id);
  function node(tag, text, className) {
    const el = document.createElement(tag); if (text != null) el.textContent = text;
    if (className) el.className = className; return el;
  }
  async function api(url, method = 'GET', body) {
    const response = await fetch(url, { method, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Divination-Request': '1' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const result = await response.json();
    if (!response.ok || result.status !== 'ok') {
      const error = new Error(result.message || '操作失敗，請稍後再試。'); error.status = response.status; throw error;
    }
    return result.data;
  }
  function notice(message, error = false) {
    const el = $('notice'); el.textContent = message; el.classList.toggle('error', error);
  }
  async function busy(button, fn) {
    button.disabled = true;
    try { return await fn(); } catch (error) { notice(error.message, true); }
    finally { button.disabled = false; }
  }
  function date(value) { return new Date(value).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }); }
  function result(el, data) {
    el.replaceChildren();
    if (!data) { el.append(node('p', '解卦結果尚未發表。', 'muted')); return; }
    el.append(node('h3', data.hexagram || '尚未填寫卦象'));
    const dl = node('dl');
    for (const [field, label] of [['changedHexagram', '變卦'], ['changingLines', '動爻'], ['explanation', '解釋'], ['advice', '建議']]) {
      if (data[field]) dl.append(node('dt', label), node('dd', data[field]));
    }
    el.append(dl);
  }
  function messages(el, items) {
    el.replaceChildren();
    if (!items?.length) { el.append(node('p', '有需要補充的背景或追問，可以寫在這裡。', 'muted')); return; }
    for (const message of items) {
      const box = node('article', null, `message ${message.role}`);
      box.append(node('small', `${message.role === 'admin' ? '解卦者' : '提問者'} · ${date(message.createdAt)}`), node('p', message.text, 'pre'));
      el.append(box);
    }
  }
  function caseList(el, items, onSelect) {
    el.replaceChildren();
    if (!items.length) { el.append(node('p', '目前沒有案件。', 'muted')); return; }
    for (const item of items) {
      const button = node('button', null, 'case-button'); button.type = 'button'; button.dataset.caseId = item.id;
      button.append(node('span', item.ownerName, 'case-owner'));
      button.append(node('strong', item.question), node('small', `${labels[item.visibility]} · ${categories[item.category] || '其他'}${item.monthlyPeriod ? ' · ' + item.monthlyPeriod : ''} · ${labels[item.status]}${item.needsReply ? ' · 待回覆' : ''}`));
      button.onclick = () => onSelect(item.id); el.append(button);
    }
  }
  return { $, node, api, notice, busy, labels, categories, date, result, messages, caseList };
})();
