/* Blast Sudoku — Procedural Web Audio Synthesizer (Tactical Vault & Brass) */
(function () {
  'use strict';

  var ctx = null;
  var enabled = true;

  try {
    var saved = localStorage.getItem('blastSudokuSound');
    if (saved === '0') enabled = false;
  } catch (e) {}

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) {}
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, delay, slideTo) {
    var c = ensureCtx();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol || 0.12, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, delay, cutoff, q) {
    var c = ensureCtx();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1);
    var src = c.createBufferSource();
    src.buffer = buf;
    var filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff || 1600, t);
    if (q) filter.Q.setValueAtTime(q, t);
    var gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(t);
  }

  var api = {
    isEnabled: function () { return enabled; },
    setEnabled: function (v) {
      enabled = !!v;
      try { localStorage.setItem('blastSudokuSound', enabled ? '1' : '0'); } catch (e) {}
    },
    toggle: function () {
      api.setEnabled(!enabled);
      if (enabled) api.ui();
      return enabled;
    },
    ui: function () {
      tone(680, 0.045, 'triangle', 0.07, 0, 820);
    },
    click: function () {
      // Crisp mechanical brass key-click
      noise(0.018, 0.06, 0, 3200);
      tone(920, 0.03, 'triangle', 0.06, 0, 540);
    },
    place: function (streak) {
      var base = 440 + Math.min(streak || 0, 8) * 32;
      noise(0.02, 0.05, 0, 2800);
      tone(base, 0.09, 'triangle', 0.11, 0, base * 1.12);
      tone(base * 1.5, 0.11, 'sine', 0.07, 0.03);
    },
    note: function () {
      tone(1120, 0.032, 'sine', 0.045, 0, 960);
    },
    erase: function () {
      tone(340, 0.06, 'sine', 0.06, 0, 210);
    },
    fuseTick: function (critical) {
      // Tense soft fuse-tick when a bomb is at <= 2
      var f = critical ? 1380 : 1040;
      tone(f, 0.038, 'square', critical ? 0.055 : 0.035, 0, f * 0.85);
      noise(0.022, critical ? 0.045 : 0.025, 0.01, 4200);
    },
    defuse: function (streak) {
      // Juicy harmonic emerald defuse chime
      var mult = Math.pow(1.06, Math.min(Math.max((streak || 1) - 1, 0), 5));
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i] * mult, 0.22, i === 3 ? 'triangle' : 'sine', 0.11, i * 0.05);
      }
      noise(0.06, 0.04, 0.04, 5200);
    },
    detonate: function () {
      // Deep explosion thud + metallic rattle
      tone(125, 0.38, 'sawtooth', 0.18, 0, 34);
      tone(78, 0.45, 'sine', 0.22, 0.02, 26);
      noise(0.36, 0.22, 0, 950, 1.5);
    },
    error: function () {
      tone(210, 0.09, 'sawtooth', 0.10, 0, 165);
      tone(175, 0.11, 'sawtooth', 0.09, 0.09, 130);
    },
    lineComplete: function () {
      var notes = [587.33, 739.99, 880, 1174.66];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 0.18, 'triangle', 0.09, i * 0.045);
      }
    },
    hint: function () {
      tone(784, 0.12, 'sine', 0.09, 0, 988);
      tone(1174.66, 0.2, 'triangle', 0.09, 0.08);
    },
    victory: function () {
      var chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      for (var i = 0; i < chord.length; i++) {
        tone(chord[i], 0.32, i % 2 === 0 ? 'triangle' : 'sine', 0.11, i * 0.065);
      }
    },
    play: function (name) {
      if (name === 'win' || name === 'victory') return api.victory();
      if (name === 'coin' || name === 'reward') return api.defuse(2);
      return api.ui();
    }
  };

  window.BlastAudio = api;
})();
