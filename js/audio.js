'use strict';
/* SKY ACE - WebAudio 합성 효과음 (외부 파일 없음) */
G.audio = (() => {
  let ac = null, master = null, muted = false, noiseBuf = null;
  const VOL = 0.35;
  const last = {};

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = muted ? 0 : VOL;
      master.connect(ac.destination);
    } catch (e) { ac = null; }
  }

  function noise() {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function tone(type, f0, f1, dur, vol, delay = 0) {
    const t = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function boom(dur, vol, freq, delay = 0) {
    const t = ac.currentTime + delay;
    const s = ac.createBufferSource();
    s.buffer = noise();
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(60, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(master);
    s.start(t);
    s.stop(t + dur);
  }

  /* 독수리 울음 "끼이야아~": 높은 음으로 치솟았다가 길게 떨어지는 쉰 소리 */
  function screech(delay, vol, dur) {
    const t = ac.currentTime + delay;
    const out = ac.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vol, t + 0.05);
    out.gain.setValueAtTime(vol, t + dur * 0.45);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(2600, t);
    bp.frequency.exponentialRampToValueAtTime(3400, t + 0.1);
    bp.frequency.exponentialRampToValueAtTime(1800, t + dur);
    bp.connect(out);
    out.connect(master);

    // 목소리: 톱니파 음정 곡선
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(2000, t);
    o.frequency.exponentialRampToValueAtTime(3200, t + 0.09);
    o.frequency.exponentialRampToValueAtTime(2700, t + dur * 0.4);
    o.frequency.exponentialRampToValueAtTime(1500, t + dur);
    // 쉰 떨림: 빠른 비브라토
    const lfo = ac.createOscillator(), lfoG = ac.createGain();
    lfo.type = 'triangle';
    lfo.frequency.value = 38;
    lfoG.gain.value = 140;
    lfo.connect(lfoG);
    lfoG.connect(o.frequency);
    o.connect(bp);

    // 숨소리/거친 소리: 노이즈 층
    const n = ac.createBufferSource(), ng = ac.createGain();
    n.buffer = noise();
    ng.gain.value = 0.55;
    n.connect(ng);
    ng.connect(bp);

    [o, lfo, n].forEach((s) => { s.start(t); s.stop(t + dur + 0.05); });
  }

  function throttle(name, ms) {
    const now = performance.now();
    if (last[name] && now - last[name] < ms) return false;
    last[name] = now;
    return true;
  }

  function play(name) {
    if (!ac || muted) return;
    switch (name) {
      case 'shot': if (throttle('shot', 80)) tone('square', 900, 500, 0.05, 0.025); break;
      case 'explode': if (throttle('ex', 50)) boom(0.35, 0.35, 1800); break;
      case 'bigexplode': if (throttle('bex', 120)) { boom(1.1, 0.6, 1200); tone('sawtooth', 130, 30, 0.8, 0.12); } break;
      case 'power': [0, 1, 2, 3].forEach((i) => tone('square', 523 * Math.pow(1.26, i), 523 * Math.pow(1.26, i), 0.08, 0.06, i * 0.06)); break;
      case 'medal': if (throttle('medal', 40)) tone('triangle', 1320, 1900, 0.09, 0.07); break;
      case 'bomb': boom(1.6, 0.8, 900); tone('sawtooth', 300, 40, 1.3, 0.2); break;
      case 'chargeReady': tone('sine', 500, 1500, 0.18, 0.1); tone('sine', 1500, 1500, 0.1, 0.08, 0.18); break;
      case 'chargeFire': tone('sawtooth', 200, 1200, 0.3, 0.12); boom(0.4, 0.3, 3000); break;
      case 'death': boom(1.2, 0.8, 1600); tone('square', 600, 50, 0.9, 0.14); break;
      case 'warning':
        for (let i = 0; i < 3; i++) {
          tone('sawtooth', 440, 880, 0.4, 0.1, i * 0.9);
          tone('sawtooth', 880, 440, 0.4, 0.1, i * 0.9 + 0.42);
        }
        break;
      case 'select': tone('square', 660, 660, 0.06, 0.06); break;
      case 'confirm': tone('square', 660, 660, 0.06, 0.06); tone('square', 990, 990, 0.1, 0.06, 0.07); break;
      case 'oneup': [0, 4, 7, 12].forEach((s, i) => tone('triangle', 523 * Math.pow(2, s / 12), 523 * Math.pow(2, s / 12), 0.12, 0.1, i * 0.09)); break;
      case 'eagle': screech(0, 0.5, 1.1); break;
      case 'clear': [0, 4, 7, 12, 7, 12].forEach((s, i) => tone('square', 392 * Math.pow(2, s / 12), 392 * Math.pow(2, s / 12), 0.16, 0.07, i * 0.14)); break;
    }
  }

  return {
    init,
    play,
    toggle() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : VOL;
      return muted;
    },
    get muted() { return muted; },
  };
})();
