// 원본 두 파일을 읽어 발표 프로그램용 slides.html, app.html을 만듭니다. 원본은 수정하지 않습니다.
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..');
const src = path.join(out, '..');

function patch(text, find, replace, label) {
  const n = text.split(find).length - 1;
  if (n !== 1) throw new Error(`원본 구조가 바뀌어 연결할 수 없습니다: ${label} (${n}곳 발견)`);
  return text.replace(find, () => replace);
}
const read = f => fs.readFileSync(path.join(src, f), 'utf8').replace(/\r\n/g, '\n');

// ---------- 슬라이드 ----------
let s = read('toc-apex-presentation.html');
s = patch(s, 'function animate(now) {\n      requestAnimationFrame(animate);',
  `function animate(now) {
      if (!bridge.manual) {
        requestAnimationFrame(animate);
        if (bridge.paused) return;
      }`, '슬라이드 animate');
s = patch(s, 'animState.step = next;', "animState.step = next;\n      bridge.send({ type: 'step', step: next });", '슬라이드 goToStep');

// 우측 하단 버튼도 발표 프로그램이 처리 (장면 순서를 한 곳에서 관리)
s = patch(s, "document.getElementById('btn-next-page').onclick = () => goToStep(animState.step + 1);",
  "document.getElementById('btn-next-page').onclick = () => bridge.send({ type: 'key', key: 'ArrowRight' });", '다음 버튼');

// 자동 시작 모션은 '발표 시작'을 눌렀을 때만 재생
const a = s.indexOf('// Auto-play sequence:');
const b = s.indexOf('} catch (err) {', a);
if (a < 0 || b < 0) throw new Error('원본 구조가 바뀌어 연결할 수 없습니다: 시작 모션');
s = s.slice(0, a) + 'bridge.ready();\n      ' + s.slice(b);
s = patch(s, "loadingText.textContent = '모델 로딩 중 오류가 발생했습니다: ' + err.message;",
  "loadingText.textContent = '모델 로딩 중 오류가 발생했습니다: ' + err.message;\n        bridge.send({ type: 'error', message: err.message });", '슬라이드 오류');

s = patch(s, '    init();\n  </script>', `    ${fs.readFileSync(path.join(__dirname, 'bridge-slides.js'), 'utf8')}
    init();
  </script>`, '슬라이드 init');
// 표지 문구 (발표용)
s = patch(s, '<div class="hero-sub">AI 기반 양방향 에너지 교환</div>\n      <div class="hero-main">디지털 트윈 플랫폼<br /><span class="brand">TOC-APEX</span></div>',
  '<div class="hero-sub">에너지 국가실증연구단지 실증연구동(TOC)</div>\n      <div class="hero-main">에너지 제어 플랫폼<br /><span class="brand">TOC-APEX</span></div>', '표지 제목');
s = patch(s, '<div class="team-title">팀 지원(7조)</div>', '<div class="team-title">건축IT융합전공 졸업프로젝트 팀 지원(7조)</div>', '표지 팀명');
fs.writeFileSync(path.join(out, 'slides.html'), s);

// ---------- TOC-APEX ----------
let t = read('toc-apex.html');
t = patch(t, 'function animate(now) {\n    requestAnimationFrame(animate);',
  'function animate(now) {\n    requestAnimationFrame(animate);\n    if (window.__paused) return;', '앱 animate');
t = patch(t, '\n  loadEmbeddedModel();\n', '\n' + fs.readFileSync(path.join(__dirname, 'bridge-app.js'), 'utf8') + '\n', '앱 시작');
fs.writeFileSync(path.join(out, 'app.html'), t);
console.log('완료: slides.html, app.html');
