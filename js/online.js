'use strict';
/* SKY ACE - 온라인 순위표: Firebase(Firestore)에서 순위를 읽고 점수를 등록.
   설치 없이 fetch로 직접 연결함. 설정 방법과 저장소 규칙은 docs/firebase-setup.md
   apiKey는 공개해도 되는 값이고, 기록은 저장소 규칙이 보호함 */
(() => {
  const PROJECT = 'skyace', API_KEY = 'AIzaSyCBU5WBncuJqtfqpgt0PvMeOOGL9swlWPs';
  const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
  const PENDING = 'skyace.pending'; // 아직 보내지 못한 기록 [{ name, score }]
  const MAX = 10, TIMEOUT = 7000, FRESH = 20000;

  // list: 온라인 TOP 10 (아직 못 받았으면 null) / state: 'loading' | 'ok' | 'fail'
  const O = (G.online = { list: null, state: 'loading' });
  let loadedAt = 0, loadId = 0, queue = Promise.resolve();

  async function call(method, body) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), TIMEOUT);
    try {
      const r = await fetch(`https://firestore.googleapis.com/v1/${DOCS}:${method}?key=${API_KEY}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal,
      });
      return { status: r.status, data: r.ok ? await r.json() : null };
    } catch (e) {
      return { status: 0, data: null }; // 인터넷 끊김, 시간 초과
    } finally {
      clearTimeout(timer);
    }
  }

  /* 순위 읽기. force가 아니면 방금 받은 순위는 다시 읽지 않음 (무료 사용량 절약) */
  O.load = async (force) => {
    if (!force && O.state === 'ok' && Date.now() - loadedAt < FRESH) return;
    const id = ++loadId;
    O.state = 'loading';
    const r = await call('runQuery', {
      structuredQuery: {
        from: [{ collectionId: 'ranking' }],
        orderBy: [{ field: { fieldPath: 'score' }, direction: 'DESCENDING' }],
        limit: MAX,
      },
    });
    if (id !== loadId) return; // 더 늦게 시작한 읽기가 있으면 그 결과를 씀
    if (!Array.isArray(r.data)) { O.state = 'fail'; return; }
    O.list = r.data.filter((x) => x.document).map(({ document: d }) => ({
      name: d.name.split('/').pop(),
      score: Number(d.fields.score.integerValue),
      date: Date.parse(d.fields.date.timestampValue),
    })).sort((a, b) => b.score - a.score || a.date - b.date);
    O.state = 'ok';
    loadedAt = Date.now();
  };

  const pending = () => {
    const p = G.store.get(PENDING, []);
    return Array.isArray(p) ? p.filter((e) => e && typeof e.name === 'string' && e.score > 0) : [];
  };
  const drop = (e) => G.store.set(PENDING, pending().filter((p) => p.name !== e.name || p.score > e.score));

  // 기록 하나 보내기 → 'ok' | 'lower'(온라인에 더 높거나 같은 기록이 있어 규칙이 거부) | 'fail'
  async function push(e) {
    const r = await call('commit', {
      writes: [{
        update: {
          name: `${DOCS}/ranking/${e.name}`,
          fields: { score: { integerValue: String(e.score) }, ver: { stringValue: G.VERSION } },
        },
        updateTransforms: [{ fieldPath: 'date', setToServerValue: 'REQUEST_TIME' }],
      }],
    });
    if (r.status === 200) { drop(e); return 'ok'; }
    if (r.status === 400 || r.status === 403) { drop(e); return 'lower'; }
    return 'fail'; // 남겨 두었다가 다음에 다시 보냄
  }

  /* 점수 등록. 먼저 이 컴퓨터에 적어 두고 보내므로 중간에 꺼져도 다음에 다시 보냄 */
  O.send = (name, score) => {
    const e = { name, score: Math.floor(score) };
    if (!pending().some((p) => p.name === name && p.score >= e.score)) {
      G.store.set(PENDING, pending().filter((p) => p.name !== name).concat(e));
    }
    return (queue = queue.then(async () => {
      const result = await push(e);
      await O.load(true);
      return result;
    }));
  };

  O.clearPending = () => G.store.set(PENDING, []);

  // 게임을 켰을 때: 밀린 기록을 보낸 뒤 순위를 읽음
  O.start = () => (queue = queue.then(async () => {
    for (const e of pending()) if (await push(e) === 'fail') break;
    await O.load(true);
  }));
})();
