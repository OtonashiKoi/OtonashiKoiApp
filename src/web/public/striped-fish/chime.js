'use strict';

function createTankChime(params, preview) {
  const audio = document.getElementById('tank-chime');
  const panel = document.getElementById('chime-controls');
  const frame = document.getElementById('notice-rim');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let frameAnimation;
  const level = params.get('volume');
  const volume = level !== null && /^\d{1,3}$/.test(level) ? Math.min(100, Number(level)) : 75;
  audio.volume = volume / 100;
  let enabled = !preview, lastStart = -Infinity;
  const recent = new Set();

  function showFrame() {
    frameAnimation?.cancel();
    const opacity = reducedMotion.matches ? [0.95, 0.95] : [0, 1, 1, 0];
    frameAnimation = frame.animate({opacity}, {duration: 1650, easing:'ease-in-out'});
  }

  if (preview && params.get('soundcheck') === '1') {
    panel.hidden = false;
    const slider = panel.querySelector('input'), current = panel.querySelector('output');
    const button = panel.querySelector('button'), link = panel.querySelector('a');
    slider.value = volume;
    function changeVolume() {
      audio.volume = Number(slider.value) / 100;
      current.textContent = slider.value + '%';
      const live = new URL(location.pathname, location.origin);
      for (const key of ['background', 'crown', 'intro', 'boss']) {
        if (params.has(key)) live.searchParams.set(key, params.get(key));
      }
      live.searchParams.set('volume', slider.value);
      link.href = live.href;
    }
    slider.addEventListener('input', changeVolume);
    changeVolume();
    button.addEventListener('click', async () => {
      showFrame();
      if (!audio.volume) { button.textContent = '目前靜音'; return; }
      enabled = true;
      lastStart = performance.now();
      audio.currentTime = 0;
      try { await audio.play(); button.textContent = '再聽一次'; }
      catch { button.textContent = '重試播放'; }
    });
    slider.addEventListener('input', () => { button.textContent = '試聽提示音'; });
  }

  return function announce(key, audible = true) {
    if (recent.has(key)) return;
    recent.add(key);
    if (recent.size > 64) recent.delete(recent.values().next().value);
    const now = performance.now();
    if (now - lastStart < 1650) return;
    showFrame();
    if (!audible) return;
    lastStart = now;
    if (!enabled || !audio.volume || !audio.paused) return;
    audio.currentTime = 0;
    void audio.play().catch(() => {});
  };
}
