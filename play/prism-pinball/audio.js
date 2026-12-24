/* Neon Vault — synthesized Web Audio SFX (100% offline, no audio files). */
(function () {
  'use strict';
  var ctx = null, master = null, enabled = true;
  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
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
    g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  var noiseBuf = null;
  function noise(dur, vol, delay, cutoff, endCutoff) {
    if (!ctx) return;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var t0 = ctx.currentTime + (delay || 0);
    var src = ctx.createBufferSource(); src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(cutoff || 1800, t0);
    if (endCutoff) f.frequency.exponentialRampToValueAtTime(endCutoff, t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.1, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];

  function play(name, param) {
    if (!enabled) return;
    if (!ensureCtx()) return;
    switch (name) {
      case 'flipper': // crisp solenoid clack
        noise(0.035, 0.22, 0, 3200);
        tone(190, 0.06, 'square', 0.12, 0, 90);
        break;
      case 'flipperDown':
        noise(0.025, 0.08, 0, 1800);
        tone(120, 0.04, 'square', 0.05, 0, 70);
        break;
      case 'bumper': { // electric ping, pitch-scaled by combo
        var c = Math.max(0, Math.min(9, (param || 1) - 1));
        var f = PENTA[c] * 1.5;
        tone(f, 0.16, 'triangle', 0.2, 0, f * 0.92);
        tone(f * 2.01, 0.09, 'sine', 0.08);
        noise(0.03, 0.1, 0, 4000);
        break;
      }
      case 'sling': // snap
        noise(0.05, 0.2, 0, 2400, 900);
        tone(420, 0.07, 'sawtooth', 0.08, 0, 180);
        break;
      case 'target': { // bank chime
        var n = Math.max(0, Math.min(5, param || 0));
        tone(PENTA[n + 2], 0.22, 'sine', 0.16);
        tone(PENTA[n + 2] * 2, 0.14, 'triangle', 0.06, 0.01);
        break;
      }
      case 'bank':
        [0, 2, 4, 7].forEach(function (k, i) { tone(PENTA[k], 0.3, 'triangle', 0.14, i * 0.06); });
        break;
      case 'lane':
        tone(1320, 0.08, 'sine', 0.1, 0, 1760);
        break;
      case 'spinner':
        tone(2400, 0.035, 'square', 0.04, 0, 1800);
        break;
      case 'plunger': // spring twang
        tone(160, 0.32, 'sawtooth', 0.12, 0, 620);
        tone(320, 0.25, 'triangle', 0.07, 0.02, 1240);
        noise(0.08, 0.1, 0, 1200);
        break;
      case 'charge':
        tone(220 + (param || 0) * 300, 0.04, 'triangle', 0.04);
        break;
      case 'multiball': // siren + chord
        for (var s = 0; s < 3; s++) tone(600, 0.22, 'sawtooth', 0.07, s * 0.24, 1200);
        [523.25, 659.25, 783.99, 1046.5].forEach(function (fr, i) { tone(fr, 0.6, 'triangle', 0.12, 0.7 + i * 0.03); });
        break;
      case 'vault':
        tone(300, 0.3, 'sine', 0.14, 0, 900);
        tone(1200, 0.2, 'triangle', 0.08, 0.15, 600);
        break;
      case 'drain': // swoosh
        noise(0.45, 0.22, 0, 2600, 200);
        tone(300, 0.4, 'sine', 0.1, 0, 80);
        break;
      case 'saver':
        tone(440, 0.12, 'square', 0.08, 0, 880);
        tone(880, 0.18, 'square', 0.08, 0.1, 1320);
        break;
      case 'mult':
        [659.25, 880, 1174.7].forEach(function (fr, i) { tone(fr, 0.22, 'triangle', 0.13, i * 0.07); });
        break;
      case 'launchReady':
        tone(520, 0.06, 'sine', 0.06);
        break;
      case 'tap':
        tone(760, 0.05, 'triangle', 0.06, 0, 920);
        break;
      case 'unlock':
      case 'reward':
        [523.25, 659.25, 783.99, 1046.5].forEach(function (fr, i) { tone(fr, 0.3, 'triangle', 0.13, i * 0.07); });
        break;
      case 'gameover':
        tone(392, 0.35, 'triangle', 0.13, 0, 260);
        tone(196, 0.6, 'sine', 0.15, 0.2, 98);
        break;
    }
  }
  window.NeonAudio = {
    play: play,
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    unlock: ensureCtx
  };
})();
