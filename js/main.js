'use strict';
/* SKY ACE - 씬 관리 (타이틀 → 기체선택 → 스테이지 1~4 → 엔딩), 충돌 처리 */
(() => {
  const S = { t: 0, sel: 0, startStage: 0, paused: false, isNew: false, special: false, code: [], cheat: false, preview: false, res: null, wipe: 0, note: '' };
  // cheat: 이번 판에 개발모드를 켠 적이 있음(순위표 제외) / preview: 엔딩 미리보기 / res: 순위표에서 강조할 기록
  G.scene = 'title';
  G.score = 0;
  G.extendIdx = 0;
  G.stageIdx = 0;
  G.laters = [];
  G.later = (t, f) => G.laters.push({ t, f });

  const EXTENDS = []; // 1히트 게임오버 방식이라 점수 보너스 잔기 없음
  G.addScore = (n) => {
    G.score += Math.floor(n);
    if (G.extendIdx < EXTENDS.length && G.score >= EXTENDS[G.extendIdx]) {
      G.extendIdx++;
      G.player.lives++;
      G.audio.play('oneup');
      G.popText(G.player.x, G.player.y - 40, 'EXTEND!', '#7dff7a', 18);
    }
  };

  // 순위표에 올릴 수 있는 판인지 (0점, 개발모드를 켠 판은 제외)
  const canRank = () => G.score > 0 && !S.cheat && !S.preview;
  const recordBest = () => canRank() && G.rank.finish(G.score);

  function clearWorld() {
    G.enemies.length = 0;
    G.eBullets.length = 0;
    G.pBullets.length = 0;
    G.items.length = 0;
    G.fx.length = 0;
    G.boss = null;
    G.cutscene = null;
    G.laters = [];
  }

  /* ---------- 씬 전환 ---------- */
  function toTitle() {
    clearWorld();
    G.scene = 'title';
    S.t = 0;
    S.paused = false;
    G.bg.reset('sky');
  }
  function toRanking(res = null) {
    if (G.scene !== 'name') G.bg.reset('sky');
    G.scene = 'ranking';
    S.t = 0;
    S.res = res;
    S.wipe = 0;
    S.note = '';
    if (!res) G.online.load(); // 등록 직후에는 submit이 새 순위를 읽음
  }
  // 게임오버·엔딩 다음: 이름 입력 → 순위표 (올릴 수 없는 판이면 타이틀)
  function afterRun() {
    if (!canRank()) { toTitle(); return; }
    clearWorld();
    G.scene = 'name';
    G.bg.reset('sky');
    G.rank.ask(G.score, (name) => {
      G.audio.play('confirm');
      if (name) toRanking(G.rank.submit(name, G.score));
      else toTitle();
    });
  }
  function toSelect() { G.scene = 'select'; S.t = 0; S.special = false; S.code = []; }
  const SECRET = ['up', 'down', 'up', 'up', 'down']; // 스페셜 기체 커맨드

  function startGame(idx, stage) {
    G.score = 0;
    S.cheat = G.debug;
    S.preview = false;
    G.extendIdx = 0;
    G.medalChain = 0;
    G.initPlayer(idx);
    startStage(stage);
    G.scene = 'play';
  }

  function startStage(i) {
    G.stageIdx = i;
    const st = G.STAGES[i];
    G.rankSpd = 1 + 0.1 * i;
    G.rankRate = 1 + 0.15 * i;
    clearWorld();
    G.bg.reset(st.theme);
    G.placePlayer();
    G.ps = { st, t: 0, clock: 0, ei: 0, hold: false, warn: 0, clearT: 0, missed: false, bonus: null };
    S.paused = false;
  }

  /* preview: 개발모드 미리보기. 최고 기록에 저장하지 않고 NEW RECORD 문구까지 모두 표시 */
  function toEnding(preview = false) {
    S.preview = preview;
    S.isNew = preview || recordBest();
    clearWorld();
    G.scene = 'ending';
    S.t = 0;
    G.bg.reset('sky');
  }

  // 목숨을 모두 잃으면 바로 게임오버 (컨티뉴 없음)
  G.gameOver = () => {
    S.isNew = recordBest();
    G.scene = 'gameover';
    S.t = 0;
  };

  G.onBossGone = (b, killed) => {
    const ps = G.ps;
    if (b.mid) { ps.hold = false; return; }
    if (killed) ps.clearT = 1;
  };

  G.onBlur = () => { if (G.scene === 'play') S.paused = true; };

  /* ---------- 스테이지 진행 ---------- */
  function runEvent(row) {
    const ps = G.ps, name = row[1];
    if (name === 'mid') { ps.hold = true; G.startBoss('mid'); }
    else if (name === 'boss') { ps.hold = true; ps.warn = 210; G.audio.play('warning'); }
    else G.WAVES[name](...row.slice(2));
  }

  function runLaters() {
    if (!G.laters.length) return;
    const ready = [];
    G.laters = G.laters.filter((l) => (--l.t > 0 ? true : (ready.push(l.f), false)));
    ready.forEach((f) => f());
  }

  function skipToBoss() {
    const ps = G.ps, sc = ps.st.script;
    const idx = sc.findIndex((r) => r[1] === 'boss');
    ps.ei = idx;
    ps.clock = sc[idx][0] - 1;
    ps.hold = false;
    ps.warn = 0;
    G.enemies.length = 0;
    G.eBullets.length = 0;
    G.boss = null;
    G.cutscene = null;
    G.laters = [];
  }

  function updateClear(ps, p) {
    ps.clearT++;
    if (G.eBullets.length) G.cancelBullets(false);
    if (ps.clearT === 60) {
      G.audio.play('clear');
      ps.bonus = { bombs: p.bombs, nomiss: !ps.missed };
      G.addScore(p.bombs * 10000 + (ps.missed ? 0 : 50000));
    }
    if (ps.clearT === 230 && !p.dead) p.leaving = true;
    if (ps.clearT >= 340) {
      if (G.stageIdx + 1 < G.STAGES.length) startStage(G.stageIdx + 1);
      else toEnding();
    }
  }

  function collide() {
    const p = G.player, boss = G.boss;
    for (const b of G.pBullets) {
      if (b.dead) continue;
      for (const e of G.enemies) {
        if (e.dead || e.y < -e.r) continue;
        const rr = e.r + b.r;
        if (G.dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          G.hitEnemy(e, b.dmg);
          b.dead = true;
          G.spark(b.x, b.y);
          break;
        }
      }
      if (!b.dead && boss && G.damageBoss(b.x, b.y, b.r, b.dmg)) { b.dead = true; G.spark(b.x, b.y); }
    }
    if (p.laser > 0 && !p.dead) {
      const x0 = p.x - 14, x1 = p.x + 14;
      for (const e of G.enemies) {
        if (!e.dead && e.y > -10 && e.y < p.y && e.x + e.r > x0 && e.x - e.r < x1) G.hitEnemy(e, 1.3);
      }
      G.damageBossBeam(x0, x1, p.y, 1.3);
      for (const b of G.eBullets) if (b.y < p.y && Math.abs(b.x - p.x) < 16) b.dead = true;
    }
    if (p.dead || p.leaving || p.inv > 0 || G.debug || G.ps.clearT > 0 || G.cutscene) return;
    for (const b of G.eBullets) {
      if (b.dead) continue;
      const rr = b.r * 0.8 + 2.5;
      if (G.dist2(b.x, b.y, p.x, p.y) < rr * rr) { G.killPlayer(); return; }
    }
    for (const e of G.enemies) {
      if (e.ground || e.dead) continue;
      const rr = e.r * 0.6 + 3;
      if (G.dist2(e.x, e.y, p.x, p.y) < rr * rr) { G.hitEnemy(e, 10); G.killPlayer(); return; }
    }
  }

  /* ---------- 업데이트 ---------- */
  function updatePlay() {
    const ps = G.ps, p = G.player;
    if (G.debug) S.cheat = true;
    if (G.hit('pause')) S.paused = !S.paused;
    if (G.hit('mute')) G.audio.toggle();
    if (S.paused) {
      if (G.hit('bomb')) toTitle();
      return;
    }
    if (G.debug) {
      if (!p.dead) { // 개발모드: 파워 최대 + S 파워(윙맨) 자동 지급
        p.power = 4;
        if (!p.wing) {
          p.wing = true;
          p.wings.forEach((w) => { w.x = p.x; w.y = p.y + 40; });
        }
      }
      for (let i = 1; i <= 4; i++) if (G.hit('d' + i)) { startStage(i - 1); return; }
      if (G.hit('dbgBoss')) skipToBoss();
    }
    G.frame++;
    ps.t++;
    G.bg.update();
    if (!ps.hold && ps.clearT === 0) {
      ps.clock++;
      const sc = ps.st.script;
      while (ps.ei < sc.length && sc[ps.ei][0] <= ps.clock) runEvent(sc[ps.ei++]);
    }
    runLaters();
    if (ps.warn > 0 && --ps.warn === 0) G.startBoss(ps.st.boss);

    G.updatePlayer();
    G.updateEnemies();
    G.updateBoss();
    G.updatePBullets();
    G.updateEBullets();
    G.updateItems();
    G.updateFx();
    collide();
    if (ps.clearT > 0 && G.scene === 'play') updateClear(ps, p);

    G.shake = G.shake > 0.3 ? G.shake * 0.88 : 0;
    G.flash = Math.max(0, G.flash - 0.04);
  }

  // 3 = "?" 카드: 스페셜 해금 시 스페셜 기체, 아니면 랜덤
  const selectedPlane = () => (S.sel === 3 ? (S.special ? G.SPECIAL_IDX : G.randi(0, 2)) : S.sel);

  const onRankBtn = () => {
    const b = G.rankBtn, p = G.tapPos;
    return p.x > b.x - 10 && p.x < b.x + b.w + 10 && p.y > b.y - 6 && p.y < b.y + b.h + 6;
  };

  function update() {
    if (G.debug && G.hit('dbgEnd') && G.scene !== 'name') { // 개발모드: 어느 화면에서든 엔딩 바로 보기
      if (G.scene === 'select') G.initPlayer(selectedPlane());
      G.audio.play('confirm');
      toEnding(true);
      return;
    }
    switch (G.scene) {
      case 'title':
        S.t++;
        G.bg.update();
        if (G.hit('mute')) G.audio.toggle();
        if (G.hit('ranking') || (G.hit('tap') && onRankBtn())) { G.audio.play('confirm'); toRanking(); }
        else if (G.anyConfirm()) { G.audio.play('confirm'); toSelect(); }
        break;
      case 'name': // 이름 입력 창은 ranking.js가 처리
        G.bg.update();
        break;
      case 'ranking':
        S.t++;
        G.bg.update();
        // 개발모드: Delete를 3초 안에 두 번 누르면 순위표 초기화
        if (S.wipe > 0 && --S.wipe === 0) S.note = '';
        if (G.debug && G.hit('dbgWipe')) {
          if (S.wipe > 0 && G.rank.list.length + G.rank.best() > 0) {
            G.rank.reset();
            S.res = null;
            S.wipe = 0;
            S.note = '이 컴퓨터 기록을 모두 지웠습니다. (온라인은 그대로)';
            G.audio.play('explode');
          } else if (G.rank.list.length + G.rank.best() > 0) {
            S.wipe = 180;
            S.note = 'Delete를 한 번 더 누르면 이 컴퓨터 기록이 모두 지워집니다!';
            G.audio.play('warning');
          } else S.note = '지울 기록이 없습니다.';
        }
        if (S.t > 20 && (G.anyConfirm() || G.hit('ranking') || G.hit('pause'))) { G.audio.play('confirm'); toTitle(); }
        break;
      case 'select': {
        S.t++;
        G.bg.update();
        if (G.hit('left')) { S.sel = (S.sel + 3) % 4; S.code = []; G.audio.play('select'); }
        if (G.hit('right')) { S.sel = (S.sel + 1) % 4; S.code = []; G.audio.play('select'); }
        // "?" 카드에 포커스된 상태에서 ↑↓↑↑↓ 입력 → 스페셜 기체 해금
        if (S.sel === 3 && !S.special) {
          for (const k of G.input.seq) {
            if (k !== 'up' && k !== 'down') continue;
            S.code.push(k);
            if (S.code.length > SECRET.length) S.code.shift();
            if (S.code.join() === SECRET.join()) {
              S.special = true;
              G.audio.play('eagle');
              G.flash = 0.6;
              break;
            }
          }
        }
        if (G.debug) for (let i = 1; i <= 4; i++) if (G.hit('d' + i)) S.startStage = i - 1;
        let go = G.hit('fire') || G.hit('confirm');
        if (G.hit('tap')) {
          const i = G.cardHit(G.tapPos.x, G.tapPos.y);
          if (i >= 0) {
            if (i === S.sel) go = true;
            else { S.sel = i; G.audio.play('select'); }
          }
        }
        if (go) {
          G.audio.play('confirm');
          startGame(selectedPlane(), G.debug ? S.startStage : 0);
        }
        else if (G.hit('bomb')) toTitle();
        break;
      }
      case 'play':
        updatePlay();
        break;
      case 'gameover':
        S.t++;
        if ((S.t > 40 && G.anyConfirm()) || S.t > 600) afterRun();
        break;
      case 'ending':
        S.t++;
        G.bg.update();
        if (S.t > 260 && G.anyConfirm()) afterRun();
        break;
    }
  }

  /* ---------- 그리기 ---------- */
  function drawWorld(c) {
    const b = G.boss, ps = G.ps;
    c.save();
    if (G.shake > 0) c.translate(G.rand(-G.shake, G.shake), G.rand(-G.shake, G.shake));
    G.bg.drawBase(c);
    G.drawEnemies(c, true);
    if (b && b.def.ground) G.drawBoss(c);
    G.bg.drawClouds(c);
    G.drawItems(c);
    if (b && !b.def.ground) G.drawBoss(c);
    G.drawEnemies(c, false);
    G.drawPBullets(c);
    G.drawPlayer(c);
    G.drawBombRun(c);
    G.drawFx(c);
    G.drawEBullets(c);
    c.restore();
    if (G.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${Math.min(1, G.flash)})`;
      c.fillRect(0, 0, G.W, G.H);
    }
    G.drawHUD(c);
    G.drawStageIntro(c, ps.t);
    G.drawWarning(c, ps.warn);
    if (G.cutscene) G.drawCutscene(c, G.cutscene);
    if (ps.clearT > 60 && ps.bonus) G.drawClear(c, ps.clearT - 60, ps.bonus);
  }

  function draw(c) {
    c.fillStyle = '#000';
    c.fillRect(0, 0, G.W, G.H);
    switch (G.scene) {
      case 'title': G.drawTitle(c, S.t); break;
      case 'select': G.drawSelect(c, S.sel, S.t, S.special); break;
      case 'play': drawWorld(c); if (S.paused) G.drawPause(c); break;
      case 'gameover': drawWorld(c); G.drawGameOver(c, S.isNew); break;
      case 'ending': G.drawEnding(c, S.t, S.isNew); break;
      case 'name': G.bg.drawBase(c); G.bg.drawClouds(c); break;
      case 'ranking': G.drawRanking(c, S.t, S.res, G.debug ? S.note : ''); break;
    }
    if (S.cheat && !S.preview && (G.scene === 'gameover' || G.scene === 'ending')) {
      G.text(c, '개발모드를 켠 판은 순위표에 올라가지 않아요', G.W / 2, G.scene === 'ending' ? 665 : G.H / 2 + 128, 12, '#ffb0a0');
    }
    G.drawDebug(c, G.scene, S.startStage);
  }

  window.addEventListener('load', () => {
    G.initCanvas();
    G.initPlayer(0);
    toTitle();
    G.online.start();
    G.run(update, draw);
  });
})();
