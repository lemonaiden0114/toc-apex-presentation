// ---------- 발표 프로그램 연결 ----------
    var bridge = {
      paused: false,
      manual: false,
      introTimers: [],
      send(msg) { parent.postMessage({ from: 'slides', ...msg }, '*'); },
      ready() {
        bridge.flush();           // 첫 화면을 미리 그려 시작할 때의 끊김을 줄임
        bridge.paused = true;
        bridge.send({ type: 'ready' });
      },
      // 진행 중인 모션을 즉시 끝 상태로
      flush() {
        bridge.manual = true;
        animate(performance.now() + 1e7);
        bridge.manual = false;
      },
      cover(dur) {
        const c1 = animState.cam1, c2 = animState.cam2;
        if (!c1 || !c2) return;
        animState.camAnim = {
          fromTarget: controls.target.clone(), toTarget: c2.target,
          fromR: c1.r, toR: c2.r, fromTheta: c1.theta, toTheta: c2.theta, fromPhi: c1.phi, toPhi: c2.phi,
          start: performance.now(), dur,
        };
      },
      showCoverText() {
        document.getElementById('hero-title').classList.add('visible');
        if (animState.step === 4) document.getElementById('next-page-wrap').classList.add('visible');
      },
      stopIntro() {
        bridge.introTimers.forEach(clearTimeout);
        bridge.introTimers = [];
      },
      // 모션 없이 원하는 단계로 이동 (단계를 하나씩 거치며 끝 상태를 적용)
      settle(target) {
        bridge.stopIntro();
        bridge.flush();
        const realTimeout = window.setTimeout;
        while (animState.step !== target) {
          const prev = animState.step;
          const next = prev + Math.sign(target - prev);
          const queue = [];
          window.setTimeout = (fn, ms) => { queue.push({ fn, ms }); return 0; };
          try { goToStep(next); } finally { window.setTimeout = realTimeout; }
          if (prev === 3 && next === 4) { bridge.cover(1); bridge.showCoverText(); }
          bridge.flush();
          queue.sort((x, y) => x.ms - y.ms).forEach(q => { q.fn(); bridge.flush(); });
        }
      },
      // 원본 파일의 시작 모션과 같은 순서
      intro() {
        bridge.settle(1);
        const at = (ms, fn) => bridge.introTimers.push(setTimeout(fn, ms));
        at(450, () => goToStep(2));
        at(1650, () => goToStep(3));
        at(2900, () => goToStep(4));
        at(4100, () => { bridge.cover(1250); at(450, () => bridge.showCoverText()); });
      },
    };

    window.addEventListener('message', (e) => {
      if (e.source !== parent) return;
      const { cmd, step } = e.data || {};
      if (cmd === 'pause') { bridge.paused = true; return; }
      if (cmd === 'resume') { bridge.paused = false; handleResize(); canvas.focus(); return; }
      if (cmd === 'intro') bridge.intro();
      else if (cmd === 'jump') {
        bridge.settle(step);
        if (step === 4) bridge.showCoverText();
      } else if (cmd === 'next') {
        if (animState.step < 4) { bridge.settle(4); bridge.showCoverText(); }   // 시작 모션 중에 누르면 건너뜀
        else { bridge.stopIntro(); goToStep(animState.step + 1); }
      } else if (cmd === 'prev') {
        if (animState.step > 4) goToStep(animState.step - 1);
      }
    });

    // 키는 모두 발표 프로그램이 처리
    window.addEventListener('keydown', (e) => {
      const keys = ['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', ' ', 'Home'];
      if (!keys.includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) bridge.send({ type: 'key', key: e.key });
    }, true);
