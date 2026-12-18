// Installed alongside the OneComme template. Its incoming message stays visible during lookup.
(() => {
  const cache = new Map();
  const selector = '.comments > .comment[data-viewer-id]';
  function profileFrame(platform, userId) {
    const key = platform + ':' + userId;
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.promise;
    const query = new URLSearchParams({ platform, userId });
    const promise = fetch('https://otonashikoi.org/api/chat/viewer-frame?' + query, {
      credentials: 'omit', signal: AbortSignal.timeout(4000)
    }).then(async response => response.ok ? (await response.json()).chatFrame : null).catch(() => null);
    cache.set(key, { promise, until: Date.now() + 10000 });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return promise;
  }
  async function decorate(row) {
    const userId = row.dataset.viewerId;
    const platform = (row.dataset.service || '').toLowerCase();
    delete row.dataset.chatFrame;
    if (!['youtube', 'twitch'].includes(platform) || !userId) return;
    const frame = await profileFrame(platform, userId);
    if (row.isConnected && row.dataset.viewerId === userId && row.dataset.service.toLowerCase() === platform && frame === 'christmas-letter') {
      row.dataset.chatFrame = frame;
    }
  }
  const container = document.getElementById('container');
  new MutationObserver(records => {
    const rows = new Set();
    for (const record of records) {
      if (record.type === 'attributes' && record.target.matches(selector)) rows.add(record.target);
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(selector)) rows.add(node);
        else if (node.matches('.comments')) node.querySelectorAll(selector).forEach(row => rows.add(row));
      }
    }
    rows.forEach(decorate);
  }).observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-viewer-id', 'data-service'] });
  container.querySelectorAll(selector).forEach(decorate);
})();
