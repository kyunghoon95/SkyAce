'use strict';
/* SKY ACE - 적 편대(웨이브) 정의 + 스테이지 타임라인
   타임라인 항목: [프레임, 웨이브이름, ...인자]  ('mid' = 중간보스, 'boss' = 보스) */
(() => {
  const DOWN = Math.PI / 2;
  const later = (t, f) => (t > 0 ? G.later(t, f) : f());

  const W = (G.WAVES = {
    column(x, n = 5) {
      for (let i = 0; i < n; i++) later(i * 14, () => G.spawn('fighter', x, -20, { ang: DOWN, spd: 3.4, fireAt: G.randi(35, 70) }));
    },
    vee(x, n = 5) {
      const m = (n - 1) / 2;
      for (let i = 0; i < n; i++) {
        G.spawn('fighter', x + (i - m) * 30, -20 - Math.abs(i - m) * 26, { ang: DOWN, spd: 2.6, fireAt: G.randi(50, 80) });
      }
    },
    swoop(side, n = 5) {
      const x = side < 0 ? 70 : G.W - 70;
      for (let i = 0; i < n; i++) {
        later(i * 12, () => G.spawn('fighter', x, -20, { ang: DOWN, spd: 4, turnAt: 45, turnFor: 62, turnRate: side < 0 ? -0.05 : 0.05, fireAt: 50 }));
      }
    },
    sine(x, n = 5, amp = 70) {
      for (let i = 0; i < n; i++) later(i * 16, () => G.spawn('fighter', x, -20, { ai: 'sine', amp, freq: 0.045, spd: 2.4, fireAt: G.randi(40, 90) }));
    },
    side(side, y, n = 5) {
      for (let i = 0; i < n; i++) {
        later(i * 14, () => G.spawn('fighter', side < 0 ? -20 : G.W + 20, y, { ang: side < 0 ? 0.3 : Math.PI - 0.3, spd: 3.6, fireAt: 30 }));
      }
    },
    heavy(x, stopY = 140) {
      G.spawn('heavy', x, -40, { ai: 'hover', stopY, stay: 220, drop: Math.random() < 0.3 ? 'P' : null });
    },
    bomber(x) {
      G.spawn('bomber', x, -70, { ang: DOWN, spd: 0.7, drop: G.pick(['P', 'B']) });
    },
    transport(side, drop = 'P') {
      G.spawn('transport', side < 0 ? -40 : G.W + 40, 130, { ang: side < 0 ? 0.08 : Math.PI - 0.08, spd: 1.5, drop });
    },
    // 주황색 편대 5기: 전부 격추하면 아이템
    carrier(x, drop = 'P') {
      const g = { n: 5, killed: 0, drop };
      for (let i = 0; i < 5; i++) later(i * 14, () => G.spawn('fighter', x, -20, { ai: 'sine', amp: 50, freq: 0.04, spd: 2.6, fireAt: -1, group: g, pal: 'carrier' }));
    },
    aces(n = 3) {
      for (let i = 0; i < n; i++) {
        later(i * 30, () => G.spawn('ace', G.rand(80, G.W - 80), -20, { ang: DOWN, spd: 3.2, turnAt: 60, turnFor: 120, turnRate: G.pick([-1, 1]) * 0.03 }));
      }
    },
    boats(n = 2) {
      for (let i = 0; i < n; i++) {
        later(i * 35, () => {
          const minX = G.bg.theme === 'coast' ? G.bg.edge(-40) + 40 : 30;
          G.spawn('boat', G.rand(minX, G.W - 30), -40, { vy: 0.25 });
        });
      }
    },
    cruiser(x) { G.spawn('cruiser', x, -90, { vy: 0.15 }); },
    turrets(n = 3) {
      for (let i = 0; i < n; i++) {
        later(i * 25, () => {
          const ex = G.bg.edge(-30);
          if (ex > 70) G.spawn('turret', G.rand(30, ex - 30), -30);
        });
      }
    },
    dturrets(n = 3) {
      for (let i = 0; i < n; i++) later(i * 20, () => G.spawn('turret', G.rand(40, G.W - 40), -30));
    },
    tanks(n = 3) {
      for (let i = 0; i < n; i++) later(i * 28, () => G.spawn('tank', G.bg.roadX + G.rand(-10, 10), -30, { vy: 0.5 }));
    },
  });

  G.STAGES = [
    {
      title: 'STAGE 1', name: '푸른 해협', theme: 'sea', boss: 'ironclad',
      script: [
        [60, 'column', 120, 5], [170, 'column', 360, 5], [300, 'vee', 240, 5], [430, 'swoop', -1, 5], [520, 'swoop', 1, 5],
        [640, 'boats', 2], [720, 'sine', 140, 5], [780, 'sine', 340, 5], [900, 'carrier', 240, 'P'], [1020, 'heavy', 140, 150],
        [1100, 'column', 60, 4], [1130, 'column', 420, 4], [1220, 'boats', 3], [1300, 'swoop', -1, 6], [1400, 'transport', 1, 'P'],
        [1500, 'vee', 150, 5], [1560, 'vee', 330, 5], [1680, 'heavy', 110, 140], [1700, 'heavy', 370, 170], [1850, 'swoop', 1, 6],
        [1950, 'cruiser', 150], [2050, 'side', -1, 140, 5], [2150, 'side', 1, 220, 5], [2260, 'bomber', 300],
        [2500, 'mid'],
        [2560, 'vee', 240, 7], [2680, 'swoop', -1, 6], [2740, 'swoop', 1, 6], [2860, 'heavy', 100, 150], [2880, 'heavy', 380, 150],
        [3000, 'boats', 3], [3080, 'carrier', 120, 'B'], [3200, 'sine', 240, 6], [3330, 'bomber', 150], [3420, 'cruiser', 340],
        [3560, 'side', -1, 160, 5], [3620, 'side', 1, 100, 5], [3740, 'heavy', 240, 130], [3850, 'transport', -1, 'S'],
        [3960, 'column', 100, 5], [3990, 'column', 380, 5], [4100, 'vee', 240, 7],
        [4300, 'boss'],
      ],
    },
    {
      title: 'STAGE 2', name: '산호섬 해안선', theme: 'coast', boss: 'serpent',
      script: [
        [60, 'turrets', 3], [120, 'column', 330, 5], [240, 'swoop', 1, 5], [330, 'boats', 2], [420, 'vee', 300, 5], [520, 'turrets', 3],
        [600, 'sine', 380, 5], [680, 'heavy', 240, 150], [800, 'side', -1, 120, 6], [880, 'carrier', 350, 'P'], [980, 'turrets', 4],
        [1060, 'swoop', -1, 6], [1120, 'swoop', 1, 6], [1240, 'boats', 3], [1320, 'heavy', 140, 130], [1340, 'heavy', 360, 170],
        [1480, 'column', 100, 5], [1500, 'column', 380, 5], [1600, 'turrets', 4], [1700, 'bomber', 320], [1850, 'sine', 200, 6],
        [1950, 'side', 1, 180, 6], [2050, 'transport', -1, 'B'], [2150, 'vee', 240, 7], [2250, 'boats', 3],
        [2450, 'mid'],
        [2500, 'turrets', 4], [2560, 'swoop', -1, 6], [2620, 'swoop', 1, 6], [2740, 'heavy', 120, 150], [2760, 'heavy', 360, 150],
        [2900, 'cruiser', 360], [2960, 'column', 120, 6], [3080, 'carrier', 240, 'P'], [3200, 'turrets', 4], [3260, 'aces', 2],
        [3400, 'bomber', 160], [3500, 'side', -1, 140, 6], [3560, 'side', 1, 220, 6], [3700, 'boats', 4], [3780, 'transport', 1, 'S'],
        [3900, 'vee', 160, 5], [3930, 'vee', 320, 5], [4050, 'heavy', 240, 140], [4200, 'turrets', 3],
        [4400, 'boss'],
      ],
    },
    {
      title: 'STAGE 3', name: '구름 위의 요새', theme: 'sky', boss: 'citadel',
      script: [
        [60, 'vee', 240, 7], [200, 'swoop', -1, 6], [260, 'swoop', 1, 6], [380, 'aces', 2], [500, 'sine', 120, 6], [540, 'sine', 360, 6],
        [680, 'heavy', 120, 140], [700, 'heavy', 360, 140], [840, 'carrier', 240, 'P'], [960, 'side', -1, 100, 7], [1020, 'side', 1, 180, 7],
        [1150, 'bomber', 140], [1200, 'bomber', 340], [1380, 'aces', 3], [1500, 'column', 80, 6], [1520, 'column', 400, 6], [1560, 'column', 240, 6],
        [1700, 'heavy', 240, 120], [1720, 'swoop', -1, 6], [1780, 'swoop', 1, 6], [1900, 'transport', 1, 'B'], [2000, 'vee', 150, 7],
        [2040, 'vee', 330, 7], [2150, 'aces', 3],
        [2350, 'mid'],
        [2400, 'bomber', 240], [2520, 'swoop', -1, 7], [2580, 'swoop', 1, 7], [2700, 'aces', 3], [2820, 'heavy', 100, 150],
        [2840, 'heavy', 240, 120], [2860, 'heavy', 380, 150], [3000, 'carrier', 120, 'P'], [3100, 'sine', 360, 7], [3220, 'bomber', 120],
        [3260, 'bomber', 360], [3400, 'side', -1, 120, 7], [3450, 'side', 1, 200, 7], [3560, 'transport', -1, 'S'], [3650, 'aces', 4],
        [3800, 'vee', 240, 9], [3950, 'heavy', 160, 130], [3970, 'heavy', 320, 130],
        [4200, 'boss'],
      ],
    },
    {
      title: 'STAGE 4', name: '사막 최후의 전선', theme: 'desert', boss: 'goliath',
      script: [
        [60, 'tanks', 3], [120, 'vee', 160, 5], [180, 'vee', 320, 5], [300, 'dturrets', 3], [400, 'swoop', -1, 6], [460, 'swoop', 1, 6],
        [560, 'tanks', 4], [640, 'heavy', 240, 140], [760, 'aces', 3], [880, 'carrier', 120, 'P'], [960, 'dturrets', 4], [1060, 'bomber', 300],
        [1200, 'side', -1, 120, 7], [1260, 'side', 1, 200, 7], [1360, 'tanks', 4], [1440, 'heavy', 100, 150], [1460, 'heavy', 380, 150],
        [1600, 'sine', 240, 7], [1700, 'dturrets', 4], [1800, 'aces', 3], [1900, 'transport', 1, 'B'], [2000, 'bomber', 150],
        [2040, 'bomber', 330], [2150, 'tanks', 5],
        [2350, 'mid'],
        [2400, 'vee', 240, 9], [2500, 'dturrets', 5], [2560, 'swoop', -1, 7], [2620, 'swoop', 1, 7], [2740, 'aces', 4],
        [2860, 'heavy', 120, 140], [2880, 'heavy', 360, 140], [3000, 'tanks', 5], [3100, 'carrier', 360, 'P'], [3200, 'bomber', 240],
        [3320, 'side', -1, 140, 7], [3360, 'side', 1, 100, 7], [3460, 'dturrets', 5], [3560, 'transport', -1, 'S'], [3650, 'aces', 4],
        [3780, 'column', 80, 7], [3800, 'column', 400, 7], [3900, 'heavy', 240, 130], [4000, 'tanks', 5], [4100, 'bomber', 120],
        [4140, 'bomber', 360],
        [4400, 'boss'],
      ],
    },
  ];
})();
