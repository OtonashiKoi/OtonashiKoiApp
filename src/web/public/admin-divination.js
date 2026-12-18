(() => {
  const D = window.Divination, { $, api, notice, busy } = D;
  let active, dirty = false, replyKey = crypto.randomUUID();
  const fields = ['hexagram', 'changedHexagram', 'changingLines', 'explanation', 'advice'];
  const base = '/admin/divination/api/cases';
  function endpoint(suffix) { return `${base}/${active.id}/${suffix}`; }
  async function list() {
    const query = new URLSearchParams({ status: $('status-filter').value, visibility: $('visibility-filter').value });
    D.caseList($('case-list'), await api(`${base}?${query}`), selectCase);
    markSelected();
  }
  function markSelected() {
    for (const button of $('case-list').querySelectorAll('[data-case-id]')) button.setAttribute('aria-current', String(button.dataset.caseId === active?.id));
  }
  function render(doc) {
    active = doc; dirty = false; $('case-detail').hidden = false; $('empty-state').hidden = true;
    $('owner-name').textContent = doc.ownerName;
    $('case-badges').replaceChildren(D.node('span', D.labels[doc.visibility], 'badge'), D.node('span', D.labels[doc.status], 'badge'), D.node('span', D.categories[doc.category], 'badge'), D.node('span', '提問月份 ' + doc.monthlyPeriod, 'badge'));
    $('case-question').textContent = doc.question;
    $('case-meta').textContent = `案件 ${doc.id} · 提問於 ${D.date(doc.createdAt)}`;
    $('close-case').textContent = doc.status === 'closed' ? '重新開啟案件' : '結案';
    $('draft-form').hidden = !!doc.result || doc.status === 'closed'; $('published-panel').hidden = !doc.result;
    for (const field of fields) $(field).value = doc.draft?.[field] || '';
    D.result($('published-result'), doc.result); D.messages($('messages'), doc.messages);
    $('message-form').hidden = doc.status === 'closed'; $('closed-note').hidden = doc.status !== 'closed';
    $('discussion-visibility').textContent = doc.visibility === 'private'
      ? '此處討論僅本人與後台可見；你的回覆會由機器人私訊給對方。'
      : '此處討論會隨公開結果一起展示；你的回覆也會發送至 Discord 問卦頻道或討論串。';
    $('discord-link').hidden = !doc.discordUrl;
    if (doc.discordUrl && /^https:\/\/discord\.com\/channels\//.test(doc.discordUrl)) $('discord-link').href = doc.discordUrl;
    else $('discord-link').hidden = true;
    renderDeliveries(doc.deliveries); markSelected();
    $('draft-note').textContent = doc.draft ? '草稿已儲存，尚未發表。' : '尚未儲存的變更會在離開頁面時提醒。';
  }
  function renderDeliveries(items) {
    $('deliveries').replaceChildren();
    if (!items.length) $('deliveries').append(D.node('p', '尚未發送任何回覆。', 'muted'));
    for (const event of items) {
      const row = D.node('div', null, 'delivery');
      const label = { question: '匿名提問提醒', result: '完整結果', reply: '討論回覆' }[event.kind];
      row.append(D.node('span', `${label} · ${D.labels[event.status] || '等待發送'}`));
      if (event.error || event.warning) row.append(D.node('p', event.error || event.warning, 'hint'));
      if (['pending', 'failed', 'sending', 'uncertain'].includes(event.status)) {
        const action = ['sending', 'uncertain'].includes(event.status) ? 'reconcile' : 'retry';
        const button = D.node('button', action === 'reconcile' ? '核對送達' : '重新發送'); button.type = 'button';
        button.onclick = () => busy(button, async () => {
          if (dirty && !confirm('這會重新載入案件，尚未儲存的編輯會遺失。要繼續嗎？')) return;
          const doc = await api(endpoint('delivery'), 'POST', { action, eventId: event.id });
          render(doc); notice('發送狀態已更新。');
        }); row.append(button);
      }
      $('deliveries').append(row);
    }
  }
  async function selectCase(id) {
    if (dirty && !confirm('尚有未儲存的草稿，要離開並放棄這次編輯嗎？')) return;
    try { render(await api(`${base}/${id}`)); history.replaceState(null, '', `/admin/divination?case=${id}`); }
    catch (error) { notice(error.message, true); }
  }
  async function save() {
    const draft = Object.fromEntries(fields.map((field) => [field, $(field).value]));
    render(await api(endpoint('draft'), 'PUT', { revision: active.revision, draft }));
  }
  $('login-form').onsubmit = (event) => {
    event.preventDefault(); busy($('login-button'), async () => {
      await api('/api/admin/session/login', 'POST', { password: $('password').value });
      $('password').value = ''; await start(); notice('已登入解卦工作台。');
    });
  };
  $('draft-form').oninput = () => { dirty = true; $('draft-note').textContent = '有尚未儲存的修改。'; };
  $('draft-form').onsubmit = (event) => { event.preventDefault(); busy($('save-draft'), async () => { await save(); notice('草稿已儲存。'); await list(); }); };
  $('preview-result').onclick = () => busy($('preview-result'), async () => {
    if (!$('hexagram').value.trim() || !$('explanation').value.trim()) throw new Error('請先填寫卦象與解釋。');
    await save(); $('preview-question').textContent = active.question; D.result($('preview-body'), active.draft);
    $('preview-target').textContent = active.visibility === 'private'
      ? `私人結果：將由機器人私訊給 ${active.ownerName}。`
      : `公開結果：將展示問題與全部結果，並發送到指定 Discord 頻道。`;
    $('preview-dialog').showModal();
  });
  $('cancel-preview').onclick = () => $('preview-dialog').close();
  $('publish-result').onclick = () => busy($('publish-result'), async () => {
    const doc = await api(endpoint('publish'), 'POST', { revision: active.revision });
    $('preview-dialog').close(); render(doc); await list();
    notice(doc.deliveries.find((e) => e.id === 'result')?.status === 'sent'
      ? '完整結果已發表，Discord 已送達。' : '結果已保留，請查看發送紀錄確認 Discord 狀態。');
  });
  $('message-form').onsubmit = (event) => {
    event.preventDefault(); busy($('send-reply'), async () => {
      if (dirty) throw new Error('請先儲存上方草稿，再送出討論回覆。');
      const doc = await api(endpoint('messages'), 'POST', { text: $('reply').value, requestKey: replyKey });
      $('reply').value = ''; replyKey = crypto.randomUUID(); render(doc); await list(); notice('回覆已儲存，請查看下方發送狀態。');
    });
  };
  $('close-case').onclick = () => busy($('close-case'), async () => {
    if (dirty) throw new Error('請先儲存草稿。');
    render(await api(endpoint('close'), 'POST', { revision: active.revision, closed: active.status !== 'closed' })); await list();
  });
  $('refresh-case').onclick = () => busy($('refresh-case'), () => selectCase(active.id));
  $('refresh-list').onclick = () => busy($('refresh-list'), list);
  for (const id of ['status-filter', 'visibility-filter']) $(id).onchange = () => list().catch((error) => notice(error.message, true));
  addEventListener('beforeunload', (event) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
  async function start() {
    await api('/api/admin/session'); $('login-form').hidden = true; $('desk').hidden = false; await list();
    const id = new URLSearchParams(location.search).get('case'); if (id) await selectCase(id);
  }
  start().catch((error) => { if (error.status !== 401) notice(error.message, true); });
})();
