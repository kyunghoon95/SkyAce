'use strict';
/* SKY ACE - 렌더링: 비행기/함선/포탑 도형, 파티클, 스크롤 배경 */
(() => {
  /* ---------- 팔레트 ---------- */
  const PAL = (G.PAL = {
    falcon: {
      body: '#5c82b8', wing: '#4a6fa5', dark: '#2c4560', accent: '#f2c94c', glass: '#85d7ff',
      line: '#1e2d40', tail: '#3b5b8c', gun: '#2c3e50', // falcon 도형 전용 색
    },
    hornet: { body: '#5e8a4a', wing: '#4f7a3d', dark: '#2f4a24', accent: '#e04a3a', glass: '#c8f0ff' },
    lancer: { body: '#b9c2cc', wing: '#a3adb8', dark: '#5d6873', accent: '#3b78e0', glass: '#d6f4ff' },
    raven: { body: '#4a4458', wing: '#6a1fc0', dark: '#1c1826', accent: '#ff5cf0', glass: '#3ab8ff' },
    enemy: { body: '#7a6a4f', wing: '#6b5c43', dark: '#3c3324', accent: '#c43b2c', glass: '#9fd2e0' },
    enemy2: { body: '#4f5d4a', wing: '#45523f', dark: '#262e22', accent: '#d9d9d9', glass: '#9fd2e0' },
    ace: { body: '#b8322a', wing: '#a02a23', dark: '#561712', accent: '#f2e6c8', glass: '#9fd2e0' },
    carrier: { body: '#d08a2e', wing: '#c07a22', dark: '#6a4210', accent: '#fff2c0', glass: '#9fd2e0', tint: '#ff9420' },
    boss: { body: '#6d6f73', wing: '#5d5f63', dark: '#33353a', accent: '#c43b2c', glass: '#9fd2e0' },
    flash: { body: '#ffffff', wing: '#f4f4f4', dark: '#dddddd', accent: '#ffffff', glass: '#ffffff' },
  });
  const SH = { body: '#000', wing: '#000', dark: '#000', accent: '#000', glass: '#000' };

  const prop = (c, x, y, w) => {
    c.fillStyle = 'rgba(25,25,25,.4)';
    G.ell(c, x, y, w * (0.7 + 0.3 * ((G.frame >> 1) % 2)), 1.3);
  };

  /* 이미지 기체. w: 로컬 좌표 기준 폭(키우면 기체가 커짐)
     jet: 엔진 불꽃 위치 [중심에서 좌우 거리, 세로 위치] (폭 대비 비율, 좌우 거리 0이면 1개), flame: 불꽃 [바깥색, 안쪽색] */
  const SPRITES = {
    falcon: {
      src: 'assets/falcon.png', w: 46, jet: [0, 0.277], // 가운데 엔진 1개
      flame: ['rgba(255,130,40,.6)', 'rgba(255,235,160,.9)'],
    },
    hornet: {
      src: 'assets/hornet.png', w: 48, jet: [0.117, 0.315],
      flame: ['rgba(70,160,255,.6)', 'rgba(220,245,255,.9)'],
    },
    lancer: {
      src: 'assets/lancer.png', w: 50, jet: [0.282, 0.16],
      flame: ['rgba(255,90,40,.6)', 'rgba(255,225,150,.9)'],
    },
    raven: {
      src: 'assets/raven.png', w: 48, jet: [0.126, 0.36],
      flame: ['rgba(70,160,255,.6)', 'rgba(220,245,255,.9)'],
    },
    /* 적기. props: 프로펠러 [좌우 거리, 세로 위치, 반지름] (폭 대비 비율, 좌우 거리 0이면 1개)
       pal: 원래 색의 팔레트 이름 — 다른 팔레트로 그리면 그 색을 입힌다 (주황 편대, 중간보스) */
    enemyFighter: { src: 'assets/enemy_fighter.png', w: 42, pal: 'enemy', props: [[0, -0.385, 0.2]] },
    enemyAce: { src: 'assets/enemy_ace.png', w: 45, pal: 'ace', props: [[0, -0.37, 0.2]] },
    enemyHeavy: { src: 'assets/enemy_heavy.png', w: 50, pal: 'enemy2', props: [[0.2, -0.24, 0.13]] },
    enemyTransport: { src: 'assets/enemy_transport.png', w: 50, pal: 'carrier', props: [[0.197, -0.27, 0.13]] },
    enemyBomber: { src: 'assets/enemy_bomber.png', w: 92, pal: 'enemy', props: [[0.163, -0.235, 0.085], [0.289, -0.193, 0.085]] },
  };
  for (const sp of Object.values(SPRITES)) {
    sp.img = new Image();
    sp.img.onload = () => { // 그림자용 검은 실루엣은 로드 후 한 번만 만든다
      const cv = document.createElement('canvas');
      cv.width = sp.img.width; cv.height = sp.img.height;
      const x = cv.getContext('2d');
      x.drawImage(sp.img, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = '#000';
      x.fillRect(0, 0, cv.width, cv.height);
      sp.shadow = cv;
    };
    sp.img.src = sp.src;
  }
  // 색을 입힌 이미지 (한 번만 만들어 둠). mode: 'color' = 명암은 두고 색만 바꿈, 'source-atop' = 그 색으로 덮음
  function tinted(sp, color, mode, alpha, vivid) { // vivid: 더 밝고 선명하게
    const cache = sp.tints || (sp.tints = {});
    if (cache[color]) return cache[color];
    const cv = document.createElement('canvas');
    cv.width = sp.img.width; cv.height = sp.img.height;
    const x = cv.getContext('2d');
    x.drawImage(sp.img, 0, 0);
    x.globalCompositeOperation = mode; x.globalAlpha = alpha;
    x.fillStyle = color; x.fillRect(0, 0, cv.width, cv.height);
    if (vivid) { x.globalCompositeOperation = 'color-dodge'; x.globalAlpha = 0.55; x.fillRect(0, 0, cv.width, cv.height); }
    x.globalCompositeOperation = 'destination-in'; x.globalAlpha = 1;
    x.drawImage(sp.img, 0, 0); // 기체 바깥은 다시 투명하게
    return (cache[color] = cv);
  }
  function drawEnemySprite(c, sp, p, pr) {
    if (!sp.shadow) return false;
    const w = sp.w, h = (w * sp.img.height) / sp.img.width;
    let img = sp.img;
    if (p === SH) img = sp.shadow;
    else if (p === PAL.flash) img = tinted(sp, '#ffffff', 'source-atop', 0.8); // 피격 번쩍임
    else if (p !== PAL[sp.pal]) img = tinted(sp, p.tint || p.body, 'color', p.tint ? 0.9 : 0.75, !!p.tint);
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, -w / 2, -h / 2, w, h);
    if (pr) for (const [px, py, r] of sp.props) for (const s of px ? [-1, 1] : [0]) prop(c, s * px * w, py * w, r * w);
    return true;
  }

  /* 이미지로 그렸으면 true, 이미지가 없거나 로드 전이면 false */
  function drawSprite(c, sp, shadow, pr) {
    if (!sp.shadow) return false;
    const w = sp.w, h = (w * sp.img.height) / sp.img.width;
    c.imageSmoothingQuality = 'high';
    if (pr) { // 엔진 불꽃
      const fl = 3 + ((G.frame >> 1) % 3) * 1.2;
      for (const sx of sp.jet[0] ? [-1, 1] : [0]) {
        const x = sx * sp.jet[0] * w, y = sp.jet[1] * w;
        c.fillStyle = sp.flame[0]; G.ell(c, x, y + fl * 0.5, 1.5, fl);
        c.fillStyle = sp.flame[1]; G.ell(c, x, y + fl * 0.3, 0.7, fl * 0.6);
      }
    }
    c.drawImage(shadow ? sp.shadow : sp.img, -w / 2, -h / 2, w, h);
    return true;
  }

  /* 모든 기체는 로컬 좌표에서 기수가 -y 방향 */
  const PD = {
    fighter(c, p, pr) {
      c.fillStyle = p.wing;
      c.beginPath();
      c.moveTo(-17, -3); c.lineTo(17, -3);
      c.quadraticCurveTo(20, 1, 16, 5); c.lineTo(-16, 5);
      c.quadraticCurveTo(-20, 1, -17, -3);
      c.fill();
      c.fillStyle = p.accent;
      c.fillRect(-13, -3, 3, 8); c.fillRect(10, -3, 3, 8);
      c.fillStyle = p.wing;
      G.poly(c, [-7, 11, 7, 11, 6, 15, -6, 15]);
      c.fillStyle = p.body; G.ell(c, 0, 1, 3.6, 15);
      c.fillStyle = p.dark; G.ell(c, 0, -12, 3.4, 2.6);
      c.fillStyle = p.glass; G.ell(c, 0, -2, 1.8, 3.6);
      if (pr) prop(c, 0, -15, 8);
    },
    /* FALCON 전용: 이미지로 그리고, 이미지가 없거나 로드 전이면 아래 도형으로 대신 그림 */
    falcon(c, p, pr) {
      if (drawSprite(c, SPRITES.falcon, p === SH, pr)) return;
      const solid = p !== SH; // 그림자에는 외곽선·반사광 생략
      const outline = (w) => { if (solid) { c.lineWidth = w; c.stroke(); } };
      c.scale(0.66, 0.66);
      c.strokeStyle = p.line || p.dark;
      // 주 날개
      c.fillStyle = p.wing;
      G.poly(c, [-28, 4, -28, -4, -6, -10, 6, -10, 28, -4, 28, 4, 6, 6, -6, 6]);
      outline(1.5);
      c.fillStyle = p.accent;
      c.fillRect(-19, -7, 4, 12); c.fillRect(15, -7, 4, 12);
      // 기총
      c.fillStyle = p.gun || p.dark;
      c.fillRect(-13, -15, 2.5, 9); c.fillRect(10.5, -15, 2.5, 9);
      // 꼬리 날개
      c.fillStyle = p.tail || p.wing;
      G.poly(c, [-11, 22, -11, 17, 11, 17, 11, 22]);
      outline(1.5);
      // 동체
      c.fillStyle = p.body;
      c.beginPath();
      c.moveTo(0, -26);
      c.quadraticCurveTo(8, -10, 6, 12);
      c.lineTo(2.5, 26); c.lineTo(-2.5, 26); c.lineTo(-6, 12);
      c.quadraticCurveTo(-8, -10, 0, -26);
      c.closePath(); c.fill();
      outline(1.5);
      // 조종석과 유리 반사광
      c.fillStyle = p.glass; G.ell(c, 0, -6, 3.5, 7);
      outline(1);
      if (solid) {
        c.fillStyle = 'rgba(255,255,255,.7)';
        c.beginPath(); c.ellipse(-1, -8, 1, 2.5, -0.2, 0, G.TAU); c.fill();
      }
      // 프로펠러
      if (pr) {
        const spin = Math.sin(G.frame * 0.67) * 14;
        c.strokeStyle = 'rgba(220,230,240,.8)'; c.lineWidth = 2.5;
        c.beginPath(); c.moveTo(-spin, -26); c.lineTo(spin, -26); c.stroke();
      }
      c.fillStyle = p.accent; G.circ(c, 0, -26, 2.5);
    },
    /* HORNET 전용: 이미지로 그리고, 안 되면 기존 쌍발기 도형으로 대신 그림 */
    hornet(c, p, pr) {
      if (!drawSprite(c, SPRITES.hornet, p === SH, pr)) PD.twin(c, p, pr);
    },
    /* LANCER 전용: 이미지로 그리고, 안 되면 기존 쌍동기 도형으로 대신 그림 */
    lancer(c, p, pr) {
      if (!drawSprite(c, SPRITES.lancer, p === SH, pr)) PD.twinboom(c, p, pr);
    },
    twinboom(c, p, pr) {
      c.fillStyle = p.wing; G.poly(c, [-21, -4, 21, -4, 20, 4, -20, 4]);
      c.fillStyle = p.body; G.ell(c, -8, 2, 2.8, 14); G.ell(c, 8, 2, 2.8, 14);
      c.fillStyle = p.wing; c.fillRect(-10, 13, 20, 3);
      c.fillStyle = p.accent; c.fillRect(-17, -4, 3, 8); c.fillRect(14, -4, 3, 8);
      c.fillStyle = p.body; G.ell(c, 0, -2, 3.6, 9);
      c.fillStyle = p.dark; G.ell(c, -8, -11, 2.6, 2.2); G.ell(c, 8, -11, 2.6, 2.2);
      c.fillStyle = p.glass; G.ell(c, 0, -5, 2.1, 3.6);
      if (pr) { prop(c, -8, -14, 6); prop(c, 8, -14, 6); }
    },
    twin(c, p, pr) {
      c.fillStyle = p.wing; G.poly(c, [-23, -3, 23, -3, 21, 4, -21, 4]);
      c.fillStyle = p.accent; c.fillRect(-19, -3, 3, 7); c.fillRect(16, -3, 3, 7);
      c.fillStyle = p.wing; G.poly(c, [-8, 12, 8, 12, 7, 16, -7, 16]);
      c.fillStyle = p.body; G.ell(c, 0, 1, 3.4, 16);
      c.fillStyle = p.dark; G.ell(c, -9, -3, 3, 7); G.ell(c, 9, -3, 3, 7);
      c.fillStyle = p.glass; G.ell(c, 0, -8, 1.8, 3.4);
      if (pr) { prop(c, -9, -11, 6); prop(c, 9, -11, 6); }
    },
    /* RAVEN 전용(숨겨진 기체): 이미지로 그리고, 안 되면 쌍발기 도형으로 대신 그림 */
    raven(c, p, pr) {
      if (!drawSprite(c, SPRITES.raven, p === SH, pr)) PD.twin(c, p, pr);
    },
    /* 적기: 이미지로 그리고, 안 되면 기존 도형으로 대신 그림 */
    enemyFighter(c, p, pr) { if (!drawEnemySprite(c, SPRITES.enemyFighter, p, pr)) PD.fighter(c, p, pr); },
    enemyAce(c, p, pr) { if (!drawEnemySprite(c, SPRITES.enemyAce, p, pr)) PD.fighter(c, p, pr); },
    enemyHeavy(c, p, pr) { if (!drawEnemySprite(c, SPRITES.enemyHeavy, p, pr)) PD.twin(c, p, pr); },
    enemyTransport(c, p, pr) { if (!drawEnemySprite(c, SPRITES.enemyTransport, p, pr)) PD.twin(c, p, pr); },
    enemyBomber(c, p, pr) { if (!drawEnemySprite(c, SPRITES.enemyBomber, p, pr)) PD.bomber4(c, p, pr); },
    bomber4(c, p, pr) {
      c.fillStyle = p.wing;
      G.poly(c, [-44, 0, -6, -8, 6, -8, 44, 0, 44, 4, 6, 5, -6, 5, -44, 4]);
      G.poly(c, [-15, 24, 15, 24, 14, 29, -14, 29]);
      c.fillStyle = p.accent; c.fillRect(-38, -1, 4, 6); c.fillRect(34, -1, 4, 6);
      c.fillStyle = p.body; G.ell(c, 0, 0, 5.5, 31);
      c.fillStyle = p.dark;
      for (const x of [-26, -13, 13, 26]) G.ell(c, x, -6, 3.2, 6.5);
      c.fillStyle = p.glass; G.ell(c, 0, -24, 2.6, 4); G.circ(c, 0, 30, 1.8);
      if (pr) for (const x of [-26, -13, 13, 26]) prop(c, x, -13, 6);
    },
  };

  /* ang: 진행 방향(라디안, -PI/2 = 위쪽). bank: -1..1 기울기 */
  G.drawPlane = (c, kind, x, y, s, ang, pal, bank = 0, pr = true) => {
    c.save();
    c.translate(x, y);
    c.rotate(ang + Math.PI / 2);
    c.scale(s * (1 - Math.abs(bank) * 0.3), s);
    PD[kind](c, pal, pr);
    c.restore();
  };
  G.drawShadow = (c, kind, x, y, s, ang) => {
    c.save();
    c.globalAlpha = 0.15;
    G.drawPlane(c, kind, x + 6 + 7 * s, y + 12 + 9 * s, s * 0.8, ang, SH, 0, false);
    c.restore();
  };

  /* ---------- 배·지상 적·보스 이미지 ----------
     G.addArt(이름, 파일, [x, y, 폭, 높이]) 로 등록하고 G.drawArt 로 그림 (위치·크기는 중심 기준 게임 좌표) */
  const ART = {};
  G.addArt = (name, src, box) => {
    const img = new Image();
    img.src = src;
    return (ART[name] = { img, box });
  };
  /* 화면 배율에 맞춰 줄인 사본 (매번 큰 이미지를 줄여 그리면 느림). 창 크기가 바뀌면 다시 만든다
     mode: 'flash' = 피격 번쩍임, 'shadow' = 검은 실루엣 */
  function artCopy(a, mode) {
    if (a.scale !== G.scale) { a.scale = G.scale; a.copies = {}; }
    if (a.copies[mode]) return a.copies[mode];
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(a.box[2] * G.scale); cv.height = Math.ceil(a.box[3] * G.scale);
    const x = cv.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(a.img, 0, 0, cv.width, cv.height);
    if (mode) {
      x.globalCompositeOperation = 'source-atop';
      x.globalAlpha = mode === 'flash' ? 0.45 : 1;
      x.fillStyle = mode === 'flash' ? '#ffffff' : '#001020';
      x.fillRect(0, 0, cv.width, cv.height);
    }
    return (a.copies[mode] = cv);
  }
  G.artReady = (name) => ART[name].img.complete && ART[name].img.naturalWidth > 0;
  // 그렸으면 true
  G.drawArt = (c, name, mode = '') => {
    const a = ART[name];
    if (!G.artReady(name)) return false;
    c.imageSmoothingQuality = 'low';
    c.drawImage(artCopy(a, mode), a.box[0], a.box[1], a.box[2], a.box[3]);
    return true;
  };

  /* 함선: 함수(뱃머리)가 +y(아래)쪽 */
  function hullPath(c, len, wid) {
    c.beginPath();
    c.moveTo(0, len / 2);
    c.quadraticCurveTo(wid / 2, len * 0.3, wid / 2, 0);
    c.lineTo(wid / 2, -len / 2 + 6);
    c.quadraticCurveTo(wid / 2, -len / 2, 0, -len / 2);
    c.quadraticCurveTo(-wid / 2, -len / 2, -wid / 2, -len / 2 + 6);
    c.lineTo(-wid / 2, 0);
    c.quadraticCurveTo(-wid / 2, len * 0.3, 0, len / 2);
    c.closePath();
  }
  /* 배가 지나간 물살: 뱃머리에서 V자로 갈라지는 물결 + 배 뒤 물거품 (멀수록 흐려짐). 배 중심 기준, 배보다 먼저 그린다 */
  G.drawWake = (c, len, wid) => {
    const t = G.frame, tail = len * 0.5 + 24 + len * 0.45, y0 = len * 0.3, th = 1.1 + wid * 0.012;
    const g = c.createLinearGradient(0, y0, 0, -tail);
    g.addColorStop(0, 'rgba(225,244,255,.6)'); g.addColorStop(0.45, 'rgba(225,244,255,.34)'); g.addColorStop(1, 'rgba(225,244,255,0)');
    c.fillStyle = g;
    for (const [w0, w1, k] of [[0.42, 1.3, 1], [0.44, 0.92, 0.55]]) {
      for (const s of [-1, 1]) {
        const L = [], N = 16;
        for (let i = 0; i <= N; i++) {
          const p = i / N, y = y0 - p * (y0 + tail);
          const x = wid * (w0 + (w1 - w0) * Math.pow(p, 0.8)) + Math.sin(p * 13 - t * 0.12) * p * (0.8 + wid * 0.03);
          L.push([s * x, y, th * k * Math.sin(Math.PI * Math.min(1, p * 0.85 + 0.12))]);
        }
        c.beginPath();
        L.forEach(([x, y, w], i) => (i ? c.lineTo(x - w, y) : c.moveTo(x - w, y)));
        for (let i = N; i >= 0; i--) c.lineTo(L[i][0] + L[i][2], L[i][1]);
        c.fill();
      }
    }
    const n = 44, back = tail - len * 0.46;
    c.fillStyle = '#e4f5ff';
    c.save();
    const a0 = c.globalAlpha;
    for (let i = 0; i < n; i++) {
      const p = (i / n + t * 0.006) % 1, r = Math.sin(i * 12.9898) * 43758.5453, u = (r - Math.floor(r)) * 2 - 1;
      c.globalAlpha = a0 * 0.4 * (1 - p);
      const q = Math.sqrt(wid / 18);
      G.ell(c, u * wid * (0.3 + p * 0.2), -len * 0.46 - p * back, (1.5 + 1.6 * Math.abs(u)) * q, (0.6 + 0.5 * (1 - p)) * q);
    }
    c.restore();
  };

  G.drawShip = (c, x, y, len, wid, hull, deck) => {
    c.save();
    c.translate(x, y);
    G.drawWake(c, len, wid);
    c.fillStyle = 'rgba(255,255,255,.25)';
    hullPath(c, len * 1.06, wid * 1.25); c.fill();
    c.fillStyle = hull; hullPath(c, len, wid); c.fill();
    c.save(); c.scale(0.72, 0.9); c.fillStyle = deck; hullPath(c, len, wid); c.fill(); c.restore();
    c.restore();
  };

  G.drawTurret = (c, x, y, r, ang, col, dark) => {
    c.fillStyle = dark; G.circ(c, x, y, r);
    c.fillStyle = col; G.circ(c, x, y, r * 0.75);
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.fillStyle = dark;
    c.fillRect(r * 0.3, -r * 0.22, r * 1.3, r * 0.44);
    c.restore();
  };

  /* ---------- 파티클 ---------- */
  G.fx = [];
  G.explode = (x, y, size = 1) => {
    G.fx.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 20, max: 20, size: 30 * size, color: '#fff4c0' });
    const n = Math.floor(6 + size * 7);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * G.TAU, s = Math.random() * 2.6 * Math.sqrt(size), life = G.randi(22, 40);
      G.fx.push({
        type: 'fire', x: x + G.rand(-6, 6) * size, y: y + G.rand(-6, 6) * size,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: G.rand(5, 10) * Math.sqrt(size),
      });
    }
    for (let i = 0; i < 4 + size * 4; i++) {
      const a = Math.random() * G.TAU, s = G.rand(3, 7);
      G.fx.push({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 14, max: 14, color: '#ffe08a' });
    }
    if (size >= 1) {
      for (let i = 0; i < size * 3; i++) {
        const a = Math.random() * G.TAU, s = G.rand(1.5, 4);
        G.fx.push({ type: 'debris', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: 40, max: 40, size: G.rand(4, 8), rot: 0, vr: G.rand(-0.3, 0.3) });
      }
    }
    G.shake = Math.max(G.shake, size * 2.5);
  };
  G.spark = (x, y, col = '#fff6b0') =>
    G.fx.push({ type: 'spark', x, y, vx: G.rand(-2, 2), vy: G.rand(-4, -1), life: 8, max: 8, color: col });
  G.smoke = (x, y, size = 6, vy = 0.5) =>
    G.fx.push({ type: 'smoke', x, y, vx: G.rand(-0.3, 0.3), vy, life: 40, max: 40, size });
  /* 부서진 곳 연기: 작고 진한 검은 연기로 시작해 피어오르며 커지고 옅은 회색이 되어 사라짐.
     w: 좌우로 흔들리는 위상, sd: 덩어리 모양 */
  G.dmgSmoke = (x, y, size = 6, vy = -0.6) =>
    G.fx.push({ type: 'dsmoke', x, y, vx: G.rand(-0.25, 0.25), vy: vy * G.rand(0.8, 1.2), life: 75, max: 75, size, w: G.rand(0, 6.28), sd: G.rand(0, 6.28) });
  G.popText = (x, y, text, color = '#fff', size = 14) =>
    G.fx.push({ type: 'text', x, y, vx: 0, vy: -0.6, life: 55, max: 55, text: String(text), color, size });

  G.updateFx = () => {
    for (const f of G.fx) {
      if (--f.life <= 0) { f.dead = true; continue; }
      f.x += f.vx;
      f.y += f.vy;
      if (f.type === 'fire' || f.type === 'smoke') { f.vx *= 0.94; f.vy = f.vy * 0.94 + 0.05; }
      else if (f.type === 'dsmoke') { f.vx = f.vx * 0.97 + Math.sin(f.w + f.life * 0.09) * 0.03; f.vy *= 0.985; }
      else if (f.type === 'debris') { f.vy += 0.08; f.rot += f.vr; }
    }
    G.compact(G.fx);
    if (G.fx.length > 1500) G.fx.splice(0, G.fx.length - 1500);
  };

  G.drawFx = (c) => {
    for (const f of G.fx) {
      const k = f.life / f.max;
      switch (f.type) {
        case 'fire': {
          const r = f.size * (1.4 - k * 0.6);
          c.globalAlpha = k < 0.3 ? (k / 0.3) * 0.8 : 1;
          c.fillStyle = k > 0.78 ? '#fff6c8' : k > 0.55 ? '#ffc24a' : k > 0.32 ? '#f0702a' : '#5a4a44';
          G.circ(c, f.x, f.y, r);
          break;
        }
        case 'smoke':
          c.globalAlpha = k * 0.45;
          c.fillStyle = '#4a4a4a';
          G.circ(c, f.x, f.y, f.size * (1.6 - k * 0.6));
          break;
        case 'dsmoke': {
          // q: 0 막 생김 ~ 1 사라짐. 진한 검정 → 옅은 회색, 크기는 점점 커짐
          const q = 1 - k, r = f.size * (0.6 + q * 2.2);
          const a = q < 0.12 ? (q / 0.12) * 0.75 : 0.75 * (1 - (q - 0.12) / 0.88);
          const g = Math.round(28 + q * 95);
          c.globalAlpha = a;
          c.fillStyle = `rgb(${g},${g - 4},${g - 8})`;
          G.circ(c, f.x, f.y, r);
          G.circ(c, f.x + Math.cos(f.sd) * r * 0.55, f.y + Math.sin(f.sd) * r * 0.4, r * 0.7);
          c.globalAlpha = a * 0.5; // 위쪽 밝은 면 (입체감)
          c.fillStyle = `rgb(${g + 30},${g + 28},${g + 24})`;
          G.circ(c, f.x - r * 0.25, f.y - r * 0.3, r * 0.55);
          break;
        }
        case 'spark':
          c.globalAlpha = k;
          c.strokeStyle = f.color;
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(f.x, f.y);
          c.lineTo(f.x - f.vx * 2.5, f.y - f.vy * 2.5);
          c.stroke();
          break;
        case 'ring':
          c.globalAlpha = k * 0.8;
          c.strokeStyle = f.color;
          c.lineWidth = 3 * k + 1;
          c.beginPath();
          c.arc(f.x, f.y, f.size * (1 - k) + 4, 0, G.TAU);
          c.stroke();
          break;
        case 'debris':
          c.globalAlpha = Math.min(1, k * 2);
          c.fillStyle = '#3a3a3a';
          c.save(); c.translate(f.x, f.y); c.rotate(f.rot);
          c.fillRect(-f.size / 2, -f.size / 4, f.size, f.size / 2);
          c.restore();
          break;
        case 'text':
          c.globalAlpha = Math.min(1, k * 2);
          G.text(c, f.text, f.x, f.y, f.size, f.color);
          break;
      }
    }
    c.globalAlpha = 1;
  };

  /* ---------- 배경 ---------- */
  function blobPts(n) { const a = []; for (let i = 0; i < n; i++) a.push(G.rand(0.72, 1.15)); return a; }
  function cloudPts(size) {
    const n = G.randi(5, 8), pts = [];
    for (let i = 0; i < n; i++) pts.push([G.rand(-1, 1) * size * 0.8, G.rand(-0.4, 0.4) * size * 0.6, G.rand(0.35, 0.6) * size]);
    return pts;
  }
  function blobPath(c, x, y, r, pts) {
    const n = pts.length;
    const P = (i) => { const a = (i / n) * G.TAU, rr = r * pts[i % n]; return [x + Math.cos(a) * rr, y + Math.sin(a) * rr]; };
    c.beginPath();
    let a = P(0), b = P(1);
    c.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    for (let i = 1; i <= n; i++) {
      a = P(i); b = P(i + 1);
      c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    c.closePath();
  }
  function cloudPath(c, d, ox = 0, oy = 0) {
    c.beginPath();
    for (const p of d.pts) {
      c.moveTo(d.x + ox + p[0] + p[2], d.y + oy + p[1]);
      c.arc(d.x + ox + p[0], d.y + oy + p[1], p[2], 0, G.TAU);
    }
  }

  const BG_COLS = {
    sea: ['#123f6b', '#2673a6'],
    coast: ['#154b78', '#2a7cae'],
    sky: ['#5a96d2', '#bcdcf0'],
    desert: ['#c4985a', '#d8b476'],
  };

  /* ---------- 배경 그림 조각: 한 번만 그려 두고 매 프레임 복사 (빛은 왼쪽 위, 그림자는 오른쪽 아래) ---------- */
  const rnd = (a, b) => a + Math.random() * (b - a);
  function sprite(w, h, fn) { // 가운데가 원점
    const k = G.scale || 1; // 화면 해상도와 1:1로 맞춰야 복사가 빠르다
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(w * k - 0.01); cv.height = Math.ceil(h * k - 0.01);
    const x = cv.getContext('2d');
    x.scale(k, k); x.translate(w / 2, h / 2);
    fn(x);
    return { cv, w, h };
  }
  const put = (c, s, x, y, k = 1) => c.drawImage(s.cv, x - (s.w * k) / 2, y - (s.h * k) / 2, s.w * k, s.h * k);
  const variants = (n, fn) => { let a; return (i) => (a || (a = Array.from({ length: n }, fn)))[i % n]; };

  // 나무: 반지름 10 기준 (그릴 때 크기 조절)
  const TREES = variants(5, () => sprite(34, 34, (x) => {
    x.fillStyle = 'rgba(10,35,20,.35)'; G.circ(x, 3.5, 4.5, 10);
    const lobes = Array.from({ length: 7 }, (_, i) => [Math.cos(i * 0.9) * 5.5, Math.sin(i * 0.9) * 5.5, rnd(3.8, 5.2)]);
    x.fillStyle = '#28552a'; for (const l of lobes) G.circ(x, l[0], l[1], l[2]);
    x.fillStyle = '#3a7434'; for (const l of lobes) G.circ(x, l[0] * 0.8 - 1, l[1] * 0.8 - 1, l[2] * 0.75);
    x.fillStyle = '#5a9643'; for (let i = 0; i < 5; i++) G.circ(x, rnd(-6, 1), rnd(-6, 1), rnd(1.2, 2.4));
  }));
  const PALMS = variants(4, () => sprite(34, 34, (x) => {
    const a0 = Math.random() * 6;
    for (const [ox, oy, col] of [[3.5, 4.5, 'rgba(10,35,20,.35)'], [0, 0, '#2f6b30'], [-0.6, -0.8, '#63a548']]) {
      x.fillStyle = col;
      for (let i = 0; i < 7; i++) {
        x.save(); x.translate(ox, oy); x.rotate(a0 + (i * G.TAU) / 7);
        G.ell(x, 5.5, 0, col === '#63a548' ? 4.6 : 5.8, col === '#63a548' ? 0.8 : 1.9);
        x.restore();
      }
    }
    x.fillStyle = '#7a5a30'; G.circ(x, 0, 0, 1.3);
  }));
  const ROCKS = variants(5, () => sprite(34, 34, (x) => {
    const pts = blobPts(7);
    x.fillStyle = 'rgba(70,40,15,.35)'; blobPath(x, 3, 4, 10, pts); x.fill();
    x.fillStyle = '#7d6040'; blobPath(x, 0, 0, 10, pts); x.fill();
    x.fillStyle = '#a98a60'; blobPath(x, -1.8, -2, 7, pts); x.fill();
    x.fillStyle = '#c4a678'; blobPath(x, -3, -3.4, 3.4, pts); x.fill();
  }));
  const SHRUBS = variants(3, () => sprite(34, 34, (x) => {
    x.fillStyle = 'rgba(70,40,15,.3)'; G.circ(x, 3, 4, 8);
    for (const col of ['#5f6a35', '#7f8a48']) {
      x.fillStyle = col;
      for (let i = 0; i < 9; i++) G.circ(x, rnd(-6, 6) - (col === '#7f8a48' ? 1.5 : 0), rnd(-6, 6) - (col === '#7f8a48' ? 1.5 : 0), rnd(1.4, 3.2));
    }
  }));
  const HOUSES = variants(4, () => sprite(44, 40, (x) => {
    const col = ['#b4573f', '#a86b3c', '#8c5a4a'][Math.floor(Math.random() * 3)];
    x.rotate(rnd(-0.3, 0.3));
    x.fillStyle = 'rgba(10,35,20,.35)'; x.fillRect(-8, -5, 22, 16);
    x.fillStyle = col; x.fillRect(-11, -8, 22, 16);
    x.fillStyle = 'rgba(255,230,200,.25)'; x.fillRect(-11, -8, 22, 8);
    x.strokeStyle = 'rgba(50,20,10,.45)'; x.lineWidth = 0.8;
    x.beginPath(); x.moveTo(-11, 0); x.lineTo(11, 0);
    for (let i = -7; i < 11; i += 4) { x.moveTo(i, -8); x.lineTo(i, 8); }
    x.stroke();
  }));

  const makeIsland = (d) => sprite(d.size * 3.8, d.size * 3.8, (x) => {
    const s = d.size, L = (k, col, ox = 0, oy = 0) => { x.fillStyle = col; blobPath(x, ox, oy, s * k, d.pts); x.fill(); };
    L(1.5, 'rgba(70,190,205,.16)'); L(1.36, 'rgba(90,205,210,.24)'); L(1.21, 'rgba(140,228,218,.4)'); // 얕은 바다
    L(1.08, '#c9b27a'); L(1.03, '#e2cf98'); // 젖은 모래, 마른 모래
    L(0.87, 'rgba(90,75,35,.3)', 1.5, 2); L(0.85, '#3f7a35'); L(0.76, '#4b883c', -1.5, -2);
    x.save(); blobPath(x, 0, 0, s * 0.83, d.pts); x.clip();
    for (let i = 0; i < 9; i++) { // 풀밭 얼룩
      x.fillStyle = i % 2 ? 'rgba(125,170,75,.25)' : 'rgba(30,75,35,.25)';
      G.ell(x, rnd(-0.7, 0.7) * s, rnd(-0.7, 0.7) * s, s * rnd(0.1, 0.28), s * rnd(0.08, 0.2));
    }
    x.restore();
    const items = [];
    for (let i = 0; i < s * 0.42; i++) {
      const a = rnd(0, G.TAU), r = Math.sqrt(Math.random()) * s * 0.58;
      items.push([Math.cos(a) * r, Math.sin(a) * r, TREES(i), rnd(0.4, 0.75)]);
    }
    for (let i = 0; i < 6; i++) { // 해변 야자수
      const a = rnd(0, G.TAU);
      items.push([Math.cos(a) * s * 0.76, Math.sin(a) * s * 0.76, PALMS(i), rnd(0.5, 0.7)]);
    }
    items.sort((a, b) => a[1] - b[1]).forEach((t) => put(x, t[2], t[0], t[1], t[3]));
  });

  const makeCloud = (d) => {
    let r = 0;
    for (const p of d.pts) r = Math.max(r, Math.abs(p[0]) + p[2], Math.abs(p[1]) + p[2]);
    const o = { x: 0, y: 0, pts: d.pts };
    const fill = (x, col, k, ox, oy) => {
      x.fillStyle = col;
      for (const p of d.pts) G.circ(x, p[0] + ox * p[2], p[1] + oy * p[2], p[2] * k);
    };
    return sprite(r * 2 + 4, r * 2 + 4, (x) => {
      x.fillStyle = '#b4c8dc'; cloudPath(x, o); x.fill();
      x.globalCompositeOperation = 'source-atop'; // 윤곽 안쪽에만 명암
      fill(x, '#d3e0ec', 0.9, -0.08, -0.12);
      fill(x, '#ecf3f9', 0.74, -0.14, -0.2);
      fill(x, '#ffffff', 0.5, -0.2, -0.3);
    });
  };

  const makeRuin = (d) => sprite(d.size * 3, d.size * 3, (x) => {
    const s = d.size, w = s, h = s * 0.7;
    x.rotate(rnd(-0.25, 0.25));
    x.fillStyle = 'rgba(120,85,45,.3)'; x.fillRect(-w, -h, w * 2, h * 2);
    const walls = [];
    const wall = (x0, y0, x1, y1) => { // 군데군데 무너진 벽
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6));
      for (let i = 0; i <= n; i++) if (Math.random() < 0.78) walls.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
    };
    wall(-w, -h, w, -h); wall(w, -h, w, h); wall(w, h, -w, h); wall(-w, h, -w, -h); wall(0, -h, 0, h * 0.3);
    x.fillStyle = 'rgba(70,40,15,.35)'; for (const p of walls) x.fillRect(p[0] - 1, p[1], 7, 7);
    x.fillStyle = '#94744a'; for (const p of walls) x.fillRect(p[0] - 3, p[1] - 3, 6, 6);
    x.fillStyle = '#b99a6a'; for (const p of walls) x.fillRect(p[0] - 3, p[1] - 3, 5, 2.5);
    x.fillStyle = '#8a6c45'; for (let i = 0; i < 10; i++) G.circ(x, rnd(-w, w), rnd(-h, h), rnd(0.8, 2)); // 잔해
  });
  const makeDune = (d) => sprite(d.size * 2.4, d.size * 1.4, (x) => {
    const s = d.size;
    const crescent = (col, dy, bow) => {
      x.fillStyle = col;
      x.beginPath(); x.moveTo(-s, s * 0.12);
      x.quadraticCurveTo(-s * 0.1, -s * 0.5, s, s * 0.08);
      x.quadraticCurveTo(0, bow * s, -s, s * 0.12 + dy); x.fill();
    };
    crescent('rgba(120,75,30,.13)', 0, 0.42);
    crescent('rgba(120,75,30,.17)', 0, 0.12);
    x.strokeStyle = 'rgba(255,240,205,.5)'; x.lineWidth = 1.6; // 햇빛 받는 능선
    x.beginPath(); x.moveTo(-s, s * 0.12); x.quadraticCurveTo(-s * 0.1, -s * 0.5, s, s * 0.08); x.stroke();
  });
  const makeCrater = (d) => sprite(d.size * 3.4, d.size * 3.4, (x) => {
    const s = d.size, pts = blobPts(9);
    x.fillStyle = 'rgba(80,50,25,.16)'; blobPath(x, 0, 0, s * 1.5, pts); x.fill();
    x.fillStyle = '#d9b980'; blobPath(x, 0, 0, s * 1.08, pts); x.fill();
    x.fillStyle = '#8a6438'; blobPath(x, 0, 0, s * 0.9, pts); x.fill();
    x.fillStyle = '#a57d4a'; blobPath(x, s * 0.14, s * 0.18, s * 0.66, pts); x.fill();
  });
  const MAKE = { island: makeIsland, cloud: makeCloud, puff: makeCloud, ruin: makeRuin, dune: makeDune, crater: makeCrater };
  const imgOf = (d) => d.img || (d.img = MAKE[d.kind](d)); // 화면에 처음 나올 때 만든다
  const onScreen = (d) => d.y > -d.size * 2 - 60;

  /* 테마별 바닥 무늬 (화면 1장 크기, 위아래가 이어짐) */
  const TILES = {};
  function groundTile(th) {
    if (TILES[th] && TILES[th].scale === G.scale) return TILES[th]; // 창 크기가 바뀌면 다시 만든다
    const W = G.W, H = G.H;
    const wrap = (y, fn) => { fn(y - H); fn(y); fn(y + H); };
    TILES[th] = sprite(W, H, (x) => {
      x.translate(-W / 2, -H / 2);
      const patch = (rgb, a, r0, r1, flat) => {
        const px = rnd(0, W), r = rnd(r0, r1);
        wrap(rnd(0, H), (y) => {
          x.save(); x.translate(px, y); x.scale(1, flat);
          const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
          g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
          x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2);
          x.restore();
        });
      };
      const ripple = (col, len, amp, lw) => {
        const px = rnd(-20, W), l = rnd(len * 0.5, len);
        x.strokeStyle = col; x.lineWidth = lw;
        wrap(rnd(0, H), (y) => {
          x.beginPath(); x.moveTo(px, y);
          x.bezierCurveTo(px + l * 0.3, y - amp, px + l * 0.6, y + amp, px + l, y - amp * 0.3);
          x.stroke();
        });
      };
      if (th === 'sea' || th === 'coast') {
        for (let i = 0; i < 16; i++) patch('6,32,66', 0.42, 90, 190, 0.7); // 깊은 곳
        for (let i = 0; i < 12; i++) patch('70,175,205', 0.22, 60, 150, 0.6); // 얕은 곳
        for (let i = 0; i < 260; i++) ripple('rgba(160,215,240,.10)', 34, 3, 1);
        for (let i = 0; i < 160; i++) ripple('rgba(5,30,60,.16)', 40, 3, 1.4);
      } else if (th === 'sky') {
        for (let i = 0; i < 14; i++) patch('40,95,150', 0.3, 70, 170, 0.7); // 구름 사이로 보이는 먼 바다
        for (let i = 0; i < 40; i++) patch('255,255,255', 0.3, 40, 120, 0.5); // 옅은 안개
      } else {
        for (let i = 0; i < 16; i++) patch('135,85,35', 0.26, 70, 180, 0.6);
        for (let i = 0; i < 14; i++) patch('255,232,180', 0.28, 60, 150, 0.5);
        for (let i = 0; i < 190; i++) ripple('rgba(120,78,35,.15)', 60, 4, 1.2); // 바람결
        for (let i = 0; i < 130; i++) ripple('rgba(255,240,205,.16)', 60, 4, 1);
        x.fillStyle = 'rgba(105,70,35,.35)';
        for (let i = 0; i < 260; i++) G.circ(x, rnd(0, W), rnd(1, H - 1), rnd(0.4, 1.1)); // 자갈
      }
    });
    TILES[th].scale = G.scale;
    return TILES[th];
  }

  G.bg = {
    theme: 'sea', dist: 0, speed: 1.2, decor: [], roadX: 330, grad: null,
    reset(theme) {
      this.theme = theme;
      this.dist = 0;
      this.decor = [];
      const g = G.ctx.createLinearGradient(0, 0, 0, G.H);
      g.addColorStop(0, BG_COLS[theme][0]);
      g.addColorStop(1, BG_COLS[theme][1]);
      this.grad = g;
      for (let i = 0; i < 1300; i++) this.update();
    },
    // 해안 스테이지: 화면 y 위치의 육지 경계 x
    edge(sy) {
      const w = this.dist - sy;
      return 120 + 50 * Math.sin(w * 0.004) + 22 * Math.sin(w * 0.011 + 1.3);
    },
    add(kind, x, y, spd, size) {
      const d = { kind, x, y, spd, size, v: Math.floor(Math.random() * 60) }; // v: 모양 번호 겸 애니메이션 위상
      if (kind === 'cloud' || kind === 'puff') d.pts = cloudPts(size);
      if (kind === 'island') d.pts = blobPts(10);
      this.decor.push(d);
    },
    // 새로 나올 자리(화면 위쪽)가 같은 종류와 겹치지 않는지
    clear(kinds, x, y, r) {
      return !this.decor.some((d) => kinds.includes(d.kind) && G.dist2(d.x, d.y, x, y) < (d.size + r) ** 2);
    },
    update() {
      this.dist += this.speed;
      const th = this.theme, W = G.W, R = Math.random, s = this.speed;
      if (th === 'sea' || th === 'coast') {
        if (R() < 0.45) this.add('wave', R() * W, -10, s, 4 + R() * 8);
        if (R() < 0.12) this.add('glint', R() * W, -10, s, 2 + R() * 3);
        if (th === 'sea' && R() < 0.0045) {
          const x = R() * W, r = 40 + R() * 50;
          if (this.clear(['island'], x, -150, r * 1.5 + 30)) this.add('island', x, -150, s, r);
        }
        if (R() < 0.006) this.add('cloud', R() * W, -120, s * 1.9, 40 + R() * 40);
        if (th === 'coast') {
          const e = this.edge(-20);
          if (R() < 0.02) this.add('grass', R() * (e - 20), -20, s, 8 + R() * 16);
          if (R() < 0.006) {
            const x = 14 + R() * (e - 50);
            if (this.clear(['house', 'tree'], x, -20, 12)) this.add('house', x, -20, s, 14);
          }
          if (R() < 0.13) {
            const x = R() * (e - 24);
            if (x > 3 && this.clear(['house'], x, -20, 8)) this.add('tree', x, -20, s, 5 + R() * 6);
          }
          if (R() < 0.03) this.add('palm', e - 4 + R() * 10, -20, s, 6 + R() * 2.5);
        }
      } else if (th === 'sky') {
        if (R() < 0.022) this.add('puff', R() * W, -80, s * 0.6, 30 + R() * 40);
        if (R() < 0.007) this.add('cloud', R() * W, -150, s * 2.2, 50 + R() * 50);
      } else if (th === 'desert') {
        const offRoad = (x, r) => Math.abs(x - this.roadX) > 28 + r; // 도로 위에는 놓지 않음
        const drop = (rate, kind, y, r) => {
          if (R() >= rate) return;
          const x = R() * W;
          if (offRoad(x, r) && this.clear(['ruin', 'crater'], x, y, r)) this.add(kind, x, y, s, r);
        };
        if (R() < 0.03) this.add('dune', R() * W, -60, s, 40 + R() * 60);
        drop(0.05, 'rock', -20, 2 + R() * 5);
        drop(0.022, 'shrub', -20, 4 + R() * 4);
        drop(0.006, 'crater', -40, 9 + R() * 12);
        drop(0.006, 'ruin', -60, 18 + R() * 20);
        if (R() < 0.003) this.add('cloud', R() * W, -120, s * 1.9, 40 + R() * 30);
      }
      for (const d of this.decor) {
        d.y += d.spd;
        if (d.y > G.H + d.size * 2 + 60) d.dead = true;
      }
      G.compact(this.decor);
    },
    // 해안선을 따라 왼쪽 육지 영역 만들기 (off: 해안선에서 바다 쪽으로 민 거리)
    shore(c, off, closed = true) {
      c.beginPath();
      c.moveTo(this.edge(-20) + off, -20);
      for (let y = -8; y <= G.H + 20; y += 12) c.lineTo(this.edge(y) + off, y);
      if (closed) { c.lineTo(-20, G.H + 20); c.lineTo(-20, -20); c.closePath(); }
    },
    drawBase(c) {
      const th = this.theme, W = G.W, H = G.H, t = this.dist;
      c.fillStyle = this.grad;
      c.fillRect(0, 0, W, H);
      // 바닥 무늬 2장을 이어서 스크롤 (픽셀에 맞춰 이음새 방지)
      const px = (v) => Math.round(v * G.scale) / G.scale;
      const tile = groundTile(th).cv, y1 = px(t % H), y0 = px((t % H) - H);
      c.drawImage(tile, 0, y0, W, y1 - y0);
      c.drawImage(tile, 0, y1, W, H);

      if (th === 'sea' || th === 'coast') {
        c.strokeStyle = 'rgba(255,255,255,.2)';
        c.lineWidth = 1.3;
        c.beginPath();
        for (const d of this.decor) {
          if (d.kind !== 'wave') continue;
          c.moveTo(d.x - d.size, d.y);
          c.quadraticCurveTo(d.x, d.y - 3, d.x + d.size, d.y);
        }
        c.stroke();
        // 햇빛 반짝임: 적 탄과 헷갈리지 않게 얇은 가로선으로만
        c.fillStyle = '#dff4ff';
        for (const d of this.decor) {
          if (d.kind !== 'glint') continue;
          const a = Math.sin(t * 0.06 + d.v);
          if (a <= 0) continue;
          c.globalAlpha = a * 0.45;
          c.fillRect(d.x - d.size * a, d.y, d.size * 2 * a, 1);
        }
        c.globalAlpha = 1;
      }
      if (th === 'desert') for (const d of this.decor) if (d.kind === 'dune' && onScreen(d)) put(c, imgOf(d), d.x, d.y);
      if (th === 'desert') {
        const rx = this.roadX;
        c.fillStyle = 'rgba(110,78,42,.18)'; c.fillRect(rx - 29, 0, 58, H);
        c.fillStyle = 'rgba(110,78,42,.3)'; c.fillRect(rx - 24, 0, 48, H);
        c.fillStyle = 'rgba(255,235,190,.16)'; c.fillRect(rx - 5, 0, 10, H);
        c.fillStyle = 'rgba(70,46,22,.32)'; // 궤도 자국
        for (let y = -8 + (t % 8); y < H; y += 8) { c.fillRect(rx - 17, y, 8, 4); c.fillRect(rx + 9, y, 8, 4); }
      }
      if (th === 'coast') {
        const sw = Math.sin(t * 0.035); // 밀려왔다 빠지는 파도
        c.fillStyle = 'rgba(70,190,205,.16)'; this.shore(c, 74); c.fill();
        c.fillStyle = 'rgba(90,205,210,.24)'; this.shore(c, 50); c.fill();
        c.fillStyle = 'rgba(140,228,218,.38)'; this.shore(c, 32); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1.5; this.shore(c, 36 - sw * 5, false); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 2.5; this.shore(c, 20 + sw * 3, false); c.stroke();
        c.fillStyle = '#c9b27a'; this.shore(c, 18); c.fill();
        c.fillStyle = '#e2cf98'; this.shore(c, 12); c.fill();
        c.fillStyle = '#3f7a35'; this.shore(c, 0); c.fill();
        c.fillStyle = '#4b883c'; this.shore(c, -7); c.fill();
      }
      for (const d of this.decor) {
        if (!onScreen(d)) continue;
        switch (d.kind) {
          case 'island': {
            put(c, imgOf(d), d.x, d.y);
            const sw = Math.sin(t * 0.035 + d.v);
            c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.8;
            blobPath(c, d.x, d.y, d.size * 1.1 + 1 + sw * 1.5, d.pts); c.stroke();
            c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 1.2;
            blobPath(c, d.x, d.y, d.size * 1.24 - sw * 3, d.pts); c.stroke();
            break;
          }
          case 'puff':
            c.globalAlpha = 0.5; put(c, imgOf(d), d.x, d.y); c.globalAlpha = 1;
            break;
          case 'grass':
            c.fillStyle = d.v % 2 ? 'rgba(125,170,75,.25)' : 'rgba(30,75,35,.25)';
            G.ell(c, d.x, d.y, d.size, d.size * 0.7);
            break;
          case 'crater': case 'ruin': put(c, imgOf(d), d.x, d.y); break;
          case 'rock': put(c, ROCKS(d.v), d.x, d.y, d.size / 10); break;
          case 'shrub': put(c, SHRUBS(d.v), d.x, d.y, d.size / 10); break;
        }
      }
      if (th === 'coast') {
        for (const d of this.decor) {
          if (d.kind === 'tree') put(c, TREES(d.v), d.x, d.y, d.size / 10);
          else if (d.kind === 'palm') put(c, PALMS(d.v), d.x, d.y, d.size / 10);
          else if (d.kind === 'house') put(c, HOUSES(d.v), d.x, d.y);
        }
      }
    },
    drawClouds(c) {
      for (const d of this.decor) {
        if (d.kind !== 'cloud' || !onScreen(d)) continue;
        c.fillStyle = 'rgba(0,30,60,.13)'; cloudPath(c, d, 40, 60); c.fill();
        c.globalAlpha = 0.74; put(c, imgOf(d), d.x, d.y); c.globalAlpha = 1;
      }
    },
  };
})();
