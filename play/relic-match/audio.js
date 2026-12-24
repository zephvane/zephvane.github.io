/* Relic Match — Procedural Web Audio Synthesizer (zero external files) */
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
    gain.gain.linearRampToValueAtTime(vol || 0.14, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, delay, cutoff, type) {
    var c = ensureCtx();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var bufLen = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, bufLen, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 2.2);
    var src = c.createBufferSource();
    src.buffer = buf;
    var filt = c.createBiquadFilter();
    filt.type = type || 'lowpass';
    filt.frequency.setValueAtTime(cutoff || 900, t);
    var gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(c.destination);
    src.start(t);
  }

  // Japanese pentatonic (in scale): D5 E5 G5 A5 B5 D6 E6 G6 A6 B6 D7
  var PENTA = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51, 1567.98, 1760.0, 1975.53, 2349.32];

  function bell(f, delay, vol, dur) {
    tone(f, dur || 0.42, 'sine', vol || 0.12, delay);
    tone(f * 2.76, (dur || 0.42) * 0.45, 'sine', (vol || 0.12) * 0.22, delay);
    tone(f * 2, (dur || 0.42) * 0.6, 'triangle', (vol || 0.12) * 0.18, delay + 0.005);
  }

  function clack(vol, delay, pitch) {
    // wooden tile clack: short band-passed noise + woody body resonance
    noise(0.045, vol || 0.22, delay, 3200, 'bandpass');
    tone(pitch || 760, 0.05, 'triangle', (vol || 0.22) * 0.45, delay, (pitch || 760) * 0.55);
    tone((pitch || 760) * 0.42, 0.07, 'sine', (vol || 0.22) * 0.5, delay, (pitch || 760) * 0.3);
  }

  function play(name, param) {
    if (!enabled) return;
    param = param || {};
    switch (name) {
      case 'tap':
        tone(620, 0.05, 'triangle', 0.07, 0, 820);
        break;
      case 'pick':
        clack(0.18, 0, 820);
        tone(520, 0.12, 'sine', 0.05, 0.02, 900);
        break;
      case 'land':
        clack(0.24, 0, 640);
        break;
      case 'blocked':
        tone(190, 0.1, 'triangle', 0.08, 0, 140);
        noise(0.04, 0.06, 0, 700);
        break;
      case 'match': {
        var combo = Math.max(1, Math.min(9, param.combo || 1));
        var base = Math.min(PENTA.length - 4, combo - 1);
        clack(0.2, 0, 900);
        for (var i = 0; i < 3; i++) bell(PENTA[base + i], 0.03 + i * 0.07, 0.13, 0.5);
        if (combo >= 3) bell(PENTA[Math.min(PENTA.length - 1, base + 3)] * 1.0, 0.25, 0.09, 0.6);
        noise(0.18, 0.06, 0.02, 5200, 'highpass');
        break;
      }
      case 'combo': {
        var c2 = Math.max(2, Math.min(5, param.combo || 2));
        [0, 1, 2, 3].forEach(function (i) { bell(PENTA[Math.min(PENTA.length - 1, c2 + i + 1)], i * 0.055, 0.08, 0.4); });
        break;
      }
      case 'undo':
        clack(0.14, 0, 520);
        tone(700, 0.12, 'sine', 0.07, 0.02, 420);
        break;
      case 'shuffle':
        for (var s = 0; s < 6; s++) clack(0.1, s * 0.05, 500 + Math.random() * 500);
        break;
      case 'magnet':
        tone(300, 0.3, 'sawtooth', 0.04, 0, 1200);
        bell(1318.5, 0.22, 0.1, 0.5);
        break;
      case 'slot':
        tone(440, 0.1, 'triangle', 0.1, 0, 660);
        tone(880, 0.16, 'sine', 0.08, 0.08);
        break;
      case 'revive':
        [0, 1, 2].forEach(function (i) { clack(0.14, i * 0.08, 600); });
        bell(987.77, 0.26, 0.1, 0.6);
        break;
      case 'win':
        [0, 1, 2, 3, 4].forEach(function (i) { bell(PENTA[i + 2], i * 0.1, 0.13, 0.7); });
        bell(PENTA[9], 0.52, 0.1, 1.0);
        break;
      case 'star':
        bell(PENTA[6], 0, 0.12, 0.5);
        break;
      case 'lose':
        tone(392, 0.35, 'triangle', 0.12, 0, 294);
        tone(294, 0.55, 'sine', 0.13, 0.2, 196);
        break;
      case 'coin':
        tone(1318, 0.08, 'square', 0.04, 0);
        tone(1760, 0.16, 'square', 0.04, 0.07);
        break;
    }
  }

  window.RelicAudio = {
    play: play,
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    unlock: ensureCtx
  };
})();
