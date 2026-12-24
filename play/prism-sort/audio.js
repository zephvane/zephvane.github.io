/* Prism Sort — synthesized audio via Web Audio API (no audio files, works offline). */
(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var enabled = true;
  // Pentatonic scale (A minor pentatonic) so rising combos always sound musical.
  var SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31];

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      return true;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      return true;
    } catch (e) { return false; }
  }

  function noteFreq(semi, base) {
    return (base || 220) * Math.pow(2, semi / 12);
  }

  function tone(opts) {
    if (!enabled || !ensure()) return;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + opts.dur);
    var vol = opts.vol == null ? 0.3 : opts.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(g);
    var out = g;
    if (opts.filter) {
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      g.connect(f);
      out = f;
    }
    out.connect(master);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
  }

  function noise(opts) {
    if (!enabled || !ensure()) return;
    var dur = opts.dur || 0.25;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = opts.filterType || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 1800, t0);
    if (opts.slideTo) f.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + dur);
    f.Q.value = opts.q || 1.2;
    var g = ctx.createGain();
    g.gain.setValueAtTime(opts.vol == null ? 0.35 : opts.vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  var SFX = {
    unlock: function () { ensure(); },
    tap: function () { tone({ freq: 660, dur: 0.07, type: 'triangle', vol: 0.15 }); },
    pickup: function () { tone({ freq: 420, slideTo: 640, dur: 0.1, type: 'triangle', vol: 0.18 }); },
    place: function () {
      tone({ freq: 180, slideTo: 90, dur: 0.14, type: 'sine', vol: 0.45 });
      noise({ dur: 0.06, freq: 900, vol: 0.12 });
    },
    invalid: function () { tone({ freq: 200, slideTo: 140, dur: 0.16, type: 'square', vol: 0.08, filter: 600 }); },
    fly: function (i) {
      var s = SCALE[Math.min(SCALE.length - 1, (i || 0) % 6 + 2)];
      tone({ freq: noteFreq(s, 440), dur: 0.09, type: 'sine', vol: 0.14 });
    },
    land: function (i) {
      var s = SCALE[Math.min(SCALE.length - 1, (i || 0) + 3)];
      tone({ freq: noteFreq(s, 330), dur: 0.12, type: 'triangle', vol: 0.16 });
    },
    // Rising musical chime; pitch climbs with combo count.
    shatter: function (combo) {
      var c = Math.max(0, (combo || 1) - 1);
      var base = 440 * Math.pow(2, Math.min(c, 8) / 12);
      var arp = [0, 4, 7, 12, 16];
      for (var i = 0; i < arp.length; i++) {
        tone({ freq: base * Math.pow(2, arp[i] / 12), dur: 0.45, type: 'sine', vol: 0.22, delay: i * 0.055 });
        tone({ freq: base * 2 * Math.pow(2, arp[i] / 12), dur: 0.3, type: 'triangle', vol: 0.06, delay: i * 0.055 });
      }
      noise({ dur: 0.3, freq: 3000, slideTo: 600, vol: 0.3 });
      tone({ freq: 120, slideTo: 50, dur: 0.25, type: 'sine', vol: 0.4 });
    },
    unlockCell: function () {
      tone({ freq: 520, dur: 0.1, type: 'square', vol: 0.08, filter: 1500 });
      tone({ freq: 780, dur: 0.18, type: 'sine', vol: 0.18, delay: 0.08 });
    },
    refill: function () {
      for (var i = 0; i < 3; i++) tone({ freq: 500 + i * 120, dur: 0.08, type: 'triangle', vol: 0.1, delay: i * 0.05 });
    },
    coin: function () {
      tone({ freq: 988, dur: 0.08, type: 'square', vol: 0.08, filter: 3000 });
      tone({ freq: 1319, dur: 0.22, type: 'square', vol: 0.08, filter: 3000, delay: 0.07 });
    },
    levelUp: function () {
      var notes = [0, 4, 7, 12, 16, 19, 24];
      for (var i = 0; i < notes.length; i++) {
        tone({ freq: noteFreq(notes[i], 392), dur: 0.5, type: 'triangle', vol: 0.2, delay: i * 0.09 });
      }
    },
    gameOver: function () {
      var notes = [7, 5, 3, 0];
      for (var i = 0; i < notes.length; i++) {
        tone({ freq: noteFreq(notes[i], 330), dur: 0.4, type: 'sawtooth', vol: 0.1, filter: 900, delay: i * 0.18 });
      }
    },
    newColor: function () {
      tone({ freq: 880, slideTo: 1760, dur: 0.35, type: 'sine', vol: 0.18 });
    },
    reward: function () {
      tone({ freq: 660, dur: 0.12, type: 'triangle', vol: 0.2 });
      tone({ freq: 990, dur: 0.25, type: 'triangle', vol: 0.2, delay: 0.1 });
    }
  };

  window.PrismAudio = {
    play: function (name, arg) {
      if (!enabled) return;
      var fn = SFX[name];
      if (fn) { try { fn(arg); } catch (e) {} }
    },
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    unlock: function () { ensure(); }
  };
})();
