'use strict';
/* SKY ACE - 플레이어 기체 */
(() => {
  const UP = -Math.PI / 2;
  const CHARGE_FULL = (G.CHARGE_FULL = 240);

  G.PLANES = [
    {
      id: 'falcon', name: 'FALCON', kind: 'falcon', pal: 'falcon', speed: 4.6,
      desc: ['밸런스형 전투기', '정면 집중 사격'], charge: '차지: 유도 미사일', stats: [3, 4, 3],
    },
    {
      id: 'hornet', name: 'HORNET', kind: 'hornet', pal: 'hornet', speed: 5.1,
      desc: ['고속 쌍발기', '광역 확산 사격'], charge: '차지: 전방위 탄막', stats: [5, 3, 5],
    },
    {
      id: 'lancer', name: 'LANCER', kind: 'lancer', pal: 'lancer', speed: 4.1,
      desc: ['중무장 쌍동기', '고화력 관통탄'], charge: '차지: 관통 레이저', stats: [2, 5, 2],
    },
  ];

  // 숨겨진 스페셜 기체: 기체 선택 "?" 카드에서 ↑↓↑↓ 입력 시 해금
  G.SPECIAL_IDX = 3;
  G.SPECIAL_PLANE = {
    id: 'raven', name: 'RAVEN', kind: 'raven', pal: 'raven', speed: 5.4,
    desc: ['숨겨진 최강 기체', '관통탄+확산탄'], charge: '차지: 전부 동시 발동', stats: [5, 5, 5],
  };

  G.initPlayer = (idx) => {
    G.player = {
      plane: idx === G.SPECIAL_IDX ? G.SPECIAL_PLANE : G.PLANES[idx], idx,
      x: G.W / 2, y: G.H + 40,
      power: 1, bombs: 3, lives: 2, // 목숨 3개 (여분 2 + 현재 기체 1), 다 잃으면 게임오버 (컨티뉴 없음)
      inv: 0, dead: false, respawn: 0, entering: 50, leaving: false,
      fireCd: 0, charge: 0, laser: 0, burst: 0, missileQ: 0, bombT: 0,
      bank: 0, wing: false,
      wings: [{ x: G.W / 2, y: G.H }, { x: G.W / 2, y: G.H }],
    };
  };

  /* 스테이지 시작 시 위치 재설정 */
  G.placePlayer = () => {
    const p = G.player;
    p.x = G.W / 2; p.y = G.H + 40;
    p.wings.forEach((w, i) => { w.x = p.x + (i ? 34 : -34); w.y = p.y + 14; });
    p.entering = 50; p.leaving = false; p.inv = 120;
    p.charge = 0; p.laser = 0; p.burst = 0; p.missileQ = 0; p.bombT = 0;
    if (!p.dead) p.respawn = 0;
  };

  function shoot(p) {
    const lv = p.power, x = p.x, y = p.y - 14, pb = G.pb;
    switch (p.plane.id) {
      case 'falcon':
        pb(x - 5, y, UP, 15, 1, 'shot'); pb(x + 5, y, UP, 15, 1, 'shot');
        if (lv >= 2) { pb(x - 13, y + 6, UP, 15, 1, 'shot'); pb(x + 13, y + 6, UP, 15, 1, 'shot'); }
        if (lv >= 3) { pb(x - 9, y, UP - 0.07, 15, 1, 'shot'); pb(x + 9, y, UP + 0.07, 15, 1, 'shot'); }
        if (lv >= 4) { pb(x - 15, y + 6, UP - 0.16, 15, 1, 'shot'); pb(x + 15, y + 6, UP + 0.16, 15, 1, 'shot'); }
        break;
      case 'hornet': {
        const n = 1 + lv * 2, step = 0.1 + lv * 0.01;
        for (let i = 0; i < n; i++) pb(x, y, UP + (i - (n - 1) / 2) * step, 13, 1.3, 'spread');
        break;
      }
      case 'lancer': {
        const n = lv + 1;
        for (let i = 0; i < n; i++) pb(x + (i - (n - 1) / 2) * 8, y, UP, 17, 1.7, 'needle', 5);
        break;
      }
      case 'raven': { // LANCER 관통탄 + HORNET 확산탄
        const n = lv + 1;
        for (let i = 0; i < n; i++) pb(x + (i - (n - 1) / 2) * 8, y, UP, 17, 1.7, 'needle', 5);
        const m = 1 + lv * 2, step = 0.1 + lv * 0.01;
        for (let i = 0; i < m; i++) if (i !== (m - 1) / 2) pb(x, y, UP + (i - (m - 1) / 2) * step, 13, 1.3, 'spread');
        break;
      }
    }
  }

  function doCharge(p) {
    G.audio.play('chargeFire');
    switch (p.plane.id) {
      case 'falcon': p.missileQ = 12; break;
      case 'hornet': p.burst = 21; break;
      case 'lancer': p.laser = 80; break;
      case 'raven': p.missileQ = 12; p.burst = 21; p.laser = 80; break;
    }
  }

  function useBomb(p) {
    p.bombs--;
    p.bombT = BOMB_T;
    p.inv = Math.max(p.inv, 160);
    G.flash = 0.8;
    G.shake = 12;
    G.audio.play('bomb');
    G.cancelBullets(true);
  }

  const BOMB_T = 150; // 폭탄 지속 프레임

  function updateBomb(p) {
    p.bombT--;
    if (p.bombT > 40 && p.bombT % 4 === 0) G.explode(G.rand(30, G.W - 30), G.rand(60, G.H - 140), 1.1);
    // 폭탄이 끝날 때까지: 적 탄 제거 + 화면에 들어온 적(새로 나온 적 포함) 즉사
    if (G.eBullets.length) G.cancelBullets(true);
    for (const e of G.enemies) if (e.y > -20) G.hitEnemy(e, 9999);
    if (p.bombT > 60) G.damageBossAll(1.4); // 보스 피해는 기존대로(앞 90프레임)
  }

  // 윙맨이 본체 양옆을 따라감
  function moveWings(p) {
    if (!p.wing) return;
    p.wings.forEach((w, i) => {
      w.x = G.lerp(w.x, p.x + (i ? 34 : -34), 0.25);
      w.y = G.lerp(w.y, p.y + 14, 0.25);
    });
  }

  G.updatePlayer = () => {
    const p = G.player;
    if (p.bombT > 0) updateBomb(p);
    if (p.dead) {
      G.touch.dx = G.touch.dy = 0;
      if (--p.respawn <= 0) {
        p.dead = false;
        p.x = G.W / 2; p.y = G.H + 40;
        p.entering = 45; p.inv = 180;
      }
      return;
    }
    if (p.inv > 0) p.inv--;
    if (p.leaving) { // 스테이지 클리어: 윙맨과 함께 위로 날아감
      p.y -= 7;
      for (const w of p.wings) w.y -= 7;
      moveWings(p);
      p.charge = 0; p.laser = 0;
      return;
    }

    let mx = 0;
    if (p.entering > 0) {
      p.entering--;
      p.y -= 2.6;
      G.touch.dx = G.touch.dy = 0;
    } else {
      let dx = 0, dy = 0;
      if (G.down('left')) dx--;
      if (G.down('right')) dx++;
      if (G.down('up')) dy--;
      if (G.down('down')) dy++;
      if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
      const spd = p.plane.speed * (G.down('slow') ? 0.5 : 1);
      p.x += dx * spd;
      p.y += dy * spd;
      if (G.touch.active) {
        p.x += G.touch.dx * 1.3;
        p.y += G.touch.dy * 1.3;
        dx += G.clamp(G.touch.dx * 0.3, -1, 1);
      }
      G.touch.dx = G.touch.dy = 0;
      p.x = G.clamp(p.x, 14, G.W - 14);
      p.y = G.clamp(p.y, 24, G.H - 24);
      mx = dx;
    }
    p.bank = G.lerp(p.bank, G.clamp(mx, -1, 1), 0.2);

    moveWings(p);
    if (p.entering > 0) return;
    if (G.cutscene) { p.laser = 0; return; } // 보스 2페이즈 컷신 중에는 사격·차지·폭탄 정지

    // 자동 사격 / 차지 게이지 자동 충전 → 가득 차면 Z(모바일: 터치)로 발동
    if (--p.fireCd <= 0) { shoot(p); p.fireCd = 5; G.audio.play('shot'); }
    if (p.wing && G.frame % 8 === 0) p.wings.forEach((w) => G.pb(w.x, w.y - 8, UP, 14, 0.8, 'wing', 5));
    if (p.charge < CHARGE_FULL && ++p.charge === CHARGE_FULL) G.audio.play('chargeReady');
    if (p.charge >= CHARGE_FULL && (G.hit('fire') || (G.touchUsed && G.hit('tap')))) {
      doCharge(p);
      p.charge = 0;
    }

    if (p.laser > 0) p.laser--;
    if (p.missileQ > 0 && G.frame % 2 === 0) {
      p.missileQ--;
      const s = p.missileQ % 2 ? -1 : 1;
      G.pb(p.x + s * 12, p.y, UP + s * G.rand(0.4, 1.1), 5, 8, 'missile', 7);
    }
    if (p.burst > 0) {
      if (p.burst % 7 === 0) {
        if (p.burst === 21) {
          for (const b of G.eBullets) if (G.dist2(b.x, b.y, p.x, p.y) < 120 * 120) { b.dead = true; G.spark(b.x, b.y); }
        }
        for (let i = 0; i < 28; i++) G.pb(p.x, p.y, (i * G.TAU) / 28 + p.burst * 0.05, 9, 2.5, 'spread', 8);
      }
      p.burst--;
    }

    if (G.hit('bomb') && p.bombs > 0 && p.bombT <= 0) useBomb(p);
  };

  G.killPlayer = () => {
    const p = G.player;
    if (p.dead || p.inv > 0 || G.debug) return;
    if (G.ps) G.ps.missed = true;
    G.explode(p.x, p.y, 2);
    G.audio.play('death');
    G.shake = 14;
    // 죽으면 파워 초기화 + 파워 아이템 2개가 좌우로 튀어나옴 (다시 주워서 회복)
    p.power = 1;
    for (const dir of [-1, 1]) {
      G.spawnItem('P', p.x + dir * 10, p.y);
      G.items[G.items.length - 1].vx = dir * 1.4;
    }
    p.wing = false;
    p.charge = 0; p.laser = 0; p.burst = 0; p.missileQ = 0;
    p.dead = true;
    p.respawn = 90;
    p.bombs = Math.max(p.bombs, 3);
    G.cancelBullets(false);
    p.lives--;
    if (p.lives < 0) {
      p.respawn = 1e9;
      G.later(90, () => G.gameOver());
    }
  };

  G.drawPlayer = (c) => {
    const p = G.player;
    if (p.dead) return;
    const pal = G.PAL[p.plane.pal];

    if (p.laser > 0) {
      const w = 24 + Math.sin(G.frame * 0.8) * 4, top = 0, h = p.y - 16;
      const g = c.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0);
      g.addColorStop(0, 'rgba(80,160,255,0)');
      g.addColorStop(0.3, 'rgba(110,190,255,.85)');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(0.7, 'rgba(110,190,255,.85)');
      g.addColorStop(1, 'rgba(80,160,255,0)');
      c.fillStyle = g;
      c.fillRect(p.x - w / 2, top, w, h);
      c.fillStyle = 'rgba(200,230,255,.9)';
      G.circ(c, p.x, p.y - 16, 12 + Math.random() * 4);
    }

    if (p.wing) {
      const wk = ['falcon', 'hornet', 'lancer', 'raven'].includes(p.plane.kind) ? p.plane.kind : 'fighter'; // 이미지 기체는 윙맨도 같은 모양
      for (const w of p.wings) {
        G.drawShadow(c, wk, w.x, w.y, 0.6, UP);
        G.drawPlane(c, wk, w.x, w.y, 0.6, UP, pal, 0, true);
      }
    }

    const blink = p.inv > 0 && G.frame % 6 < 3;
    if (blink) c.globalAlpha = 0.35;
    G.drawShadow(c, p.plane.kind, p.x, p.y, 1.15, UP);
    G.drawPlane(c, p.plane.kind, p.x, p.y, 1.15, UP, pal, p.bank, true);
    c.globalAlpha = 1;

    if (p.charge >= CHARGE_FULL) {
      c.strokeStyle = G.frame % 8 < 4 ? '#ffffff' : '#ffd84a';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(p.x, p.y, 27, 0, G.TAU);
      c.stroke();
    }

    if (G.down('slow') || G.showHitbox) {
      c.fillStyle = '#ff3030'; G.circ(c, p.x, p.y, 5);
      c.fillStyle = '#ffffff'; G.circ(c, p.x, p.y, 3);
    }
  };

  /* 폭탄 연출: 선택한 기체와 같은 모양의 대형 편대 통과 */
  G.drawBombRun = (c) => {
    const p = G.player;
    if (p.bombT <= 0) return;
    const k = 1 - p.bombT / BOMB_T;
    const y = G.H + 140 - k * (G.H + 420);
    const pal = G.PAL[p.plane.pal];
    [[G.W * 0.22, 50], [G.W * 0.5, 0], [G.W * 0.78, 50]].forEach(([x, oy]) => {
      G.drawShadow(c, p.plane.kind, x, y + oy, 3.4, UP);
      G.drawPlane(c, p.plane.kind, x, y + oy, 3.4, UP, pal, 0, true);
    });
  };
})();
