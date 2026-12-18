"use strict";
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } = require("discord.js");
const rain = require("../services/worldBoss/christmasGiftRain");

// Discord presents the same falling waves as rows of buttons in the player's private battle reply.
async function playChristmasGiftRain(interaction) {
  const player = interaction.user.id;
  let state = rain.begin(player);
  const prefix = "christmas-rain:" + state.id + ":";
  const render = () => {
    const age = Date.now() - state.startedAt;
    const pieces = state.pieces.filter(p => age >= p.at && age < p.at + p.life && !state.removed.includes(p.id));
    const rows = [];
    for (let i = 0; i < pieces.length; i += 5) {
      rows.push(new ActionRowBuilder().addComponents(pieces.slice(i, i + 5).map(p =>
        new ButtonBuilder().setCustomId(prefix + p.id).setLabel(p.kind === "gift" ? "🎁 禮物" : "🪨 石頭").setStyle(ButtonStyle.Secondary))));
    }
    return { content: `🎁 **午夜禮物雨**　${Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000))} 秒\n點滿 15 個禮物可打斷第一次終鳴。已收 ${state.gifts}/15，誤點 ${state.errors}。`, embeds: [], components: rows };
  };
  const message = await interaction.editReply(render());
  if (!rain.result(player, state.id)) {
    const collector = message.createMessageComponentCollector({ componentType: ComponentType.Button,
      time: Math.max(1, state.endsAt - Date.now()), filter: i => i.user.id === player && i.customId.startsWith(prefix) });
    collector.on("collect", i => {
      state = rain.tap(player, state.id, i.customId.slice(prefix.length)) || state;
      void i.deferUpdate().catch(() => {});
      if (state.status === "won") collector.stop();
    });
    let pendingEdit = Promise.resolve(), editing = false;
    const interval = setInterval(() => {
      if (editing) return;
      editing = true;
      pendingEdit = interaction.editReply(render()).catch(() => {}).finally(() => { editing = false; });
    }, 850);
    try { await new Promise(resolve => collector.once("end", resolve)); }
    finally { clearInterval(interval); await pendingEdit; }
  }
  const outcome = rain.result(player, state.id);
  rain.consume(player, state.id);
  await interaction.editReply({ content: outcome?.passed ? "🎁 收齊禮物，第一次終鳴將被打斷！" : "🔔 時間到，午夜鈴姬準備敲鐘。", components: [] });
  return outcome?.passed === true;
}
module.exports = { playChristmasGiftRain };
