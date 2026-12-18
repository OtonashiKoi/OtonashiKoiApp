// Reply metadata includes the replied-to author even without a typed mention.
// Only count user mention tokens explicitly present in the message body.
function explicitUserMentions(message) {
  const counts = new Map();
  for (const match of (message.content || '').matchAll(/<@!?(\d+)>/g)) {
    const id = match[1];
    if (!message.mentions?.users?.has(id)) continue;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  return counts;
}

module.exports = { explicitUserMentions };
