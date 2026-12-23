'use strict';
/* SKY ACE - 일반 적 (공중 / 지상·해상) */
(() => {
  const DOWN = Math.PI / 2;
  G.enemies = [];

  const ED = (G.ENEMY = {
    fighter: { hp: 2, r: 13, score: 100, kind: 'enemyFighter', scale: 1, pal: 'enemy' },
    ace: { hp: 10, r: 14, score: 600, kind: 'enemyAce', scale: 1.1, pal: 'ace', medals: 1 },
    heavy: { hp: 22, r: 22, score: 800, kind: 'enemyHeavy', scale: 1.5, pal: 'enemy2', medals: 1 },
    transport: { hp: 14, r: 20, score: 500, kind: 'enemyTransport', scale: 1.4, pal: 'carrier' },
    bomber: { hp: 80, r: 36, score: 3000, kind: 'enemyBomber', scale: 1.25, pal: 'enemy', medals: 3 },
    boat: { hp: 22, r: 18, score: 400, ground: true, medals: 1 },
    cruiser: { hp: 90, r: 34, score: 4000, ground: true, medals: 3 },
    turret: { hp: 14, r: 14, score: 300, ground: true, medals: 1 },
    tank: { hp: 16, r: 14, score: 400, ground: true, medals: 1 },
  });

  G.spawn = (type, x, y, o) => {
    const d = ED[type];
    const e = {
      type, d, x, y, x0: x, y0: y, t: 0,
      hp: d.hp * (1 + 0.25 * G.stageIdx), r: d.r, ground: !!d.ground,
      flash: 0, dead: false, ai: d.ground ? 'ground' : 'line',
      ang: DOWN, spd: 3, vx: 0, vy: 0, fireAt: -1, shots: 1, st: 0, tang: DOWN,
      cd: G.randi(30, 70), drop: null,
    };
    if (o) Object.assign(e, o);
    G.enemies.push(e);
    return e;
  };

  function move(e) {
    switch (e.ai) {
      case 'line':
        if (e.turnAt !== undefined && e.t >= e.turnAt && e.t < e.turnAt + e.turnFor) e.ang += e.turnRate;
        e.x += Math.cos(e.ang) * e.spd;
        e.y += Math.sin(e.ang) * e.spd;
        break;
      case 'sine': {
        e.y += e.spd;
        const ph = e.t * e.freq + (e.phase || 0);
        e.x = e.x0 + Math.sin(ph) * e.amp;
        e.ang = Math.atan2(e.spd, Math.cos(ph) * e.amp * e.freq);
        break;
      }
      case 'hover':
        if (e.st === 0) {
          e.y += Math.max(0.6, (e.stopY - e.y) * 0.05);
          if (e.y >= e.stopY - 2) { e.st = 1; e.st1 = e.t; }
        } else if (e.st === 1) {
          e.x += Math.sin((e.t - e.st1) * 0.02) * 0.6;
          if (e.t - e.st1 > (e.stay || 220)) e.st = 2;
        } else {
          e.y += 1.8;
        }
        break;
      case 'ground':
        e.y += G.bg.speed + e.vy;
        e.x += e.vx;
        break;
    }
  }

  const canFire = (e) => !G.player.dead && e.y > 16 && e.y < G.H * 0.72 && e.x > 0 && e.x < G.W;
  const rate = (n) => Math.round(n / G.rankRate);

  const FIRE = {
    fighter(e) {
      if (e.fireAt < 0 || !canFire(e)) return;
      if (e.t === e.fireAt || (G.stageIdx >= 1 && e.t === e.fireAt + 45)) G.pat.aimed(e.x, e.y, 3.2, e.shots, 0.22);
    },
    ace(e) {
      if (--e.cd <= 0 && canFire(e)) {
        e.cd = rate(60);
        G.pat.aimed(e.x, e.y, 3.6, 3, 0.18, { kind: 'needle', color: '#ff3a7a' });
      }
    },
    heavy(e) {
      if (e.st === 1 && --e.cd <= 0 && canFire(e)) {
        e.cd = rate(55);
        e.alt = !e.alt;
        G.pat.aimed(e.x, e.y + 10, 3, e.alt ? 5 : 3, 0.2);
      }
    },
    transport() {},
    bomber(e) {
      if (!canFire(e)) return;
      if (--e.cd <= 0) {
        e.cd = rate(85);
        G.pat.ring(e.x, e.y, 2.2, 12 + G.stageIdx * 2, e.t * 0.1, { kind: 'big', color: '#ff8a2a' });
      }
      if (e.t % 45 === 0) {
        G.pat.aimed(e.x - 26, e.y + 10, 3.5, 1, 0);
        G.pat.aimed(e.x + 26, e.y + 10, 3.5, 1, 0);
      }
    },
    boat(e) {
      e.tang = G.aimAt(e.x, e.y + 6);
      if (--e.cd <= 0 && canFire(e)) {
        e.cd = rate(90);
        G.pat.aimed(e.x, e.y + 6, 3, G.stageIdx > 0 ? 3 : 1, 0.2);
      }
    },
    cruiser(e) {
      e.tang = G.aimAt(e.x, e.y);
      if (!canFire(e)) return;
      if (--e.cd <= 0) {
        e.cd = rate(70);
        e.alt = !e.alt;
        const ty = e.y + (e.alt ? 34 : -34);
        G.pat.aimed(e.x, ty, 3, 5, 0.16);
      }
      if (e.t % rate(140) === 0) G.pat.ring(e.x, e.y, 2.2, 16, e.t * 0.05, { kind: 'big', color: '#ff8a2a' });
    },
    turret(e) {
      e.tang = G.aimAt(e.x, e.y);
      if (--e.cd <= 0 && canFire(e)) { e.cd = rate(80); e.burst = 3; }
      if (e.burst > 0 && e.t % 6 === 0) {
        e.burst--;
        G.pat.aimed(e.x, e.y, 3.6, 1, 0, { color: '#ffd23a' });
      }
    },
    tank(e) {
      e.tang = G.aimAt(e.x, e.y);
      if (--e.cd <= 0 && canFire(e)) {
        e.cd = rate(95);
        G.pat.aimed(e.x, e.y, 3.2, G.stageIdx >= 3 ? 2 : 1, 0.15, { color: '#ffd23a' });
      }
    },
  };

  G.updateEnemies = () => {
    for (const e of G.enemies) {
      if (e.dead) continue;
      e.t++;
      if (e.flash > 0) e.flash--;
      move(e);
      FIRE[e.type](e);
      if (e.t > 30 && (e.y > G.H + 80 || e.y < -160 || e.x < -100 || e.x > G.W + 100)) e.dead = true;
    }
    G.compact(G.enemies);
  };

  G.hitEnemy = (e, dmg) => {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 3;
    if (e.hp <= 0) G.killEnemy(e);
  };

  G.killEnemy = (e) => {
    e.dead = true;
    const d = e.d;
    G.addScore(d.score);
    if (d.score >= 800) G.popText(e.x, e.y - 10, d.score, '#fff', 12);
    const size = e.r >= 30 ? 2 : e.r >= 20 ? 1.3 : 0.8;
    G.explode(e.x, e.y, size);
    G.audio.play(size >= 1.3 ? 'bigexplode' : 'explode');
    if (e.drop) G.spawnItem(e.drop, e.x, e.y);
    const m = d.medals || 0;
    for (let i = 0; i < m; i++) if (!d.ground || Math.random() < 0.6) G.spawnItem('M', e.x + G.rand(-15, 15), e.y + G.rand(-10, 10));
    if (e.group) {
      e.group.killed++;
      if (e.group.killed === e.group.n && e.group.drop) {
        G.spawnItem(e.group.drop, e.x, e.y);
        G.popText(e.x, e.y - 20, '편대 격파!', '#ffd84a', 13);
      }
    }
  };

  /* 배·지상 적 이미지: 몸체 + 플레이어를 향해 도는 포(포신이 아래쪽인 그림, 원점이 회전축)
     guns: [이미지, 포 위치 x, y, 크기 배율] / wake: 물살 [배 길이, 폭] (없으면 그림자) */
  const ART = {
    boat: [-14, -34, 28, 68], cruiser: [-26, -74, 52, 148], turret_base: [-21, -21, 42, 42], tank: [-18, -20, 36, 40],
    gun_ship: [-12, -12, 24, 34], gun_base: [-14, -14, 28, 38], gun_tank: [-12, -12, 24, 34],
  };
  for (const k in ART) G.addArt(k, `assets/ground/${k}.png`, ART[k]);
  const GROUND = {
    boat: { body: 'boat', wake: [58, 18], guns: [['gun_ship', 0, 6, 0.78]] },
    cruiser: { body: 'cruiser', wake: [136, 38], guns: [['gun_ship', 0, -36, 1.1], ['gun_ship', 0, 32, 1.1]] },
    turret: { body: 'turret_base', guns: [['gun_base', 0, 0, 1]] },
    tank: { body: 'tank', guns: [['gun_tank', 0, 1, 1]] },
  };
  // 그렸으면 true (이미지가 없으면 false → 기존 도형으로 그림)
  function drawGround(c, e) {
    const g = GROUND[e.type], mode = e.flash > 0 ? 'flash' : '';
    if (!G.artReady(g.body) || !g.guns.every((q) => G.artReady(q[0]))) return false;
    c.save();
    c.translate(e.x, e.y);
    if (g.wake) G.drawWake(c, g.wake[0], g.wake[1]);
    else {
      c.save(); c.translate(3, 4); c.globalAlpha = 0.25;
      G.drawArt(c, g.body, 'shadow');
      c.restore();
    }
    G.drawArt(c, g.body, mode);
    for (const [name, x, y, k] of g.guns) {
      c.save();
      c.translate(x, y); c.rotate(e.tang - DOWN); c.scale(k, k);
      G.drawArt(c, name, mode);
      c.restore();
    }
    c.restore();
    return true;
  }

  G.drawEnemies = (c, ground) => {
    for (const e of G.enemies) if (e.ground === ground) drawEnemy(c, e);
  };

  function drawEnemy(c, e) {
    const d = e.d, fl = e.flash > 0;
    if (d.kind) {
      G.drawShadow(c, d.kind, e.x, e.y, d.scale, e.ang);
      G.drawPlane(c, d.kind, e.x, e.y, d.scale, e.ang, fl ? G.PAL.flash : G.PAL[e.pal || d.pal], 0, true);
      return;
    }
    if (drawGround(c, e)) return;
    switch (e.type) {
      case 'boat':
        G.drawShip(c, e.x, e.y, 54, 16, fl ? '#ffffff' : '#5a6470', '#7d8794');
        G.drawTurret(c, e.x, e.y + 6, 6, e.tang, '#4a525b', '#262b30');
        break;
      case 'cruiser':
        G.drawShip(c, e.x, e.y, 130, 34, fl ? '#ffffff' : '#525c66', '#8a7a5c');
        c.fillStyle = '#454d55'; G.rrect(c, e.x - 10, e.y - 18, 20, 30, 4); c.fill();
        c.fillStyle = '#2e3338'; G.circ(c, e.x, e.y - 22, 5);
        G.drawTurret(c, e.x, e.y - 36, 9, e.tang, '#5b646e', '#2b3036');
        G.drawTurret(c, e.x, e.y + 32, 9, e.tang, '#5b646e', '#2b3036');
        break;
      case 'turret':
        c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(e.x - 14, e.y - 12, 32, 32);
        c.fillStyle = fl ? '#ffffff' : '#8d9088'; c.fillRect(e.x - 16, e.y - 16, 32, 32);
        c.fillStyle = '#6c6f68'; c.fillRect(e.x - 12, e.y - 12, 24, 24);
        G.drawTurret(c, e.x, e.y, 10, e.tang, '#7e857a', '#33372f');
        break;
      case 'tank':
        c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(e.x - 10, e.y - 12, 26, 32);
        c.fillStyle = '#3d3a30'; c.fillRect(e.x - 13, e.y - 15, 7, 30); c.fillRect(e.x + 6, e.y - 15, 7, 30);
        c.fillStyle = fl ? '#ffffff' : '#7b7552'; c.fillRect(e.x - 8, e.y - 13, 16, 26);
        G.drawTurret(c, e.x, e.y + 1, 8, e.tang, '#8f8a63', '#45412e');
        break;
    }
  }
})();
