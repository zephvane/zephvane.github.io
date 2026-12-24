/* Vault 2048 — synthesized Web Audio (no audio files, fully offline) */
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
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, delay, cutoff) {
    var c = ensureCtx(); if (!c) return;
    var t = c.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(cutoff || 2400, t);
    var g = c.createGain(); g.gain.setValueAtTime(vol || 0.1, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
  }
  // Crystal bell: fundamental + inharmonic partials
  function bell(f, dur, vol, delay) {
    tone(f, dur, 'sine', vol, delay);
    tone(f * 2.76, dur * 0.45, 'sine', vol * 0.28, delay);
    tone(f * 5.4, dur * 0.2, 'sine', vol * 0.1, delay);
  }
  var BELLS = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568];

  function play(name, param) {
    param = param || {};
    switch (name) {
      case 'tap': tone(920, 0.05, 'sine', 0.05, 0, 1240); break;
      case 'clack': // tactile crystal clack on drop / slide
        noise(0.05, 0.12, 0, 3200);
        tone(param.slide ? 520 : 260, 0.07, 'triangle', 0.12, 0, param.slide ? 420 : 150);
        break;
      case 'shoot': tone(300, 0.16, 'sine', 0.07, 0, 900); break;
      case 'merge': { // rising harmonic bell per chain step
        var step = Math.max(1, Math.min(BELLS.length, param.chain || 1));
        var tier = Math.max(0, Math.min(6, (param.tier || 2) - 2));
        var f = BELLS[step - 1] * Math.pow(2, tier / 24);
        bell(f, 0.42, 0.16, 0);
        if ((param.count || 2) >= 3) bell(f * 1.5, 0.35, 0.09, 0.05);
        noise(0.08, 0.05, 0, 5000);
        break;
      }
      case 'gong': // deep vault gong on 512 / 1024 / 2048 milestones
        [82, 123, 164, 246].forEach(function (fr, i) { tone(fr, 1.6 - i * 0.2, 'sine', 0.2 / (i + 1), 0); });
        tone(55, 1.8, 'triangle', 0.12, 0);
        noise(0.5, 0.06, 0, 900);
        [1046.5, 1318.5, 1568].forEach(function (fr, i) { bell(fr, 0.5, 0.06, 0.25 + i * 0.08); });
        break;
      case 'coins':
        for (var i = 0; i < 7; i++) tone(1800 + Math.random() * 900, 0.08, 'triangle', 0.05, i * 0.045);
        break;
      case 'fanfare':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (fr, i) { bell(fr, 0.4, 0.13, i * 0.09); });
        tone(261.6, 0.9, 'triangle', 0.08, 0.1);
        break;
      case 'smash':
        noise(0.22, 0.2, 0, 1400);
        tone(150, 0.25, 'sine', 0.22, 0, 45);
        break;
      case 'swap': tone(440, 0.1, 'triangle', 0.1, 0, 660); tone(660, 0.1, 'triangle', 0.1, 0.08, 440); break;
      case 'undo': tone(700, 0.14, 'sine', 0.09, 0, 350); break;
      case 'invalid': tone(180, 0.11, 'sawtooth', 0.05, 0, 120); break;
      case 'gameover': tone(330, 0.35, 'triangle', 0.12, 0, 240); tone(220, 0.6, 'sine', 0.14, 0.18, 120); break;
    }
  }
  window.VaultAudio = {
    play: play,
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    unlock: ensureCtx
  };
})();
