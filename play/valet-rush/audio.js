/* Valet Rush — Procedural Web Audio Synthesizer (zero external files) */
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
    g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, delay, cutoff, type, slideTo) {
    var c = ensureCtx(); if (!c) return;
    var t = c.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(cutoff || 1200, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.15, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];

  function play(name, param) {
    param = param || {};
    switch (name) {
      case 'tap': tone(880, 0.05, 'sine', 0.05, 0, 1200); break;
      case 'zoom': // engine rev + doppler whoosh as the car zips out
        tone(95, 0.42, 'sawtooth', 0.07, 0, 260);
        tone(190, 0.42, 'square', 0.025, 0, 520);
        noise(0.45, 0.09, 0.02, 600, 'bandpass', 3200);
        break;
      case 'horn': // comedic two-tone car horn
        tone(392, 0.13, 'square', 0.05, 0);
        tone(494, 0.13, 'square', 0.04, 0);
        tone(370, 0.2, 'square', 0.05, 0.15);
        tone(466, 0.2, 'square', 0.04, 0.15);
        break;
      case 'bump': // rubber thud
        tone(140, 0.14, 'sine', 0.22, 0, 55);
        noise(0.09, 0.14, 0, 420, 'lowpass');
        break;
      case 'combo': {
        var k = Math.max(0, Math.min(4, (param.mult || 2) - 1));
        tone(PENTA[k + 2], 0.12, 'triangle', 0.09, 0);
        tone(PENTA[Math.min(9, k + 4)], 0.2, 'triangle', 0.08, 0.07);
        break;
      }
      case 'coin': tone(1320, 0.07, 'square', 0.045, 0); tone(1760, 0.14, 'square', 0.045, 0.06); break;
      case 'heli': // rotor chop + lift whoosh
        for (var i = 0; i < 14; i++) noise(0.06, 0.12, i * 0.075, 300, 'lowpass');
        tone(70, 1.0, 'sawtooth', 0.03, 0, 110);
        noise(0.6, 0.06, 0.5, 900, 'bandpass', 2600);
        break;
      case 'bell': // valet desk bell "ding!"
        tone(2093, 0.9, 'sine', 0.12, 0);
        tone(2093 * 2.76, 0.5, 'sine', 0.04, 0);
        tone(3136, 0.7, 'sine', 0.03, 0.01);
        break;
      case 'win':
        play('bell');
        [0, 2, 4, 5, 7].forEach(function (s, j) { tone(PENTA[s], 0.35, 'triangle', 0.07, 0.18 + j * 0.09); });
        break;
      case 'lose': tone(300, 0.25, 'triangle', 0.09, 0, 200); tone(220, 0.4, 'triangle', 0.08, 0.2, 140); break;
      case 'hint': tone(1318.5, 0.2, 'sine', 0.07, 0); tone(1760, 0.25, 'sine', 0.06, 0.1); break;
      case 'unlock': [0, 2, 4, 7].forEach(function (s, j) { tone(PENTA[s], 0.3, 'triangle', 0.07, j * 0.08); }); break;
      case 'invalid': tone(200, 0.1, 'triangle', 0.06, 0, 150); break;
    }
  }
  window.ValetAudio = {
    play: play,
    unlock: function () { ensureCtx(); },
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; }
  };
})();
