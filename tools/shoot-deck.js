// deck.html 장면만 빠르게 확인하고 thumbs/2~19.jpg를 만듭니다. 실행: node tools/shoot-deck.js [화면 저장 폴더]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const root = path.join(__dirname, '..');
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-edge-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shotDir = process.argv[2] || null;

(async () => {
  const proc = spawn(edge, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars',
    pathToFileURL(path.join(root, 'deck.html')).href], { stdio: 'ignore' });
  try {
    let page;
    for (let i = 0; i < 60 && !page; i++) {
      await sleep(500);
      const portFile = path.join(profile, 'DevToolsActivePort');
      if (!fs.existsSync(portFile)) continue;
      page = await fetch(`http://127.0.0.1:${fs.readFileSync(portFile, 'utf8').split('\n')[0]}/json`).then(r => r.json()).then(l => l.find(t => t.type === 'page' && t.url.startsWith('file:'))).catch(() => null);
    }
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise(r => ws.onopen = r);
    let id = 0;
    const waiting = new Map(), errors = [];
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300));
    };
    const send = (method, params = {}) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = expression => send('Runtime.evaluate', { expression, returnByValue: true }).then(r => r.result?.result?.value);
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await sleep(2000);
    const total = await evaluate('slides.length');
    for (let i = 0; i < total; i++) {
      await evaluate(`fit(); go(${i}, 2)`);
      await sleep(500);
      // 모션을 끝 상태로 보낸 뒤 촬영
      await evaluate('document.getAnimations().forEach(a => a.finish())');
      await sleep(300);
      for (const [file, scale] of [[path.join(root, `thumbs/${i + 2}.jpg`), 0.25], ...(shotDir ? [[path.join(shotDir, `d${i + 2}.jpg`), 1]] : [])]) {
        const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: 1920, height: 1080, scale } });
        fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
      }
    }
    console.log('장면', total, '개, 오류:', errors.length ? errors : '없음');
    await send('Browser.close');
    ws.close();
  } finally {
    proc.kill();
    await sleep(1500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
})().catch(e => { console.error(e.message); process.exit(1); });
