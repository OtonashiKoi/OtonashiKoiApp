const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { explicitUserMentions } = require('../src/bot/explicitUserMentions');
const { isSpamWhitelisted } = require('../src/bot/spamWhitelist');
const config = require('../src/config');

async function run(contents, metadataIds = ['123'], options = {}) {
  const muted = [];
  const context = {
    explicitUserMentions, isSpamWhitelisted, spamTracker: options.tracker || new Map(), Date, Set, Promise,
    moderation: { burstWindowMs: 3000, burstLimit: 100, sameMsgLimit: 100,
      mentionPerMsgLimit: 5, consecutiveMentionLimit: 4, ...options.moderation },
    isAdminMember: async () => false,
    doMuteAndAnnounce: async (member, message, reason) => muted.push(reason)
  };
  const source = fs.readFileSync(require.resolve('../src/bot/client'), 'utf8');
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('async function checkSpam(message)'),
    source.indexOf('// ────────────────────────────────────────────────────────────',
      source.indexOf('async function checkSpam(message)'))), context);
  for (const [index, content] of contents.entries()) {
    const guild = { id: options.guildId || 'g' };
    const userId = options.userId || 'a';
    await context.checkSpam({ content, guild, member: { id: userId, guild },
      author: { id: userId, bot: false }, channelId: options.channels?.[index] || 'c',
      delete: async () => options.deleted?.push(index),
      mentions: { everyone: Boolean(options.everyone), users: new Map(metadataIds.map(id => [id, {}])) } });
  }
  return muted;
}

(async () => {
  assert.deepEqual(await run(['<@123> 午餐吃什麼', '又客家', '200起跳嗎', '上帝骰鬼混']), []);
  assert.deepEqual(await run(['回覆一', '回覆二'], ['1','2','3','4','5']), []);
  assert.equal((await run(['<@123> 一', '<@!123> 二', '<@123> 三', '<@123> 四'])).length, 1);
  assert.deepEqual(await run(['<@123> 一', '<@123> 二', '引用回覆', '<@123> 三', '<@123> 四']), []);
  assert.equal((await run(['<@123>'.repeat(4)])).length, 1);
  assert.equal((await run(['<@1><@2><@3><@4><@5>'], ['1','2','3','4','5'])).length, 1);
  assert.deepEqual(await run(['<@123> 一', '<@123> 二', '<@123> 三', '<@123> 四'], ['123','456']),
    ['刷屏：連續標註相同成員']);
  console.log('PASS: 7 reply/explicit mention moderation regressions');

  config.discord.guildId = 'g';
  config.moderation.whitelistUserIds = ['518820138363912234'];
  const whitelist = { userId: '518820138363912234' };
  const tracker = new Map();
  assert.deepEqual(await run(['@everyone'], [], { ...whitelist, everyone: true, tracker }), []);
  assert.equal(tracker.size, 0, 'white-listed members must not enter the spam tracker');
  assert.deepEqual(await run(['same', 'same', 'same'], [], { ...whitelist, moderation: { sameMsgLimit: 3 } }), []);
  assert.deepEqual(await run(['one', 'two', 'three'], [], { ...whitelist, moderation: { burstLimit: 1 } }), []);
  assert.deepEqual(await run(['<@123>'.repeat(4)], ['123'], whitelist), []);
  assert.deepEqual(await run(['<@123> one', '<@123> two', '<@123> three', '<@123> four'], ['123'], whitelist), []);
  const deleted = [];
  assert.deepEqual(await run(['one', 'two', 'three', 'four'], [], { ...whitelist, channels: ['a','b','c','d'], deleted }), []);
  assert.deepEqual(deleted, [], 'white-listed cross-channel messages must not be deleted');
  assert.equal((await run(['@everyone'], [], { everyone: true })).length, 1);
  assert.equal((await run(['same', 'same', 'same'], [], { moderation: { sameMsgLimit: 3 } })).length, 1);
  assert.equal((await run(['one', 'two'], [], { moderation: { burstLimit: 1 } })).length, 1);
  const ordinaryDeleted = [];
  assert.equal((await run(['one', 'two', 'three', 'four'], [], { channels: ['a','b','c','d'], deleted: ordinaryDeleted })).length, 1);
  assert.equal(ordinaryDeleted.length, 4);
  assert.equal((await run(['@everyone'], [], { ...whitelist, guildId: 'another-guild', everyone: true })).length, 1);
  config.discord.guildId = '';
  assert.equal(isSpamWhitelisted({ id: whitelist.userId, guild: { id: '' } }), false);
  console.log('PASS: whitelist bypasses all spam checks without extending exemptions to other users or guilds');
})().catch(error => { console.error(error); process.exitCode = 1; });
