/* Bolt Jam — Procedural Web Audio Synthesizer (zero external files) */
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
    g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.008);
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
  function metal(f, delay, vol, dur) { // inharmonic metallic partials
    tone(f, dur || 0.3, 'sine', vol, delay);
    tone(f * 2.76, (dur || 0.3) * 0.6, 'sine', vol * 0.4, delay);
    tone(f * 5.4, (dur || 0.3) * 0.3, 'sine', vol * 0.15, delay);
  }
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

  function play(name, param) {
    if (!enabled) return;
    param = param || {};
    switch (name) {
      case 'tap': tone(640, 0.05, 'triangle', 0.06, 0, 820); break;
      case 'ratchet': // crisp ratchet unscrew zip: fast click train rising slightly
        for (var i = 0; i < 7; i++) { noise(0.018, 0.16, i * 0.038, 3200 + i * 250, 'bandpass'); tone(1400 + i * 90, 0.02, 'square', 0.025, i * 0.038); }
        break;
      case 'pop': // metallic bolt pop as it leaves the thread
        noise(0.03, 0.22, 0, 2500, 'bandpass');
        tone(520, 0.07, 'sine', 0.2, 0, 980);
        metal(2100, 0.01, 0.07, 0.18);
        break;
      case 'land': metal(1700, 0, 0.08, 0.14); tone(300, 0.05, 'triangle', 0.08, 0, 200); break;
      case 'clink': // blocked bolt rejected: dull clink + shake
        metal(2600, 0, 0.06, 0.1); tone(190, 0.09, 'triangle', 0.08, 0.01, 140);
        break;
      case 'creak': // plate swing creak on one remaining bolt
        tone(240, 0.32, 'sawtooth', 0.025, 0, 170); tone(480, 0.25, 'triangle', 0.015, 0.05, 330);
        break;
      case 'clatter': // plate tumble: glass/metal clatter
        noise(0.05, 0.2, 0, 1800, 'bandpass');
        metal(900, 0.02, 0.09, 0.3);
        [0.12, 0.22, 0.34].forEach(function (d, k) { metal(1200 + k * 500, d, 0.06, 0.18); noise(0.03, 0.08, d, 3000, 'highpass'); });
        break;
      case 'snap': // toolbox snap-shut clank + chime
        noise(0.04, 0.3, 0, 1400, 'bandpass');
        tone(150, 0.12, 'sine', 0.25, 0, 70);
        metal(780, 0.02, 0.1, 0.35);
        [0, 2, 4].forEach(function (s, k) { metal(SCALE[s + 2] * 1.5, 0.08 + k * 0.06, 0.06, 0.5); });
        break;
      case 'slide': noise(0.18, 0.05, 0, 900, 'bandpass'); break;
      case 'win':
        [0, 2, 4, 5, 7].forEach(function (s, k) { metal(SCALE[s], k * 0.1, 0.1, 0.7); });
        metal(SCALE[8], 0.55, 0.09, 1.0);
        noise(0.5, 0.03, 0.2, 7000, 'highpass');
        break;
      case 'undo': tone(760, 0.12, 'sine', 0.07, 0, 440); break;
      case 'hammer': noise(0.08, 0.35, 0, 700); tone(90, 0.18, 'sine', 0.3, 0, 40); [0.05, 0.1, 0.17, 0.25].forEach(function (d, k) { metal(1500 + k * 700, d, 0.06, 0.2); }); break;
      case 'boost': metal(1318.5, 0, 0.08, 0.4); metal(1760, 0.1, 0.07, 0.4); break;
      case 'coin': tone(1320, 0.08, 'square', 0.05, 0); tone(1760, 0.16, 'square', 0.05, 0.07); break;
      case 'lose': tone(330, 0.25, 'triangle', 0.09, 0, 220); tone(247, 0.35, 'triangle', 0.08, 0.2, 165); break;
    }
  }
  window.BoltAudio = {
    play: play,
    unlock: function () { ensureCtx(); },
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; }
  };
})();
