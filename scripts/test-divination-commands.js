// 使用模擬權限設定與 Discord interaction；不讀 .env、不接正式 DB。
process.env.PUBLIC_BASE_URL = 'https://divination.example/';
const assert = require('node:assert/strict');
const { MessageFlags, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const config = require('../src/config');
const { AccessControlService } = require('../src/services/admin/accessControlService');
const { definitions, handleDivinationAdminCommand } = require('../src/bot/divinationCommand');

function interaction(overrides = {}) {
  const calls = [];
  return {
    guildId: 'test-guild', channelId: 'another-channel', user: { id: 'player' },
    member: { roles: { cache: new Map() } }, memberPermissions: new PermissionsBitField(),
    calls,
    async reply(payload) { calls.push(['reply', payload]); },
    async deferReply(payload) { calls.push(['defer', payload]); },
    async editReply(payload) { calls.push(['edit', payload]); },
    ...overrides
  };
}

async function run() {
  const admin = definitions.find((d) => d.name === '解卦').toJSON();
  assert.equal(admin.default_member_permissions, String(PermissionFlagsBits.ManageGuild));
  assert.equal(admin.dm_permission, false);
  assert.ok(definitions.some((d) => d.name === '問卦'));
  let checks = 0;
  const access = new AccessControlService({ async get() {
    checks += 1;
    return { discord: { adminUserIds: ['staff-user'], adminRoleIds: ['staff-role'] } };
  } });

  const dm = interaction({ guildId: null });
  await handleDivinationAdminCommand(dm, access);
  assert.equal(checks, 0);
  assert.equal(dm.calls.length, 1);
  assert.equal(dm.calls[0][1].flags, MessageFlags.Ephemeral);
  assert.match(dm.calls[0][1].content, /伺服器內/);

  const player = interaction();
  await handleDivinationAdminCommand(player, access);
  assert.deepEqual(player.calls, [
    ['defer', { flags: MessageFlags.Ephemeral }], ['edit', '❌ 僅限管理員使用。']
  ]);

  for (const overrides of [
    { user: { id: 'staff-user' } },
    { member: { roles: { cache: new Map([['staff-role', {}]]) } } },
    { memberPermissions: new PermissionsBitField(PermissionFlagsBits.ManageGuild) },
    { memberPermissions: new PermissionsBitField(PermissionFlagsBits.Administrator) }
  ]) {
    const staff = interaction(overrides);
    await handleDivinationAdminCommand(staff, access);
    assert.equal(staff.calls[0][0], 'defer');
    assert.equal(staff.calls[0][1].flags, MessageFlags.Ephemeral);
    const response = staff.calls[1][1];
    const button = response.components[0].toJSON().components[0];
    assert.equal(button.url, 'https://divination.example/admin/divination');
    assert.equal(button.label, '進入解卦工作台');
    assert.match(response.content, /後台密碼/);
  }

  const originalBase = config.api.publicBaseUrl;
  try {
    config.api.publicBaseUrl = 'http://insecure.example';
    const staff = interaction({ user: { id: 'staff-user' } });
    await handleDivinationAdminCommand(staff, access);
    assert.match(staff.calls[1][1], /尚未設定/);
  } finally { config.api.publicBaseUrl = originalBase; }

  const unavailable = interaction();
  await assert.rejects(handleDivinationAdminCommand(unavailable, {
    async isDiscordAdmin() { throw new Error('permission store unavailable'); }
  }), /permission store unavailable/);
  assert.deepEqual(unavailable.calls, [['defer', { flags: MessageFlags.Ephemeral }]]);

  // 載入真正的指令路由，隔離其他遊戲 handler，避免初始化正式服務。
  const filename = require.resolve('../src/bot/commands');
  const routed = { exports: {} };
  let issued = 0;
  const divinationService = { async issueEntry() { issued++; return 'test-entry'; } };
  const loadRouter = (target, moved) => require('node:vm').runInNewContext(require('node:fs').readFileSync(filename, 'utf8'), {
    module: target,
    require(name) {
      if (name === '../config') return { discord: { divinationMoved: moved } };
      if (name === 'discord.js') return require('discord.js');
      if (name === './divinationCommand') return require('../src/bot/divinationCommand');
      if (name === './runtimeContext') return { serviceContext: { accessControlService: access, divinationService } };
      return {};
    }
  }, { filename });
  loadRouter(routed, false);
  const migrated = { exports: {} };
  loadRouter(migrated, true);
  assert.deepEqual([...migrated.exports.definitions].map(d => d.name),
    [...routed.exports.definitions].map(d => d.name).filter(n => !['問卦', '解卦'].includes(n)));
  const stale = interaction({ commandName: '問卦' });
  await migrated.exports.handleCommand(stale);
  assert.match(stale.calls[0][1].content, /工具機器人/);
  assert.ok(routed.exports.definitions.some((d) => d.name === '解卦'));
  for (const [id, allowed] of [['player', false], ['staff-user', true]]) {
    const command = interaction({ commandName: '解卦', user: { id } });
    await routed.exports.handleCommand(command);
    if (allowed) assert.equal(command.calls[1][1].components[0].toJSON().components[0].url,
      'https://divination.example/admin/divination');
    else assert.equal(command.calls[1][1], '❌ 僅限管理員使用。');
  }
  // Exercise the registered interaction listener with maintenance active and no runtime login.
  const clientFile = require.resolve('../src/bot/client');
  const mod = { exports: {} };
  const discord = require('discord.js');
  class MockClient extends require('node:events').EventEmitter {
    rest = new (require('node:events').EventEmitter)();
  }
  require('node:vm').runInNewContext(require('node:fs').readFileSync(clientFile, 'utf8'), {
    module: mod, process, console,
    require(name) {
      if (name === 'discord.js') return { ...discord, Client: MockClient };
      if (name === '../config') return config;
      if (name === './commands') return routed.exports;
      if (name === './runtimeContext') return { setBotClient() {} };
      if (name.endsWith('/runtimeOwnership')) return { assertRuntimeOwnership() {} };
      if (name.endsWith('/maintenanceStore')) return {
        isActive: () => true, isWhitelisted: () => false, getRawState: () => ({ strict: false }),
        getPublicInfo: () => ({ title: '維護中', message: '' })
      };
      return {};
    }
  }, { filename: clientFile });
  const [dispatch] = mod.exports.createBotClient().listeners(discord.Events.InteractionCreate);
  const channelId = require('../src/shared/divination').CHANNEL_ID;
  const send = async (commandName, channel) => {
    const command = interaction({ commandName, channelId: channel, isChatInputCommand: () => true, isButton: () => false });
    await dispatch(command);
    return command.calls;
  };
  const opened = await send('問卦', channelId);
  assert.equal(opened[0][1].flags, MessageFlags.Ephemeral);
  assert.equal(opened[1][1].components[0].toJSON().components[0].url, 'https://divination.example/divination#entry=test-entry');
  assert.match((await send('問卦', 'wrong'))[0][1].content, /請到/);
  assert.match((await send('連線測試', channelId))[0][1].content, /維護中/);
  assert.equal(issued, 1);
  console.log('PASS: admin command metadata, DM rejection, player denial, admin user/role/permissions, private reply, workbench URL, HTTPS config, fail-closed permission error.');
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
