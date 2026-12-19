  // ---------- 발표 프로그램 연결 ----------
  let windowed = false; // 발표 장면 안의 작은 창으로 떠 있는지
  window.addEventListener('message', (e) => {
    if (e.source !== parent) return;
    const { cmd, mode, focus } = e.data || {};
    if (cmd === 'view') { windowed = !!mode; if (mode) setAppMode(mode); }
    if (cmd === 'pause') window.__paused = true;
    if (cmd === 'resume') { window.__paused = false; window.dispatchEvent(new Event('resize')); if (focus !== false) window.focus(); }
  });
  window.addEventListener('keydown', (e) => {
    // 작은 창 안을 클릭한 뒤에도 방향키로 발표를 넘길 수 있게 부모에 전달
    const nav = windowed && ['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp'].includes(e.key);
    if ((e.key !== 'Home' && !nav) || e.target.closest?.('input, textarea, select')) return;
    e.preventDefault();
    if (nav) e.stopPropagation();
    if (!e.repeat) parent.postMessage({ from: 'app', type: 'key', key: e.key }, '*');
  }, true);
  // 하단 실시간 바: 입력마다 3D를 다시 계산하면 처리가 밀려 멈추므로, 30ms마다 마지막 위치만 반영
  // 무거운 바람 흐름선 재생성은 끄는 동안 미루고 손을 멈춘 뒤 한 번만 실행
  {
    const slider = document.getElementById('weather-tl-slider');
    const rebuildWind = rebuildWindStreamlines;
    let dragging = false, queued = false, windArgs = null, idle = 0, latest = 0;
    rebuildWindStreamlines = (...args) => { if (dragging) windArgs = args; else rebuildWind(...args); };
    const apply = () => { queued = false; applyTimelineEntry(latest, true); };
    const finish = () => {
      clearTimeout(idle);
      if (queued) { idle = setTimeout(finish, 50); return; }
      dragging = false;
      if (windArgs) rebuildWind(...windArgs);
      windArgs = null;
    };
    slider.oninput = () => {
      latest = Number(slider.value);
      stopTimelinePlay();
      dragging = true;
      clearTimeout(idle);
      idle = setTimeout(finish, 350);
      if (queued) return;
      queued = true;
      setTimeout(apply, 30); // 반영 사이 간격에 화면이 그려짐
    };
    slider.addEventListener('change', finish);
  }
  // 시연 중에 멈추지 않도록 모델 4개를 모두 미리 불러옴
  loadEmbeddedModel()
    .then(() => ensureViewerExtraModel('BE'))
    .then(() => ensureViewerExtraModel('BM'))
    .then(() => extraModelLoadPromise)
    .then(() => {
      if (window.parent !== window) window.__paused = true;
      parent.postMessage({ from: 'app', type: 'ready' }, '*');
    })
    .catch(err => parent.postMessage({ from: 'app', type: 'error', message: err.message }, '*'));
