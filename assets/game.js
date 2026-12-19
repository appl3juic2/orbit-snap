/* =====================================================================
   ORBIT SNAP — assets/game.js
   회전하는 네온 궤도 위 펄스가 타깃 아크에 겹치는 순간 1탭으로 스냅하는
   리듬·타이밍 아케이드 (Canvas 2D, 60fps)

   구조
   - MONETIZATION : 수익화 설정 단일 관리 지점 (쿠팡 파트너스 / AdSense / AdFit)
   - Audio        : Web Audio API 합성 효과음 (펜타토닉 계단 음계 · 음소거 토글)
   - Game         : 상태머신(title → playing → dying → over), 판정·연출·등급
   ===================================================================== */
(function () {
  'use strict';

  /* ===================================================================
     1. 수익화 설정 — 여기만 고치면 됩니다.
     =================================================================== */
  var MONETIZATION = {
    coupang: {
      enabled: true,
      affiliateId: 'AF7326873',
      // 결과 화면 하단 추천 카드 (여러 개면 매판 무작위로 하나 노출)
      products: [
        {
          title: 'TECNONEXO 무선 블루투스 이어폰',
          desc: '커널형 블루투스 5.4 · 저지연 모드. 소리 켜고 하면 박자가 더 잘 들려요.',
          thumb: '♫',
          link: 'https://link.coupang.com/a/jdnL8EjeTY'
        }
      ],
      disclosure:
        '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.'
    },
    // Google AdSense: 심사 통과 후 enabled: true, client/slot 입력
    adsense: { enabled: false, client: '', slot: '' },
    // Kakao AdFit: 심사 통과 후 enabled: true, unit 입력
    adfit: { enabled: false, unit: '' }
  };

  /* ===================================================================
     2. 유틸
     =================================================================== */
  var TAU = Math.PI * 2, PI = Math.PI;
  var $ = function (id) { return document.getElementById(id); };
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function wrap(a) { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function fmtMult(m) { return String(m).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''); }
  function rgba(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ===================================================================
     3. 난이도 · 등급
     =================================================================== */
  var PERFECT_RATIO = 0.45;

  // 콤보가 오를수록 한 바퀴 시간은 짧아지고(빠르게), 아크 반각은 좁아진다
  // 최고 난이도에서도 GOOD ±45ms 안팎(스킬 플레이어가 30~40콤보까지 노릴 수 있는 완만한 곡선)
  function periodFor(combo) { return Math.max(0.95, 1.9 - combo * 0.03); }
  function halfFor(combo) { return Math.max(0.30, 0.46 - combo * 0.006); }
  // 3콤보마다 +0.25배 (최대 ×5.0)
  function multFor(combo) { return 1 + Math.min(16, Math.floor(combo / 3)) * 0.25; }

  var RANKS = [
    { min: 22000, rank: 'SSS+', note: '이 기록은 반칙 아닌가요?' },
    { min: 13000, rank: 'SSS', note: '전설 등극. 인정합니다.' },
    { min: 8500, rank: 'SS', note: '궤도를 지배하는 손' },
    { min: 5500, rank: 'S', note: '이건 재능입니다' },
    { min: 3600, rank: 'A', note: '타이밍 감각 상위권' },
    { min: 2300, rank: 'B', note: '꽤 정확한데?' },
    { min: 1500, rank: 'C', note: '리듬이 붙고 있어' },
    { min: 850, rank: 'D', note: '감을 잡아가고 있어' },
    { min: 400, rank: 'E', note: '조금만 더!' },
    { min: 0, rank: 'F', note: '손가락이 아직 준비 안 됐어' }
  ];

  function rankOf(score) {
    for (var i = 0; i < RANKS.length; i++) {
      if (score >= RANKS[i].min) return RANKS[i];
    }
    return RANKS[RANKS.length - 1];
  }
  function rankProgress(score) {
    for (var i = 0; i < RANKS.length; i++) {
      if (score >= RANKS[i].min) {
        if (i === 0) return 1;
        var cur = RANKS[i], next = RANKS[i - 1];
        return clamp((score - cur.min) / (next.min - cur.min), 0, 1);
      }
    }
    return 0;
  }
  function isTopRank(r) { return r === 'S' || r === 'SS' || r === 'SSS' || r === 'SSS+'; }

  /* ===================================================================
     4. 저장 (최고 기록 · 사운드)
     =================================================================== */
  var STORE = { best: 'orbitsnap.best.v1', sound: 'orbitsnap.sound.v1' };

  function loadBest() {
    try {
      var raw = localStorage.getItem(STORE.best);
      if (!raw) return null;
      var v = JSON.parse(raw);
      if (v && typeof v.score === 'number' && isFinite(v.score)) return v;
    } catch (e) { /* 저장소를 못 쓰는 환경 */ }
    return null;
  }
  function saveBest(rec) {
    try { localStorage.setItem(STORE.best, JSON.stringify(rec)); } catch (e) {}
  }
  function loadSound() {
    try { return localStorage.getItem(STORE.sound) !== '0'; } catch (e) { return true; }
  }
  function saveSound(on) {
    try { localStorage.setItem(STORE.sound, on ? '1' : '0'); } catch (e) {}
  }

  /* ===================================================================
     5. 오디오 — Web Audio API 합성
     =================================================================== */
  var Audio = {
    ctx: null,
    master: null,
    noiseBuf: null,
    muted: !loadSound(),
    ready: false,
    NOTE: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0],

    init: function () {
      if (this.ctx) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
        var len = Math.floor(this.ctx.sampleRate * 0.5);
        var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        var d = buf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        this.noiseBuf = buf;
        this.ready = true;
      } catch (e) { this.ready = false; }
    },

    resume: function () {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch (e) {}
      }
    },

    setMuted: function (m) {
      this.muted = m;
      saveSound(!m);
      if (this.master && this.ctx) {
        var t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(m ? 0 : 0.5, t, 0.02);
      }
    },

    tone: function (o) {
      if (!this.ready) return;
      var c = this.ctx, t0 = c.currentTime + (o.when || 0), dur = o.dur || 0.2;
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, o.freq), t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      var vol = o.gain == null ? 0.2 : o.gain;
      var atk = o.attack == null ? 0.006 : o.attack;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + dur + 0.05);
      osc.onended = function () { try { g.disconnect(); } catch (e) {} };
    },

    noise: function (o) {
      if (!this.ready || !this.noiseBuf) return;
      var c = this.ctx, t0 = c.currentTime + (o.when || 0), dur = o.dur || 0.3;
      var src = c.createBufferSource(); src.buffer = this.noiseBuf;
      var f = c.createBiquadFilter();
      f.type = o.filter || 'lowpass';
      f.frequency.setValueAtTime(o.freq || 1200, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t0 + dur);
      var g = c.createGain();
      var vol = o.gain == null ? 0.15 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    },

    start: function () {
      this.resume();
      this.tone({ type: 'sine', freq: 392, to: 784, dur: 0.18, gain: 0.16 });
      this.tone({ type: 'triangle', freq: 784, to: 1175, dur: 0.22, gain: 0.09, when: 0.08 });
    },

    // 콤보가 오르면 펜타토닉 계단 음계로 한 칸씩 올라간다
    hit: function (step, perfect) {
      var n = this.NOTE[Math.min(Math.max(0, step), this.NOTE.length - 1)];
      if (perfect) {
        this.tone({ type: 'triangle', freq: n, dur: 0.2, gain: 0.2 });
        this.tone({ type: 'sine', freq: n * 2, dur: 0.34, gain: 0.13, attack: 0.004 });
        this.tone({ type: 'sine', freq: n * 1.5, dur: 0.2, gain: 0.07, when: 0.012 });
        this.tone({ type: 'sine', freq: n * 3, dur: 0.16, gain: 0.045, when: 0.02 });
      } else {
        this.tone({ type: 'triangle', freq: n, dur: 0.18, gain: 0.18 });
        this.tone({ type: 'sine', freq: n * 2, dur: 0.12, gain: 0.05 });
      }
    },

    milestone: function () {
      this.tone({ type: 'sine', freq: 1046.5, dur: 0.14, gain: 0.1, when: 0.06 });
      this.tone({ type: 'sine', freq: 1567.98, dur: 0.24, gain: 0.1, when: 0.13 });
    },

    fail: function () {
      this.tone({ type: 'sawtooth', freq: 240, to: 70, dur: 0.45, gain: 0.2 });
      this.tone({ type: 'square', freq: 120, to: 52, dur: 0.5, gain: 0.08, when: 0.02 });
      this.noise({ dur: 0.32, gain: 0.16, filter: 'lowpass', freq: 1400, to: 200 });
    }
  };

  /* ===================================================================
     6. DOM · 캔버스 · 레이아웃
     =================================================================== */
  var el = {
    app: $('app'), canvas: $('game'), hud: $('hud'),
    hudScore: $('hud-score'), hudRank: $('hud-rank'), hudBest: $('hud-best'),
    title: $('screen-title'), over: $('screen-over'),
    bestLine: $('best-line'), bestText: $('best-text'),
    btnStart: $('btn-start'), btnAgain: $('btn-again'), btnShare: $('btn-share'),
    callout: $('callout'), toast: $('toast'),
    rankLetter: $('rank-letter'), rankNote: $('rank-note'), newRecord: $('new-record'),
    overScore: $('over-score'), overCombo: $('over-combo'), overPerfect: $('over-perfect'),
    overReason: $('over-reason'), bestCompare: $('best-compare'), overBest: $('over-best'),
    affiliateCard: $('affiliate-card'), affiliateLink: $('affiliate-link'),
    affiliateThumb: $('affiliate-thumb'), affiliateTitle: $('affiliate-title'),
    affiliateDesc: $('affiliate-desc'), affiliateDisclosure: $('affiliate-disclosure'),
    adSlot: $('ad-slot-infeed')
  };

  var cv = el.canvas;
  var ctx = cv.getContext('2d');
  var W = 0, H = 0, dpr = 1;
  var L = { cx: 0, cy: 0, R: 150, rw: 12 };
  var bgCanvas = null;

  var COLORS = {
    cyan: '#7df9ff',
    emerald: '#3dffb2',
    gold: '#ffd166',
    danger: '#ff4d6d'
  };

  function resize() {
    W = window.innerWidth || 390;
    H = window.innerHeight || 844;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    L.cx = W / 2;
    L.cy = H * 0.5;
    L.R = clamp(Math.min(W * 0.385, H * 0.305), 96, 330);
    L.rw = clamp(L.R * 0.085, 9, 20);
    buildBg();
    // 판정 콜아웃은 링 바로 위에 오도록
    el.callout.style.top = Math.max(92, L.cy - L.R - 48) + 'px';
  }

  function buildBg() {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W));
    c.height = Math.max(1, Math.round(H));
    var g = c.getContext('2d');
    g.fillStyle = '#050608';
    g.fillRect(0, 0, W, H);
    var gr = g.createRadialGradient(L.cx, L.cy, 0, L.cx, L.cy, Math.max(W, H) * 0.72);
    gr.addColorStop(0, 'rgba(16,42,42,0.78)');
    gr.addColorStop(0.42, 'rgba(9,17,22,0.5)');
    gr.addColorStop(1, 'rgba(4,5,7,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);

    // 별가루
    var n = Math.round((W * H) / 16000);
    for (var i = 0; i < n; i++) {
      var x = Math.random() * W, y = Math.random() * H;
      var r = Math.random() < 0.86 ? Math.random() * 1.1 + 0.3 : Math.random() * 1.6 + 0.8;
      var a = Math.random() * 0.3 + 0.05;
      g.fillStyle = 'rgba(190,232,240,' + a.toFixed(3) + ')';
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }

    // 아주 옅은 동심원
    g.strokeStyle = 'rgba(255,255,255,0.022)';
    g.lineWidth = 1;
    var ks = [1.55, 2.05];
    for (var k = 0; k < ks.length; k++) {
      g.beginPath(); g.arc(L.cx, L.cy, L.R * ks[k], 0, TAU); g.stroke();
    }
    bgCanvas = c;
  }

  /* ===================================================================
     7. 게임 상태
     =================================================================== */
  var G = {
    state: 'title',
    t: 0,
    score: 0, combo: 0, maxCombo: 0, perfects: 0, goods: 0,
    targetAngle: -PI / 2, half: 0.44, dir: 1, prog: 0, omega: 0, period: 1.9,
    particles: [], shocks: [], ringFlash: null,
    shake: 0, flash: 0, flashColor: COLORS.danger,
    reason: '', deathT: 0, overAt: 0, failTint: false,
    centerPop: 0,
    best: loadBest(),
    lastRun: null
  };

  /* ===================================================================
     8. HUD · 콜아웃 · 토스트
     =================================================================== */
  function updateHud() {
    el.hudScore.textContent = fmt(G.score);
    var rk = rankOf(G.score).rank;
    if (el.hudRank.textContent !== rk) {
      el.hudRank.textContent = rk;
      el.hudRank.classList.toggle('is-top', isTopRank(rk));
    }
    el.hudBest.textContent = (G.best && G.best.score > 0) ? fmt(G.best.score) : '—';
  }

  function renderTitleBest() {
    if (G.best && G.best.score > 0) {
      el.bestLine.hidden = false;
      el.bestText.textContent = fmt(G.best.score) + ' · ' + G.best.rank +
        (G.best.combo ? ' · 콤보 ' + G.best.combo : '');
    } else {
      el.bestLine.hidden = true;
    }
    el.hudBest.textContent = (G.best && G.best.score > 0) ? fmt(G.best.score) : '—';
  }

  function callout(main, sub, kind) {
    var c = el.callout;
    c.className = 'callout';
    c.innerHTML = '<b>' + main + '</b>' + (sub ? '<span>' + sub + '</span>' : '');
    void c.offsetWidth; // 애니메이션 재시작
    c.classList.add('show');
    if (kind) c.classList.add('is-' + kind);
  }

  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 2200);
  }

  var calloutTimer = null;
  function clearCalloutSoon() {
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(function () { el.callout.className = 'callout'; }, 1300);
  }

  /* ===================================================================
     9. 게임 흐름
     =================================================================== */
  function startRun() {
    if (G.state !== 'title' && G.state !== 'over') return;
    if (document.activeElement && document.activeElement.blur) {
      try { document.activeElement.blur(); } catch (e) {}
    }
    Audio.resume();
    Audio.start();

    G.state = 'playing';
    G.t = 0; G.score = 0; G.combo = 0; G.maxCombo = 0; G.perfects = 0; G.goods = 0;
    G.particles.length = 0; G.shocks.length = 0; G.ringFlash = null;
    G.shake = 0; G.flash = 0; G.failTint = false; G.reason = ''; G.deathT = 0;
    G.centerPop = 0;

    // 첫 아크는 12시 방향, 시계 방향으로 약 0.95초 뒤 도착
    G.dir = 1;
    G.targetAngle = -PI / 2;
    G.half = halfFor(0);
    G.period = periodFor(0);
    G.omega = TAU / G.period;
    G.prog = -Math.min(5.2, G.omega * 0.95);

    el.title.hidden = true;
    el.over.hidden = true;
    el.hud.classList.add('on');
    el.hud.setAttribute('aria-hidden', 'false');
    updateHud();
    callout('READY', '펄스가 아크에 겹치는 순간 탭', 'ready');
    clearCalloutSoon();
  }

  function nextTarget() {
    var prev = G.targetAngle;
    var a = prev + PI;
    for (var i = 0; i < 14; i++) {
      a = Math.random() * TAU;
      if (Math.abs(wrap(a - prev)) > 0.95) break;
    }
    var combo = G.combo; // 방금 성공해서 올라간 콤보
    var dir = G.dir;
    if (combo >= 5 && Math.random() < 0.34) dir = -dir; // 5콤보부터 가끔 역방향
    G.dir = dir;
    G.targetAngle = a;
    G.half = halfFor(combo);
    G.period = periodFor(combo);
    G.omega = TAU / G.period;
    var leadTime = clamp(0.95 - combo * 0.012, 0.56, 0.95);
    var leadAngle = Math.min(5.2, G.omega * leadTime);
    G.prog = -leadAngle;
  }

  function snap() {
    if (G.state !== 'playing') return;
    var absd = Math.abs(G.prog);
    if (absd > G.half) { fail('miss'); return; }

    var isPerfect = absd <= G.half * PERFECT_RATIO;
    var mult = multFor(G.combo);
    var gain = Math.round((isPerfect ? 160 : 100) * mult);
    G.score += gain;
    G.combo += 1;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    if (isPerfect) G.perfects++; else G.goods++;
    G.centerPop = 1;

    var col = isPerfect ? COLORS.gold : COLORS.emerald;
    spawnBurst(G.targetAngle, col, isPerfect ? 26 : 14, isPerfect);
    G.shocks.push({
      r: L.R, r0: L.R, life: 0.5, max: 0.5, color: col,
      grow: L.R * (isPerfect ? 1.5 : 1.0), lw: isPerfect ? 3 : 2
    });
    G.ringFlash = {
      life: 0.32, max: 0.32, angle: G.targetAngle, half: G.half,
      color: isPerfect ? COLORS.gold : '#d7fff0'
    };
    G.flash = Math.max(G.flash, isPerfect ? 0.1 : 0.05);
    G.flashColor = col;
    G.shake = Math.max(G.shake, isPerfect ? 4 : 2.2);

    var milestone = (G.combo % 5 === 0);
    Audio.hit(G.combo - 1, isPerfect);
    if (milestone) Audio.milestone();

    var sub = milestone
      ? 'COMBO ' + G.combo + ' · SPEED UP'
      : '+' + fmt(gain) + ' · ×' + fmtMult(mult);
    if (isPerfect) callout('PERFECT', sub, 'perfect');
    else callout('GOOD', sub, 'good');
    clearCalloutSoon();

    nextTarget();
    updateHud();
  }

  function fail(reason) {
    if (G.state !== 'playing') return;
    G.state = 'dying';
    G.reason = reason;
    G.deathT = 0;
    G.failTint = true;
    G.shake = 15;
    G.flash = 0.5;
    G.flashColor = COLORS.danger;
    Audio.fail();
    var a = G.targetAngle + G.dir * G.prog;
    spawnBurst(a, COLORS.danger, 30, false, true);
    G.shocks.push({
      r: L.R, r0: L.R, life: 0.6, max: 0.6, color: COLORS.danger,
      grow: L.R * 1.3, lw: 3
    });
    callout('MISS', reason === 'timeout' ? '아크를 놓쳤어' : '타이밍이 벗어났어', 'miss');
    clearCalloutSoon();
  }

  function showOver() {
    G.state = 'over';
    G.overAt = Date.now();

    var sc = G.score;
    var rk = rankOf(sc);
    el.rankLetter.textContent = rk.rank;
    el.rankLetter.className = 'rank' + (isTopRank(rk.rank) ? ' is-top' : '');
    el.rankNote.textContent = rk.note;
    el.overReason.textContent = G.reason === 'timeout'
      ? '시간 초과 — 펄스가 아크를 지나갔어요'
      : '판정 실패 — 아크 밖에서 탭했어요';
    el.overScore.textContent = fmt(sc);
    el.overCombo.textContent = String(G.maxCombo);
    el.overPerfect.textContent = G.perfects + ' / ' + (G.perfects + G.goods);

    var prev = G.best;
    var isNew = sc > 0 && (!prev || sc > prev.score);
    el.newRecord.hidden = !isNew;
    if (isNew) {
      G.best = { score: sc, combo: G.maxCombo, rank: rk.rank, perfects: G.perfects, at: Date.now() };
      saveBest(G.best);
    }
    if (prev && prev.score > 0) {
      el.bestCompare.textContent = 'BEST ' + fmt(prev.score) + ' · ' + prev.rank + '  →  ' +
        (isNew ? 'NEW ' + fmt(sc) + ' · ' + rk.rank : fmt(sc) + ' · ' + rk.rank);
    } else {
      el.bestCompare.textContent = sc > 0 ? '첫 기록 등록 완료' : '';
    }
    el.overBest.textContent = (G.best && G.best.score > 0)
      ? fmt(G.best.score) + '점 · ' + G.best.rank
      : '—';

    G.lastRun = {
      score: sc, maxCombo: G.maxCombo, perfects: G.perfects,
      rank: rk.rank, reason: G.reason
    };

    renderAffiliate();
    renderAds();

    el.hud.classList.remove('on');
    el.hud.setAttribute('aria-hidden', 'true');
    el.over.hidden = false;
    var scroll = el.over.querySelector('.over-scroll');
    if (scroll) scroll.scrollTop = 0;
    renderTitleBest();
  }

  /* ===================================================================
     10. 연출 효과 (파티클 · 충격파)
     =================================================================== */
  function spawnBurst(angle, color, count, big, radialOut) {
    var cx = L.cx, cy = L.cy, R = L.R;
    var x0 = cx + Math.cos(angle) * R, y0 = cy + Math.sin(angle) * R;
    var tx = -Math.sin(angle), ty = Math.cos(angle);
    var palette = [color, '#ffffff'];
    if (color === COLORS.gold) palette.push('#ffe9a8');
    if (color === COLORS.emerald) palette.push('#b9ffe6');
    if (color === COLORS.danger) palette.push('#ff9aae');
    var scale = Math.max(0.7, R / 220);
    for (var i = 0; i < count; i++) {
      var spread = rand(-1, 1);
      var outSp = radialOut ? rand(0.6, 1.4) : rand(0.35, 1.05);
      var speed = rand(90, big ? 520 : 380) * scale * outSp;
      var ang = angle + spread * 1.15;
      var vx = Math.cos(ang) * speed + tx * rand(-160, 160) * scale;
      var vy = Math.sin(ang) * speed + ty * rand(-160, 160) * scale;
      var maxLife = rand(0.35, big ? 0.9 : 0.7);
      G.particles.push({
        x: x0 + rand(-4, 4), y: y0 + rand(-4, 4),
        vx: vx, vy: vy, life: maxLife, max: maxLife,
        size: rand(1.4, big ? 4.2 : 3.2) * (R / 220),
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  }

  /* ===================================================================
     11. 업데이트
     =================================================================== */
  function update(dt) {
    if (G.state === 'playing') {
      G.t += dt;
      G.prog += G.omega * dt;
      if (G.prog >= G.half) fail('timeout');
    } else if (G.state === 'dying') {
      G.deathT += dt;
      if (G.deathT >= 0.85) showOver();
    }

    var i, p, s;
    for (i = G.particles.length - 1; i >= 0; i--) {
      p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      var drag = Math.exp(-2.4 * dt);
      p.vx *= drag; p.vy *= drag;
    }
    for (i = G.shocks.length - 1; i >= 0; i--) {
      s = G.shocks[i];
      s.life -= dt;
      if (s.life <= 0) { G.shocks.splice(i, 1); continue; }
      s.r = s.r0 + s.grow * (1 - s.life / s.max);
    }
    if (G.ringFlash) {
      G.ringFlash.life -= dt;
      if (G.ringFlash.life <= 0) G.ringFlash = null;
    }
    if (G.shake > 0.05) G.shake *= Math.exp(-7 * dt); else G.shake = 0;
    if (G.flash > 0.001) G.flash *= Math.exp(-6 * dt); else G.flash = 0;
    if (G.centerPop > 0) G.centerPop = Math.max(0, G.centerPop - dt * 5);
  }

  /* ===================================================================
     12. 렌더링
     =================================================================== */
  function drawDiamond(x, y, sz, fill) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(PI / 4);
    ctx.fillStyle = fill;
    ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
    ctx.restore();
  }

  function drawOrbit(t) {
    var cx = L.cx, cy = L.cy, R = L.R, rw = L.rw;

    // 아주 옅은 궤도 트랙
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = rw * 2.3;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();

    // 메인 링
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();

    // 눈금 (천천히 회전)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.045);
    for (var i = 0; i < 48; i++) {
      var major = i % 4 === 0;
      var a = (i / 48) * TAU;
      var r1 = R + rw * 1.5;
      var r2 = r1 + (major ? rw * 1.05 : rw * 0.5);
      ctx.strokeStyle = major ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();

    // 안쪽 점선 궤도
    ctx.save();
    ctx.strokeStyle = 'rgba(125,249,255,0.10)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 9]);
    ctx.lineDashOffset = -t * 8;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.86, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function drawArcSet(angle, half, t, am) {
    var cx = L.cx, cy = L.cy, R = L.R, rw = L.rw;
    var a0 = angle - half, a1 = angle + half;
    var breathe = reduceMotion ? 1 : (0.82 + 0.18 * Math.sin(t * 6.5));

    ctx.save();
    ctx.lineCap = 'round';

    // 바깥 글로우
    ctx.strokeStyle = 'rgba(61,255,178,' + (0.14 * am).toFixed(3) + ')';
    ctx.lineWidth = rw * 2.9;
    ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();

    // 메인 에메랄드 아크
    ctx.strokeStyle = 'rgba(61,255,178,' + (0.95 * am * breathe).toFixed(3) + ')';
    ctx.shadowColor = 'rgba(61,255,178,' + (0.8 * am).toFixed(3) + ')';
    ctx.shadowBlur = 22;
    ctx.lineWidth = rw;
    ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
    ctx.shadowBlur = 0;

    // 안쪽 밝은 선
    var inset = Math.min(0.02, half * 0.2);
    ctx.strokeStyle = 'rgba(225,255,244,' + (0.75 * am).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.5, rw * 0.2);
    ctx.beginPath(); ctx.arc(cx, cy, R, a0 + inset, a1 - inset); ctx.stroke();

    // PERFECT 존 (가운데 골드 아크)
    var ph = half * PERFECT_RATIO;
    ctx.strokeStyle = 'rgba(255,209,102,' + (0.95 * am).toFixed(3) + ')';
    ctx.shadowColor = 'rgba(255,209,102,' + (0.7 * am).toFixed(3) + ')';
    ctx.shadowBlur = 8;
    ctx.lineWidth = Math.max(2, rw * 0.42);
    ctx.beginPath(); ctx.arc(cx, cy, R, angle - ph, angle + ph); ctx.stroke();
    ctx.shadowBlur = 0;

    // 중앙 노치
    var c = Math.cos(angle), s = Math.sin(angle);
    ctx.strokeStyle = 'rgba(255,228,160,' + (0.95 * am).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + c * (R - rw * 1.25), cy + s * (R - rw * 1.25));
    ctx.lineTo(cx + c * (R + rw * 1.7), cy + s * (R + rw * 1.7));
    ctx.stroke();

    // 양끝 다이아몬드
    var e = Math.max(3, rw * 0.48);
    drawDiamond(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R, e, 'rgba(170,255,225,' + (0.95 * am).toFixed(3) + ')');
    drawDiamond(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R, e, 'rgba(170,255,225,' + (0.95 * am).toFixed(3) + ')');

    ctx.restore();
  }

  function drawPulseAt(angle, dir, t, opts) {
    var cx = L.cx, cy = L.cy, R = L.R, rw = L.rw;
    opts = opts || {};
    var col = opts.color || COLORS.cyan;

    // 잔상 트레일
    var trailLen = opts.trailLen == null ? 0.9 : opts.trailLen;
    if (trailLen > 0.01) {
      var slices = 14;
      ctx.save();
      ctx.lineCap = 'round';
      for (var i = 0; i < slices; i++) {
        var f0 = i / slices, f1 = (i + 1) / slices;
        var near = angle - dir * f0 * trailLen;
        var far = angle - dir * f1 * trailLen;
        var k = 1 - f0;
        ctx.strokeStyle = rgba(col, (0.03 + 0.30 * k * k).toFixed(3));
        ctx.lineWidth = rw * (0.25 + 0.85 * k);
        ctx.beginPath();
        ctx.arc(cx, cy, R, Math.min(far, near), Math.max(far, near));
        ctx.stroke();
      }
      ctx.restore();
    }

    var x = cx + Math.cos(angle) * R, y = cy + Math.sin(angle) * R;

    // 글로우
    var gr = ctx.createRadialGradient(x, y, 0, x, y, rw * 3.4);
    gr.addColorStop(0, rgba(col, 0.55));
    gr.addColorStop(0.35, rgba(col, 0.2));
    gr.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(x, y, rw * 3.4, 0, TAU); ctx.fill();

    // 헤일로 링
    ctx.strokeStyle = rgba(col, 0.55);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, rw * 1.18 + (reduceMotion ? 0 : Math.sin(t * 8) * 0.5), 0, TAU);
    ctx.stroke();

    // 코어
    var coreR = rw * (opts.inArc ? 0.62 : 0.5);
    ctx.shadowColor = rgba(col, 0.95);
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, coreR, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;

    // 림
    ctx.strokeStyle = rgba(col, 1);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, rw * 0.82, 0, TAU); ctx.stroke();
  }

  function drawAttract(t) {
    var tgt = -PI / 2;
    drawArcSet(tgt, 0.34, t, 0.9);
    var a = tgt - 2.2 + ((t * 0.95) % TAU);
    drawPulseAt(a, 1, t, { color: COLORS.cyan, inArc: false, trailLen: 0.9 });
  }

  function drawTarget(t) {
    drawArcSet(G.targetAngle, G.half, t, 1);
  }

  function drawPulse(t) {
    var a = G.targetAngle + G.dir * G.prog;
    var col = COLORS.cyan, inArc = false;
    if (G.state === 'playing') {
      var absd = Math.abs(G.prog);
      inArc = absd <= G.half;
      if (inArc) col = absd <= G.half * PERFECT_RATIO ? '#ffe08a' : '#b9ffe6';
    } else if (G.state === 'dying' || G.state === 'over') {
      col = COLORS.danger;
      inArc = true;
    }
    var trailLen = clamp(G.omega * 0.24, 0.55, 2.0);
    drawPulseAt(a, G.dir, t, { color: col, inArc: inArc, trailLen: trailLen });
  }

  function drawCenter(t) {
    var cx = L.cx, cy = L.cy, R = L.R;
    var rk = rankOf(G.score);
    var prog = rankProgress(G.score);
    var top = isTopRank(rk.rank);
    var ringR = R * 0.58;

    // 현재 등급까지의 진행 링
    ctx.save();
    ctx.lineWidth = Math.max(2.5, R * 0.012);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.arc(cx, cy, ringR, 0, TAU); ctx.stroke();
    if (prog > 0.001) {
      ctx.strokeStyle = top ? 'rgba(255,209,102,0.9)' : 'rgba(61,255,178,0.85)';
      ctx.shadowColor = top ? 'rgba(255,209,102,0.6)' : 'rgba(61,255,178,0.55)';
      ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(cx, cy, ringR, -PI / 2, -PI / 2 + TAU * prog); ctx.stroke();
    }
    ctx.restore();

    var fontSize = Math.round(R * 0.5);
    var pop = G.centerPop || 0;
    var scale = 1 + pop * 0.1;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    ctx.font = '700 ' + fontSize + 'px Syncopate, "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillStyle = G.combo > 0 ? '#f2f6fb' : 'rgba(238,242,246,0.28)';
    if (G.combo > 0) {
      ctx.shadowColor = 'rgba(125,249,255,0.45)';
      ctx.shadowBlur = 20;
    }
    ctx.fillText(String(G.combo), 0, fontSize * 0.03);
    ctx.shadowBlur = 0;

    ctx.font = '600 ' + Math.max(10, Math.round(R * 0.088)) + 'px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(138,143,156,0.95)';
    ctx.fillText('C O M B O', 0, -fontSize * 0.68);

    ctx.font = '600 ' + Math.max(13, Math.round(R * 0.12)) + 'px "IBM Plex Mono", monospace';
    ctx.fillStyle = COLORS.gold;
    ctx.fillText('×' + fmtMult(multFor(G.combo)), 0, fontSize * 0.74);

    ctx.restore();
  }

  function drawEffects() {
    var i, p, s;
    for (i = 0; i < G.particles.length; i++) {
      p = G.particles[i];
      var k = p.life / p.max;
      ctx.globalAlpha = Math.max(0, Math.min(1, k));
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.3, p.size * (0.4 + 0.6 * k)), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < G.shocks.length; i++) {
      s = G.shocks[i];
      var kk = Math.max(0, s.life / s.max);
      ctx.strokeStyle = rgba(s.color, (0.55 * kk * kk).toFixed(3));
      ctx.lineWidth = s.lw * (0.5 + 0.5 * kk);
      ctx.beginPath(); ctx.arc(L.cx, L.cy, s.r, 0, TAU); ctx.stroke();
    }

    if (G.ringFlash) {
      var rf = G.ringFlash;
      var a = Math.max(0, rf.life / rf.max);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(rf.color, (0.85 * a).toFixed(3));
      ctx.lineWidth = L.rw * (1 + 0.9 * (1 - a));
      ctx.beginPath();
      ctx.arc(L.cx, L.cy, L.R, rf.angle - rf.half * 1.15, rf.angle + rf.half * 1.15);
      ctx.stroke();
      ctx.restore();
    }
  }

  function render(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);

    ctx.save();
    if (G.shake > 0.1) {
      ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
    }

    drawOrbit(t);

    if (G.state === 'title') {
      drawAttract(t);
    } else {
      drawTarget(t);
      drawPulse(t);
      drawCenter(t);
      drawEffects();
    }
    ctx.restore();

    if (G.flash > 0.004) {
      ctx.fillStyle = rgba(G.flashColor, Math.min(0.6, G.flash));
      ctx.fillRect(0, 0, W, H);
    }
  }

  var lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    update(dt);
    render(ts / 1000);
  }

  /* ===================================================================
     13. 공유 · 수익화 렌더
     =================================================================== */
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function shareText() {
    var r = G.lastRun || {
      score: G.score, maxCombo: G.maxCombo, perfects: G.perfects, rank: rankOf(G.score).rank
    };
    var url = location.origin + location.pathname;
    var line = 'ORBIT SNAP — 콤보 ' + r.maxCombo + ' · ' + fmt(r.score) + '점 (' + r.rank + ')';
    if (r.perfects) line += ' · PERFECT ' + r.perfects;
    return line + '! 너도 해봐\n' + url;
  }

  function shareRun() {
    var full = shareText();
    copyText(full).then(function (ok) {
      if (ok) toast('기록을 클립보드에 복사했어요');
      else toast('공유 문구: ' + full);
    });
  }

  function renderAffiliate() {
    var cp = MONETIZATION.coupang;
    if (!cp.enabled || !cp.products || !cp.products.length) {
      el.affiliateCard.hidden = true;
      return;
    }
    var p = cp.products[Math.floor(Math.random() * cp.products.length)];
    el.affiliateLink.href = p.link;
    el.affiliateTitle.textContent = p.title;
    el.affiliateDesc.textContent = p.desc || '';
    el.affiliateThumb.textContent = p.thumb || '◆';
    el.affiliateDisclosure.textContent = cp.disclosure;
    el.affiliateCard.hidden = false;
  }

  function renderAds() {
    var slot = el.adSlot;
    if (!slot || slot.getAttribute('data-loaded') === '1') return;
    var ad = MONETIZATION.adsense, fit = MONETIZATION.adfit;
    if (ad.enabled && ad.client) {
      var ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.setAttribute('data-ad-client', ad.client);
      if (ad.slot) ins.setAttribute('data-ad-slot', ad.slot);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      slot.appendChild(ins);
      slot.hidden = false;
      slot.setAttribute('data-loaded', '1');
      var s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ad.client);
      document.head.appendChild(s);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
      return;
    }
    if (fit.enabled && fit.unit) {
      var d = document.createElement('ins');
      d.className = 'kakao_ad_area';
      d.style.display = 'block';
      d.setAttribute('data-ad-unit', fit.unit);
      d.setAttribute('data-ad-width', '320');
      d.setAttribute('data-ad-height', '100');
      slot.appendChild(d);
      slot.hidden = false;
      slot.setAttribute('data-loaded', '1');
      var s2 = document.createElement('script');
      s2.async = true;
      s2.src = 'https://t1.kakaocdn.net/kas/static/ba.min.js';
      document.head.appendChild(s2);
      return;
    }
    slot.hidden = true;
  }

  /* ===================================================================
     14. 입력 · 사운드 토글
     =================================================================== */
  function syncSoundUI() {
    var btns = document.querySelectorAll('[data-sound]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', Audio.muted ? 'false' : 'true');
      btns[i].setAttribute('aria-label', Audio.muted ? '소리 켜기' : '소리 끄기');
    }
  }

  function toggleSound() {
    Audio.resume();
    Audio.setMuted(!Audio.muted);
    syncSoundUI();
    if (!Audio.muted) Audio.tone({ type: 'sine', freq: 880, dur: 0.1, gain: 0.12 });
  }

  function bind() {
    var soundBtns = document.querySelectorAll('[data-sound]');
    for (var i = 0; i < soundBtns.length; i++) {
      soundBtns[i].addEventListener('click', function (e) {
        e.stopPropagation();
        toggleSound();
      });
    }

    el.btnStart.addEventListener('click', function (e) {
      e.stopPropagation();
      startRun();
    });

    el.title.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('button, a')) return;
      if (G.state === 'title') {
        Audio.resume();
        startRun();
      }
    });

    el.btnAgain.addEventListener('click', function () { startRun(); });
    el.btnShare.addEventListener('click', function () { shareRun(); });

    // 게임 표면 1탭 = 스냅
    cv.addEventListener('pointerdown', function (e) {
      if (G.state !== 'playing') return;
      if (e.cancelable) e.preventDefault();
      Audio.resume();
      snap();
    });

    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      var k = e.code || e.key;

      if (k === 'KeyM') { toggleSound(); return; }

      if (G.state === 'playing') {
        if (k === 'Space' || k === 'Enter' || k === 'NumpadEnter' || e.key === ' ') {
          e.preventDefault();
          Audio.resume();
          snap();
        }
        return;
      }

      var isActivate = (k === 'Space' || k === 'Enter' || k === 'NumpadEnter' || e.key === ' ');
      var onBtn = e.target && e.target.tagName === 'BUTTON';

      if (G.state === 'title') {
        // 버튼에 포커스가 있으면 Space/Enter 는 네이티브 클릭에 맡긴다
        if (onBtn && isActivate) return;
        if (isActivate || k === 'KeyR') {
          e.preventDefault();
          startRun();
        }
        return;
      }

      if (G.state === 'over') {
        // 버튼에 포커스가 있으면 Space/Enter 는 네이티브 클릭에 맡기고, R 은 언제나 재시작
        if (onBtn && isActivate) return;
        if (isActivate || k === 'KeyR') {
          e.preventDefault();
          if (Date.now() - G.overAt < 420) return; // 종료 직후 연타 방지
          startRun();
        }
      }
    });
  }

  /* ===================================================================
     15. 테스트 훅 · 초기화
     =================================================================== */
  window.__ORBIT__ = {
    G: G,
    start: startRun,
    snap: snap,
    state: function () { return G.state; },
    info: function () {
      return {
        state: G.state, score: G.score, combo: G.combo, maxCombo: G.maxCombo,
        target: G.targetAngle, half: G.half, prog: G.prog, dir: G.dir,
        period: G.period, omega: G.omega, pulse: G.targetAngle + G.dir * G.prog,
        perfect: G.half * PERFECT_RATIO, mult: multFor(G.combo),
        perfects: G.perfects, goods: G.goods, reason: G.reason
      };
    }
  };

  function init() {
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    bind();
    syncSoundUI();
    renderTitleBest();
    G.state = 'title';
    el.title.hidden = false;
    el.over.hidden = true;
    el.hud.classList.remove('on');
    requestAnimationFrame(frame);
  }

  init();
})();
