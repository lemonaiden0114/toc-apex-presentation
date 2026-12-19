// Edge를 화면 없이 실행해 발표 프로그램을 점검하고, 장면 썸네일(thumbs/N.jpg)을 만듭니다.
// 실행: node tools/capture.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..');
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-edge-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shotDir = process.argv[2] || null; // 지정하면 점검 화면도 저장

(async () => {
  const proc = spawn(edge, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--window-size=1920,1080', '--hide-scrollbars', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
    '--no-first-run', pathToFileURL(path.join(root, '시작.html')).href], { stdio: 'ignore' });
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
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description).join(' ').slice(0, 300));
    };
    const send = (method, params = {}) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = expression => send('Runtime.evaluate', { expression, returnByValue: true }).then(r => r.result?.result?.value);
    const key = async k => {
      const code = { ArrowRight: 39, ArrowLeft: 37, Home: 36, PageDown: 34 }[k];
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: code });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code });
    };
    const shot = async (file, width) => {
      const clip = width ? { x: 0, y: 0, width: 1920, height: 1080, scale: width / 1920 } : undefined;
      const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80, ...(clip && { clip }) });
      fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });

    const t0 = Date.now();
    while (await evaluate("document.getElementById('status').textContent") !== '준비 완료') {
      if (Date.now() - t0 > 240000) throw new Error('준비 시간 초과: ' + await evaluate("document.getElementById('status').textContent") + '\n' + errors.join('\n'));
      await sleep(1000);
    }
    console.log('준비 완료까지', Math.round((Date.now() - t0) / 1000), '초');
    const state = () => evaluate('JSON.stringify({ view, step, slide: slideNo(), sub })');
    const check = async (label, file) => { console.log(label, await state()); if (shotDir && file) await shot(path.join(shotDir, file)); };

    await check('홈', 'home.jpg');
    const total = await evaluate('SLIDES.length');
    await evaluate("document.getElementById('start').click()");
    for (let n = 1; n <= total; n++) {
      if (n > 1) await key('ArrowRight');
      await sleep(n === 1 ? 8000 : 7000);
      // 방향키 단계가 있는 장면은 단계마다 확인
      const steps = await evaluate(`SLIDES[${n - 1}].steps || 1`);
      for (let k = 1; k < steps; k++) {
        await check(`  ${n}번 ${k}단계`, `s${n}a.jpg`);
        await key('ArrowRight'); await sleep(7000);
      }
      await check(`오른쪽 키로 ${n}`, `s${n}.jpg`);
      await shot(path.join(root, `thumbs/${n}.jpg`), 480);
    }
    await key('ArrowRight'); await sleep(500); await check('마지막에서 오른쪽 키');
    for (let i = 0; i < 40 && await evaluate('slideNo() > 1 || sub > 0'); i++) { await key('ArrowLeft'); await sleep(1200); await check('왼쪽 키', await evaluate('slideNo()') === 3 ? 'back3.jpg' : null); }
    await sleep(2000); await check('되돌아온 표지', 'back1.jpg');
    await key('Home'); await sleep(500); await check('Home 키');
    await evaluate("document.getElementById('open-settings').click()"); await sleep(1000); await check('발표 설정', 'settings.jpg');
    for (const n of [3, 11, 9, 13]) {
      await evaluate(`show('settings'); document.querySelectorAll('.card')[${n - 1}].click()`);
      await sleep(6000); await check(`목록에서 ${n}`, `jump${n}.jpg`);
    }
    await key('Home'); await sleep(500);
    await evaluate("document.getElementById('resume').click()"); await sleep(1500); await check('이어서 발표');
    await key('Home'); await sleep(500);
    await evaluate("document.getElementById('open-app').click()"); await sleep(6000); await check('TOC-APEX 접속', 'app.jpg');
    await evaluate("document.getElementById('app-home').click()"); await sleep(500); await check('앱에서 홈');
    await evaluate("document.getElementById('start').click()"); await sleep(1000); await key('ArrowRight'); await sleep(1500); await check('시작 모션 중 오른쪽 키', 'skip.jpg');
    console.log('오류:', errors.length ? errors.slice(0, 10) : '없음');
    await send('Browser.close');
    ws.close();
  } finally {
    proc.kill();
    await sleep(1500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
})().catch(e => { console.error(e.message); process.exit(1); });
