/* Bastion Pulse — Procedural Sci-Fi Web Audio Synthesizer (zero external files) */
(function () {
  'use strict';

  var ctx = null;
  var enabled = true;
  var lastShotAt = 0;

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
    osc.frequency.setValueAtTime(Math.max(40, freq), t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol || 0.1, t + 0.008);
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
    filt.frequency.setValueAtTime(cutoff || 1400, t);
    var gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(c.destination);
    src.start(t);
  }

  function canShoot() {
    var now = performance.now();
    if (now - lastShotAt < 45) return false;
    lastShotAt = now;
    return true;
  }

  window.BastionAudio = {
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    unlock: function () { ensureCtx(); },
    click: function () { tone(620, 0.045, 'triangle', 0.07, 0, 820); },
    place: function () {
      tone(280, 0.09, 'triangle', 0.11, 0, 520);
      tone(560, 0.07, 'sine', 0.08, 0.04, 740);
    },
    merge: function (tier) {
      var base = 360 + (tier || 2) * 85;
      tone(base, 0.14, 'triangle', 0.12, 0, base * 1.25);
      tone(base * 1.25, 0.16, 'sine', 0.11, 0.06, base * 1.5);
      tone(base * 1.5, 0.22, 'sine', 0.12, 0.12, base * 2);
    },
    laser: function () {
      if (!canShoot()) return;
      tone(980, 0.06, 'sawtooth', 0.04, 0, 320);
    },
    mortar: function () {
      if (!canShoot()) return;
      tone(140, 0.16, 'sine', 0.1, 0, 48);
      noise(0.14, 0.08, 0.02, 700);
    },
    cryo: function () {
      if (!canShoot()) return;
      tone(1320, 0.1, 'sine', 0.045, 0, 880);
    },
    tesla: function () {
      if (!canShoot()) return;
      tone(740, 0.07, 'square', 0.038, 0, 1480);
      noise(0.05, 0.04, 0, 3200);
    },
    enemyDie: function () {
      tone(440, 0.06, 'triangle', 0.05, 0, 210);
    },
    coreHit: function () {
      tone(160, 0.22, 'sawtooth', 0.14, 0, 65);
      noise(0.18, 0.1, 0, 500);
    },
    bossAlert: function () {
      tone(180, 0.22, 'sawtooth', 0.12, 0, 120);
      tone(180, 0.24, 'sawtooth', 0.12, 0.26, 110);
    },
    waveClear: function () {
      tone(523, 0.12, 'triangle', 0.1, 0);
      tone(659, 0.12, 'triangle', 0.1, 0.09);
      tone(784, 0.18, 'sine', 0.12, 0.18);
    },
    perkPick: function () {
      tone(587, 0.1, 'sine', 0.1, 0);
      tone(880, 0.16, 'triangle', 0.11, 0.07, 1175);
    },
    orbitalStrike: function () {
      tone(900, 0.35, 'sawtooth', 0.13, 0, 80);
      noise(0.45, 0.16, 0.08, 1200);
    },
    gameOver: function () {
      tone(320, 0.2, 'sawtooth', 0.1, 0, 220);
      tone(210, 0.32, 'sawtooth', 0.1, 0.18, 95);
    }
  };
})();
