'use strict';
/* SKY ACE - 아이템: P(파워) B(폭탄) S(서포트 윙맨) M(메달) */
(() => {
  G.items = [];
  G.MEDAL_VAL = [100, 200, 300, 500, 800, 1000, 1500, 2000, 3000, 5000];
  G.medalChain = 0;

  G.spawnItem = (type, x, y) => {
    const it = { type, x: G.clamp(x, 20, G.W - 20), y, t: 0, dead: false };
    if (type === 'M') {
      it.vx = G.rand(-1.2, 1.2);
      it.vy = G.rand(-3, -1.5);
    } else {
      it.vx = (Math.random() < 0.5 ? -1 : 1) * 1.4;
      it.vy = -1.2;
      it.life = 560;
    }
    G.items.push(it);
  };

  function collect(it) {
    const p = G.player, tx = p.x, ty = p.y - 30;
    switch (it.type) {
      case 'P':
        if (p.power < 4) {
          p.power++;
          G.popText(tx, ty, p.power === 4 ? 'MAX POWER!' : 'POWER UP', '#ffd84a');
        } else { G.addScore(5000); G.popText(tx, ty, '5000', '#ffd84a'); }
        G.audio.play('power');
        break;
      case 'B':
        if (p.bombs < 6) { p.bombs++; G.popText(tx, ty, 'BOMB +1', '#7dff7a'); }
        else { G.addScore(5000); G.popText(tx, ty, '5000', '#7dff7a'); }
        G.audio.play('power');
        break;
      case 'S':
        if (!p.wing) {
          p.wing = true;
          p.wings.forEach((w) => { w.x = p.x; w.y = p.y + 40; });
          G.popText(tx, ty, 'SUPPORT!', '#7ac8ff');
        } else { G.addScore(5000); G.popText(tx, ty, '5000', '#7ac8ff'); }
        G.audio.play('power');
        break;
      case 'M': {
        const v = G.MEDAL_VAL[G.medalChain];
        G.addScore(v);
        G.popText(it.x, it.y - 10, v, '#ffe27a', 12);
        G.medalChain = Math.min(G.medalChain + 1, G.MEDAL_VAL.length - 1);
        G.audio.play('medal');
        break;
      }
    }
  }

  G.updateItems = () => {
    const p = G.player;
    for (const it of G.items) {
      it.t++;
      if (!p.dead && !p.leaving) {
        const d2 = G.dist2(it.x, it.y, p.x, p.y);
        if (d2 < 26 * 26) { collect(it); it.dead = true; continue; }
        if (d2 < 90 * 90) {
          const a = Math.atan2(p.y - it.y, p.x - it.x);
          it.x += Math.cos(a) * 5;
          it.y += Math.sin(a) * 5;
          continue;
        }
      }
      if (it.type === 'M') {
        it.vy = Math.min(it.vy + 0.07, 1.8);
        it.vx *= 0.98;
        it.x += it.vx;
        it.y += it.vy;
        if (it.y > G.H + 20) { it.dead = true; G.medalChain = 0; }
      } else {
        it.life--;
        it.x += it.vx;
        it.y += it.vy;
        if (it.life > 0) {
          if (it.x < 16) it.vx = Math.abs(it.vx);
          if (it.x > G.W - 16) it.vx = -Math.abs(it.vx);
          if (it.y < 30) it.vy = 1.1;
          if (it.y > G.H - 80) it.vy = -1.1;
        } else if (it.vy < 0) it.vy = 1.1;
        if (it.y > G.H + 30) it.dead = true;
      }
    }
    G.compact(G.items);
  };

  const COL = { P: '#e8432e', B: '#2fa84f', S: '#2f7fe8' };

  G.drawItems = (c) => {
    for (const it of G.items) {
      if (it.type === 'M') {
        const sx = Math.abs(Math.cos(it.t * 0.12)) * 0.8 + 0.2;
        c.save();
        c.translate(it.x, it.y);
        c.scale(sx, 1);
        c.fillStyle = '#8a5a10'; G.circ(c, 0, 0, 9);
        c.fillStyle = '#ffd23a'; G.circ(c, 0, 0, 7.5);
        c.fillStyle = '#fff3a0'; G.circ(c, -2, -2, 3);
        c.restore();
      } else {
        if (it.life < 120 && it.t % 8 < 4) continue;
        c.fillStyle = 'rgba(0,0,0,.55)';
        G.rrect(c, it.x - 14, it.y - 11, 28, 22, 7); c.fill();
        c.fillStyle = it.t % 20 < 10 ? COL[it.type] : '#ffffff';
        G.rrect(c, it.x - 12, it.y - 9, 24, 18, 6); c.fill();
        G.text(c, it.type, it.x, it.y + 1, 14, it.t % 20 < 10 ? '#ffffff' : COL[it.type]);
      }
    }
  };
})();
