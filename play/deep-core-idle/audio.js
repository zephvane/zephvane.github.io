/* Deep Core Idle - synthesized Web Audio SFX (no external assets) */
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
      // gentle limiter so stacked sounds never clip harshly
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
    tap: function (combo) {
      if (!throttle('tap', 35)) return;
      const c = Math.min(combo || 0, 30);
      const base = 150 + c * 6;
      tone({ freq: base, to: base * 0.55, dur: 0.08, type: 'triangle', vol: 0.35 });
      noise({ freq: 2600 + c * 40, dur: 0.05, vol: 0.12, q: 0.8 });
    },
    crit: function () {
      if (!throttle('crit', 60)) return;
      tone({ freq: 880, to: 1760, dur: 0.14, type: 'square', vol: 0.12, filter: 3000 });
      noise({ freq: 5000, dur: 0.12, vol: 0.18, q: 2 });
    },
    drill: function () {
      if (!throttle('drill', 220)) return;
      noise({ freq: 180, dur: 0.09, vol: 0.07, filterType: 'lowpass' });
      tone({ freq: 70, to: 55, dur: 0.09, type: 'sawtooth', vol: 0.05, filter: 300 });
    },
    buy: function () {
      tone({ freq: 520, dur: 0.07, type: 'square', vol: 0.1, filter: 2200 });
      tone({ freq: 780, dur: 0.1, type: 'square', vol: 0.1, filter: 2400, delay: 0.06 });
    },
    bulk: function () {
      chord([440, 554, 659, 880], { dur: 0.12, type: 'triangle', vol: 0.16, stagger: 0.045 });
    },
    deny: function () {
      if (!throttle('deny', 150)) return;
      tone({ freq: 140, to: 90, dur: 0.14, type: 'sawtooth', vol: 0.12, filter: 600 });
    },
    milestone: function () {
      chord([523, 659, 784, 1046, 1318], { dur: 0.3, type: 'triangle', vol: 0.2, stagger: 0.06 });
    },
    geodeSpawn: function () {
      tone({ freq: 1200, to: 1800, dur: 0.25, type: 'sine', vol: 0.08 });
    },
    geode: function () {
      chord([988, 1318, 1568, 1975, 2637], { dur: 0.35, type: 'sine', vol: 0.18, stagger: 0.05 });
      noise({ freq: 6000, dur: 0.3, vol: 0.08, q: 3 });
    },
    reward: function () {
      chord([392, 523, 659, 784], { dur: 0.35, type: 'triangle', vol: 0.2, stagger: 0.08 });
    },
    achievement: function () {
      chord([659, 880, 1175], { dur: 0.4, type: 'sine', vol: 0.2, stagger: 0.09 });
    },
    gem: function () {
      tone({ freq: 1568, to: 2093, dur: 0.18, type: 'sine', vol: 0.18 });
    },
    boost: function () {
      tone({ freq: 110, to: 880, dur: 0.6, type: 'sawtooth', vol: 0.12, filter: 1800 });
      chord([440, 660, 880], { dur: 0.3, type: 'square', vol: 0.07, stagger: 0.1, delay: 0.3 });
    },
    prestige: function () {
      tone({ freq: 60, to: 30, dur: 1.2, type: 'sine', vol: 0.5 });
      noise({ freq: 300, to: 4000, dur: 1.0, vol: 0.15, q: 0.7 });
      chord([330, 415, 494, 659, 830], { dur: 0.9, type: 'triangle', vol: 0.16, stagger: 0.12, delay: 0.4 });
    },
    strata: function () {
      tone({ freq: 220, to: 440, dur: 0.5, type: 'triangle', vol: 0.18 });
      chord([440, 554, 659], { dur: 0.5, type: 'sine', vol: 0.14, stagger: 0.1, delay: 0.2 });
    },
    click: function () {
      if (!throttle('click', 40)) return;
      tone({ freq: 900, dur: 0.04, type: 'square', vol: 0.05, filter: 2500 });
    },
    offline: function () {
      chord([523, 659, 784, 1046], { dur: 0.5, type: 'sine', vol: 0.18, stagger: 0.1 });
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

  // Unlock audio on the first user gesture (mobile autoplay policy)
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, unlock, { passive: true });
  });
})();
