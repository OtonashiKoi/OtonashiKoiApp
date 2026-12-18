"use strict";

const { christmasTitle } = require("../../shared/firstSnowQuests");

function createChristmasChatFrames(context) {
  const pending = new Set();
  const repo = context.chatFrameRepository;
  // A Discord gateway echo can arrive before the REST send returns its message ID.
  async function send(playerId, sendMessage) {
    if (!(await repo.findTitleHolders([playerId], christmasTitle.id)).length) return sendMessage();
    const delivery = (async () => {
      const msg = await sendMessage();
      await repo.recordChristmasMessage(msg.id, playerId);
      return msg;
    })();
    pending.add(delivery);
    try { return await delivery; } finally { pending.delete(delivery); }
  }

  async function forMessages(messages) {
    const relayed = messages.filter(m => m.webhookId || m.author?.bot);
    const frames = new Map();
    if (relayed.length) {
      await Promise.allSettled([...pending]);
      for (const row of await repo.findChristmasMessages(relayed.map(m => m.id))) {
        frames.set(row._id, { chatFrame: "christmas-letter", authorId: row.playerId });
      }
    }
    const native = messages.filter(m => !m.webhookId && !m.author?.bot && m.author?.id);
    const players = [...new Set(native.map(m => m.author.id))];
    const owners = new Set(await repo.findTitleHolders(players, christmasTitle.id));
    for (const msg of native) if (owners.has(msg.author.id)) {
      frames.set(msg.id, { chatFrame: "christmas-letter", authorId: msg.author.id });
    }
    return frames;
  }
  return { send, forMessages };
}

module.exports = { createChristmasChatFrames };
