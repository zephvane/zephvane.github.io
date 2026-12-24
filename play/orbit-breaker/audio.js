/* Orbit Breaker - procedural Web Audio synth (no audio files, works offline) */
(function () {
  'use strict';

  const AudioSys = {
    ctx: null,
    master: null,
    sfxBus: null,
    musicBus: null,
    comp: null,
    noiseBuf: null,
    muted: false,
    unlocked: false,
    lastPlay: Object.create(null),
    gemStep: 0,
    lastGemTime: 0,
    musicOn: false,
    musicTimer: null,
    musicStep: 0,
    nextNoteTime: 0,
    intensity: 0,

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) { this.ctx = null; return; }
      const c = this.ctx;
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.knee.value = 20;
      this.comp.ratio.value = 6;
      this.comp.attack.value = 0.003;
      this.comp.release.value = 0.2;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = 0.9;
      this.musicBus = c.createGain();
      this.musicBus.gain.value = 0.32;
      this.sfxBus.connect(this.comp);
      this.musicBus.connect(this.comp);
      this.comp.connect(this.master);
      this.master.connect(c.destination);
      // noise buffer
      const len = Math.floor(c.sampleRate * 1.0);
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    },

    unlock() {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.unlocked) {
        // silent blip to satisfy stricter mobile policies
        try {
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          g.gain.value = 0;
          o.connect(g); g.connect(this.master);
          o.start(); o.stop(this.ctx.currentTime + 0.01);
        } catch (e) {}
        this.unlocked = true;
      }
    },

    setMuted(m) {
      this.muted = !!m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.02);
      }
    },

    ready() { return !!this.ctx && this.ctx.state === 'running' && !this.muted; },

    throttle(name, ms) {
      const now = performance.now();
      if (this.lastPlay[name] && now - this.lastPlay[name] < ms) return false;
      this.lastPlay[name] = now;
      return true;
    },

    tone(opt) {
      if (!this.ready()) return;
      const c = this.ctx;
      const t0 = c.currentTime + (opt.delay || 0);
      const dur = opt.dur || 0.1;
      const o = c.createOscillator();
      o.type = opt.type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, opt.f0 || 440), t0);
      if (opt.f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.f1), t0 + dur);
      const g = c.createGain();
      const vol = opt.vol == null ? 0.2 : opt.vol;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + (opt.attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      let node = o;
      if (opt.filter) {
        const f = c.createBiquadFilter();
        f.type = opt.filter;
        f.frequency.value = opt.cutoff || 2000;
        node.connect(f); node = f;
      }
      node.connect(g);
      g.connect(opt.bus || this.sfxBus);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    },

    noise(opt) {
      if (!this.ready()) return;
      const c = this.ctx;
      const t0 = c.currentTime + (opt.delay || 0);
      const dur = opt.dur || 0.2;
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = opt.filter || 'lowpass';
      f.frequency.setValueAtTime(opt.cutoff || 3000, t0);
      if (opt.cutoff1) f.frequency.exponentialRampToValueAtTime(opt.cutoff1, t0 + dur);
      const g = c.createGain();
      const vol = opt.vol == null ? 0.3 : opt.vol;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.sfxBus);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    },

    play(name, arg) {
      if (!this.ctx || this.muted) return;
      switch (name) {
        case 'shoot':
          if (!this.throttle('shoot', 70)) return;
          this.tone({ type: 'square', f0: 880 + Math.random() * 60, f1: 420, dur: 0.06, vol: 0.05, filter: 'lowpass', cutoff: 3500 });
          break;
        case 'rail':
          this.tone({ type: 'sawtooth', f0: 1800, f1: 120, dur: 0.28, vol: 0.16 });
          this.noise({ dur: 0.18, cutoff: 6000, cutoff1: 800, vol: 0.14 });
          break;
        case 'missile':
          if (!this.throttle('missile', 90)) return;
          this.noise({ dur: 0.22, filter: 'bandpass', cutoff: 1400, cutoff1: 400, vol: 0.1 });
          this.tone({ type: 'triangle', f0: 300, f1: 700, dur: 0.15, vol: 0.05 });
          break;
        case 'hit':
          if (!this.throttle('hit', 35)) return;
          this.tone({ type: 'triangle', f0: 520 + Math.random() * 120, f1: 220, dur: 0.05, vol: 0.07 });
          break;
        case 'crit':
          if (!this.throttle('crit', 50)) return;
          this.tone({ type: 'square', f0: 1400, f1: 700, dur: 0.09, vol: 0.09 });
          this.tone({ type: 'sine', f0: 2100, f1: 1200, dur: 0.07, vol: 0.06 });
          break;
        case 'kill':
          if (!this.throttle('kill', 45)) return;
          this.noise({ dur: 0.16, cutoff: 4000, cutoff1: 300, vol: 0.16 });
          this.tone({ type: 'sine', f0: 260, f1: 60, dur: 0.18, vol: 0.18 });
          break;
        case 'bigkill':
          this.noise({ dur: 0.4, cutoff: 5000, cutoff1: 150, vol: 0.3 });
          this.tone({ type: 'sine', f0: 200, f1: 35, dur: 0.45, vol: 0.35 });
          break;
        case 'gem': {
          const now = performance.now();
          if (now - this.lastGemTime > 900) this.gemStep = 0;
          this.lastGemTime = now;
          const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
          const st = scale[Math.min(this.gemStep, scale.length - 1)];
          this.gemStep++;
          const f = 660 * Math.pow(2, st / 12);
          this.tone({ type: 'sine', f0: f, f1: f * 1.01, dur: 0.12, vol: 0.12 });
          this.tone({ type: 'triangle', f0: f * 2, dur: 0.06, vol: 0.04 });
          break;
        }
        case 'coin':
          if (!this.throttle('coin', 50)) return;
          this.tone({ type: 'square', f0: 1320, dur: 0.05, vol: 0.05 });
          this.tone({ type: 'square', f0: 1980, dur: 0.12, vol: 0.05, delay: 0.05 });
          break;
        case 'levelup':
          [523, 659, 784, 1047, 1319].forEach((f, i) => {
            this.tone({ type: 'triangle', f0: f, dur: 0.22, vol: 0.16, delay: i * 0.07 });
            this.tone({ type: 'sine', f0: f * 2, dur: 0.18, vol: 0.05, delay: i * 0.07 });
          });
          break;
        case 'hurt':
          this.tone({ type: 'sawtooth', f0: 220, f1: 70, dur: 0.25, vol: 0.2, filter: 'lowpass', cutoff: 1200 });
          this.noise({ dur: 0.12, cutoff: 2000, vol: 0.12 });
          break;
        case 'shieldhit':
          this.tone({ type: 'sine', f0: 1600, f1: 900, dur: 0.14, vol: 0.14 });
          break;
        case 'dashwarn':
          if (!this.throttle('dashwarn', 200)) return;
          this.tone({ type: 'square', f0: 700, f1: 1100, dur: 0.12, vol: 0.04 });
          break;
        case 'lightning':
          if (!this.throttle('lightning', 80)) return;
          this.noise({ dur: 0.14, filter: 'highpass', cutoff: 2500, vol: 0.14 });
          this.tone({ type: 'sawtooth', f0: 2400, f1: 400, dur: 0.1, vol: 0.05 });
          break;
        case 'frost':
          this.noise({ dur: 0.45, filter: 'highpass', cutoff: 3000, vol: 0.12 });
          [1200, 1500, 1900, 2400].forEach((f, i) => this.tone({ type: 'sine', f0: f, f1: f * 0.8, dur: 0.3, vol: 0.06, delay: i * 0.04 }));
          break;
        case 'saw':
          if (!this.throttle('saw', 60)) return;
          this.noise({ dur: 0.05, filter: 'bandpass', cutoff: 3500, vol: 0.07 });
          break;
        case 'explode':
          if (!this.throttle('explode', 60)) return;
          this.noise({ dur: 0.35, cutoff: 3500, cutoff1: 120, vol: 0.26 });
          this.tone({ type: 'sine', f0: 160, f1: 40, dur: 0.3, vol: 0.25 });
          break;
        case 'boss':
          this.tone({ type: 'sawtooth', f0: 70, f1: 45, dur: 1.2, vol: 0.3, filter: 'lowpass', cutoff: 600 });
          this.tone({ type: 'square', f0: 110, f1: 55, dur: 1.0, vol: 0.12, delay: 0.1, filter: 'lowpass', cutoff: 800 });
          break;
        case 'wave':
          this.tone({ type: 'triangle', f0: 440, f1: 660, dur: 0.25, vol: 0.12 });
          this.tone({ type: 'triangle', f0: 660, f1: 880, dur: 0.3, vol: 0.12, delay: 0.18 });
          break;
        case 'ui':
          this.tone({ type: 'sine', f0: 700, f1: 1000, dur: 0.06, vol: 0.1 });
          break;
        case 'card':
          this.tone({ type: 'triangle', f0: 880, dur: 0.08, vol: 0.12 });
          this.tone({ type: 'triangle', f0: 1320, dur: 0.14, vol: 0.12, delay: 0.06 });
          break;
        case 'buy':
          [660, 880, 1100, 1320].forEach((f, i) => this.tone({ type: 'square', f0: f, dur: 0.09, vol: 0.06, delay: i * 0.05 }));
          break;
        case 'deny':
          this.tone({ type: 'square', f0: 200, f1: 150, dur: 0.15, vol: 0.08 });
          break;
        case 'revive':
          [330, 440, 554, 659, 880, 1109].forEach((f, i) => this.tone({ type: 'sine', f0: f, dur: 0.4, vol: 0.14, delay: i * 0.06 }));
          this.noise({ dur: 0.6, filter: 'highpass', cutoff: 1500, vol: 0.08 });
          break;
        case 'gameover':
          [440, 392, 330, 262].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.35, vol: 0.16, delay: i * 0.18 }));
          break;
        case 'heal':
          this.tone({ type: 'sine', f0: 600, f1: 1200, dur: 0.25, vol: 0.1 });
          break;
        default: break;
      }
    },

    /* ---- simple generative synthwave loop ---- */
    startMusic() {
      this.init();
      if (!this.ctx || this.musicOn) return;
      this.musicOn = true;
      this.musicStep = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.1;
      this.musicTimer = setInterval(() => this.scheduleMusic(), 60);
    },
    stopMusic() {
      this.musicOn = false;
      if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
    },
    setIntensity(v) { this.intensity = Math.max(0, Math.min(1, v)); },
    scheduleMusic() {
      if (!this.ctx || !this.musicOn) return;
      const tempo = 112 + this.intensity * 16;
      const stepDur = 60 / tempo / 4; // 16th notes
      while (this.nextNoteTime < this.ctx.currentTime + 0.18) {
        this.musicNote(this.musicStep, this.nextNoteTime, stepDur);
        this.nextNoteTime += stepDur;
        this.musicStep = (this.musicStep + 1) % 64;
      }
    },
    mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); },
    musicNote(step, t, stepDur) {
      if (this.muted || this.ctx.state !== 'running') return;
      const delay = Math.max(0, t - this.ctx.currentTime);
      // A minor - F - C - G progression, 1 bar each (16 steps)
      const roots = [45, 41, 36, 43];
      const bar = Math.floor(step / 16);
      const root = roots[bar];
      const s = step % 16;
      // bass: driving 8th notes
      if (s % 2 === 0) {
        const oct = (s % 4 === 2 && this.intensity > 0.3) ? 12 : 0;
        this.tone({ type: 'sawtooth', f0: this.mtof(root + oct), dur: stepDur * 1.7, vol: 0.16, delay, bus: this.musicBus, filter: 'lowpass', cutoff: 500 + this.intensity * 600 });
      }
      // kick on quarters
      if (s % 4 === 0) {
        this.tone({ type: 'sine', f0: 140, f1: 40, dur: 0.18, vol: 0.5, delay, bus: this.musicBus });
      }
      // hat on offbeats
      if (s % 2 === 1) {
        this.musicNoise(delay, 0.04, 0.05 + this.intensity * 0.04);
      }
      // snare on 2 and 4
      if (s === 4 || s === 12) this.musicNoise(delay, 0.12, 0.12, 1800);
      // arp
      const arp = [0, 3, 7, 12, 7, 3, 10, 7];
      if (this.intensity > 0.15 || s % 2 === 0) {
        const n = root + 24 + arp[s % 8];
        this.tone({ type: 'triangle', f0: this.mtof(n), dur: stepDur * 1.4, vol: 0.07, delay, bus: this.musicBus });
      }
    },
    musicNoise(delay, dur, vol, cutoff) {
      const c = this.ctx;
      const t0 = c.currentTime + delay;
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = cutoff || 7000;
      const g = c.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.musicBus);
      src.start(t0); src.stop(t0 + dur + 0.02);
    }
  };

  window.OrbitAudio = AudioSys;
})();
