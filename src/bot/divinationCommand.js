const { SlashCommandBuilder, MessageFlags, PermissionFlagsBits, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { CHANNEL_ID } = require('../shared/divination');
const config = require('../config');
const definitions = [
  new SlashCommandBuilder().setName('問卦').setDescription('開啟個人問卦頁面，選擇公開或私人提問'),
  new SlashCommandBuilder().setName('解卦').setDescription('管理員開啟解卦工作台，查看問卦與填寫結果')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).setDMPermission(false)
];
async function handleDivinationAdminCommand(interaction, accessControlService) {
  if (!interaction.guildId) {
    await interaction.reply({ content: '請在伺服器內使用 /解卦，僅限管理員使用。', flags: MessageFlags.Ephemeral }); return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  if (!await accessControlService.isDiscordAdmin(interaction)) {
    await interaction.editReply('❌ 僅限管理員使用。'); return;
  }
  const base = String(config.api.publicBaseUrl || '').replace(/\/+$/, '');
  if (!/^https:\/\//.test(base)) {
    await interaction.editReply('解卦工作台的公開網址尚未設定完成，請通知管理員。'); return;
  }
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link)
    .setLabel('進入解卦工作台').setURL(`${base}/admin/divination`));
  await interaction.editReply({ content: '請開啟解卦工作台，查看問卦、填寫卦象與解釋，再預覽及發表結果。\n工作台沿用管理後台登入；尚未登入時請輸入後台密碼。', components: [row] });
}
async function handleDivinationCommand(interaction, service) {
  if (interaction.channelId !== CHANNEL_ID || !interaction.guildId) {
    await interaction.reply({ content: `請到 <#${CHANNEL_ID}> 使用 /問卦。`, flags: MessageFlags.Ephemeral }); return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const base = String(config.api.publicBaseUrl || '').replace(/\/+$/, '');
  if (!/^https:\/\//.test(base)) {
    await interaction.editReply('問卦頁面的公開網址尚未設定完成，請通知管理員。'); return;
  }
  const token = await service.issueEntry({ id: interaction.user.id,
    displayName: interaction.member?.displayName || interaction.member?.nick || interaction.user.globalName || interaction.user.username });
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link)
    .setLabel('進入問卦頁面').setURL(`${base}/divination#entry=${token}`));
  await interaction.editReply({ content: '請開啟你的專屬問卦頁面，可選擇公開或私人提問。\n入口 30 分鐘內有效、只能使用一次，請勿分享；之後可再次使用 /問卦 查看原案件。', components: [row] });
}
module.exports = { definitions, handleDivinationCommand, handleDivinationAdminCommand };
