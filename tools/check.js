// 요청한 장면만 빠르게 점검합니다. 전체 23장을 넘기지 않습니다.
// 실행: node tools/check.js 11 14 [--shots 저장폴더] [--thumbs]
//   11 14   : 확인할 발표 번호(1부터). 번호마다 그 장면으로 바로 이동해 모션이 끝난 뒤 화면을 저장
//   --shots : 저장 폴더(없으면 화면 저장 안 함)
//   --thumbs: 확인한 장면의 썸네일(thumbs/N.jpg)도 갱신
// 단계가 있는 장면(SLIDES[n-1].steps)은 방향키 단계마다 저장합니다.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..');
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-check-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const shotDir = flag('--shots');
const withThumbs = args.includes('--thumbs');
const nums = args.filter((a, i) => /^\d+$/.test(a) && args[i - 1] !== '--shots').map(Number);
if (!nums.length) { console.error('확인할 번호를 적어 주세요. 예: node tools/check.js 11 14'); process.exit(1); }
const MOTION_WAIT = 4500; // 모션이 끝나기까지 기다리는 시간(ms). 전체 점검의 7~8초보다 짧게 둠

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
      const code = { ArrowRight: 39, ArrowLeft: 37, Home: 36 }[k];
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
      if (Date.now() - t0 > 240000) throw new Error('준비 시간 초과\n' + errors.join('\n'));
      await sleep(1000);
    }
    if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
    const total = await evaluate('SLIDES.length');
    for (const n of nums) {
      if (n < 1 || n > total) { console.log(`${n}번: 없는 번호입니다 (1~${total})`); continue; }
      // 설정 화면의 썸네일 목록으로 바로 이동 (전체를 넘기지 않음)
      await evaluate(`show('settings'); document.querySelectorAll('.card')[${n - 1}].click()`);
      await sleep(MOTION_WAIT);
      const steps = await evaluate(`SLIDES[${n - 1}].steps || 1`);
      const state = () => evaluate('JSON.stringify({ view, slide: slideNo(), sub })');
      for (let k = 0; k < steps; k++) {
        if (k > 0) { await key('ArrowRight'); await sleep(MOTION_WAIT); }
        console.log(`${n}번 ${k + 1}/${steps}단계`, await state());
        // headless는 첫 캡처에 이전 프레임이 찍힐 수 있어 한 번 버림
        if (shotDir || withThumbs) { await send('Page.captureScreenshot'); await sleep(500); }
        if (shotDir) await shot(path.join(shotDir, `n${n}-${k + 1}.jpg`));
      }
      if (withThumbs) await shot(path.join(root, `thumbs/${n}.jpg`), 480);
    }
    console.log('오류:', errors.length ? errors.slice(0, 10) : '없음');
    await send('Browser.close');
    ws.close();
  } finally {
    proc.kill();
    await sleep(1500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
})().catch(e => { console.error(e.message); process.exit(1); });
