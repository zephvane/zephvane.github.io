/* Sizzle Rush - synthesized Web Audio SFX (no external assets) */
(function () {
  'use strict';

  let ctx = null;
  let master = null;
  let muted = false;
  let noiseBuffer = null;
  const lastPlayed = Object.create(null);

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 8;
      master.connect(comp);
      comp.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 1.0);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) {
      ctx = null;
      return false;
    }
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
  }

  function throttle(name, ms) {
    const now = performance.now();
    if (lastPlayed[name] && now - lastPlayed[name] < ms) return false;
    lastPlayed[name] = now;
    return true;
  }

  function tone(opts) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const dur = opts.dur || 0.12;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
    const vol = opts.vol == null ? 0.3 : opts.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = osc;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(opts) {
    if (muted || !ensure() || !noiseBuffer) return;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const dur = opts.dur || 0.1;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = opts.filterType || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 1200, t0);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, opts.to), t0 + dur);
    f.Q.value = opts.q || 1;
    const g = ctx.createGain();
    const vol = opts.vol == null ? 0.25 : opts.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  function chord(freqs, opts) {
    freqs.forEach(function (f, i) {
      tone(Object.assign({}, opts, { freq: f, delay: (opts.delay || 0) + i * (opts.stagger || 0.07) }));
    });
  }

  // Service bell: bright metallic "ding" with inharmonic partials
  function bell(delay, pitch) {
    const p = pitch || 1;
    tone({ freq: 2093 * p, dur: 0.9, type: 'sine', vol: 0.22, delay: delay, attack: 0.002 });
    tone({ freq: 3150 * p, dur: 0.6, type: 'sine', vol: 0.09, delay: delay, attack: 0.002 });
    tone({ freq: 5274 * p, dur: 0.35, type: 'sine', vol: 0.05, delay: delay, attack: 0.001 });
    noise({ freq: 6000, dur: 0.03, vol: 0.08, delay: delay, q: 3 });
  }

  const SFX = {
    // Sizzle: band-passed crackle noise
    sizzle: function () {
      if (!throttle('sizzle', 90)) return;
      noise({ freq: 3800, to: 2600, dur: 0.28, vol: 0.16, q: 0.6, attack: 0.02 });
      noise({ freq: 6200, dur: 0.12, vol: 0.06, q: 4, delay: 0.05 });
    },
    fry: function () {
      if (!throttle('fry', 90)) return;
      noise({ freq: 2400, to: 5200, dur: 0.35, vol: 0.18, q: 0.5, attack: 0.03 });
    },
    pour: function () {
      if (!throttle('pour', 90)) return;
      noise({ freq: 900, to: 2200, dur: 0.3, vol: 0.12, q: 2, attack: 0.04 });
      tone({ freq: 300, to: 520, dur: 0.25, type: 'sine', vol: 0.06 });
    },
    chop: function () {
      if (!throttle('chop', 80)) return;
      noise({ freq: 1500, dur: 0.05, vol: 0.25, q: 1 });
      tone({ freq: 220, to: 120, dur: 0.06, type: 'triangle', vol: 0.15 });
    },
    ready: function () {
      if (!throttle('ready', 70)) return;
      bell(0, 1.0);
    },
    serve: function (combo) {
      if (!throttle('serve', 50)) return;
      const c = Math.min(combo || 0, 16);
      const semis = Math.pow(2, c / 12);
      bell(0, semis * 0.8);
      // cash "cha-ching"
      tone({ freq: 1320 * semis, dur: 0.08, type: 'square', vol: 0.05, delay: 0.06, filter: 4000 });
      tone({ freq: 1760 * semis, dur: 0.16, type: 'square', vol: 0.05, delay: 0.12, filter: 4500 });
    },
    combo: function (n) {
      const base = 523 * Math.pow(2, Math.min(n || 0, 12) / 12);
      chord([base, base * 1.25, base * 1.5], { dur: 0.22, type: 'triangle', vol: 0.16, stagger: 0.05 });
    },
    fever: function () {
      tone({ freq: 180, to: 1200, dur: 0.5, type: 'sawtooth', vol: 0.1, filter: 2400 });
      chord([523, 659, 784, 1046, 1318], { dur: 0.35, type: 'square', vol: 0.07, stagger: 0.07, delay: 0.25, filter: 3500 });
    },
    angry: function () {
      if (!throttle('angry', 200)) return;
      tone({ freq: 330, to: 160, dur: 0.35, type: 'sawtooth', vol: 0.12, filter: 1200 });
    },
    arrive: function () {
      if (!throttle('arrive', 150)) return;
      tone({ freq: 700, to: 1050, dur: 0.1, type: 'sine', vol: 0.08 });
    },
    buy: function () {
      tone({ freq: 660, to: 990, dur: 0.1, type: 'triangle', vol: 0.2 });
      tone({ freq: 1320, dur: 0.18, type: 'sine', vol: 0.14, delay: 0.08 });
    },
    unlock: function () {
      chord([392, 523, 659, 784, 1046], { dur: 0.35, type: 'triangle', vol: 0.18, stagger: 0.07 });
    },
    error: function () {
      if (!throttle('error', 120)) return;
      tone({ freq: 180, to: 140, dur: 0.12, type: 'square', vol: 0.08, filter: 900 });
    },
    prestige: function () {
      tone({ freq: 80, to: 40, dur: 1.0, type: 'sine', vol: 0.4 });
      chord([523, 659, 784, 988, 1175, 1568], { dur: 0.8, type: 'triangle', vol: 0.16, stagger: 0.1, delay: 0.2 });
      bell(0.7, 1.2);
    },
    boost: function () {
      tone({ freq: 110, to: 880, dur: 0.5, type: 'sawtooth', vol: 0.11, filter: 1800 });
      chord([440, 660, 880], { dur: 0.3, type: 'square', vol: 0.06, stagger: 0.1, delay: 0.3 });
    },
    cash: function () {
      tone({ freq: 1200, dur: 0.07, type: 'square', vol: 0.07, filter: 4000 });
      tone({ freq: 1800, dur: 0.2, type: 'square', vol: 0.07, delay: 0.06, filter: 4500 });
    },
    click: function () {
      if (!throttle('click', 40)) return;
      tone({ freq: 900, dur: 0.04, type: 'square', vol: 0.05, filter: 2500 });
    },
    offline: function () {
      chord([523, 659, 784, 1046], { dur: 0.5, type: 'sine', vol: 0.18, stagger: 0.1 });
    },
    tick: function () {
      tone({ freq: 1000, dur: 0.05, type: 'square', vol: 0.08, filter: 3000 });
    },
    go: function () {
      bell(0, 1.1);
    },
    count: function (n) {
      const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
      const f = 523 * Math.pow(2, scale[Math.min(n || 0, 10)] / 12);
      tone({ freq: f, dur: 0.07, type: 'square', vol: 0.05, filter: 3500 });
    }
  };

  window.GameAudio = {
    unlock: unlock,
    play: function (name, arg) {
      const fn = SFX[name];
      if (!fn) return;
      try { fn(arg); } catch (e) { /* audio must never break gameplay */ }
    },
    setMuted: function (m) {
      muted = !!m;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
    },
    isMuted: function () { return muted; },
    toggle: function () { this.setMuted(!muted); return muted; }
  };

  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, unlock, { passive: true });
  });
})();
