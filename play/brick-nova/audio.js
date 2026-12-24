/* Brick Nova — synthesized Web Audio SFX (100% offline, no audio files). */
(function () {
  'use strict';
  var ctx = null, master = null, enabled = true, noiseBuf = null;
  var lastHit = 0, combo = 0, lastHitAt = 0;
  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function tone(freq, dur, type, vol, delay, endFreq) {
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function noise(dur, vol, delay, freq, type) {
    if (!ctx) return;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var t0 = ctx.currentTime + (delay || 0);
    var src = ctx.createBufferSource(); src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 1800; f.Q.value = 0.9;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.15, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  function play(name) {
    if (!enabled) return;
    if (!ensureCtx()) return;
    var now = performance.now();
    switch (name) {
      case 'hit': {
        if (now - lastHit < 38) return; // throttle dense volleys
        if (now - lastHitAt > 420) combo = 0; else combo = Math.min(PENTA.length - 1, combo + 1);
        lastHit = now; lastHitAt = now;
        var f = 520 * Math.pow(2, PENTA[combo] / 12);
        tone(f, 0.07, 'square', 0.045);
        tone(f * 2, 0.05, 'sine', 0.03);
        break;
      }
      case 'wall': if (now - lastHit < 60) return; lastHit = now; tone(300, 0.04, 'triangle', 0.03, 0, 240); break;
      case 'shatter': noise(0.16, 0.16, 0, 3200, 'highpass'); tone(900, 0.14, 'sawtooth', 0.05, 0, 220); break;
      case 'laser': tone(1800, 0.28, 'sawtooth', 0.07, 0, 180); noise(0.25, 0.1, 0, 2400); break;
      case 'plus': tone(880, 0.09, 'sine', 0.12); tone(1318, 0.12, 'sine', 0.12, 0.07); tone(1760, 0.16, 'sine', 0.1, 0.14); break;
      case 'split': tone(600, 0.12, 'triangle', 0.08, 0, 1400); break;
      case 'boss': noise(0.6, 0.3, 0, 500, 'lowpass'); tone(140, 0.6, 'sawtooth', 0.16, 0, 40); tone(70, 0.7, 'sine', 0.2, 0, 30); break;
      case 'shield': tone(1500, 0.08, 'sine', 0.08, 0, 900); break;
      case 'clear': [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.11, i * 0.09); }); break;
      case 'over': [440, 370, 311, 233].forEach(function (f, i) { tone(f, 0.28, 'sawtooth', 0.07, i * 0.14); }); break;
      case 'launch': tone(420, 0.06, 'sine', 0.05, 0, 760); break;
      case 'reward': [660, 880, 990, 1320].forEach(function (f, i) { tone(f, 0.18, 'sine', 0.1, i * 0.07); }); break;
      case 'unlock': [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.1, i * 0.08); }); break;
      case 'tap': default: tone(640, 0.05, 'sine', 0.06); break;
    }
  }
  function unlock() { ensureCtx(); }
  window.BrickAudio = {
    play: play,
    unlock: unlock,
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; }
  };
})();
