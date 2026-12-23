'use strict';
/* SKY ACE - 탄환: 적 탄 + 탄막 패턴, 플레이어 탄 */
(() => {
  G.eBullets = [];
  G.pBullets = [];
  G.rankSpd = 1;
  G.rankRate = 1;

  const RADIUS = { orb: 4, small: 3, big: 7, needle: 3 };

  G.aimAt = (x, y) => Math.atan2(G.player.y - y, G.player.x - x);

  /* 적 탄 하나 발사. o: { kind, color, accel, maxSpd, turn, turnFor } */
  G.eb = (x, y, ang, spd, o) => {
    if (G.eBullets.length > 1400) return null;
    const b = { x, y, ang, spd: spd * G.rankSpd, kind: 'orb', color: '#ff4d3a', accel: 0, turn: 0, maxSpd: 99, t: 0, dead: false };
    if (o) Object.assign(b, o);
    if (o && o.maxSpd) b.maxSpd = o.maxSpd * G.rankSpd;
    b.r = RADIUS[b.kind] || 4;
    b.vx = Math.cos(ang) * b.spd;
    b.vy = Math.sin(ang) * b.spd;
    G.eBullets.push(b);
    return b;
  };

  G.pat = {
    fan(x, y, ang, spd, n, spread, o) {
      for (let i = 0; i < n; i++) G.eb(x, y, ang + (i - (n - 1) / 2) * spread, spd, o);
    },
    aimed(x, y, spd, n = 1, spread = 0.2, o) {
      G.pat.fan(x, y, G.aimAt(x, y), spd, n, spread, o);
    },
    ring(x, y, spd, n, off = 0, o) {
      for (let i = 0; i < n; i++) G.eb(x, y, off + (i * G.TAU) / n, spd, o);
    },
  };

  /* 화면의 적 탄을 모두 지움 (점수 보너스) */
  G.cancelBullets = (score = true) => {
    for (const b of G.eBullets) if (Math.random() < 0.35) G.spark(b.x, b.y, '#fff2a0');
    if (score) G.addScore(G.eBullets.length * 10);
    G.eBullets.length = 0;
  };

  G.updateEBullets = () => {
    const W = G.W, H = G.H;
    for (const b of G.eBullets) {
      b.t++;
      if (b.accel || b.turn) {
        b.spd = Math.min(b.spd + b.accel, b.maxSpd);
        if (b.turn) {
          b.ang += b.turn;
          if (b.turnFor && b.t >= b.turnFor) b.turn = 0;
        }
        b.vx = Math.cos(b.ang) * b.spd;
        b.vy = Math.sin(b.ang) * b.spd;
      }
      b.x += b.vx;
      b.y += b.vy;
      if (b.x < -30 || b.x > W + 30 || b.y < -40 || b.y > H + 30) b.dead = true;
    }
    G.compact(G.eBullets);
  };

  G.drawEBullets = (c) => {
    for (const b of G.eBullets) {
      if (b.kind === 'needle') {
        c.save();
        c.translate(b.x, b.y);
        c.rotate(Math.atan2(b.vy, b.vx));
        c.fillStyle = 'rgba(30,0,0,.6)'; G.ell(c, 0, 0, 10.5, 4.5);
        c.fillStyle = b.color; G.ell(c, 0, 0, 9, 3.4);
        c.fillStyle = '#fff'; G.ell(c, 0, 0, 6, 1.6);
        c.restore();
      } else {
        const r = b.kind === 'big' ? 8 : b.kind === 'small' ? 3.6 : 5;
        c.fillStyle = 'rgba(30,0,0,.6)'; G.circ(c, b.x, b.y, r + 1.5);
        c.fillStyle = b.color; G.circ(c, b.x, b.y, r);
        c.fillStyle = '#fff'; G.circ(c, b.x, b.y, r * 0.5);
      }
    }
  };

  /* ---------- 플레이어 탄 ---------- */
  G.pb = (x, y, ang, spd, dmg, kind, r = 6) => {
    G.pBullets.push({ x, y, ang, spd, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, dmg, kind, r, t: 0, dead: false });
  };

  /* 미사일 유도 대상: 가장 가까운 적 또는 보스 부위 */
  function targetPos(x, y) {
    let best = null, bd = Infinity;
    for (const e of G.enemies) {
      if (e.dead || e.y < 0 || e.y > G.H) continue;
      const d = G.dist2(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = [e.x, e.y]; }
    }
    const b = G.boss;
    if (b && b.state === 'fight') {
      let any = false;
      for (const p of b.parts) {
        if (!p.alive) continue;
        any = true;
        const px = b.x + p.dx, py = b.y + p.dy, d = G.dist2(x, y, px, py);
        if (d < bd) { bd = d; best = [px, py]; }
      }
      if (!any) {
        const px = b.x + b.def.core[0], py = b.y + b.def.core[1], d = G.dist2(x, y, px, py);
        if (d < bd) best = [px, py];
      }
    }
    return best;
  }

  G.updatePBullets = () => {
    for (const b of G.pBullets) {
      b.t++;
      if (b.kind === 'missile') {
        const tg = targetPos(b.x, b.y);
        if (tg) {
          const want = Math.atan2(tg[1] - b.y, tg[0] - b.x);
          let d = want - b.ang;
          d = (((d + Math.PI) % G.TAU) + G.TAU) % G.TAU - Math.PI;
          b.ang += G.clamp(d, -0.15, 0.15);
        }
        b.spd = Math.min(b.spd + 0.35, 12);
        b.vx = Math.cos(b.ang) * b.spd;
        b.vy = Math.sin(b.ang) * b.spd;
        if (b.t % 2 === 0) G.smoke(b.x, b.y, 3, 0.3);
        if (b.t > 150) b.dead = true;
      }
      b.x += b.vx;
      b.y += b.vy;
      if (b.y < -30 || b.y > G.H + 30 || b.x < -30 || b.x > G.W + 30) b.dead = true;
    }
    G.compact(G.pBullets);
  };

  G.drawPBullets = (c) => {
    for (const b of G.pBullets) {
      switch (b.kind) {
        case 'shot':
          c.fillStyle = 'rgba(255,170,30,.7)'; c.fillRect(b.x - 3, b.y - 9, 6, 18);
          c.fillStyle = '#fff6b8'; c.fillRect(b.x - 1.5, b.y - 8, 3, 16);
          break;
        case 'spread': {
          const r = b.r > 6 ? 6 : 4.2;
          c.fillStyle = 'rgba(40,210,130,.8)'; G.circ(c, b.x, b.y, r);
          c.fillStyle = '#e8fff0'; G.circ(c, b.x, b.y, r * 0.5);
          break;
        }
        case 'needle':
          c.fillStyle = 'rgba(80,150,255,.75)'; c.fillRect(b.x - 3, b.y - 12, 6, 24);
          c.fillStyle = '#f0f8ff'; c.fillRect(b.x - 1.2, b.y - 11, 2.4, 22);
          break;
        case 'wing':
          c.fillStyle = '#ffa040'; c.fillRect(b.x - 1.5, b.y - 6, 3, 12);
          break;
        case 'missile':
          c.save();
          c.translate(b.x, b.y);
          c.rotate(b.ang);
          c.fillStyle = '#ffcf5a'; G.ell(c, -8, 0, 4 + Math.random() * 3, 2.2);
          c.fillStyle = '#e8e8e8'; c.fillRect(-5, -2, 10, 4);
          c.fillStyle = '#d0402a'; c.fillRect(4, -2, 3, 4);
          c.restore();
          break;
      }
    }
  };
})();
