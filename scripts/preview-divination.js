// 本機審閱工具：只使用獨立 MongoDB 與模擬 Discord，不讀 .env。
const { fixture } = require('./test-divination');
const { DiscordDivinationDelivery } = require('../src/services/divination/discordDelivery');
async function main() {
  const f = await fixture(); require('../src/config').api.publicBaseUrl = f.base;
  const owner = { id: 'preview-user', name: '預覽用提問者' };
  const item = await f.service.create(owner, { category: 'career', visibility: 'private',
    question: '近期正在考慮轉換工作，想知道接下來三個月適合如何準備？', requestKey: 'preview_private_case01' });
  await f.service.addMessage(item.id, owner, { text: '目前已有新的邀約，但還沒有答覆。', requestKey: 'preview_followup_0001' });
  let doc = await f.service.requireCase(item.id);
  await f.service.saveDraft(item.id, doc.revision, { hexagram: '風火家人', changedHexagram: '風山漸', changingLines: '二爻動',
    explanation: '這次的問題，重點在於先整理自己重視的條件。\n家人卦提醒你確認內在秩序，再向外尋找方向；新的機會可以了解，但不必急著答應。',
    advice: '列出工作內容、成長空間與生活節奏三個條件，與新邀約逐項比較。' });
  const publicCase = await f.service.create(owner, { category: 'choice', visibility: 'public', publicConsent: true,
    question: '想開始一個新的創作計畫，接下來可以怎麼安排？', requestKey: 'preview_public_case001' });
  await f.service.saveDraft(publicCase.id, 0, { hexagram: '地風升', explanation: '可以循序漸進地累積，先從一個小而明確的目標開始。', advice: '先安排固定時段，完成第一個小作品。' });
  doc = await f.service.requireCase(publicCase.id); doc = await f.service.publish(doc._id, doc.revision);
  await new DiscordDivinationDelivery(f.repo, f.bot, f.base).send(doc, 'result');
  f.app.get('/preview/ask', async (_req, res) => {
    const token = await f.service.issueEntry({ id: owner.id, displayName: owner.name });
    res.redirect(`/divination#entry=${token}`);
  });
  f.app.get('/preview/admin', (_req, res) => {
    res.setHeader('Set-Cookie', `${f.admin}; Path=/; HttpOnly; SameSite=Lax`);
    res.redirect(`/admin/divination?case=${item.id}`);
  });
  console.log(JSON.stringify({ preview: 'isolated mock data only', question: `${f.base}/preview/ask`, admin: `${f.base}/preview/admin`, publicResult: `${f.base}/divination?case=${publicCase.id}&public=1` }));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await f.close(); process.exit(0); });
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
