/* Hexa Flow — Procedural Web Audio Synthesizer (zero external files) */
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
    g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, delay, cutoff, type) {
    var c = ensureCtx(); if (!c) return;
    var t = c.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(cutoff || 1200, t);
    var g = c.createGain(); g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
  }
  // marimba / kalimba: fundamental + bright 4th partial + soft attack click
  function marimba(f, delay, vol, dur) {
    dur = dur || 0.42; vol = vol || 0.11;
    tone(f, dur, 'sine', vol, delay);
    tone(f * 3.98, dur * 0.28, 'sine', vol * 0.28, delay);
    tone(f * 9.2, 0.03, 'triangle', vol * 0.12, delay);
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.3, 2637];

  function play(name, param) {
    if (!enabled) return;
    param = param || {};
    var i;
    switch (name) {
      case 'tap': tone(640, 0.05, 'triangle', 0.06, 0, 820); break;
      case 'pick': tone(520, 0.07, 'sine', 0.07, 0, 760); break;
      case 'place': // crisp wooden-ceramic hex placement thud
        noise(0.035, 0.28, 0, 2200, 'bandpass');
        tone(210, 0.11, 'sine', 0.32, 0, 95);
        tone(1250, 0.05, 'triangle', 0.07, 0.005, 900);
        break;
      case 'flip': // rising marimba arc-flip cascade note
        i = Math.min(PENTA.length - 1, param.step || 0);
        marimba(PENTA[i], 0, 0.12, 0.38);
        break;
      case 'land': tone(900, 0.04, 'triangle', 0.05, 0, 700); break;
      case 'burst': // sparkling burst chord on 10+ clear
        [0, 2, 4, 7].forEach(function (s, k) { marimba(PENTA[Math.min(PENTA.length - 1, s + Math.min(3, param.combo || 0))], k * 0.035, 0.1, 0.7); });
        noise(0.35, 0.07, 0, 6500, 'highpass');
        [0.08, 0.16, 0.24, 0.32].forEach(function (d, k) { tone(2400 + k * 380, 0.12, 'sine', 0.035, d); });
        tone(120, 0.18, 'sine', 0.2, 0, 60);
        break;
      case 'thaw': noise(0.25, 0.08, 0, 5000, 'highpass'); tone(1800, 0.3, 'sine', 0.05, 0, 2600); break;
      case 'deal': [0, 1, 2].forEach(function (k) { marimba(PENTA[k + 1], k * 0.07, 0.06, 0.25); }); break;
      case 'win':
        [0, 2, 4, 5, 7].forEach(function (s, k) { marimba(PENTA[s], k * 0.11, 0.12, 0.8); });
        marimba(PENTA[9], 0.58, 0.11, 1.1);
        noise(0.5, 0.03, 0.2, 7000, 'highpass');
        break;
      case 'hammer': noise(0.08, 0.35, 0, 700); tone(90, 0.18, 'sine', 0.3, 0, 40); noise(0.2, 0.1, 0.05, 3000, 'bandpass'); break;
      case 'swap': tone(500, 0.12, 'sine', 0.07, 0, 900); tone(900, 0.12, 'sine', 0.06, 0.08, 500); break;
      case 'boost': marimba(1318.5, 0, 0.08, 0.4); marimba(1760, 0.1, 0.07, 0.4); break;
      case 'coin': tone(1320, 0.08, 'square', 0.045, 0); tone(1760, 0.16, 'square', 0.045, 0.07); break;
      case 'reject': tone(220, 0.1, 'triangle', 0.08, 0, 160); break;
      case 'lose': tone(330, 0.25, 'triangle', 0.09, 0, 220); tone(247, 0.35, 'triangle', 0.08, 0.2, 165); break;
    }
  }
  window.HexaAudio = {
    play: play,
    unlock: function () { ensureCtx(); },
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; }
  };
})();
