/* Nova Drop — 2.5D Celestial Crystal Alchemy Physics Merge Puzzle
 * 60fps fixed-timestep rigid-body circle solver, 11 elemental orb tiers,
 * glossy offscreen-cached 2.5D spherical shading, chain multipliers,
 * Daily Alchemy deterministic seeding, SocialCompetitive leagues, and AdMob hooks.
 */
(function () {
  'use strict';

  /* ---------------- Elemental Orb Tiers (11 Tiers) ---------------- */
  const TIERS = [
    { id: 0,  name: 'Spark Mote',     short: 'Spark',     r: 17,  pts: 2,    hi: '#fff3c4', mid: '#f59e0b', lo: '#78350f', glow: '#fbbf24', rune: 'spark' },
    { id: 1,  name: 'Dew Drop',       short: 'Dew',       r: 22,  pts: 4,    hi: '#cffafe', mid: '#06b6d4', lo: '#164e63', glow: '#22d3ee', rune: 'drop' },
    { id: 2,  name: 'Ember Seed',     short: 'Ember',     r: 28,  pts: 8,    hi: '#fecdd3', mid: '#ef4444', lo: '#7f1d1d', glow: '#f87171', rune: 'flame' },
    { id: 3,  name: 'Leaf Core',      short: 'Leaf',      r: 34,  pts: 16,   hi: '#d1fae5', mid: '#10b981', lo: '#064e3b', glow: '#34d399', rune: 'leaf' },
    { id: 4,  name: 'Frost Pearl',    short: 'Frost',     r: 41,  pts: 32,   hi: '#e0f2fe', mid: '#38bdf8', lo: '#0c4a6e', glow: '#7dd3fc', rune: 'frost' },
    { id: 5,  name: 'Volt Sphere',    short: 'Volt',      r: 49,  pts: 64,   hi: '#ede9fe', mid: '#8b5cf6', lo: '#3b0764', glow: '#a78bfa', rune: 'volt' },
    { id: 6,  name: 'Plasma Gem',     short: 'Plasma',    r: 58,  pts: 128,  hi: '#fce7f3', mid: '#ec4899', lo: '#831843', glow: '#f472b6', rune: 'gem' },
    { id: 7,  name: 'Solar Orb',      short: 'Solar',     r: 68,  pts: 256,  hi: '#fef9c3', mid: '#eab308', lo: '#713f12', glow: '#fde047', rune: 'sun' },
    { id: 8,  name: 'Lunar Halo',     short: 'Lunar',     r: 79,  pts: 512,  hi: '#f1f5f9', mid: '#6366f1', lo: '#1e1b4b', glow: '#a5b4fc', rune: 'moon' },
    { id: 9,  name: 'Nebula Star',    short: 'Nebula',    r: 91,  pts: 1024, hi: '#a5f3fc', mid: '#c084fc', lo: '#4c1d95', glow: '#e879f9', rune: 'nebula' },
    { id: 10, name: 'Supernova Core', short: 'Supernova', r: 104, pts: 2500, hi: '#ffffff', mid: '#facc15', lo: '#92400e', glow: '#fef08a', rune: 'crown' }
  ];

  /* ---------------- Chamber & Physics Constants ---------------- */
  const CHAMBER_W = 400;
  const CHAMBER_H = 540;
  const WALL_PAD = 14;
  const LEFT_X = WALL_PAD;
  const RIGHT_X = CHAMBER_W - WALL_PAD;
  const FLOOR_Y = CHAMBER_H - WALL_PAD;
  const DROP_Y = 44;
  const DANGER_Y = 92;
  const DANGER_LIMIT = 2.5; // fair 2.5s warning timer
  const FIXED_DT = 1 / 120;
  const GRAVITY = 1520;
  const SOLVER_ITERS = 8;
  const CHAIN_WINDOW = 1.4;
  const DROP_COOLDOWN = 0.34;
  const SAVE_KEY = 'novadrop_save_v1';

  /* ---------------- Deterministic PRNG ---------------- */
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    s = String(s);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------- Offscreen 2.5D Orb Sprite Cache ---------------- */
  const spriteCache = [];

  function drawRune(ctx, rune, r, hi) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = Math.max(1.4, r * 0.065);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const s = r * 0.44;
    ctx.beginPath();
    if (rune === 'spark') {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = hi;
      ctx.fill();
    } else if (rune === 'drop') {
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.85, 0, s * 0.72, s * 0.95, 0, s * 0.95);
      ctx.bezierCurveTo(-s * 0.72, s * 0.95, -s * 0.85, 0, 0, -s);
      ctx.fill(); ctx.stroke();
    } else if (rune === 'flame') {
      ctx.moveTo(0, -s * 1.05);
      ctx.quadraticCurveTo(s * 0.95, -s * 0.1, s * 0.55, s * 0.75);
      ctx.quadraticCurveTo(0, s * 1.05, -s * 0.55, s * 0.75);
      ctx.quadraticCurveTo(-s * 0.95, -s * 0.1, 0, -s * 1.05);
      ctx.fill(); ctx.stroke();
    } else if (rune === 'leaf') {
      ctx.moveTo(-s * 0.75, s * 0.65);
      ctx.quadraticCurveTo(-s * 0.6, -s * 0.8, s * 0.85, -s * 0.75);
      ctx.quadraticCurveTo(s * 0.6, s * 0.8, -s * 0.75, s * 0.65);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.6, s * 0.5);
      ctx.lineTo(s * 0.45, -s * 0.45);
      ctx.stroke();
    } else if (rune === 'frost') {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2);
      ctx.stroke();
    } else if (rune === 'volt') {
      ctx.moveTo(s * 0.2, -s);
      ctx.lineTo(-s * 0.45, s * 0.05);
      ctx.lineTo(s * 0.08, s * 0.05);
      ctx.lineTo(-s * 0.22, s);
      ctx.lineTo(s * 0.48, -s * 0.12);
      ctx.lineTo(-s * 0.04, -s * 0.12);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (rune === 'gem') {
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.82, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.82, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.52);
      ctx.lineTo(s * 0.42, 0);
      ctx.lineTo(0, s * 0.52);
      ctx.lineTo(-s * 0.42, 0);
      ctx.closePath();
      ctx.stroke();
    } else if (rune === 'sun') {
      ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * s * 0.68, Math.sin(a) * s * 0.68);
        ctx.lineTo(Math.cos(a) * s * 1.05, Math.sin(a) * s * 1.05);
        ctx.stroke();
      }
    } else if (rune === 'moon') {
      ctx.arc(0, 0, s * 0.78, 0.35 * Math.PI, 1.72 * Math.PI, false);
      ctx.arc(s * 0.28, -s * 0.18, s * 0.58, 1.62 * Math.PI, 0.45 * Math.PI, true);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (rune === 'nebula') {
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        const baseA = (k * Math.PI * 2) / 3;
        for (let t = 0; t <= 12; t++) {
          const frac = t / 12;
          const a = baseA + frac * 2.2;
          const rad = frac * s * 1.05;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (t === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    } else if (rune === 'crown') {
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? s * 1.12 : s * 0.48;
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function buildOrbSprite(tierObj) {
    const scale = 2; // 2x supersampled sprite
    const pad = Math.ceil(tierObj.r * 0.34);
    const size = (tierObj.r + pad) * 2;
    const c = document.createElement('canvas');
    c.width = size * scale;
    c.height = size * scale;
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);

    const cx = size / 2;
    const cy = size / 2;
    const r = tierObj.r;

    // 1. Soft outer elemental glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r + pad);
    glow.addColorStop(0, tierObj.glow + '66');
    glow.addColorStop(1, tierObj.glow + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r + pad, 0, Math.PI * 2);
    ctx.fill();

    // 2. Main 2.5D spherical gradient (offset top-left light)
    const body = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.36, r * 0.08, cx, cy, r);
    body.addColorStop(0, tierObj.hi);
    body.addColorStop(0.42, tierObj.mid);
    body.addColorStop(0.86, tierObj.lo);
    body.addColorStop(1, '#090b1d');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // 3. Inner caustic bounce (bottom-right crystal refraction)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
    ctx.clip();

    const caustic = ctx.createRadialGradient(cx + r * 0.36, cy + r * 0.42, r * 0.05, cx + r * 0.3, cy + r * 0.36, r * 0.72);
    caustic.addColorStop(0, tierObj.hi + 'aa');
    caustic.addColorStop(0.5, tierObj.glow + '33');
    caustic.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = caustic;
    ctx.beginPath();
    ctx.arc(cx + r * 0.3, cy + r * 0.36, r * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // 4. Alchemy filigree inner ring
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(1, r * 0.035);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
    ctx.stroke();

    // 5. Elemental inner rune
    ctx.translate(cx, cy);
    drawRune(ctx, tierObj.rune, r, tierObj.hi);
    ctx.translate(-cx, -cy);

    // 6. Upper-left glossy specular highlight
    ctx.save();
    ctx.translate(cx - r * 0.3, cy - r * 0.34);
    ctx.rotate(-0.62);
    const spec = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.42);
    spec.addColorStop(0, 'rgba(255,255,255,0.92)');
    spec.addColorStop(0.55, 'rgba(255,255,255,0.28)');
    spec.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.42, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Secondary micro-glint
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.48, cy - r * 0.14, Math.max(1.3, r * 0.075), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // 7. Crisp glass rim stroke
    const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rim.addColorStop(0, 'rgba(255,255,255,0.72)');
    rim.addColorStop(0.5, tierObj.glow + '88');
    rim.addColorStop(1, 'rgba(255,255,255,0.18)');
    ctx.strokeStyle = rim;
    ctx.lineWidth = Math.max(1.2, r * 0.045);
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.6, 0, Math.PI * 2);
    ctx.stroke();

    return { canvas: c, size, pad, r };
  }

  function initSprites() {
    if (spriteCache.length) return;
    for (let i = 0; i < TIERS.length; i++) {
      spriteCache.push(buildOrbSprite(TIERS[i]));
    }
  }

  /* ---------------- Persistent Save ---------------- */
  const defaultSave = () => ({
    bestScore: 0,
    highestTier: 0,
    starlight: 0,
    runsCompleted: 0,
    settings: { sound: true, music: true, shake: true }
  });

  let save = defaultSave();
  function loadSave() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        save = Object.assign(defaultSave(), raw);
        save.settings = Object.assign({ sound: true, music: true, shake: true }, raw.settings || {});
      }
    } catch (e) {}
  }
  function persistSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  /* ---------------- DOM References ---------------- */
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const nextOrbCanvas = $('nextOrbCanvas');
  const nextOrbCtx = nextOrbCanvas.getContext('2d');
  const menuLogoCanvas = $('menuLogoCanvas');
  const menuLogoCtx = menuLogoCanvas ? menuLogoCanvas.getContext('2d') : null;

  const ui = {
    scoreVal: $('scoreVal'),
    bestVal: $('bestVal'),
    starlightVal: $('starlightVal'),
    modeBadge: $('modeBadge'),
    chainBadge: $('chainBadge'),
    nextOrbName: $('nextOrbName'),
    evoStrip: $('evoStrip'),
    hintPill: $('hintPill'),
    menuScreen: $('menuScreen'),
    menuBestScore: $('menuBestScore'),
    menuHighestOrb: $('menuHighestOrb'),
    menuStarlight: $('menuStarlight'),
    pauseScreen: $('pauseScreen'),
    reviveScreen: $('reviveScreen'),
    reviveTimerFill: $('reviveTimerFill'),
    gameOverScreen: $('gameOverScreen'),
    goTitle: $('goTitle'),
    newBest: $('newBest'),
    goScore: $('goScore'),
    goOrb: $('goOrb'),
    goChain: $('goChain'),
    goMerges: $('goMerges'),
    goStarlight: $('goStarlight'),
    goDoubled: $('goDoubled'),
    goLeague: $('goLeague'),
    doubleBtn: $('doubleBtn'),
    settingsScreen: $('settingsScreen'),
    soundToggle: $('soundToggle'),
    musicToggle: $('musicToggle'),
    shakeToggle: $('shakeToggle'),
    pauseSoundBtn: $('pauseSoundBtn'),
    pauseMusicBtn: $('pauseMusicBtn'),
    consentInfo: $('consentInfo'),
    btnShake: $('btnShake'),
    btnVaporize: $('btnVaporize'),
    btnSwap: $('btnSwap')
  };

  /* ---------------- Game State ---------------- */
  const state = {
    screen: 'menu', // menu | playing | paused | revive | gameover
    mode: 'classic', // classic | daily
    dailySeed: null,
    rng: Math.random,
    orbs: [],
    particles: [],
    rings: [],
    popups: [],
    nextId: 1,
    aimX: CHAMBER_W / 2,
    dragging: false,
    currentTier: 0,
    nextTier: 1,
    dropTimer: 0,
    score: 0,
    runHighestTier: 0,
    merges: 0,
    chainCount: 0,
    chainTimer: 0,
    maxChain: 1,
    dangerTimer: 0,
    lastWarnPulse: 0,
    reviveUsed: false,
    reviveCountdown: 0,
    runStarlight: 0,
    starlightDoubled: false,
    shakeTime: 0,
    shakeMag: 0,
    hintHidden: false,
    time: 0,
    lastFrame: 0,
    accum: 0,
    // Render viewport transform (logical chamber -> canvas CSS px)
    view: { scale: 1, ox: 0, oy: 0, cw: 400, ch: 540 }
  };

  let sc = null; // SocialCompetitive instance
  let evoItems = [];

  /* ---------------- Orb Generation (Balanced Suika Curve) ---------------- */
  function rollDropTier() {
    // Only drop Tiers 0..4 (Spark Mote -> Frost Pearl), weighted toward lower tiers
    const r = state.rng();
    const maxDrop = Math.min(4, Math.max(2, state.runHighestTier));
    if (maxDrop <= 2) {
      if (r < 0.45) return 0;
      if (r < 0.80) return 1;
      return 2;
    }
    if (maxDrop === 3) {
      if (r < 0.34) return 0;
      if (r < 0.64) return 1;
      if (r < 0.86) return 2;
      return 3;
    }
    if (r < 0.28) return 0;
    if (r < 0.54) return 1;
    if (r < 0.75) return 2;
    if (r < 0.90) return 3;
    return 4;
  }

  function createOrb(tier, x, y, vx, vy, fromMerge) {
    const t = TIERS[tier];
    return {
      id: state.nextId++,
      tier,
      x,
      y,
      vx: vx || 0,
      vy: vy || 0,
      r: t.r,
      mass: t.r * t.r * 0.01,
      angle: state.rng() * Math.PI * 2,
      omega: 0,
      age: fromMerge ? 0.6 : 0,
      sx: fromMerge ? 1.24 : 1.08,
      sy: fromMerge ? 0.78 : 0.92,
      merged: false
    };
  }

  /* ---------------- Particles, Shockwaves, Floating Popups ---------------- */
  function spawnMergeFX(x, y, tier, points, chain) {
    const t = TIERS[tier];
    state.rings.push({
      x, y,
      r: t.r * 0.5,
      maxR: t.r * 2.5 + (chain > 1 ? 26 : 0),
      color: t.glow,
      life: 0.42,
      maxLife: 0.42
    });

    const count = Math.min(30, 14 + tier * 2 + (chain > 1 ? 6 : 0));
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 90 + Math.random() * (170 + tier * 16);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        size: 2.5 + Math.random() * 4.2,
        color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? t.hi : t.glow),
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        diamond: i % 2 === 0
      });
    }

    const label = chain >= 5 ? ('COSMIC x5 · +' + points)
      : (chain > 1 ? ('x' + chain + ' · +' + points) : ('+' + points));
    state.popups.push({
      x: Math.max(LEFT_X + 74, Math.min(RIGHT_X - 74, x)),
      y: y - t.r * 0.4,
      text: label,
      color: chain >= 3 ? '#fef08a' : t.hi,
      scale: chain >= 3 ? 1.25 : 1,
      life: 0.95,
      maxLife: 0.95
    });

    if (save.settings.shake) {
      state.shakeTime = Math.max(state.shakeTime, 0.12 + tier * 0.015);
      state.shakeMag = Math.max(state.shakeMag, 2.5 + tier * 0.7 + (chain - 1) * 1.1);
    }
  }

  function spawnSparkBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      state.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        size: 2 + Math.random() * 3.5,
        color,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
        diamond: true
      });
    }
  }

  /* ---------------- Evolution Strip & Next Orb UI ---------------- */
  function buildEvoStrip() {
    ui.evoStrip.innerHTML = '';
    evoItems = [];
    for (let i = 0; i < TIERS.length; i++) {
      const t = TIERS[i];
      const item = document.createElement('div');
      item.className = 'evo-item';
      item.title = t.name + ' (' + t.pts + ' pts)';

      const mc = document.createElement('canvas');
      mc.width = 48;
      mc.height = 48;
      const mctx = mc.getContext('2d');
      const sp = spriteCache[i];
      mctx.drawImage(sp.canvas, 0, 0, sp.canvas.width, sp.canvas.height, 2, 2, 44, 44);

      const lbl = document.createElement('span');
      lbl.className = 'evo-label';
      lbl.innerHTML = '<span>' + t.short + '</span><small>' + t.pts + '</small>';

      item.appendChild(mc);
      item.appendChild(lbl);
      ui.evoStrip.appendChild(item);
      evoItems.push(item);
    }
    updateEvoStrip();
  }

  function updateEvoStrip() {
    const unlockedMax = Math.max(save.highestTier, state.runHighestTier);
    for (let i = 0; i < evoItems.length; i++) {
      const el = evoItems[i];
      el.classList.toggle('locked', i > unlockedMax);
      el.classList.toggle('highest', i === state.runHighestTier);
    }
  }

  function renderNextPreview() {
    const t = TIERS[state.nextTier];
    const sp = spriteCache[state.nextTier];
    nextOrbCtx.clearRect(0, 0, nextOrbCanvas.width, nextOrbCanvas.height);
    if (sp) {
      const pad = 8;
      const s = nextOrbCanvas.width - pad * 2;
      nextOrbCtx.drawImage(sp.canvas, 0, 0, sp.canvas.width, sp.canvas.height, pad, pad, s, s);
    }
    if (ui.nextOrbName) ui.nextOrbName.textContent = t.name;
  }

  function renderMenuLogo(time) {
    if (!menuLogoCtx || state.screen !== 'menu') return;
    const w = menuLogoCanvas.width, h = menuLogoCanvas.height;
    menuLogoCtx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;

    // Orbiting golden rings around Supernova Core
    menuLogoCtx.save();
    menuLogoCtx.translate(cx, cy);
    menuLogoCtx.rotate(time * 0.45);
    menuLogoCtx.strokeStyle = 'rgba(246, 202, 107, 0.55)';
    menuLogoCtx.lineWidth = 2.5;
    menuLogoCtx.beginPath();
    menuLogoCtx.ellipse(0, 0, 68, 26, 0.3, 0, Math.PI * 2);
    menuLogoCtx.stroke();
    menuLogoCtx.strokeStyle = 'rgba(92, 230, 255, 0.55)';
    menuLogoCtx.beginPath();
    menuLogoCtx.ellipse(0, 0, 68, 26, -0.85, 0, Math.PI * 2);
    menuLogoCtx.stroke();
    menuLogoCtx.restore();

    const sp = spriteCache[10];
    const s = 104 + Math.sin(time * 2.4) * 3;
    menuLogoCtx.drawImage(sp.canvas, 0, 0, sp.canvas.width, sp.canvas.height, cx - s / 2, cy - s / 2, s, s);
  }

  function updateHUD() {
    ui.scoreVal.textContent = state.score.toLocaleString();
    ui.bestVal.textContent = Math.max(save.bestScore, state.score).toLocaleString();
    ui.starlightVal.textContent = save.starlight.toLocaleString();
    ui.modeBadge.classList.toggle('hidden', state.mode !== 'daily');

    if (state.chainCount >= 2 && state.chainTimer > 0) {
      ui.chainBadge.classList.remove('hidden');
      ui.chainBadge.textContent = state.chainCount >= 5 ? 'COSMIC x5' : ('x' + state.chainCount);
    } else {
      ui.chainBadge.classList.add('hidden');
    }
  }

  function updateMenuStats() {
    ui.menuBestScore.textContent = save.bestScore.toLocaleString();
    ui.menuHighestOrb.textContent = TIERS[save.highestTier].name;
    ui.menuStarlight.textContent = save.starlight.toLocaleString();
  }

  /* ---------------- Canvas Sizing & Coordinate Mapping ---------------- */
  function resizeCanvas() {
    const wrap = $('chamberWrap');
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const cw = Math.max(200, Math.floor(rect.width));
    const ch = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);

    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padX = 8;
    const padY = 6;
    const scale = Math.min((cw - padX * 2) / CHAMBER_W, (ch - padY * 2) / CHAMBER_H);
    const ox = (cw - CHAMBER_W * scale) / 2;
    const oy = (ch - CHAMBER_H * scale) / 2;
    state.view = { scale, ox, oy, cw, ch };
  }

  function clientToChamberX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const cx = (localX - state.view.ox) / state.view.scale;
    const r = TIERS[state.currentTier].r;
    return Math.max(LEFT_X + r + 2, Math.min(RIGHT_X - r - 2, cx));
  }

  /* ---------------- Run Lifecycle ---------------- */
  function startRun(mode, dailySeed) {
    state.mode = mode === 'daily' ? 'daily' : 'classic';
    state.dailySeed = dailySeed || null;
    state.rng = state.mode === 'daily'
      ? mulberry32(hashStr('novadrop:' + (dailySeed || new Date().toISOString().slice(0, 10))))
      : Math.random;

    state.orbs = [];
    state.particles = [];
    state.rings = [];
    state.popups = [];
    state.score = 0;
    state.runHighestTier = 0;
    state.merges = 0;
    state.chainCount = 0;
    state.chainTimer = 0;
    state.maxChain = 1;
    state.dangerTimer = 0;
    state.reviveUsed = false;
    state.starlightDoubled = false;
    state.dropTimer = 0;
    state.aimX = CHAMBER_W / 2;
    state.dragging = false;
    state.hintHidden = false;
    ui.hintPill.classList.remove('fade');

    state.currentTier = rollDropTier();
    state.nextTier = rollDropTier();

    hideAllScreens();
    state.screen = 'playing';
    resizeCanvas();
    renderNextPreview();
    updateEvoStrip();
    updateHUD();
  }

  function hideAllScreens() {
    ui.menuScreen.classList.add('hidden');
    ui.pauseScreen.classList.add('hidden');
    ui.reviveScreen.classList.add('hidden');
    ui.gameOverScreen.classList.add('hidden');
    ui.settingsScreen.classList.add('hidden');
  }

  function dropCurrentOrb(customX) {
    if (state.screen !== 'playing' || state.dropTimer > 0) return;
    const t = TIERS[state.currentTier];
    const x = Math.max(
      LEFT_X + t.r + 2,
      Math.min(RIGHT_X - t.r - 2, typeof customX === 'number' ? customX : state.aimX)
    );
    // Tiny deterministic micro-jitter prevents perfectly vertical infinite towers
    const jitter = (state.rng() - 0.5) * 1.6;
    const orb = createOrb(state.currentTier, x + jitter, DROP_Y, 0, 45, false);
    state.orbs.push(orb);
    state.dropTimer = DROP_COOLDOWN;

    if (!state.hintHidden) {
      state.hintHidden = true;
      ui.hintPill.classList.add('fade');
    }

    if (window.AudioFX) AudioFX.drop();

    state.currentTier = state.nextTier;
    state.nextTier = rollDropTier();
    // Clamp aimX for the new orb's radius
    const nr = TIERS[state.currentTier].r;
    state.aimX = Math.max(LEFT_X + nr + 2, Math.min(RIGHT_X - nr - 2, state.aimX));
    renderNextPreview();
  }

  /* ---------------- Physics Step (Fixed Timestep) ---------------- */
  function stepPhysics(dt) {
    const orbs = state.orbs;
    const n = orbs.length;

    // 1. Integrate forces & spring squash-stretch
    for (let i = 0; i < n; i++) {
      const o = orbs[i];
      o.age += dt;
      o.vy += GRAVITY * dt;
      o.vx *= 0.9965;
      o.vy *= 0.9985;
      o.omega *= 0.985;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.angle += o.omega * dt;

      // Return squash/stretch smoothly to 1
      o.sx += (1 - o.sx) * Math.min(1, dt * 16);
      o.sy += (1 - o.sy) * Math.min(1, dt * 16);
    }

    // 2. Multi-iteration rigid-body collision solver
    const pendingMerges = [];
    for (let iter = 0; iter < SOLVER_ITERS; iter++) {
      // Wall & floor constraints
      for (let i = 0; i < n; i++) {
        const o = orbs[i];
        if (o.x - o.r < LEFT_X) {
          o.x = LEFT_X + o.r;
          if (o.vx < 0) {
            if (iter === 0 && Math.abs(o.vx) > 90 && window.AudioFX) AudioFX.tap(Math.abs(o.vx));
            o.vx = -o.vx * 0.22;
            o.omega += o.vy * 0.008;
          }
        } else if (o.x + o.r > RIGHT_X) {
          o.x = RIGHT_X - o.r;
          if (o.vx > 0) {
            if (iter === 0 && Math.abs(o.vx) > 90 && window.AudioFX) AudioFX.tap(Math.abs(o.vx));
            o.vx = -o.vx * 0.22;
            o.omega -= o.vy * 0.008;
          }
        }
        if (o.y + o.r > FLOOR_Y) {
          o.y = FLOOR_Y - o.r;
          if (o.vy > 0) {
            if (iter === 0 && o.vy > 130) {
              o.sx = 1.1; o.sy = 0.9;
              if (window.AudioFX) AudioFX.tap(o.vy);
            }
            o.vy = -o.vy * 0.18;
            if (Math.abs(o.vy) < 18) o.vy = 0;
            // Rolling friction on floor
            o.vx *= 0.96;
            o.omega = o.vx / Math.max(12, o.r);
          }
        }
      }

      // Circle-circle collisions
      for (let i = 0; i < n; i++) {
        const a = orbs[i];
        if (a.merged) continue;
        for (let j = i + 1; j < n; j++) {
          const b = orbs[j];
          if (b.merged) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r;
          const d2 = dx * dx + dy * dy;

          if (d2 < minDist * minDist) {
            // Identical tiers touching -> queue merge!
            if (a.tier === b.tier) {
              a.merged = true;
              b.merged = true;
              pendingMerges.push([a, b]);
              continue;
            }

            const dist = Math.sqrt(d2) || 0.0001;
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;

            // Mass-weighted positional separation (Baumgarte)
            const invA = 1 / a.mass;
            const invB = 1 / b.mass;
            const invSum = invA + invB;
            const corr = overlap * 0.82 / invSum;
            a.x -= nx * corr * invA;
            a.y -= ny * corr * invA;
            b.x += nx * corr * invB;
            b.y += ny * corr * invB;

            // Normal impulse
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const e = Math.abs(vn) < 30 ? 0.0 : 0.18;
              const jImp = -(1 + e) * vn / invSum;
              a.vx -= jImp * nx * invA;
              a.vy -= jImp * ny * invA;
              b.vx += jImp * nx * invB;
              b.vy += jImp * ny * invB;

              // Tangential rolling friction
              const tx = -ny, ty = nx;
              const vt = rvx * tx + rvy * ty;
              const jt = -vt * 0.14 / invSum;
              a.vx -= jt * tx * invA;
              a.vy -= jt * ty * invA;
              b.vx += jt * tx * invB;
              b.vy += jt * ty * invB;
              a.omega -= (jt / a.r) * 0.15;
              b.omega += (jt / b.r) * 0.15;

              if (iter === 0 && Math.abs(vn) > 150 && window.AudioFX) {
                AudioFX.tap(Math.abs(vn));
              }
            }
          }
        }
      }
    }

    // 3. Process merges
    if (pendingMerges.length) {
      for (let k = 0; k < pendingMerges.length; k++) {
        const [a, b] = pendingMerges[k];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const mvx = (a.vx + b.vx) * 0.35;
        const mvy = Math.min(-60, (a.vy + b.vy) * 0.35 - 45);

        state.merges++;
        if (state.chainTimer > 0) {
          state.chainCount = Math.min(5, state.chainCount + 1);
        } else {
          state.chainCount = 1;
        }
        state.chainTimer = CHAIN_WINDOW;
        if (state.chainCount > state.maxChain) state.maxChain = state.chainCount;

        if (a.tier < TIERS.length - 1) {
          const nextTier = a.tier + 1;
          const nt = TIERS[nextTier];
          const clampedX = Math.max(LEFT_X + nt.r + 1, Math.min(RIGHT_X - nt.r - 1, mx));
          const clampedY = Math.min(FLOOR_Y - nt.r - 1, my);
          const fused = createOrb(nextTier, clampedX, clampedY, mvx, mvy, true);
          state.orbs.push(fused);

          const pts = nt.pts * state.chainCount;
          state.score += pts;

          if (nextTier > state.runHighestTier) {
            state.runHighestTier = nextTier;
            if (nextTier > save.highestTier) {
              save.highestTier = nextTier;
              persistSave();
            }
            updateEvoStrip();
          }

          spawnMergeFX(clampedX, clampedY, nextTier, pts, state.chainCount);
          if (window.AudioFX) AudioFX.merge(nextTier, state.chainCount);
        } else {
          // Two Supernova Cores collide -> Supernova Detonation!
          const pts = 5000 * state.chainCount;
          state.score += pts;
          spawnMergeFX(mx, my, 10, pts, state.chainCount);
          if (window.AudioFX) AudioFX.merge(10, 5);
        }
      }

      // Remove merged source orbs
      state.orbs = state.orbs.filter(o => !o.merged);

      if (state.score > save.bestScore) {
        save.bestScore = state.score;
      }
      updateHUD();
    }
  }

  /* ---------------- Update Loop ---------------- */
  function update(dt) {
    state.time += dt;

    if (state.screen === 'menu') {
      renderMenuLogo(state.time);
      return;
    }

    if (state.screen === 'revive') {
      state.reviveCountdown -= dt;
      const pct = Math.max(0, state.reviveCountdown / 8) * 100;
      ui.reviveTimerFill.style.width = pct.toFixed(1) + '%';
      if (state.reviveCountdown <= 0) {
        finishGameOver();
      }
      return;
    }

    if (state.screen !== 'playing') return;

    if (state.dropTimer > 0) state.dropTimer = Math.max(0, state.dropTimer - dt);

    if (state.chainTimer > 0) {
      state.chainTimer -= dt;
      if (state.chainTimer <= 0) {
        state.chainCount = 0;
        updateHUD();
      }
    }

    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
    }

    // Fixed-timestep physics accumulator (max 4 substeps per frame)
    state.accum = Math.min(0.05, state.accum + dt);
    let steps = 0;
    while (state.accum >= FIXED_DT && steps < 4) {
      stepPhysics(FIXED_DT);
      state.accum -= FIXED_DT;
      steps++;
    }

    // Update particles, rings, popups
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) { state.particles.splice(i, 1); continue; }
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = state.rings.length - 1; i >= 0; i--) {
      const r = state.rings[i];
      r.life -= dt;
      if (r.life <= 0) { state.rings.splice(i, 1); continue; }
      const prog = 1 - r.life / r.maxLife;
      r.r = r.maxR * (0.25 + 0.75 * prog);
    }
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) { state.popups.splice(i, 1); continue; }
      pop.y -= 36 * dt;
    }

    // Check Danger Line overflow (fair 1.3s grace period for newly dropped orbs)
    let breaching = false;
    for (let i = 0; i < state.orbs.length; i++) {
      const o = state.orbs[i];
      if (o.age > 1.3 && (o.y - o.r) < DANGER_Y) {
        breaching = true;
        break;
      }
    }

    if (breaching) {
      state.dangerTimer += dt;
      if (state.time - state.lastWarnPulse > 0.55) {
        state.lastWarnPulse = state.time;
        if (window.AudioFX) AudioFX.warn();
      }
      if (state.dangerTimer >= DANGER_LIMIT) {
        triggerOverflow();
      }
    } else if (state.dangerTimer > 0) {
      state.dangerTimer = Math.max(0, state.dangerTimer - dt * 1.8);
    }
  }

  /* ---------------- Overflow -> Second Chance Revive / Game Over ---------------- */
  function triggerOverflow() {
    if (!state.reviveUsed && state.score >= 20) {
      state.screen = 'revive';
      state.reviveCountdown = 8.0;
      ui.reviveTimerFill.style.width = '100%';
      ui.reviveScreen.classList.remove('hidden');
      return;
    }
    finishGameOver();
  }

  function applySecondChanceRevive() {
    state.reviveUsed = true;
    state.dangerTimer = 0;
    // Clear top 35% of orbs by vertical position (highest orbs first)
    const sorted = state.orbs.slice().sort((a, b) => a.y - b.y);
    const removeCount = Math.max(2, Math.ceil(sorted.length * 0.35));
    const toRemove = new Set(sorted.slice(0, removeCount).map(o => o.id));
    for (const o of state.orbs) {
      if (toRemove.has(o.id)) {
        spawnSparkBurst(o.x, o.y, TIERS[o.tier].glow, 14);
      }
    }
    state.orbs = state.orbs.filter(o => !toRemove.has(o.id));
    ui.reviveScreen.classList.add('hidden');
    state.screen = 'playing';
    if (window.AudioFX) AudioFX.power('vaporize');
  }

  function finishGameOver() {
    state.screen = 'gameover';
    ui.reviveScreen.classList.add('hidden');

    const prevBest = save.bestScore;
    const isNewBest = state.score > 0 && state.score >= prevBest;
    if (state.score > save.bestScore) save.bestScore = state.score;
    save.runsCompleted = (save.runsCompleted || 0) + 1;

    const earned = Math.max(5, Math.round(state.score / 25) + state.runHighestTier * 4);
    state.runStarlight = earned;
    save.starlight += earned;
    persistSave();

    ui.goTitle.textContent = state.mode === 'daily' ? 'DAILY ALCHEMY DONE' : 'ALCHEMY COMPLETE';
    ui.newBest.classList.toggle('hidden', !isNewBest);
    ui.goScore.textContent = state.score.toLocaleString();
    ui.goOrb.textContent = TIERS[state.runHighestTier].name;
    ui.goChain.textContent = 'x' + state.maxChain;
    ui.goMerges.textContent = String(state.merges);
    ui.goStarlight.textContent = String(earned);
    ui.goDoubled.classList.add('hidden');
    ui.doubleBtn.disabled = false;
    ui.doubleBtn.classList.remove('hidden');

    // Feed Weekly League & Daily Challenge
    ui.goLeague.classList.add('hidden');
    if (sc) {
      try {
        const res = sc.reportScore({ score: state.score, mode: state.mode });
        if (state.mode === 'daily') sc.completeDaily(state.score);
        if (res && res.rank) {
          ui.goLeague.textContent = 'Weekly League: #' + res.rank + ' (' + (res.tierName || 'League') + ')';
          ui.goLeague.classList.remove('hidden');
        }
      } catch (e) {}
    }

    updateHUD();
    updateMenuStats();
    ui.gameOverScreen.classList.remove('hidden');
    if (window.AudioFX) AudioFX.gameover();
  }

  /* ---------------- Power-Ups (Rewarded Ad Placements) ---------------- */
  async function usePowerShake() {
    if (state.screen !== 'playing' || !state.orbs.length) return;
    const res = await AdManager.showRewarded('shake');
    if (!res.rewarded) return;
    for (const o of state.orbs) {
      o.vx += (Math.random() - 0.5) * 340;
      o.vy -= 180 + Math.random() * 160;
      o.omega += (Math.random() - 0.5) * 8;
    }
    state.shakeTime = 0.35;
    state.shakeMag = 7;
    if (window.AudioFX) AudioFX.power('shake');
  }

  async function usePowerVaporize() {
    if (state.screen !== 'playing' || !state.orbs.length) return;
    const res = await AdManager.showRewarded('vaporize');
    if (!res.rewarded) return;
    let targets = state.orbs.filter(o => o.tier <= 1);
    if (!targets.length) {
      // Guarantee value: clear up to 2 smallest orbs
      targets = state.orbs.slice().sort((a, b) => a.tier - b.tier).slice(0, 2);
    }
    const ids = new Set(targets.map(o => o.id));
    for (const o of targets) {
      spawnSparkBurst(o.x, o.y, TIERS[o.tier].glow, 16);
    }
    state.orbs = state.orbs.filter(o => !ids.has(o.id));
    state.dangerTimer = Math.max(0, state.dangerTimer - 1.2);
    if (window.AudioFX) AudioFX.power('vaporize');
  }

  async function usePowerSwap() {
    if (state.screen !== 'playing') return;
    const res = await AdManager.showRewarded('swap');
    if (!res.rewarded) return;
    // Choose a helpful tier different from currentTier (prefer matching a top orb if tier <= 4)
    let bestTier = (state.currentTier + 1) % 5;
    const topOrbs = state.orbs.filter(o => o.tier <= 4).sort((a, b) => a.y - b.y);
    for (const o of topOrbs) {
      if (o.tier !== state.currentTier) { bestTier = o.tier; break; }
    }
    state.currentTier = bestTier;
    const r = TIERS[state.currentTier].r;
    state.aimX = Math.max(LEFT_X + r + 2, Math.min(RIGHT_X - r - 2, state.aimX));
    spawnSparkBurst(state.aimX, DROP_Y, TIERS[state.currentTier].glow, 14);
    if (window.AudioFX) AudioFX.power('swap');
  }

  /* ---------------- Render 2.5D Celestial Alchemy Chamber ---------------- */
  function render() {
    const { scale, ox, oy, cw, ch } = state.view;
    ctx.clearRect(0, 0, cw, ch);

    ctx.save();
    let sx = 0, sy = 0;
    if (state.shakeTime > 0 && save.settings.shake) {
      const m = state.shakeMag * (state.shakeTime / 0.25);
      sx = (Math.random() - 0.5) * m;
      sy = (Math.random() - 0.5) * m;
    }
    ctx.translate(ox + sx, oy + sy);
    ctx.scale(scale, scale);

    // 1. Beveled Glass Vessel Interior
    const vesselTop = 64;
    const vx = LEFT_X - 4;
    const vw = (RIGHT_X - LEFT_X) + 8;
    const vh = (FLOOR_Y - vesselTop) + 6;

    const glassBg = ctx.createLinearGradient(0, vesselTop, 0, FLOOR_Y);
    glassBg.addColorStop(0, 'rgba(14, 18, 48, 0.58)');
    glassBg.addColorStop(0.55, 'rgba(10, 13, 36, 0.72)');
    glassBg.addColorStop(1, 'rgba(18, 22, 56, 0.84)');

    ctx.save();
    roundRectPath(ctx, vx, vesselTop, vw, vh, 18);
    ctx.fillStyle = glassBg;
    ctx.fill();

    // Subtle astrolabe watermark rings inside glass
    ctx.clip();
    ctx.strokeStyle = 'rgba(246, 202, 107, 0.08)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(CHAMBER_W / 2, CHAMBER_H * 0.58, 128, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CHAMBER_W / 2, CHAMBER_H * 0.58, 86, 0, Math.PI * 2);
    ctx.stroke();

    // Left/Right glass sheen highlights
    const leftSheen = ctx.createLinearGradient(vx, 0, vx + 24, 0);
    leftSheen.addColorStop(0, 'rgba(170, 225, 255, 0.16)');
    leftSheen.addColorStop(1, 'rgba(170, 225, 255, 0)');
    ctx.fillStyle = leftSheen;
    ctx.fillRect(vx, vesselTop, 24, vh);

    const rightSheen = ctx.createLinearGradient(vx + vw - 20, 0, vx + vw, 0);
    rightSheen.addColorStop(0, 'rgba(246, 202, 107, 0)');
    rightSheen.addColorStop(1, 'rgba(246, 202, 107, 0.14)');
    ctx.fillStyle = rightSheen;
    ctx.fillRect(vx + vw - 20, vesselTop, 20, vh);
    ctx.restore();

    // 2. Danger Line (glowing dashed red-gold)
    const dangerRatio = Math.min(1, state.dangerTimer / DANGER_LIMIT);
    const pulse = dangerRatio > 0 ? (0.55 + 0.45 * Math.sin(state.time * 12)) : 0.42;
    ctx.save();
    ctx.strokeStyle = dangerRatio > 0
      ? ('rgba(255, 86, 104, ' + (0.5 + 0.5 * pulse).toFixed(2) + ')')
      : 'rgba(246, 202, 107, 0.36)';
    ctx.lineWidth = dangerRatio > 0 ? 2.4 : 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(LEFT_X + 4, DANGER_Y);
    ctx.lineTo(RIGHT_X - 4, DANGER_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    if (dangerRatio > 0) {
      // Warning fill bar above danger line
      const barW = (RIGHT_X - LEFT_X - 24) * dangerRatio;
      ctx.fillStyle = 'rgba(255, 86, 104, 0.85)';
      ctx.fillRect(LEFT_X + 12, DANGER_Y - 6, barW, 3);
      ctx.fillStyle = '#ff9aa6';
      ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('OVERFLOW ' + Math.max(0, DANGER_LIMIT - state.dangerTimer).toFixed(1) + 's', RIGHT_X - 10, DANGER_Y - 10);
    }
    ctx.restore();

    // 3. Aiming Laser Guide & Held Orb
    if (state.screen === 'playing' && state.dropTimer <= 0) {
      const curTier = TIERS[state.currentTier];
      const ax = state.aimX;

      // Raycast down to nearest orb or floor for crisp drop guide
      let endY = FLOOR_Y;
      for (let i = 0; i < state.orbs.length; i++) {
        const o = state.orbs[i];
        const dx = Math.abs(o.x - ax);
        const sumR = o.r + curTier.r;
        if (dx < sumR) {
          const hitY = o.y - Math.sqrt(sumR * sumR - dx * dx);
          if (hitY < endY && hitY > DROP_Y) endY = hitY;
        }
      }

      ctx.save();
      const guideGrad = ctx.createLinearGradient(0, DROP_Y, 0, endY);
      guideGrad.addColorStop(0, curTier.glow + 'cc');
      guideGrad.addColorStop(1, curTier.glow + '18');
      ctx.strokeStyle = guideGrad;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(ax, DROP_Y + curTier.r * 0.5);
      ctx.lineTo(ax, endY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle landing ring
      ctx.strokeStyle = curTier.glow + '44';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(ax, endY, curTier.r * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Held orb at top rail
      drawOrbVisual(curTier.id, ax, DROP_Y, 0, 1, 1);
    }

    // 4. All Active Physics Orbs
    for (let i = 0; i < state.orbs.length; i++) {
      const o = state.orbs[i];
      drawOrbVisual(o.tier, o.x, o.y, o.angle, o.sx, o.sy);
    }

    // 5. Radial Shockwaves
    for (let i = 0; i < state.rings.length; i++) {
      const r = state.rings[i];
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = 3.5 * alpha + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Stardust Particles
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      if (p.diamond) {
        ctx.rotate(Math.PI / 4);
        const s = p.size * (0.5 + 0.5 * alpha);
        ctx.fillRect(-s / 2, -s / 2, s, s);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7. Ornate Beveled Gold Vessel Frame (drawn over orb edges for crisp depth)
    const goldGrad = ctx.createLinearGradient(vx, vesselTop, vx + vw, FLOOR_Y);
    goldGrad.addColorStop(0, '#fde6a2');
    goldGrad.addColorStop(0.35, '#d49a3a');
    goldGrad.addColorStop(0.7, '#f8d377');
    goldGrad.addColorStop(1, '#9a6820');

    ctx.save();
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(vx, vesselTop);
    ctx.lineTo(vx, vesselTop + vh - 18);
    ctx.quadraticCurveTo(vx, vesselTop + vh, vx + 18, vesselTop + vh);
    ctx.lineTo(vx + vw - 18, vesselTop + vh);
    ctx.quadraticCurveTo(vx + vw, vesselTop + vh, vx + vw, vesselTop + vh - 18);
    ctx.lineTo(vx + vw, vesselTop);
    ctx.stroke();

    // Glowing gold corner finials at vessel rim
    [vx, vx + vw].forEach(fx => {
      ctx.fillStyle = '#fde6a2';
      ctx.beginPath();
      ctx.arc(fx, vesselTop, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // 8. Floating Score & Chain Popups
    for (let i = 0; i < state.popups.length; i++) {
      const pop = state.popups[i];
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 ' + Math.round(16 * pop.scale) + 'px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(7, 8, 22, 0.85)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawOrbVisual(tier, x, y, angle, sx, sy) {
    const sp = spriteCache[tier];
    if (!sp) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);

    // Animated orbiting rings for Tier 8-10 (Lunar Halo, Nebula Star, Supernova Core)
    if (tier >= 8) {
      ctx.save();
      ctx.rotate(state.time * (tier === 10 ? 1.1 : 0.65));
      ctx.strokeStyle = tier === 10 ? 'rgba(254, 240, 138, 0.72)' : (TIERS[tier].glow + '88');
      ctx.lineWidth = tier === 10 ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, sp.r * 1.18, sp.r * 0.42, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      if (tier === 10) {
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.65)';
        ctx.beginPath();
        ctx.ellipse(0, 0, sp.r * 1.18, sp.r * 0.42, -0.75, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.rotate(angle);
    const half = sp.size / 2;
    ctx.drawImage(sp.canvas, 0, 0, sp.canvas.width, sp.canvas.height, -half, -half, sp.size, sp.size);
    ctx.restore();
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  /* ---------------- Main Loop ---------------- */
  function loop(ts) {
    if (!state.lastFrame) state.lastFrame = ts;
    const dt = Math.min(0.05, (ts - state.lastFrame) / 1000);
    state.lastFrame = ts;

    update(dt);
    if (state.screen !== 'menu') render();

    requestAnimationFrame(loop);
  }

  /* ---------------- Input Handling ---------------- */
  function bindInputs() {
    const onPointerDown = (e) => {
      if (window.AudioFX) AudioFX.unlock();
      if (state.screen !== 'playing') return;
      state.dragging = true;
      state.aimX = clientToChamberX(e.clientX);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    };
    const onPointerMove = (e) => {
      if (state.screen !== 'playing') return;
      if (state.dragging || e.pointerType === 'mouse') {
        state.aimX = clientToChamberX(e.clientX);
      }
    };
    const onPointerUp = (e) => {
      if (state.screen !== 'playing' || !state.dragging) return;
      state.dragging = false;
      state.aimX = clientToChamberX(e.clientX);
      dropCurrentOrb(state.aimX);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', () => { state.dragging = false; });

    // Keyboard support for accessibility / desktop testing
    window.addEventListener('keydown', (e) => {
      if (state.screen !== 'playing') return;
      if (e.key === 'ArrowLeft') state.aimX = Math.max(LEFT_X + TIERS[state.currentTier].r + 2, state.aimX - 18);
      if (e.key === 'ArrowRight') state.aimX = Math.min(RIGHT_X - TIERS[state.currentTier].r - 2, state.aimX + 18);
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); dropCurrentOrb(state.aimX); }
    });

    // Menu buttons
    $('playBtn').addEventListener('click', () => {
      if (window.AudioFX) { AudioFX.unlock(); AudioFX.click(); }
      startRun('classic');
    });
    $('dailyBtn').addEventListener('click', () => {
      if (window.AudioFX) { AudioFX.unlock(); AudioFX.click(); }
      if (sc) sc.openModal('daily');
      else startRun('daily', new Date().toISOString().slice(0, 10));
    });
    $('btn-trophy').addEventListener('click', () => {
      if (window.AudioFX) { AudioFX.unlock(); AudioFX.click(); }
      if (sc) sc.openModal('league');
    });
    $('hudTrophyBtn').addEventListener('click', () => {
      if (window.AudioFX) { AudioFX.unlock(); AudioFX.click(); }
      if (sc) sc.openModal('league');
    });
    $('menuSettingsBtn').addEventListener('click', () => openSettings('menu'));

    // Pause
    $('pauseBtn').addEventListener('click', () => {
      if (state.screen !== 'playing') return;
      if (window.AudioFX) AudioFX.click();
      state.screen = 'paused';
      syncSettingsUI();
      ui.pauseScreen.classList.remove('hidden');
    });
    $('resumeBtn').addEventListener('click', () => {
      if (window.AudioFX) AudioFX.click();
      ui.pauseScreen.classList.add('hidden');
      state.screen = 'playing';
    });
    $('restartBtn').addEventListener('click', () => {
      if (window.AudioFX) AudioFX.click();
      startRun(state.mode, state.dailySeed);
    });
    $('pauseSettingsBtn').addEventListener('click', () => openSettings('paused'));
    $('quitBtn').addEventListener('click', () => {
      if (window.AudioFX) AudioFX.click();
      hideAllScreens();
      state.screen = 'menu';
      updateMenuStats();
      ui.menuScreen.classList.remove('hidden');
    });
    ui.pauseSoundBtn.addEventListener('click', () => toggleSetting('sound'));
    ui.pauseMusicBtn.addEventListener('click', () => toggleSetting('music'));

    // Power-ups
    ui.btnShake.addEventListener('click', usePowerShake);
    ui.btnVaporize.addEventListener('click', usePowerVaporize);
    ui.btnSwap.addEventListener('click', usePowerSwap);

    // Revive
    $('reviveBtn').addEventListener('click', async () => {
      const res = await AdManager.showRewarded('revive');
      if (res.rewarded) applySecondChanceRevive();
    });
    $('skipReviveBtn').addEventListener('click', finishGameOver);

    // Game Over
    ui.doubleBtn.addEventListener('click', async () => {
      if (state.starlightDoubled) return;
      const res = await AdManager.showRewarded('double_starlight');
      if (res.rewarded) {
        state.starlightDoubled = true;
        save.starlight += state.runStarlight;
        persistSave();
        ui.goStarlight.textContent = String(state.runStarlight * 2);
        ui.goDoubled.classList.remove('hidden');
        ui.doubleBtn.disabled = true;
        updateHUD();
        updateMenuStats();
      }
    });
    $('goShareBtn').addEventListener('click', () => {
      if (sc) sc.shareChallenge({ score: state.score, seed: state.dailySeed || undefined });
    });
    $('againBtn').addEventListener('click', async () => {
      if (window.AudioFX) AudioFX.click();
      await AdManager.showInterstitial({
        placement: 'gameover_play_again',
        inPlay: false,
        runsCompleted: save.runsCompleted
      });
      startRun(state.mode, state.dailySeed);
    });
    $('goMenuBtn').addEventListener('click', () => {
      if (window.AudioFX) AudioFX.click();
      hideAllScreens();
      state.screen = 'menu';
      updateMenuStats();
      ui.menuScreen.classList.remove('hidden');
    });

    // Settings
    ui.soundToggle.addEventListener('click', () => toggleSetting('sound'));
    ui.musicToggle.addEventListener('click', () => toggleSetting('music'));
    ui.shakeToggle.addEventListener('click', () => toggleSetting('shake'));
    $('privacyBtn').addEventListener('click', async () => {
      await AdManager.showPrivacyOptions();
      syncSettingsUI();
    });
    $('resetBtn').addEventListener('click', () => {
      save = defaultSave();
      persistSave();
      applySettings();
      syncSettingsUI();
      updateMenuStats();
      updateHUD();
      updateEvoStrip();
    });
    $('settingsBackBtn').addEventListener('click', () => {
      ui.settingsScreen.classList.add('hidden');
      if (settingsReturn === 'paused') {
        ui.pauseScreen.classList.remove('hidden');
      } else {
        ui.menuScreen.classList.remove('hidden');
      }
    });

    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
  }

  let settingsReturn = 'menu';
  function openSettings(from) {
    settingsReturn = from;
    ui.menuScreen.classList.add('hidden');
    ui.pauseScreen.classList.add('hidden');
    syncSettingsUI();
    ui.settingsScreen.classList.remove('hidden');
  }

  function toggleSetting(key) {
    save.settings[key] = !save.settings[key];
    persistSave();
    applySettings();
    syncSettingsUI();
  }

  function applySettings() {
    if (window.AudioFX) {
      AudioFX.setSound(save.settings.sound);
      AudioFX.setMusic(save.settings.music);
    }
  }

  function syncSettingsUI() {
    const s = save.settings;
    ui.soundToggle.setAttribute('aria-pressed', String(s.sound));
    ui.soundToggle.textContent = s.sound ? 'ON' : 'OFF';
    ui.musicToggle.setAttribute('aria-pressed', String(s.music));
    ui.musicToggle.textContent = s.music ? 'ON' : 'OFF';
    ui.shakeToggle.setAttribute('aria-pressed', String(s.shake));
    ui.shakeToggle.textContent = s.shake ? 'ON' : 'OFF';
    ui.pauseSoundBtn.textContent = 'Sound: ' + (s.sound ? 'ON' : 'OFF');
    ui.pauseMusicBtn.textContent = 'Music: ' + (s.music ? 'ON' : 'OFF');

    const c = AdManager.getConsentStatus();
    ui.consentInfo.textContent = 'Consent: ' + (c.status || 'UNKNOWN') +
      (c.personalized === false ? ' (Non-personalized)' : ' (Personalized)');
  }

  /* ---------------- Boot ---------------- */
  async function boot() {
    loadSave();
    applySettings();
    initSprites();
    buildEvoStrip();
    updateMenuStats();
    updateHUD();
    renderNextPreview();
    bindInputs();
    resizeCanvas();

    // Initialize SocialCompetitive (Weekly Leagues, Daily Alchemy Seed, Friend Challenges)
    if (window.SocialCompetitive) {
      sc = SocialCompetitive.init({
        gameId: 'nova-drop',
        gameName: 'Nova Drop',
        callsignPrefix: 'NOVA',
        adManager: window.AdManager,
        hooks: {
          startDaily(ch) {
            startRun('daily', (ch && (ch.seed || ch.date)) || new Date().toISOString().slice(0, 10));
          },
          grantReward({ coins }) {
            if (coins > 0) {
              save.starlight += coins;
              persistSave();
              updateHUD();
              updateMenuStats();
            }
          },
          getShareScore() { return Math.max(state.score, save.bestScore); },
          playSound(name) {
            if (window.AudioFX) {
              if (name === 'merge') AudioFX.merge(3, 2);
              else AudioFX.click();
            }
          }
        }
      });
    }

    // Start render loop immediately
    requestAnimationFrame(loop);

    // Initialize AdMob + UMP Consent + 56px Banner
    if (window.AdManager) {
      await AdManager.init();
      await AdManager.showBanner();
      syncSettingsUI();
    }
  }

  // Expose QA inspection handle
  window.NovaDrop = {
    get state() { return state.screen; },
    get score() { return state.score; },
    get merges() { return state.merges; },
    get orbCount() { return state.orbs.length; },
    get highestTier() { return state.runHighestTier; },
    get chain() { return state.chainCount; },
    dropAt(cx) { dropCurrentOrb(cx); },
    tiers: TIERS
  };

  window.addEventListener('error', (e) => { window.__novaLastError = String(e.message || e); });
  window.addEventListener('DOMContentLoaded', boot);
})();
