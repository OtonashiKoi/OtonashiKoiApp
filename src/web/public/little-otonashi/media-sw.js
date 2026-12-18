// Only this game's public media. No navigation, accounts, scripts or other game caches.
importScripts('src/media-transfer.js?v=df9bc52a096d');
const base = self.registration.scope;
const mediaRoot = new URL('assets/', base).href;
const manifestURL = new URL('media-manifest.json', base).href;
const store = caches.open('little-otonashi-media-v1');
const inFlight = new Map();
let index;

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

const keyFor = file => new URL('.media/' + file.sha256, base).href;

async function readIndex() {
  const response = await (await store).match(manifestURL);
  if (!response) throw Error('Missing media index');
  const {version, files} = await response.json();
  const entries = new Map();
  for (const file of files) {
    const url = new URL(file.path, base);
    if (!url.href.startsWith(mediaRoot) || url.search || url.hash || !/^[a-f0-9]{64}$/.test(file.sha256)
        || !Number.isSafeInteger(file.size) || file.size <= 0) throw Error('Bad media entry');
    entries.set(url.href, file);
  }
  return {entries, version};
}

async function refresh() {
  const {entries} = await (index = readIndex());
  const cache = await store;
  const keep = new Set(Array.from(entries.values(), keyFor));
  for (const request of await cache.keys()) {
    if (request.url.startsWith(base + '.media/') && !keep.has(request.url)) await cache.delete(request);
  }
  return 'ready';
}

async function load(file, background, onData) {
  const cache = await store;
  const key = keyFor(file);
  const hit = await cache.match(key).then(r => r?.status === 200 ? r.blob() : null).catch(() => null);
  if (hit && await verifiedStoryBlob(hit, file)) return {blob:hit, status:'cached'};

  const url = new URL(file.path, base);
  url.searchParams.set('v', file.sha256.slice(0,12));
  const blob = await fetchStoryBlob(url, {file, priority:background ? 'low' : 'auto', onData});
  if (!blob) return {status:'failed'};
  try {
    await cache.put(key, new Response(blob));
    return {blob, status:'saved'};
  } catch {
    return {blob, status:'storage'};
  }
}

// A login download, a live sprite and an audio seek can request the same content concurrently.
function obtain(file, background, progress) {
  const hash = file.sha256;
  if (!inFlight.has(hash)) {
    const listeners = new Set();
    let last = Date.now();
    const onData = () => {
      // Keep the page's message channel alive only while bytes are arriving.
      if (Date.now() - last < 15000) return;
      last = Date.now();
      for (const notify of listeners) notify();
    };
    const result = load(file, background, onData).finally(() => inFlight.delete(hash));
    inFlight.set(hash, {result, listeners});
  }
  const {result, listeners} = inFlight.get(hash);
  if (progress) listeners.add(progress);
  return result;
}

async function prepare({path, version, keepAlive}, port) {
  const current = await (index ||= readIndex());
  const file = current.entries.get(new URL(path, base).href);
  if (!file || current.version !== version) return 'changed';
  return (await obtain(file, true, keepAlive ? () => port.postMessage('receiving') : null)).status;
}

self.addEventListener('message', event => {
  if (!event.source?.url.startsWith(base) || !event.ports.length) return;
  const {type} = event.data || {};
  if (type !== 'story-media-refresh' && type !== 'story-media-prepare') return;
  const result = type === 'story-media-refresh' ? refresh() : prepare(event.data, event.ports[0]);
  event.waitUntil(result.catch(() => 'storage').then(status => event.ports[0].postMessage(status)));
});

function mediaResponse(blob, range) {
  const headers = new Headers({'Accept-Ranges':'bytes', 'Content-Type':blob.type, 'Content-Length':String(blob.size)});
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range || '');
  if (!match || !(match[1] || match[2])) return new Response(blob, {headers});
  const start = match[1] ? Number(match[1]) : Math.max(0, blob.size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(blob.size - 1, Number(match[2])) : blob.size - 1;
  if (start > end) return new Response(null, {status:416, headers:{'Content-Range':'bytes */' + blob.size}});
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + blob.size);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(blob.slice(start, end+1), {status:206, headers});
}

async function serve(request) {
  const url = new URL(request.url);
  const requested = url.searchParams.get('v');
  url.search = '';
  url.hash = '';
  const file = (await (index ||= readIndex())).entries.get(url.href);
  // The brand art is requested before the page can refresh a previous release's index.
  if (!file || (file.path.startsWith('assets/brand/') && /^[a-f0-9]{12}$/.test(requested)
      && !file.sha256.startsWith(requested))) return fetch(request);
  const {blob} = await obtain(file, false);
  return blob ? mediaResponse(blob, request.headers.get('Range')) : new Response(null, {status:502});
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode === 'navigate' || !request.url.startsWith(mediaRoot)) return;
  event.respondWith(serve(request).catch(() => fetch(request)));
});
