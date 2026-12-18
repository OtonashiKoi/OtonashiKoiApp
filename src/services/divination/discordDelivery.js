const { createHash } = require('crypto');
const { AppError } = require('../../shared/errors');
const { CHANNEL_ID, CATEGORIES } = require('../../shared/divination');
function marker(doc, event) { return `問卦 ${doc._id} / ${event.id}`; }
function deliveryNonce(doc, event) {
  return createHash('sha256').update(marker(doc, event)).digest('hex').slice(0, 24);
}
function buildPayload(doc, event, baseUrl) {
  const options = {
    allowedMentions: { parse: [], users: [], roles: [], repliedUser: false },
    nonce: deliveryNonce(doc, event), enforceNonce: true
  };
  if (event.kind === 'question') return { content: '有人發問', ...options };
  const label = CATEGORIES.find((c) => c.id === doc.category)?.label || '其他';
  const category = doc.monthlyPeriod ? `${label} ${doc.monthlyPeriod}` : label;
  const url = `${baseUrl}/divination?case=${doc._id}${doc.visibility === 'public' ? '&public=1' : ''}`;
  const fields = [];
  function add(name, value) {
    if (!value) return;
    for (let i = 0; i < value.length; i += 1000) fields.push({ name: i ? `${name}（續）` : name, value: value.slice(i, i + 1000) });
  }
  add('提問', doc.question);
  if (event.kind === 'result') {
    add('卦象', doc.result.hexagram); add('變卦', doc.result.changedHexagram);
    add('動爻', doc.result.changingLines); add('解釋', doc.result.explanation); add('建議', doc.result.advice);
  } else add('後台回覆', event.text);
  return {
    content: `**${doc.visibility === 'private' ? '私人' : '公開'}問卦 · ${category}**`,
    embeds: [{ title: event.kind === 'result' ? '你的完整解卦結果' : '問卦討論有新回覆',
      description: `提問者：${doc.ownerName}`, color: 0x4ade80, fields, footer: { text: marker(doc, event) } }],
    components: [{ type: 1, components: [{ type: 2, style: 5, label: '查看案件／繼續追問', url }] }],
    ...options
  };
}
class DiscordDivinationDelivery {
  constructor(repository, client, baseUrl) { this.repo = repository; this.client = client; this.baseUrl = baseUrl; }
  async send(doc, eventId) {
    let event = doc.deliveries.find((e) => e.id === eventId);
    if (!event || !['pending', 'failed'].includes(event.status)) return doc;
    const claimed = await this.repo.deliveryState(doc._id, eventId, ['pending', 'failed'], {
      status: 'sending', startedAt: new Date().toISOString(), error: null,
      ...(event.kind === 'question' ? { channelId: CHANNEL_ID } : {})
    });
    if (!claimed) return this.repo.find(doc._id);
    doc = claimed; event = doc.deliveries.find((e) => e.id === eventId);
    let message, attemptedSend = false;
    try {
      let channel;
      if (event.kind !== 'question' && doc.visibility === 'private') channel = await (await this.client.users.fetch(doc.ownerId)).createDM();
      else {
        const resultEvent = doc.deliveries.find((e) => e.kind === 'result' && e.threadId);
        channel = await this.client.channels.fetch(event.kind === 'reply' && resultEvent ? resultEvent.threadId : CHANNEL_ID);
        if (!channel || typeof channel.send !== 'function') throw new AppError('CHANNEL_UNAVAILABLE', '問卦頻道無法發送訊息。');
        if (channel.archived) await channel.setArchived(false);
      }
      await this.repo.deliveryTarget(doc._id, eventId, channel.id);
      const payload = buildPayload(doc, event, this.baseUrl);
      attemptedSend = true;
      message = await channel.send(payload);
    } catch (error) {
      const definite = !attemptedSend || [50007, 50013, 10003, 10013].includes(Number(error.code))
        || [400, 403, 404].includes(error.status) || error instanceof AppError;
      await this.repo.deliveryState(doc._id, eventId, ['sending'], {
        status: definite ? 'failed' : 'uncertain',
        error: definite ? 'Discord 未接受訊息，請檢查私訊或頻道權限後重試。' : '無法確認 Discord 是否已收件，請使用「核對送達」，避免重複發送。'
      });
      return this.repo.find(doc._id);
    }
    // 先記錄已送出的訊息；討論串建立失敗不能把已送達結果當成未發送。
    await this.repo.deliveryState(doc._id, eventId, ['sending'], { status: 'sent', messageId: message.id,
      channelId: message.channelId, sentAt: new Date().toISOString(), error: null });
    if (event.kind !== 'question') await this.repo.setDiscordLink(doc._id, message.url || null);
    if (doc.visibility === 'public' && event.kind === 'result' && typeof message.startThread === 'function') {
      try {
        const thread = await message.startThread({ name: `問卦・${doc.ownerName}`.slice(0, 100), autoArchiveDuration: 1440 });
        await this.repo.deliveryState(doc._id, eventId, ['sent'], { threadId: thread.id });
      } catch (_) {
        await this.repo.deliveryState(doc._id, eventId, ['sent'], { warning: '結果已發送，但討論串建立失敗；後續回覆會送到原頻道。' });
      }
    }
    return this.repo.find(doc._id);
  }
  async reconcile(doc, eventId) {
    const event = doc.deliveries.find((e) => e.id === eventId);
    if (!event || !['sending', 'uncertain'].includes(event.status)) return doc;
    if (!event.channelId) {
      // 發送前必先持久化目標，沒有目標就代表尚未呼叫 Discord send。
      await this.repo.deliveryState(doc._id, eventId, ['sending', 'uncertain'], { status: 'failed', error: '發送在取得目標前中斷，可以重新發送。' });
      return this.repo.find(doc._id);
    }
    const channel = await this.client.channels.fetch(event.channelId);
    const messages = await channel.messages.fetch({ limit: 100 });
    const found = [...messages.values()].find((m) => m.author?.id === this.client.user?.id
      && (event.kind === 'question' ? m.nonce === deliveryNonce(doc, event)
        : m.embeds?.some((e) => e.footer?.text === marker(doc, event))));
    if (!found) throw new AppError('DELIVERY_REVIEW', '最近 100 則訊息沒有查到送達紀錄，請人工核對；目前不會重送。', 409);
    await this.repo.deliveryState(doc._id, eventId, ['sending', 'uncertain'], {
      status: 'sent', messageId: found.id, channelId: found.channelId, sentAt: new Date().toISOString(), error: null
    });
    if (event.kind !== 'question') await this.repo.setDiscordLink(doc._id, found.url || null);
    return this.repo.find(doc._id);
  }
}
module.exports = { DiscordDivinationDelivery, buildPayload };
