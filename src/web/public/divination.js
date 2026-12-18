(() => {
  const D = window.Divination, { $, api, notice, busy } = D;
  let monthTimer, monthStatus;
  let active, owner, publicView = false, questionKey = crypto.randomUUID(), replyKey = crypto.randomUUID();
  const params = new URLSearchParams(location.search);
  function privacy() {
    const isPublic = new FormData($('question-form')).get('visibility') === 'public';
    $('public-consent-wrap').hidden = !isPublic; $('public-consent').required = isPublic;
    $('submit-question').textContent = `送出${isPublic ? '公開' : '私人'}問卦`;
  }
  async function list() { D.caseList($('case-list'), await api('/api/divination/cases'), openCase); }
  function showMonth(period) {
    if (!period || !$('asking-month')) return;
    $('asking-month').textContent = `提問月份：${period.slice(0, 4)} 年 ${Number(period.slice(5))} 月`;
    $('asking-month').hidden = false;
  }
  function applyQuota() {
    const used = owner && monthStatus && !monthStatus.available;
    if ($('quota-info')) $('quota-info').hidden = !!active || !used;
    $('back-new').hidden = !owner || !!used;
    if (!active) $('question-form').hidden = !!used;
    showMonth(active?.monthlyPeriod || monthStatus?.period);
  }
  async function refreshMonthly() {
    if (!owner) return;
    monthStatus = await api('/api/divination/monthly');
    clearTimeout(monthTimer);
    monthTimer = setTimeout(() => refreshMonthly().catch(() => {}), Math.min(monthStatus.refreshAfterMs + 200, 86400000));
    applyQuota();
  }
  function render(doc) {
    active = doc; $('workspace').hidden = false; $('question-form').hidden = true; $('case-detail').hidden = false;
    $('case-meta').textContent = `${D.labels[doc.visibility]} · ${D.categories[doc.category]}${doc.monthlyPeriod ? ' ' + doc.monthlyPeriod : ''} · ${D.labels[doc.status]} · ${D.date(doc.createdAt)}`;
    $('case-question').textContent = doc.question; D.result($('case-result'), doc.result); D.messages($('messages'), doc.messages);
    applyQuota(); $('message-form').hidden = !owner || publicView || doc.status === 'closed';
    $('closed-note').hidden = doc.status !== 'closed';
    $('discord-link').hidden = !doc.discordUrl;
    if (doc.discordUrl && /^https:\/\/discord\.com\/channels\//.test(doc.discordUrl)) $('discord-link').href = doc.discordUrl;
    else $('discord-link').hidden = true;
  }
  async function openCase(id, asPublic = false) {
    publicView = asPublic;
    try {
      const doc = await api(`/api/divination/${owner && !publicView ? 'cases' : 'public'}/${encodeURIComponent(id)}`);
      history.replaceState(null, '', `/divination?case=${encodeURIComponent(id)}${owner && !publicView ? '' : '&public=1'}`); render(doc);
    } catch (error) { notice(error.message, true); }
  }
  if ($('view-month-case')) $('view-month-case').onclick = () => { if (monthStatus?.caseId) openCase(monthStatus.caseId); };
  $('question-form').addEventListener('change', privacy);
  $('question-form').onsubmit = (event) => {
    event.preventDefault(); busy($('submit-question'), async () => {
      const values = Object.fromEntries(new FormData(event.target));
      let doc;
      try { doc = await api('/api/divination/cases', 'POST', { ...values, requestKey: questionKey, publicConsent: $('public-consent').checked }); }
      catch (error) { await refreshMonthly().catch(() => {}); throw error; }
      questionKey = crypto.randomUUID(); publicView = false; event.target.reset(); privacy();
      history.replaceState(null, '', `/divination?case=${doc.id}`); render(doc);
      list().catch(() => {}); refreshMonthly().catch(() => {});
      notice('已送出');
    });
  };
  $('back-new').onclick = () => {
    active = null; publicView = false; $('case-detail').hidden = true; applyQuota();
    history.replaceState(null, '', '/divination'); notice(''); refreshMonthly().catch(() => {});
  };
  $('refresh-case').onclick = () => busy($('refresh-case'), () => openCase(active.id, publicView));
  $('message-form').onsubmit = (event) => {
    event.preventDefault(); busy($('send-reply'), async () => {
      const doc = await api(`/api/divination/cases/${active.id}/messages`, 'POST', { text: $('reply').value, requestKey: replyKey });
      replyKey = crypto.randomUUID(); $('reply').value = ''; render(doc); notice('已送出');
    });
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshMonthly().catch(() => {}); });
  addEventListener('focus', () => refreshMonthly().catch(() => {}));
  async function init() {
    const entry = new URLSearchParams(location.hash.slice(1)).get('entry');
    if (entry) {
      history.replaceState(null, '', location.pathname + location.search);
      try { owner = await api('/api/divination/entry', 'POST', { token: entry }); }
      catch (error) { notice(error.message, true); }
    }
    if (!owner) {
      try { owner = await api('/api/divination/session'); } catch (_) { /* 公開結果可不登入閱讀。 */ }
    }
    if (owner) { $('workspace').hidden = false; await Promise.all([list(), refreshMonthly()]); }
    else { $('owner-aside').hidden = true; $('login-help').hidden = params.get('public') === '1'; }
    if (params.get('case')) {
      // 登入者也可以閱讀其他人的公開案件；追問仍只接受案件本人。
      if (params.get('public') === '1') {
        await openCase(params.get('case'), true);
      } else await openCase(params.get('case'));
    }
    privacy();
  }
  init().catch((error) => notice(error.message, true));
})();
