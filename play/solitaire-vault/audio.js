/* Solitaire Vault — Procedural Web Audio Synthesizer (zero external files) */
(function () {
  'use strict';
  var ctx = null, enabled = true;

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
    var c = ensureCtx(); if (!c) return;
    var t = c.currentTime + (delay || 0);
    var osc = c.createOscillator(), gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol || 0.12, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, delay, cutoff, type, slideTo) {
    var c = ensureCtx(); if (!c) return;
    var t = c.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate), data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    var src = c.createBufferSource(); src.buffer = buf;
    var filt = c.createBiquadFilter(); filt.type = type || 'bandpass';
    filt.frequency.setValueAtTime(cutoff || 2400, t);
    if (slideTo) filt.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    var gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(gain); gain.connect(c.destination);
    src.start(t);
  }

  function flick(vol, delay) { // crisp linen card flick
    noise(0.055, vol || 0.22, delay, 3800, 'bandpass', 1400);
    tone(320, 0.04, 'triangle', (vol || 0.22) * 0.25, delay, 180);
  }
  function bell(f, delay, vol, dur) {
    tone(f, dur || 0.45, 'sine', vol || 0.12, delay);
    tone(f * 2.0, (dur || 0.45) * 0.5, 'triangle', (vol || 0.12) * 0.2, delay + 0.004);
    tone(f * 3.01, (dur || 0.45) * 0.25, 'sine', (vol || 0.12) * 0.08, delay + 0.004);
  }
  var MAJOR = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0, 2349.32, 2637.0];

  function play(name, param) {
    if (!enabled) return;
    param = param || {};
    var i;
    switch (name) {
      case 'tap': tone(620, 0.05, 'triangle', 0.06, 0, 820); break;
      case 'flick': flick(0.22, 0); break;
      case 'flip': flick(0.18, 0); tone(900, 0.05, 'sine', 0.04, 0.01, 1300); break;
      case 'deal': for (i = 0; i < 12; i++) flick(0.12, i * 0.045); break;
      case 'draw': flick(0.2, 0); flick(0.14, 0.06); break;
      case 'recycle': for (i = 0; i < 6; i++) flick(0.1, i * 0.035); break;
      case 'foundation': {
        var n = Math.max(0, Math.min(12, (param.rank || 1) - 1));
        flick(0.14, 0);
        bell(MAJOR[n], 0.02, 0.13, 0.5);
        break;
      }
      case 'invalid': tone(180, 0.1, 'triangle', 0.08, 0, 130); noise(0.04, 0.05, 0, 600); break;
      case 'undo': flick(0.12, 0); tone(700, 0.12, 'sine', 0.06, 0.02, 420); break;
      case 'hint': tone(1318, 0.12, 'sine', 0.07, 0); tone(1760, 0.18, 'sine', 0.06, 0.09); break;
      case 'streak': {
        var s = Math.max(1, Math.min(8, param.streak || 1));
        flick(0.16, 0);
        bell(MAJOR[Math.min(12, s + 2)], 0.01, 0.12, 0.35);
        break;
      }
      case 'fanfare':
        [0, 2, 4, 5, 7].forEach(function (k, idx) { bell(MAJOR[k], idx * 0.08, 0.12, 0.5); });
        break;
      case 'peak':
        [4, 5, 7, 9].forEach(function (k, idx) { bell(MAJOR[k], idx * 0.06, 0.12, 0.55); });
        noise(0.25, 0.05, 0, 6000, 'highpass');
        break;
      case 'wild': tone(400, 0.3, 'sawtooth', 0.035, 0, 1400); bell(1567.98, 0.2, 0.1, 0.5); break;
      case 'cascade': {
        var k2 = Math.max(0, Math.min(12, param.step || 0));
        flick(0.08, 0);
        bell(MAJOR[k2], 0.0, 0.11, 0.4);
        break;
      }
      case 'win':
        [0, 2, 4, 7].forEach(function (k, idx) { bell(MAJOR[k], idx * 0.11, 0.13, 0.7); });
        bell(MAJOR[9], 0.46, 0.12, 1.1);
        [7, 9, 11, 12].forEach(function (k, idx) { bell(MAJOR[k], 0.6 + idx * 0.07, 0.07, 0.6); });
        break;
      case 'lose': tone(392, 0.35, 'triangle', 0.11, 0, 294); tone(294, 0.55, 'sine', 0.12, 0.2, 196); break;
      case 'coin': tone(1318, 0.08, 'square', 0.035, 0); tone(1760, 0.16, 'square', 0.035, 0.07); break;
    }
  }

  window.VaultAudio = {
    play: play,
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    unlock: ensureCtx
  };
})();
