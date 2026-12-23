'use strict';
/* SKY ACE - core: 네임스페이스, 유틸, 입력, 게임 루프 */
const G = (window.G = {
  W: 480,
  H: 720,
  frame: 0,
  debug: false,
  // 개발모드(F2)는 내 컴퓨터에서 파일로 열었거나 localhost 일 때만 켤 수 있음 (배포 주소에서는 꺼짐)
  devHost: location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname),
  showHitbox: false,
  shake: 0,
  flash: 0,
  scale: 1,
  TAU: Math.PI * 2,
});

/* ---------- 수학 유틸 ---------- */
G.rand = (a, b) => a + Math.random() * (b - a);
G.randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
G.lerp = (a, b, t) => a + (b - a) * t;
G.dist2 = (ax, ay, bx, by) => {
  const dx = ax - bx, dy = ay - by;
  return dx * dx + dy * dy;
};
G.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
// dead 플래그가 선 요소를 배열에서 제거 (제자리 압축)
G.compact = (arr) => {
  let j = 0;
  for (let i = 0; i < arr.length; i++) if (!arr[i].dead) arr[j++] = arr[i];
  arr.length = j;
};

/* ---------- 그리기 헬퍼 ---------- */
G.circ = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, G.TAU); c.fill(); };
G.ell = (c, x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, G.TAU); c.fill(); };
G.poly = (c, p) => {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  c.fill();
};
G.rrect = (c, x, y, w, h, r) => {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
};

/* ---------- 저장소 ---------- */
G.store = {
  get(k, d) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 무시 */ }
  },
};

/* ---------- 입력 ---------- */
const KEYMAP = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  KeyZ: 'fire', Space: 'fire',
  KeyA: 'bomb', KeyX: 'bomb',
  ShiftLeft: 'slow', ShiftRight: 'slow',
  KeyP: 'pause', Escape: 'pause',
  Enter: 'confirm',
};
G.input = { held: {}, pressed: {}, seq: [] }; // seq: 이번 업데이트 사이에 눌린 키 순서(커맨드 입력용)
G.down = (a) => !!G.input.held[a];
G.hit = (a) => !!G.input.pressed[a];
G.anyConfirm = () => G.hit('fire') || G.hit('confirm') || G.hit('tap');

window.addEventListener('keydown', (e) => {
  if (G.audio) G.audio.init();
  const a = KEYMAP[e.code];
  if (a) {
    if (!G.input.held[a]) { G.input.pressed[a] = true; G.input.seq.push(a); }
    G.input.held[a] = true;
    e.preventDefault();
    return;
  }
  if (e.repeat) return;
  if (e.code === 'F1') { G.showHitbox = !G.showHitbox; e.preventDefault(); }
  else if (e.code === 'F2') { if (G.devHost) G.debug = !G.debug; e.preventDefault(); }
  else if (/^Digit[1-4]$/.test(e.code)) G.input.pressed['d' + e.code[5]] = true;
  else if (e.code === 'KeyM') G.input.pressed.mute = true;
  else if (e.code === 'KeyR') G.input.pressed.ranking = true;
  else if (e.code === 'KeyB') G.input.pressed.dbgBoss = true;
  else if (e.code === 'KeyE') G.input.pressed.dbgEnd = true;
  else if (e.code === 'Delete') G.input.pressed.dbgWipe = true;
});
window.addEventListener('keyup', (e) => {
  const a = KEYMAP[e.code];
  if (a) { G.input.held[a] = false; e.preventDefault(); }
});
window.addEventListener('blur', () => {
  G.input.held = {};
  if (G.onBlur) G.onBlur();
});

/* ---------- 터치 / 마우스 ---------- */
G.touch = { active: false, id: null, lx: 0, ly: 0, dx: 0, dy: 0 };
G.touchUsed = false;
G.tapPos = { x: 0, y: 0 };
G.bombBtn = { x: 426, y: 648, r: 34 };

G.initCanvas = function () {
  const cv = (G.canvas = document.getElementById('game'));
  G.ctx = cv.getContext('2d');
  const toL = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * G.W, y: ((e.clientY - r.top) / r.height) * G.H };
  };
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (G.audio) G.audio.init();
    if (e.pointerType === 'touch') G.touchUsed = true;
    const p = toL(e);
    G.input.pressed.tap = true;
    G.tapPos = p;
    const bb = G.bombBtn;
    if (G.scene === 'play' && G.touchUsed && G.dist2(p.x, p.y, bb.x, bb.y) < (bb.r + 10) ** 2) {
      G.input.pressed.bomb = true;
      return;
    }
    if (!G.touch.active) {
      G.touch.active = true;
      G.touch.id = e.pointerId;
      G.touch.lx = p.x;
      G.touch.ly = p.y;
      try { cv.setPointerCapture(e.pointerId); } catch (_) { /* 무시 */ }
    }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!G.touch.active || e.pointerId !== G.touch.id) return;
    const p = toL(e);
    G.touch.dx += p.x - G.touch.lx;
    G.touch.dy += p.y - G.touch.ly;
    G.touch.lx = p.x;
    G.touch.ly = p.y;
  });
  const end = (e) => {
    if (e.pointerId === G.touch.id) { G.touch.active = false; G.touch.id = null; }
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', G.resize);
  G.resize();
};

G.resize = function () {
  const s = Math.min(window.innerWidth / G.W, window.innerHeight / G.H);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  G.canvas.style.width = Math.floor(G.W * s) + 'px';
  G.canvas.style.height = Math.floor(G.H * s) + 'px';
  G.canvas.width = Math.floor(G.W * s * dpr);
  G.canvas.height = Math.floor(G.H * s * dpr);
  G.scale = G.canvas.width / G.W;
};

/* ---------- 고정 타임스텝 루프 (60 업데이트/초) ---------- */
G.run = function (update, draw) {
  const STEP = 1000 / 60;
  let last = performance.now(), acc = 0;
  const tick = (now) => {
    acc += Math.min(250, now - last);
    last = now;
    let n = 0;
    while (acc >= STEP - 0.5 && n < 5) {
      update();
      G.input.pressed = {};
      G.input.seq = [];
      acc -= STEP;
      n++;
    }
    if (n === 5) acc = 0;
    G.ctx.setTransform(G.scale, 0, 0, G.scale, 0, 0);
    draw(G.ctx);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
