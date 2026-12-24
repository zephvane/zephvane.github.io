/* Ember Grid — Procedural Web Audio Synthesizer (zero external files) */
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
    gain.gain.linearRampToValueAtTime(vol || 0.14, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, delay, cutoff) {
    var c = ensureCtx();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var bufLen = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, bufLen, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 1.8);
    var src = c.createBufferSource();
    src.buffer = buf;
    var filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoff || 900, t);
    var gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(c.destination);
    src.start(t);
  }

  // Pentatonic jewel scale (C5, D5, E5, G5, A5, C6, D6, E6, G6)
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

  function play(name, param) {
    if (!enabled) return;
    switch (name) {
      case 'tap':
        tone(540, 0.055, 'triangle', 0.08, 0, 720);
        break;
      case 'pickup':
        tone(420, 0.07, 'sine', 0.11, 0, 660);
        tone(840, 0.05, 'triangle', 0.05, 0.015, 1040);
        break;
      case 'snap':
        // Tactile obsidian thud + jewel clink
        tone(135, 0.09, 'sine', 0.18, 0, 65);
        tone(680, 0.08, 'triangle', 0.09, 0.01, 520);
        break;
      case 'invalid':
        tone(180, 0.11, 'sawtooth', 0.06, 0, 115);
        break;
      case 'clear': {
        var combo = Math.max(1, Math.min(8, (param && param.combo) || 1));
        var lines = Math.max(1, Math.min(6, (param && param.lines) || 1));
        var baseIdx = Math.min(SCALE.length - 4, combo - 1);
        for (var i = 0; i < Math.min(4, lines + 2); i++) {
          var f = SCALE[Math.min(SCALE.length - 1, baseIdx + i)];
          tone(f, 0.28, 'triangle', 0.14, i * 0.045, f * 1.015);
          tone(f * 2, 0.18, 'sine', 0.05, i * 0.045 + 0.01);
        }
        if (combo >= 3 || lines >= 2) {
          tone(SCALE[Math.min(SCALE.length - 1, baseIdx + 3)] * 1.5, 0.36, 'sine', 0.08, 0.16);
        }
        noise(0.14, 0.07, 0, 2600);
        break;
      }
      case 'bomb':
        tone(120, 0.36, 'sine', 0.26, 0, 34);
        noise(0.35, 0.22, 0.01, 650);
        tone(320, 0.22, 'triangle', 0.10, 0.06, 90);
        break;
      case 'reroll':
        tone(392, 0.12, 'triangle', 0.1, 0, 587);
        tone(587, 0.12, 'triangle', 0.1, 0.06, 880);
        tone(880, 0.16, 'sine', 0.09, 0.12, 1174);
        break;
      case 'relic':
      case 'levelUp':
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, idx) {
          tone(f, 0.32, 'triangle', 0.13, idx * 0.07);
          tone(f * 2, 0.2, 'sine', 0.05, idx * 0.07 + 0.02);
        });
        break;
      case 'gameover':
        tone(330, 0.35, 'triangle', 0.13, 0, 240);
        tone(220, 0.55, 'sine', 0.15, 0.18, 130);
        break;
    }
  }

  window.EmberAudio = {
    play: play,
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    unlock: ensureCtx
  };
})();
