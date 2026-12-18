// Login owns this promise. Only a fully verified download unlocks the roster.
const prepareStoryMedia = (() => {
  const label = document.getElementById('media-label');
  const meter = document.getElementById('media-progress');
  const detail = document.getElementById('media-detail');
  const volume = document.getElementById('media-volume');
  const action = document.getElementById('media-action');
  const base = new URL('./', location.href);
  const script = new URL('media-sw.js?v=2', base).href;
  const manifestURL = new URL('media-manifest.json', base).href;
  let sw;
  const connection = navigator.connection;
  const parallel = /2g|3g/.test(connection?.effectiveType) ? 2 : 4;
  let worker, version, total, ready, pending, failed, active, paused, stopped;
  let session = 0, completion, finish;
  const mb = n => (n / 1000000).toFixed(1);

  function button(text, onClick) {
    action.hidden = !text;
    if (action.textContent !== text) action.textContent = text;
    action.onclick = onClick;
  }

  function retry() {
    stopped = true;
    label.textContent = '下載中斷';
    detail.textContent = volume.textContent = '';
    meter.hidden = true;
    button('重試', start);
    if (!navigator.onLine) window.addEventListener('online', start, {once:true});
  }

  // Restricted browsers may block a service worker or persistent storage.
  // Still check every file before entering, using the normal HTTP cache.
  async function direct(file) {
    const url = new URL(file.path, base);
    if (!url.href.startsWith(new URL('assets/',base).href)) return 'failed';
    url.searchParams.set('v', file.sha256.slice(0,12));
    return await fetchStoryBlob(url, {file}) ? 'saved' : 'failed';
  }

  function update() {
    if (stopped) return;
    const done = !active && !pending.length;
    const complete = done && !failed.length;
    const percent = complete ? 100 : Math.min(99, Math.floor(ready * 100 / total));
    const text = complete ? '素材已備妥' : done ? '部分未下載' : paused ? '下載暫停' :
      navigator.onLine ? '下載素材' : '等待連線';
    if (label.textContent !== text) label.textContent = text;
    detail.textContent = percent + '%';
    meter.value = ready;
    meter.setAttribute('aria-valuetext', percent + '%，' + mb(ready) + ' / ' + mb(total) + ' MB');
    meter.title = mb(ready) + ' / ' + mb(total) + ' MB';
    volume.textContent = meter.title;
    if (complete) {
      stopped = true;
      button('', null);
      window.removeEventListener('online', pump);
      finish();
      return;
    }
    if (done) {
      button('重試', () => {
        pending = failed;
        failed = [];
        paused = false;
        pump();
      });
    } else {
      button(paused ? '繼續' : '暫停', () => {
        paused = !paused;
        pump();
      });
    }
  }

  function send(data, timeout) {
    return new Promise((resolve, reject) => {
      const {port1, port2} = new MessageChannel();
      const expire = () => {port1.close(); reject(Error('Worker timeout'));};
      let timer = setTimeout(expire, timeout);
      port1.onmessage = event => {
        clearTimeout(timer);
        if (event.data === 'receiving') {timer = setTimeout(expire, timeout); return;}
        port1.close();
        resolve(event.data);
      };
      worker.postMessage(data, [port2]);
    });
  }

  async function prepare(file, id) {
    active++;
    try {
      let status = worker ? await send({type:'story-media-prepare', version, path:file.path, keepAlive:true}, 100000) : await direct(file);
      if (status === 'storage') {
        worker = null;
        status = await direct(file);
      }
      if (session !== id || stopped) return;
      if (status === 'saved' || status === 'cached') ready += file.size;
      else if (status === 'failed') failed.push(file);
      else retry();
    } catch {
      if (session === id && !stopped) retry();
    } finally {
      if (session === id) { active--; pump(); }
    }
  }

  function pump() {
    if (stopped || !pending) return;
    while (!paused && navigator.onLine && active < parallel && pending.length) prepare(pending.shift(), session);
    update();
  }

  async function controller() {
    const current = await sw.getRegistration(base.href);
    if (current?.scope === base.href && current.active && new URL(current.active.scriptURL).pathname !== new URL(script).pathname) return null;
    if (!await sw.register(script, {scope:base.href, updateViaCache:'none'})) return null;
    if (sw.controller?.scriptURL === script) return sw.controller;
    return new Promise((resolve, reject) => {
      const changed = () => {
        if (sw.controller?.scriptURL !== script) return;
        clearTimeout(timer);
        sw.removeEventListener('controllerchange', changed);
        resolve(sw.controller);
      };
      const timer = setTimeout(() => {
        sw.removeEventListener('controllerchange', changed);
        reject(Error('Service worker unavailable'));
      }, 12000);
      sw.addEventListener('controllerchange', changed);
      changed();
    });
  }

  async function start() {
    window.removeEventListener('online', start);
    worker = null;
    session++;
    pending = null;
    stopped = false;
    button('', null);
    label.textContent = '檢查素材';
    meter.hidden = false;
    meter.removeAttribute('value');
    try {
      const response = await fetchStoryBlob(manifestURL);
      if (!response) throw Error('Missing index');
      const manifest = JSON.parse(await response.text());
      if (!manifest.version || !manifest.files?.length ||
          manifest.files.some(f => !f.path?.startsWith('assets/') || !/^[0-9a-f]{64}$/.test(f.sha256) || !Number.isSafeInteger(f.size) || f.size <= 0) ||
          manifest.files.reduce((n, file) => n + file.size, 0) !== manifest.totalBytes) throw Error('Bad index');
      version = manifest.version;
      try {
        sw = navigator.serviceWorker;
        if (base.pathname.endsWith('/little-otonashi/') && sw && window.caches) {
          const cache = await caches.open('little-otonashi-media-v1');
          await cache.put(manifestURL, new Response(JSON.stringify(manifest)));
          // The two title images load before first control. Reuse their HTTP cache entries,
          // if present, without another network request. The worker verifies them as usual.
          if (sw.controller?.scriptURL !== script) {
            await Promise.all(manifest.files.filter(file => /assets\/brand\/.*-(keyart|login)\.webp$/.test(file.path)).map(async file => {
              const url = new URL(file.path, base);
              url.searchParams.set('v', file.sha256.slice(0,12));
              try {
                const hit = await fetch(url, {cache:'only-if-cached', mode:'same-origin'});
                if (hit.ok) await cache.put(new URL('.media/' + file.sha256, base), hit);
              } catch {}
            }));
          }
          worker = await controller();
          if (worker && await send({type:'story-media-refresh'}, 15000) !== 'ready') worker = null;

        }
      } catch { worker = null; }

      // Count identical files only once. Prepare game backgrounds and actors before alternate sheets.
      const unique = new Map(manifest.files.map(file => [file.sha256, file]));
      const priority = file => file.path.startsWith('assets/world/') ? 0 : file.path.startsWith('assets/catalog/') ? 2 : 1;
      pending = [...unique.values()].sort((a,b) => priority(a) - priority(b));
      failed = [];
      total = meter.max = pending.reduce((n,file) => n + file.size, 0);
      ready = active = 0;
      paused = Boolean(connection?.saveData || /2g/.test(connection?.effectiveType));
      window.addEventListener('online', pump);
      pump();
    } catch {
      retry();
    }
  }

  return function prepare() {
    if (!completion) {
      document.getElementById('account-buttons').hidden = true;
      document.getElementById('media-download').hidden = false;
      completion = new Promise(resolve => { finish = resolve; });
      start();
    }
    return completion;
  };
})();
