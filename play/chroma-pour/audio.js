/* Chroma Pour — Procedural Web Audio Synthesizer (zero external files) */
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
  // one liquid "glug": resonant bubble blip rising in pitch
  function glug(f, delay, vol) {
    tone(f, 0.09, 'sine', vol, delay, f * 1.9);
    tone(f * 0.5, 0.06, 'triangle', vol * 0.35, delay, f * 0.8);
  }
  function chime(f, delay, vol, dur) {
    tone(f, dur || 0.6, 'sine', vol || 0.1, delay);
    tone(f * 2.01, (dur || 0.6) * 0.6, 'sine', (vol || 0.1) * 0.35, delay);
    tone(f * 3.98, (dur || 0.6) * 0.3, 'sine', (vol || 0.1) * 0.12, delay);
  }
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

  function play(name, param) {
    if (!enabled) return;
    param = param || {};
    switch (name) {
      case 'tap': tone(640, 0.05, 'triangle', 0.06, 0, 820); break;
      case 'clink': // glass clink on pick
        tone(2350, 0.16, 'sine', 0.09, 0);
        tone(3520, 0.11, 'sine', 0.05, 0.004);
        tone(5280, 0.06, 'sine', 0.025, 0.006);
        noise(0.02, 0.05, 0, 5000, 'highpass');
        break;
      case 'deselect': tone(1500, 0.08, 'sine', 0.05, 0, 1100); break;
      case 'invalid': tone(210, 0.12, 'triangle', 0.08, 0, 150); noise(0.05, 0.05, 0, 600); break;
      case 'pour': { // pitched glug-glug sweep; pitch rises as the destination fills
        var n = Math.max(1, Math.min(5, param.units || 1));
        var base = 300 + Math.min(6, param.fill || 0) * 45;
        for (var i = 0; i < n * 2; i++) glug(base * (1 + i * 0.07), i * 0.085, 0.11);
        noise(0.08 * n * 2, 0.025, 0, 2400, 'bandpass');
        break;
      }
      case 'cork': // cork pop + crystalline chime
        noise(0.05, 0.3, 0, 1800, 'bandpass');
        tone(180, 0.09, 'sine', 0.22, 0, 520);
        [0, 1, 2, 3].forEach(function (k) { chime(SCALE[4 + k] * 1.0, 0.08 + k * 0.06, 0.08, 0.7); });
        noise(0.25, 0.04, 0.08, 6000, 'highpass');
        break;
      case 'reveal': tone(1200, 0.25, 'sine', 0.06, 0, 1900); break;
      case 'win': // celebratory arpeggio
        [0, 2, 4, 5, 7].forEach(function (s, k) { chime(SCALE[s], k * 0.1, 0.11, 0.8); });
        chime(SCALE[8], 0.55, 0.09, 1.1);
        noise(0.5, 0.03, 0.2, 7000, 'highpass');
        break;
      case 'undo': tone(760, 0.12, 'sine', 0.07, 0, 440); break;
      case 'hint': chime(1318.5, 0, 0.08, 0.5); chime(1760, 0.12, 0.07, 0.5); break;
      case 'flask': glug(260, 0, 0.12); glug(330, 0.1, 0.12); chime(1568, 0.2, 0.07, 0.5); break;
      case 'coin': tone(1320, 0.08, 'square', 0.05, 0); tone(1760, 0.16, 'square', 0.05, 0.07); break;
      case 'lose': tone(330, 0.25, 'triangle', 0.09, 0, 220); tone(247, 0.35, 'triangle', 0.08, 0.2, 165); break;
      case 'unlock': [0, 2, 4, 7].forEach(function (s, k) { chime(SCALE[s], k * 0.08, 0.09, 0.6); }); break;
    }
  }
  window.ChromaAudio = {
    play: play,
    unlock: function () { ensureCtx(); },
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; }
  };
})();
