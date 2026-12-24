/* Crown & Gambit — Web Audio Carved-Wood & Brass Sound Effects (Zero external files) */
(function (root) {
  'use strict';

  var ctx = null;
  var muted = false;
  try { muted = localStorage.getItem('crownGambitMuted') === '1'; } catch (e) {}

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) {}
    }
    return ctx;
  }

  function woodClack(freq, dur, gainVal, delay) {
    var c = ensure();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    // Short filtered noise transient
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    var src = c.createBufferSource();
    src.buffer = buf;
    var filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(freq, t);
    filt.Q.setValueAtTime(2.6, t);
    var g = c.createGain();
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt); filt.connect(g); g.connect(c.destination);
    src.start(t);

    // Warm hollow wood body knock
    var osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 0.34, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.16, t + dur * 0.85);
    var og = c.createGain();
    og.gain.setValueAtTime(gainVal * 0.55, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(og); og.connect(c.destination);
    osc.start(t); osc.stop(t + dur + 0.01);
  }

  function tone(freq, type, dur, gainVal, delay) {
    var c = ensure();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function play(name) {
    if (muted) return;
    try {
      switch (name) {
        case 'move':
          woodClack(920, 0.065, 0.36, 0);
          break;
        case 'capture':
          woodClack(620, 0.09, 0.52, 0);
          woodClack(1180, 0.055, 0.28, 0.032);
          break;
        case 'castle':
          woodClack(880, 0.06, 0.36, 0);
          woodClack(740, 0.065, 0.38, 0.09);
          break;
        case 'check':
          woodClack(860, 0.06, 0.32, 0);
          tone(784, 'triangle', 0.28, 0.16, 0.03);
          tone(1174.66, 'sine', 0.32, 0.12, 0.07);
          break;
        case 'promote':
          tone(523.25, 'triangle', 0.14, 0.16, 0);
          tone(659.25, 'triangle', 0.16, 0.16, 0.07);
          tone(1046.5, 'sine', 0.28, 0.18, 0.14);
          break;
        case 'win':
        case 'puzzleSolved':
        case 'victory':
          [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
            tone(f, 'triangle', 0.34, 0.16, i * 0.08);
          });
          break;
        case 'wrong':
        case 'lose':
          tone(220, 'sawtooth', 0.16, 0.1, 0);
          tone(165, 'triangle', 0.24, 0.14, 0.09);
          break;
        case 'hint':
          tone(659.25, 'sine', 0.18, 0.14, 0);
          tone(987.77, 'sine', 0.26, 0.15, 0.07);
          break;
        default:
          woodClack(1350, 0.035, 0.18, 0);
      }
    } catch (e) {}
  }

  function isMuted() { return muted; }
  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem('crownGambitMuted', muted ? '1' : '0'); } catch (e) {}
    return muted;
  }

  root.SoundFX = { play: play, isMuted: isMuted, toggleMute: toggleMute };
})(typeof window !== 'undefined' ? window : globalThis);
