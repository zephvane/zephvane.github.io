/* Nova Drop — procedural Web Audio celestial soundscape & ascending pentatonic merge chimes.
 * Zero external audio assets. Unlocks on first pointer gesture.
 */
(function () {
  'use strict';

  // C major / celestial pentatonic frequencies across 3 octaves
  const PENTATONIC = [
    261.63, 293.66, 329.63, 392.00, 440.00,
    523.25, 587.33, 659.25, 783.99, 880.00,
    1046.50, 1174.66, 1318.51, 1567.98
  ];

  const AudioFX = {
    ctx: null,
    soundOn: true,
    musicOn: true,
    lastTapAt: 0,
    padGain: null,
    padOscs: [],

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try { this.ctx = new AC(); } catch (e) { return; }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.musicOn && !this.padGain) this._startPad();
    },

    setSound(v) { this.soundOn = !!v; },

    setMusic(v) {
      this.musicOn = !!v;
      if (this.musicOn) {
        if (this.ctx) this._startPad();
      } else {
        this._stopPad();
      }
    },

    _startPad() {
      if (!this.ctx || this.padGain) return;
      try {
        const now = this.ctx.currentTime;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.022, now + 1.8);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, now);

        g.connect(filter);
        filter.connect(this.ctx.destination);

        const freqs = [130.81, 196.00, 261.63];
        this.padOscs = freqs.map((f, idx) => {
          const o = this.ctx.createOscillator();
          o.type = idx === 1 ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(f, now);
          o.detune.setValueAtTime((idx - 1) * 4, now);
          o.connect(g);
          o.start(now);
          return o;
        });
        this.padGain = g;
      } catch (e) {}
    },

    _stopPad() {
      if (!this.padGain || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        this.padGain.gain.cancelScheduledValues(now);
        this.padGain.gain.setTargetAtTime(0.0001, now, 0.2);
        const oscs = this.padOscs;
        setTimeout(() => {
          oscs.forEach(o => { try { o.stop(); o.disconnect(); } catch (e) {} });
        }, 450);
      } catch (e) {}
      this.padGain = null;
      this.padOscs = [];
    },

    drop() {
      if (!this.soundOn || !this.ctx) return;
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(420, now);
      o.frequency.exponentialRampToValueAtTime(210, now + 0.09);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now); o.stop(now + 0.12);
    },

    tap(strength) {
      if (!this.soundOn || !this.ctx) return;
      const t = performance.now();
      if (t - this.lastTapAt < 45) return;
      this.lastTapAt = t;
      const vol = Math.min(0.045, Math.max(0.006, strength * 0.00018));
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      const f = 520 + Math.random() * 180;
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * 0.65, now + 0.045);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now); o.stop(now + 0.055);
    },

    merge(tier, chain) {
      if (!this.soundOn || !this.ctx) return;
      const now = this.ctx.currentTime;
      const idx = Math.min(PENTATONIC.length - 1, Math.max(0, tier + Math.min(4, (chain || 1) - 1)));
      const baseFreq = PENTATONIC[idx];

      // Main crystalline bell
      const o1 = this.ctx.createOscillator();
      const g1 = this.ctx.createGain();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(baseFreq, now);
      g1.gain.setValueAtTime(0.14, now);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      o1.connect(g1); g1.connect(this.ctx.destination);
      o1.start(now); o1.stop(now + 0.44);

      // Harmonic shimmer overtone
      const o2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(baseFreq * 1.5, now + 0.025);
      g2.gain.setValueAtTime(0.075, now + 0.025);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      o2.connect(g2); g2.connect(this.ctx.destination);
      o2.start(now + 0.025); o2.stop(now + 0.38);

      // Extra cosmic sparkle chord for big tiers or chains >= 3
      if (tier >= 7 || (chain || 1) >= 3) {
        const o3 = this.ctx.createOscillator();
        const g3 = this.ctx.createGain();
        o3.type = 'sine';
        o3.frequency.setValueAtTime(baseFreq * 2, now + 0.055);
        g3.gain.setValueAtTime(0.06, now + 0.055);
        g3.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        o3.connect(g3); g3.connect(this.ctx.destination);
        o3.start(now + 0.055); o3.stop(now + 0.58);
      }
    },

    power(kind) {
      if (!this.soundOn || !this.ctx) return;
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      if (kind === 'shake') {
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(110, now);
        o.frequency.exponentialRampToValueAtTime(52, now + 0.32);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      } else if (kind === 'vaporize') {
        o.type = 'sine';
        o.frequency.setValueAtTime(980, now);
        o.frequency.exponentialRampToValueAtTime(320, now + 0.28);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      } else {
        o.type = 'triangle';
        o.frequency.setValueAtTime(440, now);
        o.frequency.exponentialRampToValueAtTime(880, now + 0.16);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      }
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now); o.stop(now + 0.38);
    },

    warn() {
      if (!this.soundOn || !this.ctx) return;
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(220, now);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now); o.stop(now + 0.15);
    },

    gameover() {
      if (!this.soundOn || !this.ctx) return;
      const now = this.ctx.currentTime;
      [392, 329.63, 261.63].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, now + i * 0.12);
        g.gain.setValueAtTime(0.09, now + i * 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.35);
        o.connect(g); g.connect(this.ctx.destination);
        o.start(now + i * 0.12); o.stop(now + i * 0.12 + 0.38);
      });
    },

    click() {
      if (!this.soundOn || !this.ctx) return;
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(660, now);
      g.gain.setValueAtTime(0.05, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now); o.stop(now + 0.06);
    }
  };

  window.AudioFX = AudioFX;
})();
