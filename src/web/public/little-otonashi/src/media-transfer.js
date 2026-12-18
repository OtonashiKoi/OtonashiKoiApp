// Used by the page and the service worker. A slow stream that keeps delivering
// bytes must not be cancelled just because its total duration exceeds 8 seconds.
async function verifiedStoryBlob(blob, file) {
  if (blob.size !== file.size) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  return digest.every((byte, i) => byte === parseInt(file.sha256.slice(2*i, 2*i+2), 16));
}

async function fetchStoryBlob(url, {file, priority = 'auto', onData} = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    let timer;
    function arm() {
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), 8000);
    }
    try {
      arm();
      const response = await fetch(url, {
        cache:attempt ? 'reload' : file ? 'force-cache' : 'no-cache',
        priority, signal:controller.signal
      });
      if (response.status !== 200 || !response.body) throw Error('Missing media');
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      try {
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          if (!value.byteLength) continue;
          arm();
          size += value.byteLength;
          if (file && size > file.size) throw Error('Unexpected media size');
          chunks.push(value);
          onData?.();
        }
      } finally {
        clearTimeout(timer);
        reader.releaseLock();
      }
      const blob = new Blob(chunks, {type:response.headers.get('Content-Type') || 'application/octet-stream'});
      if (!file || await verifiedStoryBlob(blob, file)) return blob;
    } catch {
      controller.abort();
      if (navigator.onLine === false) break;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
