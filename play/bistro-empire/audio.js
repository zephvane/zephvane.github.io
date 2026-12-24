/* Bistro Empire - synthesized Web Audio SFX (no external assets) */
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
    const f = ctx.createBiquadFilter();
    f.type = opts.filterType || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 1200, t0);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, opts.to), t0 + dur);
    f.Q.value = opts.q || 1;
    const g = ctx.createGain();
    const vol = opts.vol == null ? 0.25 : opts.vol;
    g.gain.setValueAtTime(vol, t0);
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

  const SFX = {
    // crisp cash-register "ka-ching"
    cash: function (n) {
      if (!throttle('cash', 55)) return;
      const p = 1 + Math.min(n || 0, 12) * 0.03;
      tone({ freq: 1900 * p, dur: 0.05, type: 'square', vol: 0.06, filter: 5000 });
      tone({ freq: 2637 * p, dur: 0.22, type: 'sine', vol: 0.16, delay: 0.04 });
      tone({ freq: 3520 * p, dur: 0.28, type: 'sine', vol: 0.1, delay: 0.06 });
      noise({ freq: 7000, dur: 0.05, vol: 0.08, q: 3 });
    },
    // sizzling pop when a dish is cooked / picked up
    cook: function (n) {
      if (!throttle('cook', 70)) return;
      const p = 1 + Math.min(n || 0, 8) * 0.05;
      tone({ freq: 520 * p, to: 980 * p, dur: 0.1, type: 'triangle', vol: 0.22 });
      noise({ freq: 3200, to: 5200, dur: 0.09, vol: 0.07, q: 1.2 });
    },
    sizzle: function () {
      if (!throttle('sizzle', 400)) return;
      noise({ freq: 4500, to: 3000, dur: 0.35, vol: 0.035, q: 0.6 });
    },
    serve: function (n) {
      if (!throttle('serve', 60)) return;
      const p = 1 + Math.min(n || 0, 10) * 0.06;
      tone({ freq: 660 * p, dur: 0.08, type: 'sine', vol: 0.2 });
      tone({ freq: 990 * p, dur: 0.14, type: 'sine', vol: 0.18, delay: 0.06 });
    },
    heart: function () {
      if (!throttle('heart', 150)) return;
      tone({ freq: 880, to: 1320, dur: 0.16, type: 'sine', vol: 0.1 });
    },
    padTick: function (p) {
      if (!throttle('padTick', 70)) return;
      const f = 500 + Math.min(1, p || 0) * 700;
      tone({ freq: f, dur: 0.04, type: 'square', vol: 0.045, filter: 3000 });
    },
    unlock: function () {
      chord([523, 659, 784, 1046, 1318, 1568], { dur: 0.32, type: 'triangle', vol: 0.2, stagger: 0.06 });
      noise({ freq: 6000, dur: 0.25, vol: 0.06, q: 3, delay: 0.1 });
    },
    step: function () {
      if (!throttle('step', 150)) return;
      noise({ freq: 380, dur: 0.05, vol: 0.05, filterType: 'lowpass' });
      tone({ freq: 120, to: 80, dur: 0.05, type: 'sine', vol: 0.05 });
    },
    deny: function () {
      if (!throttle('deny', 200)) return;
      tone({ freq: 160, to: 100, dur: 0.14, type: 'sawtooth', vol: 0.1, filter: 600 });
    },
    milestone: function () {
      chord([523, 659, 784, 1046, 1318], { dur: 0.3, type: 'triangle', vol: 0.2, stagger: 0.06 });
    },
    reward: function () {
      chord([392, 523, 659, 784], { dur: 0.35, type: 'triangle', vol: 0.2, stagger: 0.08 });
    },
    investor: function () {
      tone({ freq: 1200, to: 1800, dur: 0.2, type: 'sine', vol: 0.1 });
      chord([784, 988, 1175], { dur: 0.3, type: 'triangle', vol: 0.12, stagger: 0.08, delay: 0.15 });
    },
    boost: function () {
      tone({ freq: 110, to: 880, dur: 0.6, type: 'sawtooth', vol: 0.1, filter: 1800 });
      chord([440, 660, 880], { dur: 0.3, type: 'square', vol: 0.06, stagger: 0.1, delay: 0.3 });
    },
    fever: function () {
      chord([659, 784, 988, 1318], { dur: 0.25, type: 'square', vol: 0.08, stagger: 0.05, filter: 3000 });
    },
    venue: function () {
      tone({ freq: 70, to: 40, dur: 1.0, type: 'sine', vol: 0.4 });
      noise({ freq: 300, to: 4000, dur: 0.9, vol: 0.12, q: 0.7 });
      chord([330, 415, 494, 659, 830, 988], { dur: 0.9, type: 'triangle', vol: 0.16, stagger: 0.11, delay: 0.3 });
    },
    click: function () {
      if (!throttle('click', 40)) return;
      tone({ freq: 900, dur: 0.04, type: 'square', vol: 0.05, filter: 2500 });
    },
    offline: function () {
      chord([523, 659, 784, 1046], { dur: 0.5, type: 'sine', vol: 0.18, stagger: 0.1 });
    },
    count: function () {
      tone({ freq: 700, dur: 0.12, type: 'triangle', vol: 0.2 });
    },
    go: function () {
      chord([784, 1046, 1318], { dur: 0.35, type: 'triangle', vol: 0.22, stagger: 0.04 });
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
