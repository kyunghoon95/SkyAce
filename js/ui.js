'use strict';
/* SKY ACE - 화면 UI: 텍스트, HUD, 타이틀, 기체 선택, 각종 오버레이 */
(() => {
  G.FONT = "'Malgun Gothic','Apple SD Gothic Neo','Segoe UI',sans-serif";
  G.DFONT = "Impact,'Arial Black','Malgun Gothic',sans-serif";
  const UP = -Math.PI / 2;

  G.text = (c, s, x, y, size = 16, color = '#fff', align = 'center', font) => {
    c.font = `bold ${size}px ${font || G.FONT}`;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = Math.max(2.5, size / 5);
    c.strokeStyle = 'rgba(0,0,0,.75)';
    c.strokeText(s, x, y);
    c.fillStyle = color;
    c.fillText(s, x, y);
  };

  const dim = (c, a = 0.55) => { c.fillStyle = `rgba(5,12,24,${a})`; c.fillRect(0, 0, G.W, G.H); };
  const blink = (n = 40) => Math.floor(performance.now() / (n * 16)) % 2 === 0;
  const pad = (n) => String(Math.floor(n)).padStart(8, '0');

  G.hiScore = () => Math.max(G.score || 0, G.rank.best() || 50000);

  /* ---------- HUD ---------- */
  G.drawHUD = (c) => {
    const p = G.player;
    G.text(c, 'SCORE', 12, 14, 11, '#9fd2ff', 'left');
    G.text(c, pad(G.score), 12, 31, 18, '#ffffff', 'left', G.DFONT);
    G.text(c, 'MEDAL ' + G.MEDAL_VAL[G.medalChain], 12, 50, 11, '#ffe27a', 'left');
    G.text(c, 'HI-SCORE', G.W / 2, 14, 11, '#ffb0b0');
    G.text(c, pad(G.hiScore()), G.W / 2, 31, 16, '#ffffff', 'center', G.DFONT);
    G.text(c, G.STAGES[G.stageIdx].title, G.W - 12, 14, 11, '#9fd2ff', 'right');

    // 잔기
    const pal = G.PAL[p.plane.pal];
    const nl = Math.max(0, p.lives);
    for (let i = 0; i < Math.min(nl, 6); i++) G.drawPlane(c, p.plane.kind, 18 + i * 22, G.H - 52, 0.55, UP, pal, 0, false);
    if (nl > 6) G.text(c, 'x' + nl, 150, G.H - 52, 12);
    // 폭탄
    for (let i = 0; i < p.bombs; i++) {
      const x = 10 + i * 20, y = G.H - 34;
      c.fillStyle = '#1f6b34'; G.rrect(c, x, y, 16, 14, 4); c.fill();
      G.text(c, 'B', x + 8, y + 7.5, 10, '#d8ffd8');
    }
    // 파워
    G.text(c, 'POWER', G.W / 2 - 92, G.H - 36, 11, '#ffd84a', 'left');
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i < p.power ? '#ffd84a' : 'rgba(255,255,255,.18)';
      c.fillRect(G.W / 2 - 40 + i * 22, G.H - 42, 18, 10);
    }
    // 차지 게이지
    const k = Math.min(1, p.charge / G.CHARGE_FULL);
    G.text(c, 'CHARGE', G.W / 2 - 92, G.H - 18, 11, '#9fd2ff', 'left');
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(G.W / 2 - 40, G.H - 23, 128, 9);
    c.fillStyle = k >= 1 ? (blink(4) ? '#ffffff' : '#ffd84a') : '#5ab8ff';
    c.fillRect(G.W / 2 - 40, G.H - 23, 128 * k, 9);
    if (k >= 1) G.text(c, 'READY! (Z)', G.W / 2 + 24, G.H - 18, 10, '#1a2a3a');

    // 터치 폭탄 버튼
    if (G.touchUsed) {
      const bb = G.bombBtn;
      c.fillStyle = p.bombs > 0 ? 'rgba(40,160,80,.45)' : 'rgba(120,120,120,.35)';
      G.circ(c, bb.x, bb.y, bb.r);
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2;
      c.beginPath(); c.arc(bb.x, bb.y, bb.r, 0, G.TAU); c.stroke();
      G.text(c, 'BOMB', bb.x, bb.y, 13);
    }

    drawBossBar(c);
  };

  function drawBossBar(c) {
    const b = G.boss;
    if (!b || b.state === 'dying' || b.state === 'escape') return;
    const x = 60, y = 82, w = G.W - 120;
    let ratio, col;
    if (b.def.split) {
      ratio = Math.max(0, b.hp) / b.hpMax;
      col = b.phase >= 2 ? (G.frame % 16 < 8 ? '#c06aff' : '#8a3ae0')
        : b.phase >= 1 ? (G.frame % 16 < 8 ? '#ff2a5a' : '#c81e46') : '#ff3a4a';
    } else if (b.phase < 0) {
      let hp = 0, mx = 0;
      for (const p of b.parts) { mx += p.hpMax; hp += Math.max(0, p.hp); }
      ratio = hp / mx;
      col = '#ff9a3a';
    } else {
      ratio = Math.max(0, b.hp) / b.hpMax;
      col = '#ff3a4a';
    }
    if (b.state === 'enter') ratio = Math.min(1, b.t / 90);
    G.text(c, b.def.name, x, y - 9, 11, '#ffffff', 'left');
    const left = b.def.split ? 0 : b.def.phases.length - Math.max(0, b.phase) - (b.phase >= 0 ? 1 : 0);
    for (let i = 0; i < left; i++) { c.fillStyle = '#ff3a4a'; G.circ(c, x + w - 4 - i * 11, y - 9, 4); }
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(x - 2, y - 2, w + 4, 11);
    c.fillStyle = col; c.fillRect(x, y, w * ratio, 7);
    if (b.def.split && b.phase === 0 && b.state !== 'enter') {
      // 2페이즈 시작 지점 표시
      c.fillStyle = '#ffd84a'; c.fillRect(x + w * 0.5 - 1, y - 3, 2, 13);
    }
    if (b.def.split && b.phase >= 1) G.text(c, `PHASE ${b.phase + 1}`, x + w, y - 9, 11, b.phase >= 2 ? '#d08aff' : '#ff6a8a', 'right');
  }

  /* 보스 페이즈 전환 컷신: 레터박스 + 붉은 경고광 + 보스 이름·대사
     cs = { t, dur, title, name, sub, line, textAt(글자가 나오기 시작하는 프레임) } */
  G.drawCutscene = (c, cs) => {
    const t = cs.t, END = cs.dur, T0 = cs.textAt;
    const k = Math.min(1, t / 18, (END - t) / 18); // 레터박스 열고 닫기
    const bar = 78 * Math.max(0, k);
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.25);
    c.fillStyle = `rgba(190,10,30,${(0.1 + pulse * 0.12) * Math.max(0, k)})`;
    c.fillRect(0, 0, G.W, G.H);
    c.fillStyle = '#000';
    c.fillRect(0, 0, G.W, bar);
    c.fillRect(0, G.H - bar, G.W, bar);
    if (t < T0 || t > END - 20) return;
    const a = Math.min(1, (t - T0) / 12, (END - 20 - t) / 12);
    c.globalAlpha = Math.max(0, a);
    // 위: 보스 이름이 옆에서 미끄러져 들어옴
    const slide = Math.max(0, 1 - (t - T0) / 16);
    G.text(c, `${cs.sub}  ${cs.name}`, G.W / 2 - slide * 200, 32, 15, '#ffd84a');
    G.text(c, cs.title, G.W / 2 + slide * 200, 62, 34, t % 10 < 5 ? '#ff4060' : '#ffffff', 'center', G.DFONT);
    // 아래: 대사
    if (t > T0 + 20) {
      const n = Math.min(cs.line.length, Math.floor((t - T0 - 20) / 2.5)); // 한 글자씩 출력
      G.text(c, cs.line.slice(0, n), G.W / 2, G.H - 40, 17, '#ffffff');
    }
    c.globalAlpha = 1;
  };

  /* ---------- 플레이 중 오버레이 ---------- */
  G.drawStageIntro = (c, t) => {
    if (t > 200) return;
    const a = t < 20 ? t / 20 : t > 160 ? (200 - t) / 40 : 1;
    c.globalAlpha = a;
    const st = G.STAGES[G.stageIdx];
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, G.H / 2 - 60, G.W, 110);
    G.text(c, st.title, G.W / 2, G.H / 2 - 22, 44, '#ffd84a', 'center', G.DFONT);
    G.text(c, st.name, G.W / 2, G.H / 2 + 24, 20, '#ffffff');
    c.globalAlpha = 1;
  };

  G.drawWarning = (c, warn) => {
    if (warn <= 0) return;
    const def = G.BOSSES[G.STAGES[G.stageIdx].boss];
    const a = 0.5 + 0.5 * Math.sin(warn * 0.2);
    c.fillStyle = `rgba(200,20,30,${0.15 + a * 0.15})`; c.fillRect(0, 0, G.W, G.H);
    c.fillStyle = 'rgba(180,20,30,.85)';
    c.fillRect(0, G.H / 2 - 70, G.W, 26);
    c.fillRect(0, G.H / 2 + 52, G.W, 26);
    c.fillStyle = '#ffd84a';
    const off = (warn * 3) % 40;
    for (let x = -40 + off; x < G.W; x += 40) {
      G.poly(c, [x, G.H / 2 - 70, x + 18, G.H / 2 - 70, x + 30, G.H / 2 - 44, x + 12, G.H / 2 - 44]);
      G.poly(c, [x, G.H / 2 + 52, x + 18, G.H / 2 + 52, x + 30, G.H / 2 + 78, x + 12, G.H / 2 + 78]);
    }
    if (blink(10)) G.text(c, 'WARNING', G.W / 2, G.H / 2 - 4, 54, '#ff4040', 'center', G.DFONT);
    G.text(c, `${def.sub} ${def.name} 접근 중`, G.W / 2, G.H / 2 + 34, 16, '#ffffff');
  };

  G.drawClear = (c, t, bonus) => {
    if (t <= 0) return;
    const a = Math.min(1, t / 30);
    c.globalAlpha = a;
    c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, G.H / 2 - 110, G.W, 200);
    G.text(c, 'STAGE CLEAR', G.W / 2, G.H / 2 - 70, 46, '#ffd84a', 'center', G.DFONT);
    if (t > 70) G.text(c, `남은 폭탄 보너스  ${bonus.bombs} × 10000`, G.W / 2, G.H / 2 - 18, 16);
    if (t > 100) G.text(c, `무피격 보너스  ${bonus.nomiss ? '50000' : '0'}`, G.W / 2, G.H / 2 + 12, 16);
    if (t > 130) G.text(c, `SCORE  ${pad(G.score)}`, G.W / 2, G.H / 2 + 52, 22, '#ffffff', 'center', G.DFONT);
    c.globalAlpha = 1;
  };

  G.drawPause = (c) => {
    dim(c, 0.6);
    G.text(c, 'PAUSE', G.W / 2, G.H / 2 - 40, 48, '#ffffff', 'center', G.DFONT);
    G.text(c, 'P 키: 계속하기', G.W / 2, G.H / 2 + 10, 16);
    G.text(c, 'M 키: 소리 ' + (G.audio.muted ? '켜기' : '끄기'), G.W / 2, G.H / 2 + 38, 14, '#cfe6ff');
    G.text(c, 'A 키: 타이틀로 돌아가기', G.W / 2, G.H / 2 + 66, 12, '#9fb8d0');
  };

  G.drawGameOver = (c, isNew) => {
    dim(c, 0.7);
    G.text(c, 'GAME OVER', G.W / 2, G.H / 2 - 60, 52, '#ff5050', 'center', G.DFONT);
    G.text(c, 'SCORE  ' + pad(G.score), G.W / 2, G.H / 2 + 10, 22, '#ffffff', 'center', G.DFONT);
    if (isNew && blink(15)) G.text(c, 'NEW RECORD!', G.W / 2, G.H / 2 + 50, 20, '#ffd84a');
    G.text(c, 'Z 키 / 터치로 계속', G.W / 2, G.H / 2 + 100, 14, '#cfe6ff');
  };

  /* ---------- 타이틀 ---------- */
  G.rankBtn = { x: G.W / 2 - 65, y: 647, w: 130, h: 22 }; // 순위표 버튼
  G.drawTitle = (c, t) => {
    G.bg.drawBase(c);
    G.bg.drawClouds(c);
    const pals = ['falcon', 'hornet', 'lancer'];
    [[G.W / 2, 450], [G.W / 2 - 70, 500], [G.W / 2 + 70, 500]].forEach(([x, y], i) => {
      const yy = y + Math.sin(t * 0.04 + i) * 6;
      G.drawShadow(c, G.PLANES[i].kind, x, yy, 1.6, UP);
      G.drawPlane(c, G.PLANES[i].kind, x, yy, 1.6, UP, G.PAL[pals[i]], Math.sin(t * 0.03 + i) * 0.2, true);
    });

    c.save();
    c.font = `bold 84px ${G.DFONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const g = c.createLinearGradient(0, 130, 0, 210);
    g.addColorStop(0, '#fff3a0'); g.addColorStop(0.5, '#ffb43a'); g.addColorStop(1, '#d9531e');
    c.lineJoin = 'round';
    c.lineWidth = 12; c.strokeStyle = '#1a2233'; c.strokeText('SKY ACE', G.W / 2, 170);
    c.fillStyle = g; c.fillText('SKY ACE', G.W / 2, 170);
    c.restore();
    // G.text(c, '— 탄막 비행 전투 —', G.W / 2, 230, 18, '#ffffff');

    if (blink(30)) G.text(c, 'PRESS Z KEY  /  TAP TO START', G.W / 2, 330, 20, '#ffd84a');

    const view = G.rank.view(), list = view.list;
    G.text(c, view.online ? 'HIGH SCORES (온라인)' : 'HIGH SCORES (이 컴퓨터)', G.W / 2, 578, 13, '#ffb0b0');
    if (!list.length) G.text(c, view.loading ? '불러오는 중...' : '기록 없음', G.W / 2, 598, 12, '#e0e0e0');
    list.slice(0, 3).forEach((h, i) => {
      G.text(c, `${i + 1}. ${pad(h.score)}  ${h.name}`, G.W / 2, 598 + i * 17, 12, '#e8eef5');
    });
    const rb = G.rankBtn;
    c.fillStyle = 'rgba(16,30,54,.8)'; G.rrect(c, rb.x, rb.y, rb.w, rb.h, 8); c.fill();
    c.strokeStyle = 'rgba(255,216,74,.7)'; c.lineWidth = 1; G.rrect(c, rb.x, rb.y, rb.w, rb.h, 8); c.stroke();
    G.text(c, '순위표 보기 (R)', rb.x + rb.w / 2, rb.y + rb.h / 2 + 1, 12, '#ffd84a');
    G.text(c, '이동: 방향키   사격: 자동   폭탄: A   저속: Shift   일시정지: P', G.W / 2, G.H - 34, 11, '#dde8f5');
    G.text(c, '차지 게이지가 가득 차면 Z로 차지 공격!', G.W / 2, G.H - 16, 11, '#ffd84a');
  };

  /* ---------- 기체 선택 ---------- */
  const CARD_W = 108, CARD_H = 330, CARD_Y = 150;
  G.cardX = (i) => 12 + i * (CARD_W + 8);
  G.cardHit = (x, y) => {
    for (let i = 0; i < 4; i++) {
      const cx = G.cardX(i);
      if (x >= cx && x <= cx + CARD_W && y >= CARD_Y && y <= CARD_Y + CARD_H) return i;
    }
    return -1;
  };

  G.drawSelect = (c, sel, t, special) => {
    G.bg.drawBase(c);
    G.bg.drawClouds(c);
    dim(c, 0.35);
    G.text(c, 'SELECT YOUR PLANE', G.W / 2, 80, 32, '#ffd84a', 'center', G.DFONT);
    G.text(c, '기체를 선택하세요', G.W / 2, 115, 14);
    const LABEL = ['속도', '화력', '범위'];
    const cardBox = (x, y, on) => {
      c.fillStyle = on ? 'rgba(30,60,100,.85)' : 'rgba(10,25,45,.7)';
      G.rrect(c, x, y, CARD_W, CARD_H, 10); c.fill();
      c.strokeStyle = on ? (blink(6) ? '#ffd84a' : '#ffffff') : 'rgba(255,255,255,.25)';
      c.lineWidth = on ? 3 : 1.5;
      G.rrect(c, x, y, CARD_W, CARD_H, 10); c.stroke();
    };
    const planeCard = (pl, i) => {
      const x = G.cardX(i), y = CARD_Y, on = i === sel;
      cardBox(x, y, on);
      const bob = on ? Math.sin(t * 0.08) * 4 : 0;
      G.drawPlane(c, pl.kind, x + CARD_W / 2, y + 75 + bob, 2.0, UP, G.PAL[pl.pal], 0, on);
      G.text(c, pl.name, x + CARD_W / 2, y + 150, 18, on ? '#ffd84a' : '#ffffff', 'center', G.DFONT);
      G.text(c, pl.desc[0], x + CARD_W / 2, y + 178, 12, '#e6eef8');
      G.text(c, pl.desc[1], x + CARD_W / 2, y + 196, 12, '#e6eef8');
      pl.stats.forEach((v, k) => {
        const sy = y + 226 + k * 22;
        G.text(c, LABEL[k], x + 10, sy, 11, '#9fd2ff', 'left');
        for (let j = 0; j < 5; j++) {
          c.fillStyle = j < v ? '#ffd84a' : 'rgba(255,255,255,.15)';
          c.fillRect(x + 40 + j * 12, sy - 5, 10, 10);
        }
      });
      G.text(c, pl.charge, x + CARD_W / 2, y + 306, 10, '#7dffb0');
    };
    G.PLANES.forEach(planeCard);

    // 4번째: 랜덤 카드 (커맨드 입력 시 스페셜 기체 카드로 바뀜)
    if (special) planeCard(G.SPECIAL_PLANE, 3);
    else {
      const x = G.cardX(3), y = CARD_Y, on = sel === 3, cx = x + CARD_W / 2;
      cardBox(x, y, on);
      if (on) {
        const pl = G.PLANES[Math.floor(t / 4) % 3];
        const bob = Math.sin(t * 0.08) * 4;
        G.drawPlane(c, pl.kind, cx, y + 75 + bob, 2.0, UP, G.PAL[pl.pal], 0, true);
      } else {
        G.text(c, '?', cx, y + 75, 64, '#ffd84a', 'center', G.DFONT);
      }
      G.text(c, 'RANDOM', cx, y + 150, 18, on ? '#ffd84a' : '#ffffff', 'center', G.DFONT);
      G.text(c, '무작위 기체', cx, y + 178, 12, '#e6eef8');
      G.text(c, '운에 맡겨라!', cx, y + 196, 12, '#e6eef8');
      LABEL.forEach((lb, k) => {
        const sy = y + 226 + k * 22;
        G.text(c, lb, x + 10, sy, 11, '#9fd2ff', 'left');
        G.text(c, '? ? ?', x + 70, sy, 12, '#ffd84a');
      });
      G.text(c, '차지: ???', cx, y + 306, 10, '#7dffb0');
    }
    G.text(c, '← → 선택    Z 결정    A 뒤로', G.W / 2, 530, 15);
    G.text(c, '모바일: 카드를 두 번 터치', G.W / 2, 556, 12, '#cfe6ff');
  };

  /* ---------- 개발모드(F2) 오버레이: 배지 + 디버그 키 설명 ---------- */
  G.drawDebug = (c, scene, startStage) => {
    if (!G.debug) return;
    const inGame = scene === 'play' || scene === 'gameover';
    // 화면마다 다른 요소와 겹치지 않는 위치
    const badgeY = inGame ? 64 : 22;
    const panelY = inGame ? 82 : scene === 'select' ? 578 : scene === 'ending' ? 480 : scene === 'ranking' || scene === 'name' ? 620 : 345;

    // 배지
    const bw = 96, bh = 24;
    c.fillStyle = blink(30) ? 'rgba(220,40,40,.9)' : 'rgba(170,25,25,.9)';
    G.rrect(c, G.W / 2 - bw / 2, badgeY - bh / 2, bw, bh, 6); c.fill();
    G.text(c, '개발모드', G.W / 2, badgeY + 1, 14, '#ffffff');

    // 키 설명
    const lines = [
      ['F1', `피격 판정 표시: ${G.showHitbox ? 'ON' : 'OFF'}`],
      ['F2', '개발모드 끄기'],
      ['', '무적 상태 (피격 없음)'],
    ];
    if (scene === 'select') lines.push(['1~4', `시작 스테이지: ${startStage + 1}`]);
    else if (inGame) lines.push(['1~4', '스테이지 바로 이동'], ['B', '보스로 건너뛰기']);
    else if (scene === 'ranking') lines.push(['Del', '이 컴퓨터 기록 초기화 (두 번)']);
    else if (scene === 'title') lines.push(['1~4', '기체 선택에서 시작 스테이지 지정']);
    lines.push(['E', scene === 'ending' ? '엔딩 처음부터 다시 보기' : '엔딩 바로 보기']);

    const lh = 16, pw = 220, ph = lines.length * lh + 12;
    c.fillStyle = 'rgba(10,15,30,.72)';
    G.rrect(c, 10, panelY, pw, ph, 6); c.fill();
    c.strokeStyle = 'rgba(255,90,90,.7)'; c.lineWidth = 1;
    G.rrect(c, 10, panelY, pw, ph, 6); c.stroke();
    lines.forEach(([k, d], i) => {
      const y = panelY + 14 + i * lh;
      if (k) G.text(c, k, 18, y, 11, '#ffd84a', 'left');
      G.text(c, d, 52, y, 11, '#ffffff', 'left');
    });
  };

  /* ---------- 엔딩 ---------- */
  G.drawEnding = (c, t, isNew) => {
    G.bg.drawBase(c);
    G.bg.drawClouds(c);
    const p = G.player;
    const y = G.H + 60 - Math.min(t, 240) * 1.25; // y 480에서 멈춤 (NEW RECORD 글자와 THANK YOU 글자 사이)
    G.drawShadow(c, p.plane.kind, G.W / 2, y, 1.8, UP);
    G.drawPlane(c, p.plane.kind, G.W / 2, y, 1.8, UP, G.PAL[p.plane.pal], 0, true);
    dim(c, 0.25);
    if (t > 30) G.text(c, 'MISSION COMPLETE', G.W / 2, 150, 40, '#ffd84a', 'center', G.DFONT);
    if (t > 70) G.text(c, '모든 전선에서 적 주력을 격파했다.', G.W / 2, 205, 15);
    if (t > 100) G.text(c, '하늘은 다시 고요를 되찾았다.', G.W / 2, 230, 15);
    if (t > 140) G.text(c, 'FINAL SCORE', G.W / 2, 290, 14, '#9fd2ff');
    if (t > 140) G.text(c, pad(G.score), G.W / 2, 318, 30, '#ffffff', 'center', G.DFONT);
    if (t > 170) G.text(c, `PILOT  ${p.plane.name}`, G.W / 2, 356, 13, '#e6eef8');
    if (t > 170 && isNew && blink(15)) G.text(c, 'NEW RECORD!', G.W / 2, 386, 18, '#ffd84a');
    if (t > 220) G.text(c, 'THANK YOU FOR PLAYING', G.W / 2, 600, 20, '#ffffff', 'center', G.DFONT);
    if (t > 260 && blink(30)) G.text(c, 'Z 키 / 터치로 계속', G.W / 2, 635, 14, '#cfe6ff');
  };
})();
