'use strict';
/* SKY ACE - 순위표: 이 컴퓨터의 기록 저장(localStorage), 이름 입력 창, 순위표 화면 (온라인은 online.js) */
(() => {
  G.VERSION = '1.0'; // 점수 규칙이나 난이도를 크게 바꾸면 올릴 것 (기록에 함께 저장)
  const KEY = 'skyace.rank', NAME_KEY = 'skyace.name', BEST_KEY = 'skyace.best';
  const MAX = 10, NAME_MAX = 8;
  const pad = (n) => String(Math.floor(n)).padStart(8, '0');
  const comma = (n) => Math.floor(n).toLocaleString('en-US');
  // 점수 높은 순, 동점이면 먼저 세운 기록이 위
  const order = (a, b) => b.score - a.score || a.date - b.date;

  /* ---------- 저장 ----------
     기록 = { name, score, date(밀리초), ver }. 이름별로 최고 점수 하나만 남김 */
  function load() {
    let list = G.store.get(KEY, null);
    if (!Array.isArray(list)) {
      // 순위표가 생기기 전의 기록(이름 없음)을 옮겨 옴
      const old = G.store.get('skyace.hi', []);
      list = (Array.isArray(old) ? old : []).map((e) => ({ name: '이름 없음', score: e && e.score, date: 0, ver: '', legacy: true }));
    }
    return list.filter((e) => e && typeof e.name === 'string' && e.score > 0).sort(order).slice(0, MAX);
  }

  const R = (G.rank = { list: load() });

  R.best = () => Math.max(Number(G.store.get(BEST_KEY, 0)) || 0, R.list.length ? R.list[0].score : 0);

  // 한 판이 끝났을 때: 최고 기록이면 저장하고 true (이름을 등록하지 않아도 최고 점수는 남음)
  R.finish = (score) => {
    if (score <= R.best()) return false;
    G.store.set(BEST_KEY, score);
    return true;
  };

  /* 결과: entry(순위표에서 강조할 기록), score(이번 점수), lower(내 최고 기록보다 낮음), out(순위 밖) */
  R.add = (name, score) => {
    const old = R.list.find((e) => !e.legacy && e.name === name);
    if (old && old.score >= score) return { entry: old, name, score, lower: true };
    const entry = { name, score, date: Date.now(), ver: G.VERSION };
    R.list = R.list.filter((e) => e !== old).concat(entry).sort(order).slice(0, MAX);
    G.store.set(KEY, R.list);
    return { entry, name, score, out: !R.list.includes(entry) };
  };

  // 등록: 이 컴퓨터에 저장하고 온라인에도 보냄. res.online = 'sending' → 'ok' | 'lower' | 'fail'
  R.submit = (name, score) => {
    const res = R.add(name, score);
    res.online = 'sending';
    G.online.send(name, score).then((r) => { res.online = r; });
    return res;
  };

  // 화면에 보여 줄 순위: 온라인을 받았으면 온라인, 연결이 안 되면 이 컴퓨터 기록
  R.view = () => {
    const O = G.online;
    if (O.state === 'fail') return { list: R.list, label: '이 컴퓨터 기록 (온라인 연결 안 됨)' };
    if (O.list) return { list: O.list, label: '온라인 순위', online: true };
    return { list: [], label: '온라인 순위를 불러오는 중...', online: true, loading: true };
  };

  // 이 컴퓨터의 순위표와 최고 점수를 모두 지움 (개발모드 전용, 되돌릴 수 없음). 온라인 기록과 기억해 둔 이름은 남김
  R.reset = () => {
    R.list = [];
    G.store.set(KEY, []);
    G.store.set(BEST_KEY, 0);
    G.store.set('skyace.hi', []); // 예전 기록이 다시 옮겨지지 않게
    G.online.clearPending();
  };

  /* ---------- 이름 입력 창 (index.html의 #nameForm) ---------- */
  const form = document.getElementById('nameForm'), input = document.getElementById('nameInput');
  const msg = document.getElementById('nameMsg'), GUIDE = msg.textContent;
  let done = null, fresh = false;

  const fit = () => { form.style.fontSize = `${(G.canvas.clientWidth / G.W) * 16}px`; };
  const say = (s, bad) => { msg.textContent = s; msg.classList.toggle('bad', !!bad); };

  R.ask = (score, cb) => {
    done = cb;
    fresh = false;
    document.getElementById('nameScore').textContent = pad(score);
    input.value = String(G.store.get(NAME_KEY, '') || '');
    say(GUIDE);
    form.hidden = false;
    fit();
    G.input.held = {}; // 눌린 채로 창이 열린 키가 계속 눌린 것으로 남지 않게
    input.focus();
    input.select();
  };

  function close(name) {
    if (!done) return;
    const cb = done;
    done = null;
    form.hidden = true;
    input.blur();
    cb(name);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = Array.from(input.value.normalize('NFC').trim().replace(/\s+/g, ' ')).slice(0, NAME_MAX).join('').trim();
    if (!name) return say('이름을 입력해 주세요.', true);
    if (!/^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ ]+$/.test(name)) return say('한글, 영문, 숫자만 쓸 수 있어요.', true);
    G.store.set(NAME_KEY, name);
    close(name);
  });
  input.addEventListener('input', () => say(GUIDE)); // 고쳐 쓰면 오류 문구를 지움
  document.getElementById('nameSkip').addEventListener('click', () => close(null));

  // 입력 중에는 게임 조작키로 처리되지 않게 막음
  form.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.repeat && !fresh) { e.preventDefault(); return; } // 창이 열리기 전부터 누르고 있던 키
    fresh = true;
    if (e.isComposing) return; // 한글 조합 중
    if (e.key === 'Escape') close(null);
  });
  window.addEventListener('resize', () => { if (!form.hidden) fit(); });

  /* ---------- 순위표 화면 ---------- */
  const MEDAL = ['#ffd84a', '#dfe7f0', '#e8a26a'];
  // 순위표 글자: 테두리 없이 또렷하게 (어두운 판 위라 테두리가 필요 없음)
  const NUM = "'Segoe UI','Helvetica Neue',Arial,sans-serif"; // 숫자 폭이 모두 같아 자릿수가 맞음
  const cell = (c, s, x, y, size, color, align, font) => {
    c.font = `bold ${size}px ${font || G.FONT}`;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(s, x, y);
  };
  // 이번 기록 안내 문구
  const report = (res, view) => {
    if (res.online === 'sending') return '온라인 순위표에 등록하는 중...';
    if (res.online === 'fail') return '온라인 연결이 안 돼서 다음에 게임을 켤 때 다시 보낼게요.';
    if (res.online === 'lower') return '같은 이름의 기록보다 높지 않아서 순위표는 그대로예요.';
    if (view.online && !view.list.some((e) => e.name === res.name)) return '순위 밖이에요. 다시 도전해 보세요!';
    return '온라인 순위표에 등록됐어요!';
  };
  // res: R.submit의 결과 (타이틀에서 열면 null) / note: 초기화 안내 문구
  G.drawRanking = (c, t, res, note) => {
    const view = R.view();
    G.bg.drawBase(c);
    G.bg.drawClouds(c);
    c.fillStyle = 'rgba(5,12,24,.45)'; c.fillRect(0, 0, G.W, G.H);
    G.text(c, 'RANKING', G.W / 2, 70, 46, '#ffd84a', 'center', G.DFONT);
    G.text(c, view.label, G.W / 2, 108, 15, '#9fd2ff');

    c.fillStyle = 'rgba(8,16,32,.86)'; G.rrect(c, 40, 132, 400, 414, 12); c.fill();
    c.strokeStyle = 'rgba(159,210,255,.35)'; c.lineWidth = 1.5; G.rrect(c, 40, 132, 400, 414, 12); c.stroke();
    G.text(c, '순위', 82, 154, 12, '#9fd2ff');
    G.text(c, '이름', 130, 154, 12, '#9fd2ff', 'left');
    G.text(c, '점수', 414, 154, 12, '#9fd2ff', 'right');

    for (let i = 0; i < MAX; i++) {
      const y = 190 + i * 37, e = view.list[i], mine = !!(res && e && (view.online ? e.name === res.name : e === res.entry));
      if (mine) {
        c.fillStyle = `rgba(255,216,74,${0.16 + 0.12 * Math.sin(t * 0.12)})`;
        G.rrect(c, 50, y - 17, 380, 34, 6); c.fill();
      }
      const col = mine ? '#fff3a0' : e ? '#ffffff' : 'rgba(255,255,255,.35)';
      cell(c, String(i + 1), 82, y, 19, e && MEDAL[i] ? MEDAL[i] : col, 'center', NUM);
      cell(c, e ? e.name : '-', 130, y, 17, col, 'left');
      cell(c, e ? comma(e.score) : '-', 414, y, 21, col, 'right', NUM);
    }

    if (note) G.text(c, note, G.W / 2, 586, 14, '#ff9a8a');
    else if (res) {
      G.text(c, `이번 기록  ${res.name}  ${comma(res.score)}`, G.W / 2, 574, 16, '#ffffff');
      G.text(c, report(res, view), G.W / 2, 598, 13, '#ffcf9a');
    }
    if (t % 60 < 36) G.text(c, 'Z 키 / 터치로 타이틀', G.debug ? 350 : G.W / 2, 650, 15, '#cfe6ff');
  };
})();
