'use strict';
/* SKY ACE - 중간보스 / 스테이지 보스
   흐름: enter → fight(부위 파괴 페이즈 -1 → 본체 페이즈 0..n) → dying
   부위가 남아 있는 동안 본체는 무적 */
(() => {
  const DOWN = Math.PI / 2;
  G.boss = null;
  // 스테이지 보스 내구도 배율 (중간보스 제외) — 부위와 본체 페이즈 체력에 모두 곱해짐
  // 스테이지가 올라갈수록 조금씩 단단해짐
  G.BOSS_HP_MUL = { ironclad: 1.0, serpent: 1.2, citadel: 1.4, goliath: 1.6 };

  /* ---------- 페이즈 전환 시 부서지는 부품 ----------
     breaks[k] = 본체 페이즈 k가 끝날 때 떨어져 나가는 조각 목록 (보스 중심 기준 좌표)
     조각: pts(다각형), body(비활성화할 판정 원 번호), emit(불·연기가 나는 지점), scar(구멍 대신 그을린 바닥색) */
  const BREAK_DUR = 75; // 흔들리다가 떨어져 나가기까지 프레임
  /* split 보스(1~3스테이지): 체력바 하나, 체력이 RAGE_AT 이하가 되면 컷신 후 2페이즈 */
  const RAGE_AT = 0.5;
  const CUT_DUR = 180;  // 컷신 길이 (프레임)
  const CUT_BREAK = 25; // 컷신 시작 후 부품이 흔들리기 시작하는 시점
  G.cutscene = null;    // 컷신 중이면 { t, dur, title, name, sub, line, textAt } — 플레이어 사격·피격 정지, UI 연출용
  /* 최종 보스 GOLIATH 페이즈 전환 (프레임)
     2페이즈 컷신: 연쇄 폭발 → CUT_SWAP 에 섬광·연기와 함께 전차(TANK) → 폭격기(BOMBER)로 바뀜
     3페이즈 변신: 연쇄 폭발 → TF_BLAST 에 큰 섬광·연기 속에서 로봇(03)으로 바뀜 → 연기가 걷힘 → TF_EYES 에 눈에 불이 들어옴 */
  const CUT_SWAP = 100;
  const TF_BLAST = 90;
  const TF_EYES = 175;
  const TF_DUR = 280;

  // 노이즈 오프셋을 위치 기반으로 줘서, 두 조각이 같은 변을 공유하면 찢어진 모양이 정확히 일치
  const noise = (x, y) => {
    const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  function jag(pts, amp = 5, step = 10) {
    const out = [], n = pts.length;
    for (let i = 0; i < n; i += 2) {
      const x0 = pts[i], y0 = pts[i + 1], x1 = pts[(i + 2) % n], y1 = pts[(i + 3) % n];
      const len = Math.hypot(x1 - x0, y1 - y0), m = Math.max(1, Math.round(len / step));
      let nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
      if (nx < 0 || (nx === 0 && ny < 0)) { nx = -nx; ny = -ny; }
      for (let k = 0; k < m; k++) {
        const t = k / m, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
        const o = k === 0 ? 0 : noise(Math.round(px), Math.round(py)) * amp;
        out.push(px + nx * o, py + ny * o);
      }
    }
    return out;
  }
  const chunk = (rect, opt = {}) => Object.assign({ pts: jag(rect, opt.amp || 5), body: [], emit: [] }, opt);

  function polyPath(c, pts, dx = 0, dy = 0, s = 1) {
    c.moveTo(pts[0] * s + dx, pts[1] * s + dy);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i] * s + dx, pts[i + 1] * s + dy);
    c.closePath();
  }
  function inPoly(pts, x, y) {
    let inside = false;
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function bbox(pts) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
      y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
    }
    return [x0, y0, x1, y1];
  }
  const mkCanvas = (w, h) => {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(w)); cv.height = Math.max(1, Math.ceil(h));
    return cv;
  };
  const offScale = () => Math.min(G.scale || 1, 2);

  // 찢어진 가장자리: 그을림 + 달아오른 테두리 (source-atop이라 기체 위에만 칠해짐)
  function charEdge(x, pts, glow) {
    x.save();
    x.globalCompositeOperation = 'source-atop';
    x.lineJoin = 'round';
    x.beginPath(); polyPath(x, pts);
    x.lineWidth = 9; x.strokeStyle = '#211813'; x.stroke();
    x.lineWidth = 2.5; x.strokeStyle = `rgba(255,${120 + glow * 60 | 0},40,${0.45 + glow * 0.35})`; x.stroke();
    x.restore();
  }
  function scarFill(x, ch) {
    const [x0, y0, x1, y1] = ch.box;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0;
    x.save();
    x.beginPath(); polyPath(x, ch.pts); x.clip();
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = ch.scar; x.fillRect(x0, y0, w, h);
    x.fillStyle = '#2b241e';
    G.ell(x, cx - w * 0.12, cy - h * 0.1, w * 0.32, h * 0.22);
    G.ell(x, cx + w * 0.15, cy + h * 0.18, w * 0.26, h * 0.16);
    x.fillStyle = '#17120f'; G.ell(x, cx, cy, w * 0.14, h * 0.1);
    x.strokeStyle = '#3a2f26'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(x0 + w * 0.2, y0 + h * 0.3); x.lineTo(x0 + w * 0.7, y0 + h * 0.45);
    x.moveTo(x0 + w * 0.3, y0 + h * 0.75); x.lineTo(x0 + w * 0.85, y0 + h * 0.6); x.stroke();
    x.restore();
  }

  /* 포구 불꽃: 본체(코어)가 탄을 쏘는 순간에만 코어 자리(def.muzzle 이 있으면 그 자리)가 잠깐 번쩍임
     한 번에 8발 이상(원형탄·꽃 탄막)이면 큰 불꽃. b.mz 남은 프레임, b.mzBig 큰 불꽃 여부. noGlow 보스는 그리지 않음 */
  const MZ_BIG = 8;
  const muzzle = (b, big) => {
    if (big || !(b.mz > 0 && b.mzBig)) { b.mz = big ? 10 : 5; b.mzBig = big; }
  };
  function drawMuzzle(c, b) {
    if (!(b.mz > 0)) return;
    const k = b.mz / (b.mzBig ? 10 : 5), s = b.mzBig ? 1.6 : 1;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const [x, y] of b.def.muzzles || [b.def.muzzle || b.def.core]) { // muzzles: 포구가 여러 개인 보스
      c.fillStyle = `rgba(255,140,40,${0.35 * k})`; G.circ(c, x, y + 2, 11 * s * (1.3 - k * 0.3));
      c.fillStyle = `rgba(255,190,80,${0.7 * k})`; G.ell(c, x, y + 5 * s, 4.5 * s, 9 * s * k + 3);
      c.fillStyle = `rgba(255,250,220,${0.9 * k})`; G.circ(c, x, y + 1, 3.2 * s);
    }
    c.restore();
  }

  /* ---------- 보스 이미지 (assets/boss/이름.png) ----------
     값: 보스 중심 기준 그릴 위치와 크기 [x, y, 폭, 높이]. 이미지가 없거나 로드 전이면 기존 도형으로 대신 그림 */
  const ART = {
    ironclad2: [-40.16, -185, 80.31, 370], // 1스테이지 보스 (234×1078, 길이 370)
    serpent2: [-210, -140.34, 420, 280.67], // 2스테이지 보스 (1245×832, 폭 420)
    citadel2: [-210, -118.125, 420, 236.25], // 3스테이지 보스 (1344×756, 폭 420)
    turret: [-12, -12.67, 24, 33.33],
    engine: [-16.67, -30, 33.33, 63.33],
  };
  for (const k in ART) ART[k] = G.addArt(k, `assets/boss/${k}.png`, ART[k]);
  /* 최종 보스 GOLIATH 페이즈별 그림: tank(거대 전차) → 01(폭격기) → 03(변신 로봇). 02 는 지금 쓰지 않음
     01·03 은 1245×832. GOL_SCALE: 폭격기·로봇 크기 (그림·판정·포탑 위치가 함께 바뀜)
     로봇은 폭격기보다 넓어서 0.88 을 한 번 더 곱함 */
  const GOL_SCALE = 0.8;
  const ROBOT_SCALE = 0.88 * GOL_SCALE;
  const GOL_BASE = [-246, -160, 492, 328.8]; // 원래 크기 (1 = 폭 492)
  const GOL_BOX = GOL_BASE.map((v) => v * GOL_SCALE);
  const ROBOT_BOX = GOL_BASE.map((v) => v * ROBOT_SCALE);
  /* 전차 그림 677×882. 좌표는 그림 픽셀로 적고 TK 로 바꿈 (중심 = 포탑 가운데). TANK_LEN: 포신 포함 화면 길이 */
  const TANK_LEN = 300;
  const TS = TANK_LEN / 882;
  const TK = (x, y, ...r) => [(x - 338.5) * TS, (y - 440) * TS, ...r.map((v) => v * TS)];
  const TANK_BOX = TK(0, 0, 677, 882);
  G.addArt('tank', 'assets/boss/tank.png', TANK_BOX);
  G.addArt('gol1', 'assets/boss/01.png', GOL_BOX);
  G.addArt('gol3', 'assets/boss/03.png', ROBOT_BOX);
  const drawArt = G.drawArt;
  function artShadow(c, name, [dx, dy, sc]) {
    c.save();
    c.translate(dx, dy); c.scale(sc, sc); c.globalAlpha = 0.18;
    const ok = drawArt(c, name, 'shadow');
    c.restore();
    return ok;
  }
  const artProp = (c, x, y, w) => {
    c.fillStyle = 'rgba(25,25,25,.4)';
    G.ell(c, x, y, w * (0.75 + 0.25 * ((G.frame >> 1) % 2)), 2);
  };

  /* 부위 그리기 (보스 중심 기준 좌표) */
  G.drawParts = (c, b) => {
    for (const p of b.parts) {
      const x = p.dx, y = p.dy;
      if (!p.alive && b.def.baked) {
        // 그림에 그려진 포탑: 검은 구멍 대신 반투명 그을음 + 깜빡이는 작은 불꽃 (연기는 updateBoss 에서)
        c.fillStyle = 'rgba(30,20,14,.35)'; G.circ(c, x, y, p.r * 0.9);
        c.fillStyle = 'rgba(30,20,14,.35)'; G.circ(c, x - 2, y + 1, p.r * 0.5);
        const k = ((((G.frame + Math.abs(p.dx) * 3) >> 2) % 3) + 3) % 3;
        c.fillStyle = k === 0 ? '#ff5a1a' : k === 1 ? '#ff9a2a' : '#ffd23a';
        G.ell(c, x, y - 2, 2.5 + k * 0.7, 4 + k);
        c.fillStyle = 'rgba(255,240,180,.85)'; G.circ(c, x, y, 1.5);
        continue;
      }
      if (!p.alive) {
        // 부서진 엔진·포탑: 검은 구멍 대신 모양은 그대로 두고 까맣게 탄 모습 + 작은 불꽃
        c.save();
        c.translate(x, y);
        if (p.kind !== 'engine') { c.rotate(p.ang - DOWN); c.scale(p.r / 10.5, p.r / 10.5); }
        const art = p.kind === 'engine' ? 'engine' : 'turret';
        if (drawArt(c, art, '')) {
          c.globalAlpha = 0.72; drawArt(c, art, 'shadow'); // 그을음
        } else {
          c.globalAlpha = 0.85; c.fillStyle = '#2a2622';
          if (p.kind === 'engine') G.ell(c, 0, 0, p.r * 0.6, p.r * 1.25); else G.circ(c, 0, 0, 10);
        }
        c.restore();
        const k = ((((G.frame + Math.abs(p.dx) * 3) >> 2) % 3) + 3) % 3;
        c.fillStyle = k === 0 ? '#ff5a1a' : k === 1 ? '#ff9a2a' : '#ffd23a';
        G.ell(c, x + 2, y - 3, 2.5 + k * 0.8, 4 + k * 1.2);
        c.fillStyle = 'rgba(255,240,180,.85)'; G.circ(c, x + 2, y - 1, 1.6);
        continue;
      }
      if (b.def.baked) { // 포탑이 보스 그림에 이미 그려져 있음: 맞을 때만 번쩍임
        if (p.flash > 0) { c.fillStyle = 'rgba(255,255,255,.55)'; G.circ(c, x, y, p.r); }
        continue;
      }
      c.save();
      c.translate(x, y);
      const mode = p.flash > 0 ? 'flash' : '';
      let ok;
      if (p.kind === 'engine') {
        ok = drawArt(c, 'engine', mode);
        if (ok) artProp(c, 0, 31, 24);
      } else { // 포탑 그림은 포신이 아래를 향함
        c.rotate(p.ang - DOWN);
        c.scale(p.r / 10.5, p.r / 10.5);
        ok = drawArt(c, 'turret', mode);
      }
      c.restore();
      if (ok) continue;
      if (p.kind === 'engine') {
        c.fillStyle = p.flash > 0 ? '#ffffff' : '#3e454d';
        G.ell(c, x, y, p.r * 0.6, p.r * 1.25);
        c.fillStyle = '#1f2327'; G.ell(c, x, y + p.r * 1.05, p.r * 0.45, p.r * 0.25);
        c.fillStyle = 'rgba(25,25,25,.4)';
        G.ell(c, x, y + p.r * 1.3, p.r * (0.9 + 0.25 * ((G.frame >> 1) % 2)), 2);
      } else {
        G.drawTurret(c, x, y, p.r, p.ang, p.flash > 0 ? '#ffffff' : '#7a7f86', '#3a3e44');
      }
    }
  };

  /* ---------- 보스 정의 ----------
     hull(c, b): 보스 중심을 원점으로 기체를 그림 / shadow(c, b): 그림자 (shadowT = 그림자 이동·축소량)
     box: 기체가 차지하는 영역 [x, y, 폭, 높이] — 부서진 모습을 그릴 때 쓰는 오프스크린 캔버스 크기 */
  const CITADEL_PTS = [0, 70, 215, -28, 210, -55, 150, -42, 105, -62, 52, -46, 0, -72, -52, -46, -105, -62, -150, -42, -210, -55, -215, -28];
  const CITADEL_FLAMES = [[-133, -22, 5], [-113, -26, 6], [113, -26, 6], [133, -22, 5], [-21, -112, 5], [21, -112, 5]];
  const GOLIATH_WING = [-238, 0, -40, 32, 40, 32, 238, 0, 238, -14, 40, -24, -40, -24, -238, -14];

  const flame = (c, x, y, w, len, up, hot) => {
    const f = len * (0.75 + 0.25 * ((G.frame >> 1) % 2));
    c.fillStyle = hot ? '#9adfff' : '#ff9a2a';
    G.poly(c, [x - w, y, x + w, y, x, y + (up ? -f : f)]);
    c.fillStyle = '#ffffff';
    G.poly(c, [x - w * 0.45, y, x + w * 0.45, y, x, y + (up ? -f : f) * 0.55]);
  };

  /* ---------- 최종 보스 3페이즈: 변신 로봇 (GOLIATH Ω, 03.png) ----------
     좌표는 원래 크기 그림 기준으로 적고 ROBOT_SCALE 을 곱함. 포탑은 그림에 그려져 있어 판정만 둠 (baked)
     b.dark: 등장 때 연기 속 실루엣 정도(1 검정 ~ 0), b.eyes: 눈 불빛(0 꺼짐 ~ 1 켜짐) */
  const RS = (v) => v * ROBOT_SCALE;
  const ROBOT_EYES = [[-11, -85], [11, -85]].map(([x, y]) => [RS(x), RS(y)]);  // 눈
  const ROBOT_GUNS = [[-234, 67], [234, 67]].map(([x, y]) => [RS(x), RS(y)]);  // 양팔 개틀링포 총구
  const ROBOT_HOT = 0.3; // 체력이 이 비율 이하면 폭주 (역방향 나선 추가, 탄속 증가)
  const ROBOT = {
    name: 'GOLIATH Ω', sub: '최종 전투 형태', line: '변형 완료 — 최종 형태 기동!', ty: 200, score: 300000,
    baked: true, noGlow: true,
    core: [0, RS(-26)], // 가슴의 빨간 코어
    body: [[0, -92, 20], [0, -30, 40], [0, 25, 28], [0, 72, 30], [-48, 88, 24], [48, 88, 24], [-82, -55, 30], [82, -55, 30],
      [-150, -80, 22], [150, -80, 22], [-210, -82, 16], [210, -82, 16], [-165, 30, 30], [165, 30, 30], [-210, 60, 20], [210, 60, 20]].map((a) => a.map(RS)),
    // 어깨 포탑 2개(5갈래 조준탄) + 허리 포탑 2개(번갈아 3갈래 바늘탄) — 모두 부술 수 있음
    parts: [
      { dx: RS(-44), dy: RS(-124), r: RS(16), hp: 300, f: 'sh', off: 0 },
      { dx: RS(44), dy: RS(-124), r: RS(16), hp: 300, f: 'sh', off: 45 },
      { dx: RS(-40), dy: RS(45), r: RS(16), hp: 300, f: 'hip', off: 0 },
      { dx: RS(40), dy: RS(45), r: RS(16), hp: 300, f: 'hip', off: 1 },
    ],
    pf: {
      sh(b, p, x, y) { if ((b.pt + p.off) % 90 === 0) G.pat.aimed(x, y, 3.4, 5, 0.18, { color: '#ff6a3a' }); },
      hip(b, p, x, y) {
        if (b.pt % 70 === 35 && ((b.pt / 70) | 0) % 2 === p.off) G.pat.aimed(x, y, 4.2, 3, 0.13, { kind: 'needle', color: '#ffd23a' });
      },
    },
    box: ROBOT_BOX,
    shadowT: [36, 60, 1],
    breaks: null,
    move(b) {
      const tx = G.W / 2 + Math.sin(b.t * 0.011) * 20, ty = this.ty + Math.sin(b.t * 0.019) * 12;
      b.x = G.lerp(b.x, tx, 0.05);
      b.y = G.lerp(b.y, ty, 0.05);
    },
    shadow(c) {
      if (artShadow(c, 'gol3', this.shadowT)) return;
      c.save(); c.translate(36, 60); c.scale(ROBOT_SCALE, ROBOT_SCALE); c.fillStyle = 'rgba(0,0,0,.18)';
      G.ell(c, 0, -20, 190, 50); G.ell(c, 0, 20, 60, 110);
      c.restore();
    },
    hull(c, b) {
      const fl = b.flash > 0 ? 'flash' : '';
      if (!drawArt(c, 'gol3', fl)) {
        c.save(); c.scale(ROBOT_SCALE, ROBOT_SCALE);
        c.fillStyle = fl ? '#c8ccd2' : '#5c6450';
        G.ell(c, 0, -60, 190, 30); G.ell(c, 0, 0, 70, 110); G.ell(c, -150, 30, 40, 45); G.ell(c, 150, 30, 40, 45);
        c.restore();
      }
      // 등장 때: 연기 속 검은 실루엣에서 점점 드러남
      if (b.dark > 0) { c.save(); c.globalAlpha = b.dark; drawArt(c, 'gol3', 'shadow'); c.restore(); }
      const eyes = b.eyes == null ? 1 : b.eyes;
      const pulse = 0.8 + 0.2 * Math.sin(G.frame * 0.15);
      const hot = b.state === 'fight' && b.hp <= b.hpMax * ROBOT_HOT;
      c.save();
      c.globalCompositeOperation = 'lighter';
      // 가슴 코어 불빛
      const [cx, cy] = this.core, on = 1 - (b.dark || 0);
      for (const [r, a] of [[34, 0.06], [22, 0.1], [12, 0.18]]) {
        c.fillStyle = `rgba(255,${hot ? 40 : 70},50,${a * on * pulse * (hot ? 1.6 : 1)})`;
        G.circ(c, cx, cy, r * GOL_SCALE * (hot ? 1.2 : 1));
      }
      // 눈 불빛
      if (eyes > 0) {
        for (const [ex, ey] of ROBOT_EYES) {
          c.fillStyle = `rgba(255,60,40,${0.25 * eyes * pulse})`; G.circ(c, ex, ey, 9 * GOL_SCALE);
          c.fillStyle = `rgba(255,200,170,${0.5 * eyes})`; G.circ(c, ex, ey, 2.5 * GOL_SCALE);
        }
      }
      c.restore();
    },
  };

  /* ---------- 최종 보스 2페이즈: 폭격기 (01.png) ----------
     좌표는 원래 크기 그림 기준으로 적혀 있음 → 아래에서 GOL_SCALE 만큼 줄임 */
  const BOMBER = {
    name: 'GOLIATH', sub: '초거대 폭격기', ty: 170,
    baked: true, ground: false, muzzles: null, boom: null,
    core: [0, 115],
    // 날개 아래 미사일 포드(바깥 2·안쪽 2) + 기수 쌍포
    parts: [
      { dx: -73, dy: 20, r: 15, hp: 220, f: 'wing', off: 0 },
      { dx: 73, dy: 20, r: 15, hp: 220, f: 'wing', off: 30 },
      { dx: -200, dy: 20, r: 15, hp: 220, f: 'wing', off: 15 },
      { dx: 200, dy: 20, r: 15, hp: 220, f: 'wing', off: 45 },
      { dx: 0, dy: 73, r: 17, hp: 260, f: 'nose', off: 0 },
    ],
    body: [[0, -100, 28], [0, -30, 30], [0, 40, 30], [0, 110, 24], [-80, 4, 26], [80, 4, 26], [-150, 0, 22], [150, 0, 22], [-215, -4, 16], [215, -4, 16], [-62, -140, 18], [62, -140, 18]],
    move(b) {
      // 전차 자리에서 이어서 부드럽게 움직임
      b.x = G.lerp(b.x, G.W / 2 + Math.sin(b.t * 0.01) * 45, 0.06);
      b.y = G.lerp(b.y, this.ty + Math.sin(b.t * 0.017) * 18, 0.06);
    },
    pf: {
      wing(b, p, x, y) { if ((b.pt + p.off) % 60 === 0) G.pat.aimed(x, y, 3.2, 3, 0.2, { color: '#ff6a3a' }); },
      nose(b, p, x, y) {
        if (b.pt % 8 === 0) G.eb(x, y, DOWN + Math.sin(b.pt * 0.03) * 0.8, 3.8, { kind: 'needle', color: '#ffd23a' });
      },
    },
    box: [-250, -172, 500, 352],
    shadowT: [36, 60, 1],
    breaks: null,
    shadow(c) {
      if (artShadow(c, 'gol1', this.shadowT)) return;
      c.save(); c.translate(36, 60); c.scale(GOL_SCALE, GOL_SCALE); c.fillStyle = 'rgba(0,0,0,.18)'; G.poly(c, GOLIATH_WING); G.ell(c, 0, 10, 24, 150); c.restore();
    },
    hull(c, b) {
      const fl = b.flash > 0;
      if (drawArt(c, 'gol1', fl ? 'flash' : '')) {
        for (const ex of [-200, -150, -100, -50, 50, 100, 150, 200]) artProp(c, ex * GOL_SCALE, 51 * GOL_SCALE, 16 * GOL_SCALE);
        return;
      }
      c.save(); c.scale(GOL_SCALE, GOL_SCALE);
      const body = fl ? '#c8ccd2' : '#6b6e66', wcol = fl ? '#b8bcc2' : '#5c5f58';
      const wing = GOLIATH_WING;
      c.fillStyle = wcol; G.rrect(c, -85, -142, 170, 20, 6); c.fill();
      G.poly(c, wing);
      c.fillStyle = '#c43b2c'; c.fillRect(-228, -12, 10, 20); c.fillRect(218, -12, 10, 20);
      for (const ex of [-200, -150, -100, -50, 50, 100, 150, 200]) {
        c.fillStyle = '#3a3f46'; G.ell(c, ex, 26, 9, 22);
        c.fillStyle = 'rgba(25,25,25,.4)'; G.ell(c, ex, 50, 12 + 3 * ((G.frame >> 1) % 2), 2);
      }
      c.fillStyle = body; G.ell(c, 0, 10, 27, 155);
      c.fillStyle = 'rgba(0,0,0,.12)'; G.ell(c, 0, 10, 10, 140);
      c.fillStyle = '#9fd2e0'; G.ell(c, 0, 140, 14, 12);
      c.restore();
    },
  };
  {
    const d = BOMBER, k = GOL_SCALE;
    d.core = d.core.map((v) => v * k);
    d.parts = d.parts.map((p) => Object.assign({}, p, { dx: p.dx * k, dy: p.dy * k, r: p.r * k }));
    d.body = d.body.map((a) => a.map((v) => v * k));
    d.box = d.box.map((v) => v * k);
  }

  /* ---------- 최종 보스 1페이즈: 거대 전차 (tank.png) ----------
     포탑은 그림에 그려져 있어 판정만 둠 (baked). 좌표는 그림 픽셀(TK) */
  const tankPart = (x, y, r, hp, f, off) => {
    const [dx, dy, pr] = TK(x, y, r);
    return { dx, dy, r: pr, hp, f, off };
  };
  const TANK_WHEELS = [[122, 40], [555, 40], [122, 750], [555, 750]].map(([x, y]) => TK(x, y));
  const TANK = {
    name: 'GOLIATH', sub: '초중전차', ty: 180,
    baked: true, ground: true,
    core: TK(338.5, 872), // 쌍포신 끝 가운데
    muzzles: [TK(281, 872), TK(396, 872)], // 왼쪽·오른쪽 포구
    // 네 모서리 쌍포 + 양옆 미사일 포드
    parts: [
      tankPart(117, 586, 46, 220, 'gun', 0),
      tankPart(560, 586, 46, 220, 'gun', 30),
      tankPart(117, 216, 46, 220, 'gun', 15),
      tankPart(560, 216, 46, 220, 'gun', 45),
      tankPart(92, 408, 50, 180, 'pod', 0),
      tankPart(585, 408, 50, 180, 'pod', 8),
    ],
    // 양옆은 맨 뒤에만 판정을 둠: 앞 포탑을 부수면 그 뒤의 포드·뒷포탑도 노릴 수 있게
    body: [TK(338, 120, 125), TK(338, 385, 160), TK(338, 610, 140), TK(338, 790, 85), TK(115, 90, 80), TK(562, 90, 80)],
    // 폭발·연기가 나는 자리 (양옆 차체 포함)
    boom: [TK(338, 120, 125), TK(338, 385, 160), TK(338, 610, 140), TK(115, 130, 90), TK(562, 130, 90), TK(115, 400, 90), TK(562, 400, 90), TK(115, 650, 90), TK(562, 650, 90)],
    move(b) {
      b.x = G.W / 2 + Math.sin(b.t * 0.006) * 45;
      b.y = this.ty + Math.sin(b.t * 0.009) * 8;
    },
    pf: {
      gun(b, p, x, y) { if ((b.pt + p.off) % 60 === 0) G.pat.aimed(x, y, 3.2, 3, 0.2, { color: '#ff6a3a' }); },
      pod(b, p, x, y) {
        if ((b.pt + p.off) % 16 === 0) G.eb(x, y + p.r, DOWN + Math.sin(b.pt * 0.03) * 0.8, 3.8, { kind: 'needle', color: '#ffd23a' });
      },
    },
    box: TANK_BOX,
    shadowT: [7, 10, 1],
    breaks: null,
    shadow(c) {
      // 바퀴에서 이는 모래 먼지 (바깥쪽 위로 퍼지며 사라짐)
      c.save();
      TANK_WHEELS.forEach(([x, y], w) => {
        const side = x < 0 ? -1 : 1;
        for (let i = 0; i < 4; i++) {
          const q = ((G.frame / 56 + i / 4 + w * 0.13) % 1);
          c.fillStyle = `rgba(238,218,178,${0.55 * (1 - q)})`;
          G.circ(c, x + side * (10 + q * 26), y - q * 30 + (i % 2) * 8, 6 + q * 13);
        }
      });
      c.restore();
      if (artShadow(c, 'tank', this.shadowT)) return;
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-90, -128, 194, 252);
    },
    hull(c, b) {
      const fl = b.flash > 0;
      if (drawArt(c, 'tank', fl ? 'flash' : '')) return;
      c.fillStyle = fl ? '#b8bcc2' : '#3a3a38'; c.fillRect(-94, -148, 40, 264); c.fillRect(54, -148, 40, 264);
      c.fillStyle = fl ? '#c8ccd2' : '#b08a4c'; c.fillRect(-60, -138, 120, 234); G.circ(c, 0, -18, 58);
      c.fillStyle = fl ? '#ffffff' : '#5c6058'; c.fillRect(-26, 24, 13, 126); c.fillRect(13, 24, 13, 126);
    },
  };

  G.BOSSES = {
    ironclad: {
      name: 'IRONCLAD', sub: '거대 전함', ground: true, ty: 190, score: 50000,
      split: true, rage: '함교 붕괴 — 전 포문 개방!',
      baked: true, // 포탑이 그림(ironclad2.png)에 그려져 있음 (판정만)
      core: [0, 10], // 앞쪽 함교 위 둥근 돔
      // 3연장 주포 4 (뒤 2·앞 2) + 함교 옆 부포 4 (포신이 옆으로 나온 포탑)
      parts: [
        { dx: 0, dy: -118, r: 13, hp: 170, f: 'main', off: 0 },
        { dx: 0, dy: -82, r: 13, hp: 170, f: 'main', off: 50 },
        { dx: 0, dy: 60, r: 13, hp: 170, f: 'main', off: 25 },
        { dx: 0, dy: 90, r: 13, hp: 170, f: 'main', off: 75 },
        { dx: -26, dy: -39, r: 9, hp: 50, f: 'gun', off: 0 },
        { dx: 26, dy: -39, r: 9, hp: 50, f: 'gun', off: 18 },
        { dx: -26, dy: 0, r: 9, hp: 50, f: 'gun', off: 9 },
        { dx: 26, dy: 0, r: 9, hp: 50, f: 'gun', off: 27 },
      ],
      body: [[0, -155, 24], [0, -105, 36], [0, -45, 40], [0, 15, 40], [0, 70, 38], [0, 120, 30], [0, 162, 18]],
      move(b) { b.x = G.W / 2 + Math.sin(b.t * 0.008) * 40; },
      tick(b) { if (b.t % 6 === 0) G.smoke(b.x + G.rand(-4, 4), b.y - 74, 8, -1.2); },
      pf: {
        main(b, p, x, y) { if ((b.pt + p.off) % 100 === 0) G.pat.aimed(x, y, 2.8, 5, 0.17, { color: '#ff6a3a' }); },
        gun(b, p, x, y) { if ((b.pt + p.off) % 36 === 0) G.pat.aimed(x, y, 4.2, 1, 0, { kind: 'needle', color: '#ffd23a' }); },
      },
      phases: [
        { hp: 1200, fn(b, x, y) {
          if (b.pt % 50 === 0) G.pat.ring(x, y, 2.4, 16, ((b.pt / 50) % 2) * 0.196, { kind: 'big', color: '#ff4d6a' });
          if (b.pt % 100 === 25) G.pat.aimed(x, y + 40, 3.4, 7, 0.12);
        } },
        { hp: 1300, fn(b, x, y) {
          if (b.pt % 6 === 0) {
            const a = b.pt * 0.045;
            for (let k = 0; k < 3; k++) G.eb(x, y, a + (k * G.TAU) / 3, 2.6, { color: '#9a6aff' });
          }
          if (b.pt % 80 === 40) G.pat.aimed(x, y, 5, 3, 0.1, { kind: 'needle', color: '#ffd23a' });
        } },
      ],
      // 2페이즈 컷신: 함교+굴뚝이 통째로 날아가고 불타는 갑판이 남음
      box: [-130, -390, 260, 590], // 배 뒤 물결까지 들어가는 크기
      breaks: [
        [chunk([-12, -74, 12, -74, 12, -60, 18, -60, 18, 38, -18, 38, -18, -60, -12, -60], { amp: 3, scar: '#6d4c2e', emit: [[-8, -32], [9, -6], [0, 22]] })],
      ],
      hull(c, b) {
        const ok = G.artReady('ironclad2');
        if (ok) {
          G.drawWake(c, 366, 80);
          c.fillStyle = 'rgba(255,255,255,.28)'; G.ell(c, 0, -4, 46 + Math.sin(G.frame * 0.08) * 1.5, 192);
          drawArt(c, 'ironclad2', b.flash > 0 ? 'flash' : '');
          return;
        }
        G.drawShip(c, 0, 0, 340, 104, b.flash > 0 ? '#9aa4ae' : '#5b646e', '#8a7a5c');
        c.fillStyle = '#4b535c'; G.rrect(c, -28, -58, 56, 92, 10); c.fill();
        c.fillStyle = '#6c7680'; G.rrect(c, -19, -44, 38, 58, 7); c.fill();
        c.fillStyle = '#2e3338'; G.ell(c, 0, -66, 11, 15);
      },
    },

    serpent: {
      name: 'SEA SERPENT', sub: '초대형 비행정', ty: 150, score: 80000,
      split: true, rage: '날개 손상 — 폭주 비행 개시!',
      baked: true, // 미사일·기관총이 그림(serpent2.png)에 그려져 있음 (판정만)
      core: [0, -109], // 꼬리 쪽 대포 (큰 탄막이 여기서 나옴)
      muzzle: [0, -97], // 포구 불꽃 자리: 꼬리 대포 포신 끝
      // 동체 옆 미사일 2 + 날개 아래 쌍열 기관총 4 (엔진은 그림만)
      parts: [
        { dx: -43, dy: 18, r: 9, hp: 160, f: 'msl', off: 0 },
        { dx: 42, dy: 18, r: 9, hp: 160, f: 'msl', off: 40 },
        { dx: -129, dy: 22, r: 10, hp: 140, f: 'gun', off: 0 },
        { dx: -85, dy: 25, r: 10, hp: 140, f: 'gun', off: 35 },
        { dx: 84, dy: 25, r: 10, hp: 140, f: 'gun', off: 17 },
        { dx: 127, dy: 22, r: 10, hp: 140, f: 'gun', off: 52 },
      ],
      // 0~5 동체, 6~13 날개(안쪽→바깥), 14~15 꼬리날개
      body: [[0, -115, 16], [0, -70, 20], [0, -25, 26], [0, 25, 38], [0, 75, 26], [0, 120, 20],
        [-70, -5, 18], [70, -5, 18], [-110, -8, 18], [110, -8, 18], [-150, -10, 16], [150, -10, 16], [-190, -10, 14], [190, -10, 14],
        [-60, -117, 13], [60, -117, 13]],
      move(b) {
        b.x = G.W / 2 + Math.sin(b.t * 0.012) * 90;
        b.y = this.ty + Math.sin(b.t * 0.024) * 25;
      },
      pf: {
        msl(b, p, x, y) { // 미사일 끝에서 3갈래 조준탄 + 가끔 큰 원형탄
          if ((b.pt + p.off) % 80 === 0) G.pat.aimed(x, y + 16, 3.2, 3, 0.2, { color: '#ff6a3a' });
          if ((b.pt + p.off) % 160 === 40) G.pat.ring(x, y + 16, 2.2, 10, 0, { kind: 'big', color: '#ff8a2a' });
        },
        gun(b, p, x, y) { // 쌍열 기관총: 70프레임마다 바늘탄 3발 연사
          const k = (b.pt + p.off) % 70;
          if (k < 12 && k % 4 === 0) G.pat.aimed(x, y + 20, 4.6, 1, 0, { kind: 'needle', color: '#ffd23a' });
        },
      },
      phases: [
        { hp: 1600, fn(b, x, y) {
          if (b.pt % 8 === 0) G.pat.fan(x, y + 30, DOWN + Math.sin(b.pt * 0.035) * 1.1, 3.6, 3, 0.28, { color: '#ff4d6a' });
          if (b.pt % 90 === 45) G.pat.ring(x, y, 2, 14, Math.random(), { kind: 'big', color: '#ffa03a' });
        } },
        { hp: 1600, fn(b, x, y) {
          if (b.pt % 32 === 0) {
            const dir = (b.pt / 32) % 2 ? 1 : -1;
            G.pat.ring(x, y, 2.6, 20, b.pt * 0.01, { turn: 0.012 * dir, turnFor: 90, color: dir > 0 ? '#5ad1ff' : '#ff5ad1' });
          }
          if (b.pt % 22 === 0) G.pat.aimed(x, y + 20, 4.6, 1, 0, { kind: 'needle', color: '#ffd23a' });
        } },
      ],
      // 2페이즈 컷신: 오른쪽 날개 끝과 왼쪽 꼬리날개가 떨어져 나감
      box: [-212, -142, 424, 284],
      shadowT: [40, 60, 1],
      breaks: [
        [
          chunk([165, -32, 215, -32, 215, 28, 165, 28], { amp: 5, body: [13], emit: [[165, -12], [165, 4]] }),
          chunk([-82, -141, -44, -141, -44, -95, -82, -95], { amp: 4, body: [14], emit: [[-45, -117]] }),
        ],
      ],
      shadow(c) {
        if (artShadow(c, 'serpent2', this.shadowT)) return;
        c.fillStyle = 'rgba(0,0,0,.1)';
        G.ell(c, 40, 60, 190, 26); G.ell(c, 40, 60, 30, 110);
      },
      hull(c, b) {
        const X = 0, Y = 0, fl = b.flash > 0;
        if (drawArt(c, 'serpent2', fl ? 'flash' : '')) return;
        const body = fl ? '#c8ccd2' : '#6e7a86', wing = fl ? '#b8bcc2' : '#5d6874';
        c.fillStyle = wing; G.rrect(c, X - 70, Y - 122, 140, 18, 6); c.fill();
        c.fillStyle = body; G.ell(c, X, Y - 5, 34, 125);
        c.fillStyle = 'rgba(0,0,0,.15)'; G.ell(c, X, Y + 10, 12, 100);
        c.fillStyle = wing; G.rrect(c, X - 195, Y - 36, 390, 30, 10); c.fill();
        c.fillStyle = '#c43b2c'; c.fillRect(X - 185, Y - 36, 10, 30); c.fillRect(X + 175, Y - 36, 10, 30);
        c.fillStyle = body; G.ell(c, X - 165, Y - 8, 8, 22); G.ell(c, X + 165, Y - 8, 8, 22);
        c.fillStyle = '#9fd2e0'; G.ell(c, X, Y + 95, 14, 10);
      },
    },

    citadel: {
      name: 'CLOUD CITADEL', sub: '공중 요새', ty: 160, score: 120000,
      split: true, rage: '외벽 붕괴 — 코어 출력 최대!',
      baked: true, // 포탑이 그림(citadel2.png)에 그려져 있음 (판정만)
      core: [0, 80], // 기수의 주황색 불빛
      // 갑판 쌍포 2 + 함교 옆 포 2 + 날개 끝 아래 포드 2(원형탄)
      parts: [
        { dx: 2, dy: 18, r: 15, hp: 150, f: 't', off: 0 },
        { dx: 1, dy: 51, r: 14, hp: 150, f: 't', off: 35 },
        { dx: -26, dy: -43, r: 11, hp: 150, f: 't', off: 12 },
        { dx: 24, dy: -43, r: 11, hp: 150, f: 't', off: 47 },
        { dx: -176, dy: 21, r: 11, hp: 150, f: 't', off: 24, outer: true },
        { dx: 176, dy: 21, r: 11, hp: 150, f: 't', off: 59, outer: true },
      ],
      // 0~4 동체, 5~10 날개(안쪽→바깥), 11~12 꼬리날개, 13~14 동체 옆 엔진
      body: [[0, -90, 20], [0, -40, 32], [0, 10, 40], [0, 55, 36], [0, 95, 24], [-75, 0, 24], [75, 0, 24], [-130, 5, 24], [130, 5, 24],
        [-185, 5, 18], [185, 5, 18], [-60, -93, 16], [60, -93, 16], [-47, 38, 16], [47, 38, 16]],
      move(b) { b.x = G.W / 2 + Math.sin(b.t * 0.008) * 28; },
      pf: {
        t(b, p, x, y) {
          if ((b.pt + p.off) % 70 === 0) G.pat.aimed(x, y, 4.5, 1, 0, { kind: 'needle', color: '#ffd23a' });
          if (p.outer && (b.pt + p.off) % 120 === 60) G.pat.ring(x, y, 2.4, 8, 0, { color: '#ff6a3a' });
        },
      },
      phases: [
        { hp: 1700, fn(b, x, y) {
          if (b.pt % 6 === 0) {
            const a = b.pt * 0.035;
            G.eb(x, y, a, 2.5, { color: '#ff5ad1' });
            G.eb(x, y, a + Math.PI, 2.5, { color: '#ff5ad1' });
            G.eb(x, y, -a, 2.5, { color: '#5ad1ff' });
            G.eb(x, y, -a + Math.PI, 2.5, { color: '#5ad1ff' });
          }
        } },
        { hp: 3500, fn(b, x, y) {
          if (b.pt % 8 === 0) {
            for (let k = 0; k < 6; k++) G.eb(x, y, b.pt * 0.045 + (k * G.TAU) / 6, 0.6, { accel: 0.035, maxSpd: 3.8, color: '#7dff7a' });
          }
          if (b.pt % 120 === 60) G.pat.aimed(x, y, 3, 5, 0.25, { kind: 'big', color: '#ff4d6a' });
          if (b.pt % 160 < 40 && b.pt % 8 === 0) G.pat.aimed(x, y + 20, 5.2, 1, 0, { kind: 'needle', color: '#ffd23a' });
        } },
      ],
      // 2페이즈 컷신: 왼쪽 날개(끝~바깥 엔진 바깥)와 오른쪽 날개 끝이 떨어져 나감
      box: [-215, -122, 430, 244],
      shadowT: [30, 55, 0.85],
      breaks: [
        [
          chunk([-220, -30, -150, -30, -150, 45, -220, 45], { amp: 6, body: [9], emit: [[-150, 0], [-150, 15], [-150, 30]] }),
          chunk([160, -30, 220, -30, 220, 45, 160, 45], { amp: 6, body: [10], emit: [[160, 5], [160, 22]] }),
        ],
      ],
      shadow(c) {
        if (artShadow(c, 'citadel2', this.shadowT)) return;
        c.save(); c.translate(30, 55); c.scale(0.85, 0.85); c.fillStyle = 'rgba(0,30,60,.18)'; G.poly(c, CITADEL_PTS); c.restore();
      },
      hull(c, b) {
        const pts = CITADEL_PTS;
        // 엔진 뒤쪽(위) 분사 불꽃: 날개 엔진 4 + 꼬리 쪽 엔진 2
        for (const [ex, ey, w] of CITADEL_FLAMES) flame(c, ex, ey, w, w * 2.2, true, false);
        if (drawArt(c, 'citadel2', b.flash > 0 ? 'flash' : '')) return;
        c.fillStyle = b.flash > 0 ? '#c4c8d0' : '#5a5f6e'; G.poly(c, pts);
        c.save(); c.scale(0.7, 0.7); c.fillStyle = '#4a4e5c'; G.poly(c, pts); c.restore();
        c.fillStyle = '#c43b2c'; G.poly(c, [205, -30, 215, -28, 210, -55, 200, -52]); G.poly(c, [-205, -30, -215, -28, -210, -55, -200, -52]);
        for (const ex of [-130, -78, 78, 130]) {
          c.fillStyle = G.frame % 6 < 3 ? '#ffb03a' : '#ff7a2a';
          G.ell(c, ex, -52, 7, 4);
        }
        c.fillStyle = '#6a7082'; G.ell(c, 0, 0, 38, 56);
        c.fillStyle = '#9fd2e0'; G.ell(c, 0, 34, 12, 9);
      },
    },

    // 1페이즈 전차(TANK) → 2페이즈 폭격기(BOMBER) → 3페이즈 로봇(ROBOT). 본체 공격은 모두 여기 phases 에 있음
    goliath: Object.assign({}, TANK, {
      score: 200000,
      split: true, rage: '전차 파괴 — 폭격기 형태로 이륙!',
      robot: true,  // 2페이즈 체력이 0이 되면 변신 컷신 → 3페이즈 로봇
      swap: BOMBER, // 2페이즈 컷신에서 이 형태로 바뀜 (포탑도 새로 생김)
      phases: [
        { hp: 1900, fn(b, x, y) {
          // 전차 쌍포신: 조준탄은 왼쪽·오른쪽 번갈아, 부채탄은 그 반대쪽, 회전탄은 양쪽에서 한 갈래씩
          const mx = b.def.muzzles.map((m) => b.x + m[0]), side = ((b.pt / 30) | 0) % 2;
          if (b.pt % 30 === 0) G.pat.aimed(mx[side], y, 3, 9, 0.14);
          if (b.pt % 30 === 15) G.pat.fan(mx[1 - side], y, DOWN, 2.6, 8, 0.22, { kind: 'big', color: '#ff8a2a' });
          if (b.pt % 8 === 4) for (let k = 0; k < 2; k++) G.eb(mx[k], y, b.pt * 0.03 + k * Math.PI, 2, { kind: 'small', color: '#ffd23a' });
        } },
        { hp: 2100, fn(b, x, y) {
          if (b.pt % 6 === 0) {
            for (let k = 0; k < 3; k++) {
              G.eb(x, y, b.pt * 0.04 + (k * G.TAU) / 3, 2.4, { color: '#ff5ad1' });
              G.eb(x, y, -b.pt * 0.04 + (k * G.TAU) / 3, 2.4, { color: '#5ad1ff' });
            }
          }
          if (b.pt % 40 === 20) G.pat.aimed(x, y, 4.8, 3, 0.12, { kind: 'needle', color: '#ffd23a' });
        } },
        // 3페이즈 (로봇): 가슴 코어 4갈래 회전탄 + 주기적 원형탄, 양팔 개틀링포 연사. 체력 30% 이하면 역방향 나선 추가
        { hp: 2600, fn(b, x, y) {
          const hot = b.hp <= b.hpMax * ROBOT_HOT, sp = hot ? 1.2 : 1;
          if (b.pt % 5 === 0) for (let i = 0; i < 4; i++) G.eb(x, y, b.pt * 0.032 + (i * G.TAU) / 4, 2.4 * sp, { color: '#ff5a5a' });
          if (hot && b.pt % 10 === 5) for (let i = 0; i < 4; i++) G.eb(x, y, -b.pt * 0.032 + (i * G.TAU) / 4 + 0.4, 2.2 * sp, { color: '#ffb03a' });
          if (b.pt % 180 === 90) {
            G.pat.ring(x, y, 2 * sp, 28, Math.random(), { kind: 'big', color: '#ff4d6a' });
            G.fx.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 22, max: 22, size: 110, color: '#ff9a8a' });
          }
          const g = b.pt % 150;
          if (g < 40 && g % 5 === 0) {
            for (const [gx, gy] of ROBOT_GUNS) {
              const ax = b.x + gx, ay = b.y + gy;
              G.eb(ax, ay, G.aimAt(ax, ay) + G.rand(-0.08, 0.08), 4.2 * sp, { kind: 'needle', color: '#ffd23a' });
              G.spark(ax, ay, '#ffe08a');
            }
          }
        } },
      ],
    }),
  };

  /* 중간보스: 스테이지마다 강화되는 대형 폭격기 */
  function makeMidDef() {
    const s = G.stageIdx;
    const pal = [G.PAL.enemy, G.PAL.enemy2, G.PAL.ace, G.PAL.boss][s] || G.PAL.enemy;
    return {
      name: 'FORTRESS', sub: '중폭격기', ty: 150, score: 15000, timeout: 1700, mid: true,
      core: [0, 30],
      parts: [
        { dx: -62, dy: 8, r: 14, hp: 90 + 40 * s, f: 't', off: 0 },
        { dx: 62, dy: 8, r: 14, hp: 90 + 40 * s, f: 't', off: 30 },
      ],
      body: [[0, 0, 26], [0, 50, 18], [0, -50, 18], [-55, 4, 18], [55, 4, 18], [-90, 2, 12], [90, 2, 12]],
      move(b) { b.x = G.W / 2 + Math.sin(b.t * 0.012) * 70; },
      pf: { t(b, p, x, y) { if ((b.pt + p.off) % 60 === 0) G.pat.aimed(x, y, 3, 3, 0.2, { color: '#ff6a3a' }); } },
      phases: [{ hp: 600 + 260 * s, fn(b, x, y) {
        if (b.pt % 70 === 0) G.pat.ring(x, y, 2.2, 14 + 2 * s, b.pt * 0.02, { kind: 'big', color: '#ff8a2a' });
        if (b.pt % 30 === 15) G.pat.aimed(x, y + 20, 3.6, s >= 2 ? 3 : 1, 0.15, { kind: 'needle', color: '#ffd23a' });
        if (s >= 1 && b.pt % 8 === 0) G.eb(x, y, b.pt * 0.06, 2.2, { kind: 'small', color: '#ff5ad1' });
      } }],
      hull(c, b) {
        G.drawShadow(c, 'enemyBomber', 0, 0, 2.4, DOWN);
        G.drawPlane(c, 'enemyBomber', 0, 0, 2.4, DOWN, b.flash > 0 ? G.PAL.flash : pal, 0, true);
      },
    };
  }

  const makeParts = (def, mul) => def.parts.map((p) =>
    Object.assign({}, p, { hp: Math.round(p.hp * mul), hpMax: Math.round(p.hp * mul), alive: true, flash: 0, ang: DOWN }));

  G.startBoss = (key) => {
    const def = key === 'mid' ? makeMidDef() : G.BOSSES[key];
    const mul = def.mid ? 1 : (G.BOSS_HP_MUL[key] || 1);
    G.boss = {
      hpMul: mul,
      def, mid: !!def.mid, x: G.W / 2, y: -230, t: 0, pt: 0,
      phase: -1, state: 'enter', hp: 0, hpMax: 1, flash: 0, pause: 0, dying: 0,
      parts: makeParts(def, mul),
      broken: [],  // 떨어져 나간(또는 떨어지는 중인) 조각 { ch, done, emit }
      breaking: null,
      frags: [],   // 화면에 날아가는 조각
      off: new Set(), // 비활성화된 몸체 판정 원 번호
      cv: null,
      cut: 0,
    };
    G.cutscene = null;
  };

  /* ---------- 부서짐 처리 ---------- */
  // 조각 이미지 만들기: 현재 기체 모습에서 조각 모양만 잘라냄 (원본 / 그을린 테두리 / 달아오른 색 3장)
  function makeFrag(b, ch, srcImg) {
    const def = b.def, os = offScale();
    const [x0, y0, x1, y1] = ch.box;
    const w = x1 - x0 + 8, h = y1 - y0 + 8, ox = x0 - 4, oy = y0 - 4;
    const base = mkCanvas(w * os, h * os), x = base.getContext('2d');
    x.setTransform(os, 0, 0, os, -ox * os, -oy * os);
    if (srcImg) {
      const [bx, by, bw, bh] = def.box;
      x.drawImage(srcImg, bx, by, bw, bh);
    } else {
      const fb = Object.assign({}, b, { flash: 0 });
      def.hull(x, fb);
      G.drawParts(x, fb);
    }
    x.globalCompositeOperation = 'destination-in';
    x.globalAlpha = 1; x.fillStyle = '#000'; // 앞서 그린 반투명 색이 남아 있으면 조각이 반투명해짐
    x.beginPath(); polyPath(x, ch.pts); x.fill();
    const copy = (fn) => {
      const cv = mkCanvas(base.width, base.height), y = cv.getContext('2d');
      y.drawImage(base, 0, 0);
      y.setTransform(os, 0, 0, os, -ox * os, -oy * os);
      fn(y);
      return cv;
    };
    const crack = copy((y) => charEdge(y, ch.pts, 1));
    const hot = copy((y) => { y.globalCompositeOperation = 'source-atop'; y.fillStyle = '#ff5a1a'; y.fillRect(ox, oy, w, h); });
    return { img: base, crack, hot, w, h, lx: ox + w / 2, ly: oy + h / 2, ch };
  }

  function startBreak(b, list) {
    const frags = [];
    for (const src of list) {
      const ch = Object.assign({}, src, { box: bbox(src.pts) });
      // 앞서 부서진 조각의 불씨 중 이번 조각에 덮이는 것은 없앰
      for (const e of b.broken) e.emit = e.emit.filter(([ex, ey]) => !inPoly(ch.pts, ex, ey));
      const f = makeFrag(b, ch);
      f.state = 'shake'; f.t = 0; f.x = b.x + f.lx; f.y = b.y + f.ly; f.rot = 0; f.s = 1; f.a = 1;
      b.broken.push({ ch, done: false, emit: ch.emit.slice() });
      b.frags.push(f);
      frags.push(f);
      for (const i of ch.body) b.off.add(i);
      // 조각과 함께 떨어져 나가는 포탑은 그대로 파괴 처리 (점수 없음)
      for (const p of b.parts) if (p.alive && inPoly(ch.pts, p.dx, p.dy)) p.alive = false;
    }
    b.breaking = { t: 0, frags };
  }

  function updateBreak(b) {
    const br = b.breaking, ground = b.def.ground;
    if (br) {
      br.t++;
      const p = br.t / BREAK_DUR;
      for (const f of br.frags) {
        if (br.t % 6 === 0 || Math.random() < p * 0.15) {
          const [x0, y0, x1, y1] = f.ch.box;
          let ex, ey, tries = 0;
          do { ex = G.rand(x0, x1); ey = G.rand(y0, y1); } while (!inPoly(f.ch.pts, ex, ey) && ++tries < 8);
          G.explode(b.x + ex, b.y + ey, 0.45 + p * 0.4);
          if (br.t % 12 === 0) G.audio.play('explode');
        }
        if (br.t % 3 === 0) G.spark(b.x + f.lx + G.rand(-f.w, f.w) * 0.4, b.y + f.ly + G.rand(-f.h, f.h) * 0.4, '#ffb03a');
      }
      G.shake = Math.max(G.shake, 1 + p * 3);
      if (br.t >= BREAK_DUR) {
        for (const f of br.frags) {
          f.state = 'fly'; f.t = 0;
          const a = Math.atan2(f.ly, f.lx || 0.01), spd = ground ? G.rand(0.6, 1.1) : G.rand(1.2, 2);
          f.vx = Math.cos(a) * spd; f.vy = Math.sin(a) * spd - (ground ? 0 : 0.6);
          f.vr = G.rand(0.02, 0.05) * (f.lx < 0 ? -1 : 1);
          f.life = ground ? 90 : 130;
          G.explode(f.x, f.y, 1.7);
        }
        for (const e of b.broken) e.done = true;
        G.audio.play('bigexplode');
        G.shake = Math.max(G.shake, 14);
        G.flash = Math.max(G.flash, 0.3);
        b.breaking = null;
      }
    }

    for (const f of b.frags) {
      f.t++;
      if (f.state === 'shake') {
        const p = f.t / BREAK_DUR, j = 0.4 + p * 2.2;
        f.x = b.x + f.lx + G.rand(-j, j);
        f.y = b.y + f.ly + G.rand(-j, j);
        f.rot = G.rand(-1, 1) * p * 0.03;
        continue;
      }
      const q = f.t / f.life;
      f.x += f.vx; f.y += f.vy; f.rot += f.vr;
      if (ground) {
        // 위로 튀어 올랐다가 바다로 가라앉음
        f.s = 1 + Math.sin(q * Math.PI) * 0.4 - q * 0.25;
        f.a = q > 0.7 ? (1 - q) / 0.3 : 1;
        if (f.t === f.life) G.fx.push({ type: 'ring', x: f.x, y: f.y, vx: 0, vy: 0, life: 26, max: 26, size: 70, color: '#ffffff' });
      } else {
        // 회전하며 아래(지상)로 추락: 멀어질수록 작아짐
        f.vy += 0.05;
        f.s = 1 - q * 0.6;
        f.a = q > 0.75 ? (1 - q) / 0.25 : 1;
        if (f.t === f.life) G.explode(f.x, f.y, 0.6);
      }
      if (f.t % 3 === 0) G.smoke(f.x + G.rand(-8, 8) * f.s, f.y + G.rand(-8, 8) * f.s, 9 * f.s, ground ? -0.8 : -0.3);
      if (f.t % 7 === 0) G.spark(f.x, f.y, '#ff8a3a');
    }
    b.frags = b.frags.filter((f) => f.state === 'shake' || f.t < f.life);

    // 부서진 자리에서 계속 피어오르는 검은 연기와 불똥
    if (b.t % 3 === 0) {
      for (const e of b.broken) {
        if (!e.done || !e.emit.length) continue;
        const [ex, ey] = G.pick(e.emit);
        G.dmgSmoke(b.x + ex + G.rand(-3, 3), b.y + ey + G.rand(-3, 3), G.rand(5, 8), ground ? -1.1 : -0.7);
        if (Math.random() < 0.2) G.spark(b.x + ex, b.y + ey, '#ffb03a');
      }
    }
  }

  // 부서진 기체 모습 (오프스크린에 그린 뒤 조각 영역을 지우고 가장자리를 그을림)
  function renderWreck(b) {
    const def = b.def, os = offScale();
    const [bx, by, bw, bh] = def.box;
    if (!b.cv || b.cv.os !== os) { b.cv = mkCanvas(bw * os, bh * os); b.cv.os = os; }
    const cv = b.cv, x = cv.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, cv.width, cv.height);
    x.setTransform(os, 0, 0, os, -bx * os, -by * os);
    def.hull(x, b);
    G.drawParts(x, b);
    for (const e of b.broken) {
      if (e.ch.scar) { scarFill(x, e.ch); continue; }
      x.save();
      x.globalCompositeOperation = 'destination-out';
      x.globalAlpha = 1; x.fillStyle = '#000'; // 반투명 색으로 지우면 떨어져 나간 부분이 희미하게 남음
      x.beginPath(); polyPath(x, e.ch.pts); x.fill();
      x.restore();
    }
    const glow = 0.5 + 0.5 * Math.sin(G.frame * 0.2);
    for (const e of b.broken) if (e.done) charEdge(x, e.ch.pts, glow);
    return cv;
  }

  function drawFrag(c, f) {
    c.save();
    c.globalAlpha = Math.max(0, f.a);
    c.translate(f.x, f.y);
    c.rotate(f.rot);
    c.scale(f.s, f.s);
    const w = f.w, h = f.h;
    c.drawImage(f.img, -w / 2, -h / 2, w, h);
    let crack, hot;
    if (f.state === 'shake') {
      const p = f.t / BREAK_DUR;
      crack = p; hot = p * (0.45 + 0.25 * Math.sin(f.t * 0.6));
    } else {
      crack = 1; hot = Math.max(0, 0.55 - f.t / 50);
    }
    c.globalAlpha = Math.max(0, f.a) * crack; c.drawImage(f.crack, -w / 2, -h / 2, w, h);
    c.globalAlpha = Math.max(0, f.a) * hot; c.drawImage(f.hot, -w / 2, -h / 2, w, h);
    c.restore();
  }

  // 2페이즈 진입 컷신: 탄 제거 → 레터박스 + 경고 → 부품이 흔들리다 떨어져 나감 → 2페이즈 시작
  function startCutscene(b) {
    const def = b.def;
    G.cancelBullets(true);
    b.state = 'cutscene';
    b.cut = 0;
    b.hp = Math.round(b.hpMax * RAGE_AT);
    G.cutscene = { t: 0, dur: CUT_DUR, title: 'PHASE 2', name: def.name, sub: (def.swap || def).sub, line: def.rage, textAt: 30 };
    G.explode(b.x + def.core[0], b.y + def.core[1], 1.8);
    G.flash = Math.max(G.flash, 0.6);
    G.shake = Math.max(G.shake, 16);
    G.audio.play('bigexplode');
  }

  // 큰 연기 구름: 보스 몸 곳곳에 (그림이 바뀌는 순간을 가림)
  function smokeBurst(b, n, size) {
    for (let i = 0; i < n; i++) {
      const bd = G.pick(b.def.boom || b.def.body);
      G.smoke(b.x + bd[0] + G.rand(-bd[2], bd[2]), b.y + bd[1] + G.rand(-bd[2], bd[2]), G.rand(size * 0.6, size), G.rand(-0.8, -0.2));
    }
  }

  /* ---------- 최종 보스: 2페이즈 체력 0 → 연쇄 폭발 → 섬광 속 로봇 변신 → 눈에 불이 들어옴 ---------- */
  function startTransform(b) {
    G.cancelBullets(true);
    b.state = 'transform';
    b.cut = 0;
    b.hp = 0;
    G.cutscene = { t: 0, dur: TF_DUR, title: 'PHASE 3', name: ROBOT.name, sub: ROBOT.sub, line: ROBOT.line, textAt: TF_EYES + 10 };
    G.explode(b.x + b.def.core[0], b.y + b.def.core[1], 2);
    G.flash = Math.max(G.flash, 0.5);
    G.audio.play('bigexplode');
  }

  function updateTransform(b) {
    const t = ++b.cut;
    if (G.cutscene) G.cutscene.t = t;
    // 화면 중앙 위쪽으로 천천히 이동
    b.x = G.lerp(b.x, G.W / 2, 0.03);
    b.y = G.lerp(b.y, ROBOT.ty, 0.03);

    if (t < TF_BLAST) {
      // 1) 연쇄 폭발 + 번쩍임, 끝 무렵엔 연기가 피어오름
      if (t % 4 === 0) {
        const bd = G.pick(b.def.body);
        G.explode(b.x + bd[0] + G.rand(-bd[2], bd[2]) * 0.7, b.y + bd[1] + G.rand(-bd[2], bd[2]) * 0.7, G.rand(0.6, 1.2));
        if (t % 12 === 0) G.audio.play('explode');
      }
      if (t > TF_BLAST - 30 && t % 3 === 0) smokeBurst(b, 2, 18);
      b.flash = t % 8 < 3 ? 2 : 0;
      G.shake = Math.max(G.shake, 2 + (t / TF_BLAST) * 6);
    } else if (t === TF_BLAST) {
      // 2) 큰 섬광과 연기 속에서 로봇 형태로 바뀜 (처음엔 검은 실루엣)
      const old = b.def;
      b.def = Object.assign({}, old, ROBOT, { robot: false, swap: null, split: true, phases: old.phases });
      b.parts = makeParts(ROBOT, b.hpMul);
      b.broken = []; b.off = new Set(); b.cv = null; b.flash = 0;
      b.dark = 0.9; b.eyes = 0;
      b.hp = 0; b.hpMax = Math.round(old.phases[2].hp * b.hpMul);
      G.explode(b.x, b.y, 4);
      smokeBurst(b, 40, 30);
      G.fx.push({ type: 'ring', x: b.x, y: b.y, vx: 0, vy: 0, life: 30, max: 30, size: 320, color: '#fff2d0' });
      G.flash = 1;
      G.shake = 24;
      G.audio.play('bigexplode');
    } else if (t < TF_EYES) {
      // 3) 연기가 걷히며 로봇 모습이 드러남
      b.dark = 0.9 * Math.max(0, 1 - (t - TF_BLAST) / (TF_EYES - TF_BLAST - 15));
      if (t % 6 === 0) smokeBurst(b, 2, 24);
      if (t % 10 === 0) {
        const bd = G.pick(b.def.body);
        G.explode(b.x + bd[0] + G.rand(-bd[2], bd[2]) * 0.6, b.y + bd[1] + G.rand(-bd[2], bd[2]) * 0.6, G.rand(0.4, 0.7));
      }
      G.shake = Math.max(G.shake, 3);
    } else if (t === TF_EYES) {
      // 4) 눈과 가슴 코어에 불이 들어오며 기동
      b.dark = 0;
      G.cancelBullets(false);
      const [cx, cy] = b.def.core;
      G.fx.push({ type: 'ring', x: b.x + cx, y: b.y + cy, vx: 0, vy: 0, life: 34, max: 34, size: 300, color: '#ff8a7a' });
      G.fx.push({ type: 'ring', x: b.x + cx, y: b.y + cy, vx: 0, vy: 0, life: 22, max: 22, size: 150, color: '#fff2d0' });
      G.flash = 0.6;
      G.shake = 18;
      G.audio.play('bigexplode');
    }

    if (t >= TF_EYES) {
      b.eyes = Math.min(1, (t - TF_EYES) / 12);
      b.hp = Math.round(b.hpMax * Math.min(1, (t - TF_EYES) / 80)); // 체력바가 차오름
      if (t === TF_EYES + 30) G.audio.play('warning');
    }

    if (t >= TF_DUR) {
      b.state = 'fight';
      b.phase = 2;
      b.hp = b.hpMax;
      b.eyes = 1;
      b.pt = 0;
      b.pause = 20;
      G.cutscene = null;
    }
  }

  function nextPhase(b, finish = false) {
    G.cancelBullets(true);
    const ended = b.phase;
    b.phase++;
    const def = b.def;
    if (finish || b.phase >= def.phases.length) {
      b.state = 'dying';
      b.dying = 0;
      G.audio.play('bigexplode');
      return;
    }
    b.hp = b.hpMax = Math.round(def.phases[b.phase].hp * b.hpMul);
    b.pause = 50;
    b.pt = 0;
    if (b.phase > 0) {
      const list = def.breaks && def.breaks[ended];
      if (list && list.length) {
        // 부품이 흔들리다 떨어져 나가는 동안 공격 멈춤
        startBreak(b, list);
        b.pause = BREAK_DUR + 40;
        G.explode(b.x + def.core[0], b.y + def.core[1], 1);
      } else {
        G.explode(b.x + def.core[0], b.y + def.core[1], 1.6);
      }
      G.audio.play('bigexplode');
    }
  }

  // 본체 탄막 발사: 새로 생긴 탄 수를 세어 포구 불꽃을 켬
  function firePhase(b) {
    const def = b.def, n = G.eBullets.length;
    def.phases[b.phase].fn(b, b.x + def.core[0], b.y + def.core[1]);
    const d = G.eBullets.length - n;
    if (d > 0) muzzle(b, d >= MZ_BIG);
  }

  G.updateBoss = () => {
    const b = G.boss;
    if (!b) return;
    const def = b.def;
    b.t++;
    if (b.flash > 0) b.flash--;
    if (b.mz > 0) b.mz--;
    for (const p of b.parts) {
      if (p.flash > 0) p.flash--;
      if (!p.alive && b.t % 5 === 0 && !b.broken.some((e) => inPoly(e.ch.pts, p.dx, p.dy))) {
        // 부순 포탑 자리: 검은 연기 + 가끔 불똥
        G.dmgSmoke(b.x + p.dx + G.rand(-2, 2), b.y + p.dy + G.rand(-2, 2), G.rand(4, 6.5), def.ground ? -1 : -0.6);
        if (Math.random() < 0.12) G.spark(b.x + p.dx, b.y + p.dy, '#ffb03a');
      }
    }
    if (def.tick) def.tick(b);
    updateBreak(b);

    switch (b.state) {
      case 'enter':
        b.y += Math.max(0.8, (def.ty - b.y) * 0.025);
        if (b.y >= def.ty - 1) {
          b.y = def.ty;
          b.state = 'fight';
          b.t = 0;
          b.pt = 0;
          if (def.split) {
            // 부위 파괴 단계 없이 바로 본체 전투 (포탑은 계속 공격하고 따로 부술 수도 있음)
            b.phase = 0;
            const pool = def.robot ? def.phases.slice(0, 2) : def.phases; // 최종 보스는 3페이즈 체력이 따로
            b.hp = b.hpMax = Math.round(pool.reduce((n, ph) => n + ph.hp, 0) * b.hpMul);
            b.pause = 30;
          } else if (!b.parts.length) nextPhase(b);
        }
        break;
      case 'fight': {
        def.move.call(def, b);
        if (b.pause > 0) { b.pause--; break; }
        b.pt++;
        const pl = G.player;
        for (const p of b.parts) {
          if (!p.alive) continue;
          const x = b.x + p.dx, y = b.y + p.dy;
          if (p.kind !== 'engine') p.ang = G.aimAt(x, y);
          if (!pl.dead) def.pf[p.f](b, p, x, y);
        }
        if (def.split) {
          if (!pl.dead) firePhase(b);
          if (b.phase === 0 && b.hp <= b.hpMax * RAGE_AT) startCutscene(b);
          else if (b.hp <= 0 && def.robot && b.phase === 1) startTransform(b);
          else if (b.hp <= 0) nextPhase(b, true);
        } else if (b.phase === -1) {
          if (b.parts.every((p) => !p.alive)) nextPhase(b);
        } else {
          if (!pl.dead) firePhase(b);
          if (b.hp <= 0) nextPhase(b);
        }
        if (def.timeout && b.t > def.timeout && b.state === 'fight') b.state = 'escape';
        break;
      }
      case 'cutscene': {
        def.move.call(def, b);
        b.cut++;
        if (G.cutscene) G.cutscene.t = b.cut;
        if (b.cut === CUT_BREAK) {
          const list = def.breaks && def.breaks[0];
          if (list && list.length) startBreak(b, list);
        }
        if (b.cut % 24 === 0 && b.cut < CUT_BREAK + BREAK_DUR) G.audio.play('warning');
        if (def.swap && b.cut >= CUT_BREAK && b.cut < CUT_SWAP) {
          // 최종 보스: 곳곳이 터지며 번쩍이다가 섬광·연기와 함께 폭격기로 바뀜
          if (b.cut % 5 === 0) {
            const bd = G.pick(def.boom || def.body);
            G.explode(b.x + bd[0] + G.rand(-bd[2], bd[2]) * 0.7, b.y + bd[1] + G.rand(-bd[2], bd[2]) * 0.7, G.rand(0.5, 1));
            if (b.cut % 15 === 0) G.audio.play('explode');
          }
          if (b.cut > CUT_SWAP - 20 && b.cut % 3 === 0) smokeBurst(b, 2, 18);
          b.flash = b.cut % 8 < 2 ? 2 : 0;
          G.shake = Math.max(G.shake, 2 + ((b.cut - CUT_BREAK) / (CUT_SWAP - CUT_BREAK)) * 5);
        } else if (def.swap && b.cut === CUT_SWAP) {
          b.def = Object.assign({}, def, def.swap, { swap: null });
          b.parts = makeParts(b.def, b.hpMul);
          b.flash = 0; b.mz = 0;
          G.explode(b.x, b.y, 3);
          smokeBurst(b, 30, 28);
          G.flash = 0.9;
          G.shake = 20;
          G.audio.play('bigexplode');
        }
        if (b.cut >= CUT_DUR) {
          b.state = 'fight';
          b.phase = 1;
          b.pt = 0;
          b.pause = 20;
          G.cutscene = null;
        }
        break;
      }
      case 'transform':
        updateTransform(b);
        break;
      case 'escape':
        b.y -= 2.5;
        if (b.y < -260) { G.boss = null; G.onBossGone(b, false); }
        break;
      case 'dying':
        b.dying++;
        b.y += 0.3;
        if (b.dying % 5 === 0) {
          const bd = G.pick(def.body.filter((_, i) => !b.off.has(i)));
          G.explode(b.x + bd[0] + G.rand(-bd[2], bd[2]) * 0.7, b.y + bd[1] + G.rand(-bd[2], bd[2]) * 0.7, 1);
          G.audio.play('explode');
        }
        if (b.dying >= (b.mid ? 90 : 160)) {
          def.body.forEach((bd, i) => { if (!b.off.has(i)) G.explode(b.x + bd[0], b.y + bd[1], 1.8); });
          G.explode(b.x, b.y, 4);
          G.flash = 0.7;
          G.shake = 20;
          G.audio.play('bigexplode');
          G.addScore(def.score);
          G.popText(b.x, b.y, def.score, '#ffe27a', 22);
          const m = b.mid ? 5 : 12;
          for (let i = 0; i < m; i++) G.spawnItem('M', b.x + G.rand(-60, 60), b.y + G.rand(-30, 30));
          if (b.mid) G.spawnItem(G.pick(['P', 'B']), b.x, b.y);
          G.boss = null;
          G.onBossGone(b, true);
        }
        break;
    }
  };

  function hitPart(b, p, dmg) {
    p.hp -= dmg;
    p.flash = 3;
    if (p.hp <= 0) {
      p.alive = false;
      G.explode(b.x + p.dx, b.y + p.dy, 1.3);
      G.addScore(3000);
      G.popText(b.x + p.dx, b.y + p.dy - 14, 3000, '#fff', 12);
      G.audio.play('bigexplode');
    }
  }
  function hitCore(b, dmg) {
    if (b.phase >= 0 && b.pause <= 0 && b.state === 'fight') {
      b.hp -= dmg; b.flash = 2;
      if (b.def.split && b.phase === 0) b.hp = Math.max(b.hp, b.hpMax * RAGE_AT); // 한 번에 2페이즈를 건너뛰지 않게
    }
  }

  /* 탄 하나 판정. 보스 몸체에 맞으면 true(탄 소멸) */
  G.damageBoss = (x, y, r, dmg) => {
    const b = G.boss;
    if (!b || b.state === 'dying' || b.state === 'escape') return false;
    const fight = b.state === 'fight';
    for (const p of b.parts) {
      if (!p.alive) continue;
      const rr = p.r + r;
      if (G.dist2(x, y, b.x + p.dx, b.y + p.dy) < rr * rr) { if (fight) hitPart(b, p, dmg); return true; }
    }
    // 부위 파괴 페이즈에는 선체가 탄을 막지 않음 (뒤쪽 포탑도 노릴 수 있게)
    if (b.phase < 0) return false;
    for (let i = 0; i < b.def.body.length; i++) {
      if (b.off.has(i)) continue;
      const bd = b.def.body[i], rr = bd[2] + r;
      if (G.dist2(x, y, b.x + bd[0], b.y + bd[1]) < rr * rr) { if (fight) hitCore(b, dmg); return true; }
    }
    return false;
  };

  /* 레이저 판정 (x0~x1 폭, ybot 위쪽 전부) */
  G.damageBossBeam = (x0, x1, ybot, dmg) => {
    const b = G.boss;
    if (!b || b.state !== 'fight') return;
    for (const p of b.parts) {
      if (!p.alive) continue;
      const px = b.x + p.dx;
      if (px + p.r > x0 && px - p.r < x1 && b.y + p.dy < ybot) hitPart(b, p, dmg);
    }
    for (let i = 0; i < b.def.body.length; i++) {
      if (b.off.has(i)) continue;
      const bd = b.def.body[i], bx = b.x + bd[0];
      if (bx + bd[2] > x0 && bx - bd[2] < x1 && b.y + bd[1] < ybot) { hitCore(b, dmg); break; }
    }
  };

  G.damageBossAll = (dmg) => {
    const b = G.boss;
    if (!b || b.state !== 'fight') return;
    for (const p of b.parts) if (p.alive) hitPart(b, p, dmg);
    hitCore(b, dmg);
  };

  G.drawBoss = (c) => {
    const b = G.boss;
    if (!b) return;
    const def = b.def;
    c.save();
    c.translate(b.x, b.y);
    if (def.shadow) {
      c.save();
      if (b.broken.length) {
        // 떨어져 나간 조각의 그림자도 지움
        const [dx, dy, sc] = def.shadowT;
        c.beginPath();
        c.rect(-2000, -2000, 4000, 4000);
        for (const e of b.broken) polyPath(c, e.ch.pts, dx, dy, sc);
        c.clip('evenodd');
      }
      def.shadow(c, b);
      c.restore();
    }
    if (!b.broken.length) {
      def.hull(c, b);
      G.drawParts(c, b);
    } else {
      const [bx, by, bw, bh] = def.box;
      c.drawImage(renderWreck(b), bx, by, bw, bh);
      // 부서진 자리의 불꽃
      for (const e of b.broken) {
        if (!e.done) continue;
        for (const [ex, ey] of e.emit) {
          const k = ((G.frame + ex * 3 + ey) >> 2) % 3;
          c.fillStyle = k === 0 ? '#ff5a1a' : k === 1 ? '#ff9a2a' : '#ffd23a';
          G.ell(c, ex, ey - 2, 4 + k, 6 + k * 1.5);
          c.fillStyle = 'rgba(255,240,180,.85)'; G.circ(c, ex, ey, 2);
        }
      }
    }
    if (!def.noGlow) drawMuzzle(c, b);
    c.restore();
    for (const f of b.frags) drawFrag(c, f);
  };
})();
