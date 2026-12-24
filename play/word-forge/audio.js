/* Word Forge — Procedural Web Audio Synthesizer (zero external files) */
(function () {
  'use strict';
  var ctx = null;
  var enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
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
    gain.gain.linearRampToValueAtTime(vol || 0.14, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // Marimba: sine fundamental + short 4x overtone knock
  function marimba(freq, delay, vol) {
    tone(freq, 0.28, 'sine', vol || 0.2, delay);
    tone(freq * 4, 0.05, 'triangle', (vol || 0.2) * 0.25, delay);
  }
  // Harp: triangle pluck with gentle decay
  function harp(freq, delay, vol, dur) {
    tone(freq, dur || 0.6, 'triangle', vol || 0.12, delay);
    tone(freq * 2, (dur || 0.6) * 0.5, 'sine', (vol || 0.12) * 0.35, delay);
  }
  function noise(dur, vol, delay, cutoff) {
    var c = ensureCtx();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var len = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = cutoff || 2500;
    var g = c.createGain();
    g.gain.value = vol || 0.08;
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t);
  }

  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98, 1760.0, 2093.0, 2349.3];

  function play(name, arg) {
    if (!enabled) return;
    switch (name) {
      case 'letter': {
        var i = Math.min(PENTA.length - 1, Math.max(0, arg | 0));
        marimba(PENTA[i], 0, 0.2);
        harp(PENTA[i] * 2, 0, 0.04, 0.25);
        break;
      }
      case 'unletter': tone(PENTA[Math.max(0, (arg | 0))] * 0.5, 0.12, 'sine', 0.08, 0); break;
      case 'flip':
        noise(0.05, 0.07, 0, 3200);
        tone(900, 0.06, 'triangle', 0.06, 0, 1400);
        break;
      case 'solve': {
        var base = Math.min(4, arg | 0);
        [0, 2, 4, 7].forEach(function (s, k) { harp(PENTA[Math.min(PENTA.length - 1, base + s)], k * 0.055, 0.13, 0.7); });
        tone(2093, 0.4, 'sine', 0.05, 0.2);
        break;
      }
      case 'bonus':
        [0, 1, 2, 3, 4].forEach(function (k) { tone(1568 + k * 220, 0.18, 'sine', 0.07, k * 0.045); });
        harp(2093, 0.2, 0.08, 0.5);
        break;
      case 'chest':
        [0, 2, 4, 7, 9].forEach(function (s, k) { harp(PENTA[s], k * 0.07, 0.14, 0.9); });
        [5, 6, 7, 8, 9, 10].forEach(function (k) { tone(PENTA[Math.min(11, k)] * 2, 0.2, 'sine', 0.05, 0.35 + k * 0.04); });
        break;
      case 'bad': tone(220, 0.2, 'triangle', 0.1, 0, 160); break;
      case 'dup': tone(660, 0.08, 'sine', 0.08, 0); tone(660, 0.08, 'sine', 0.08, 0.11); break;
      case 'shuffle': noise(0.18, 0.06, 0, 1800); tone(500, 0.18, 'sine', 0.06, 0, 900); break;
      case 'hint': harp(1318.5, 0, 0.12, 0.5); harp(1760, 0.08, 0.1, 0.5); break;
      case 'coin': tone(1318, 0.08, 'square', 0.035, 0); tone(1760, 0.16, 'square', 0.035, 0.07); break;
      case 'combo': marimba(PENTA[Math.min(11, 4 + (arg | 0))], 0, 0.18); marimba(PENTA[Math.min(11, 7 + (arg | 0))], 0.08, 0.18); break;
      case 'tap': tone(740, 0.05, 'triangle', 0.06, 0); break;
      case 'win':
        [0, 2, 4, 5, 7, 9].forEach(function (s, k) { harp(PENTA[s], k * 0.1, 0.14, 0.9); });
        [0, 4, 7].forEach(function (s) { tone(PENTA[s] / 2, 1.2, 'sine', 0.06, 0.6); });
        break;
      case 'chapter':
        [0, 4, 7, 9, 7, 9, 11].forEach(function (s, k) { harp(PENTA[s], k * 0.13, 0.15, 1.0); marimba(PENTA[s], k * 0.13, 0.08); });
        [0, 4, 7].forEach(function (s) { tone(PENTA[s] / 2, 1.6, 'triangle', 0.06, 0.8); });
        break;
    }
  }

  window.ForgeAudio = {
    play: play,
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    unlock: ensureCtx
  };
})();
