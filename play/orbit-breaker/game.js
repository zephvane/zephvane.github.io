/* Orbit Breaker - One-Thumb Arcade Roguelite (HTML5 Canvas, no dependencies) */
(function () {
  'use strict';

  // ---------------------------------------------------------------- utils
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  // Gameplay RNG: Math.random in normal runs; a seeded mulberry32 stream during the Daily Gauntlet
  // so every player faces the same spawns, crits, drops and upgrade offers on a given UTC date.
  let gameplayRng = Math.random;
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = (a, b) => a + gameplayRng() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (arr) => arr[Math.floor(gameplayRng() * arr.length)];
  // Cosmetic-only randomness (particles, shake, menu backdrop) never touches the gameplay stream.
  const vrand = (a, b) => a + Math.random() * (b - a);
  const vpick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  const $ = (id) => document.getElementById(id);
  const fmtTime = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtNum = (n) => Math.floor(n).toLocaleString('en-US');
  const SFX = (n, a) => { try { window.OrbitAudio && window.OrbitAudio.play(n, a); } catch (e) {} };
  const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };


  // ---------------------------------------------------------------- v2 art: inline SVG icons (no system emoji)
  const ICON_PATHS = {
    damage: '<path d="M5 19l9-9M14 4l6 6-2.2.6-4.4-4.4z" /><path d="M4 15l5 5M3 21l2-2"/>',
    hp: '<path d="M12 20.5S3.5 15.4 3.5 9.3A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.4c0 6.1-8.5 11.2-8.5 11.2z"/>',
    armor: '<path d="M12 3l7.5 2.6v5.6c0 4.6-3.1 8.3-7.5 9.8-4.4-1.5-7.5-5.2-7.5-9.8V5.6z"/><path d="M12 7v9"/>',
    greed: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3.5v2M12 18.5v2"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 10h3.8a1.6 1.6 0 0 1 0 3.2h-2.6a1.6 1.6 0 0 0 0 3.2H14"/>',
    magnet: '<path d="M6 4v8a6 6 0 0 0 12 0V4"/><path d="M6 8.5h4M14 8.5h4M6 4h4v4.5H6zM14 4h4v4.5h-4z"/>',
    weapon: '<path d="M12 2.5l2.3 6.2 6.2 2.3-6.2 2.3L12 19.5l-2.3-6.2L3.5 11l6.2-2.3z"/><path d="M19 18l1.5 3"/>',
    twin: '<path d="M4 7h9l4 3-4 3H4zM4 14h6"/><path d="M7 4h9l4 3-4 3"/><path d="M18 12l3 2-3 2"/>',
    chain: '<path d="M13.5 2.5L5 13.5h6l-1.5 8L18 10.5h-6z"/>',
    saw: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/><circle cx="12" cy="12" r="6.5"/>',
    rail: '<path d="M3 12h13"/><path d="M13 6l7 6-7 6z"/><path d="M3 8.5v7"/>',
    missile: '<path d="M20.5 3.5c-4 .3-8 2.3-10.5 5.8L7 13l4 4 3.7-3c3.5-2.5 5.5-6.5 5.8-10.5z"/><path d="M7 13l-3.5 1L6 17.5 7.5 20l1-3.5"/><circle cx="15.5" cy="8.5" r="1.4"/>',
    frost: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8L20.2 7.2"/><path d="M9.5 4.5L12 6.5l2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
    crit: '<path d="M12 2.5l1.8 5.2 5.2-2.2-2.2 5.2 4.7 2.3-5.2 1.5 1.2 5.3-4.3-3.3-3 4.5-.6-5.4-5.4.6 3.6-4.1L3.5 8.7l5.3.6z"/>',
    shield: '<path d="M12 3l7.5 2.6v5.6c0 4.6-3.1 8.3-7.5 9.8-4.4-1.5-7.5-5.2-7.5-9.8V5.6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    speed: '<path d="M4 6l6 6-6 6M11 6l6 6-6 6M18 6l3 6-3 6"/>',
    thruster: '<path d="M12 3c3 3 4.5 6.5 4.5 10.5L12 17l-4.5-3.5C7.5 9.5 9 6 12 3z"/><path d="M9.5 17.5L8 21.5M14.5 17.5L16 21.5M12 18v3.5"/>',
    heal: '<path d="M12 4v16M4 12h16"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
    kills: '<circle cx="12" cy="12" r="7"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h3M13 14h3M8 17.5h3"/>',
    play: '<path d="M7 4.5l12 7.5-12 7.5z"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3z"/>',
    pause: '<rect x="6" y="4.5" width="4" height="15" rx="1.2"/><rect x="14" y="4.5" width="4" height="15" rx="1.2"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.7 3.5M17 6h2.5a2.5 2.5 0 0 1-2.7 3.5"/><path d="M12 14v3.5M8.5 20.5h7M9.5 17.5h5v3h-5z"/>',
    share: '<circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="M8.3 10.8l6.9-4M8.3 13.2l6.9 4"/>',
    retry: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 3.5V8h4.5"/>',
    star: '<path d="M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z"/>',
    flame: '<path d="M12 2.5c.5 3.5 4.5 5.5 4.5 10.5a4.5 4.5 0 0 1-9 0c0-2 .8-3.3 1.8-4.3.2 1.3.8 2.2 1.7 2.6C10.4 8.5 11 5.5 12 2.5z"/>',
    check: '<path d="M4.5 12.5l5 5 10-11"/>'
  };
  function svgIcon(name, cls) {
    const p = ICON_PATHS[name] || ICON_PATHS.star;
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }

  // ---------------------------------------------------------------- save
  const SAVE_KEY = 'orbitBreaker.save.v1';
  const META_DEFS = [
    { id: 'damage', name: 'Base Damage', icon: '⚔', desc: '+6% damage per level', max: 10, base: 40, growth: 1.5 },
    { id: 'hp', name: 'Max HP', icon: '❤', desc: '+10 max HP per level', max: 10, base: 40, growth: 1.5 },
    { id: 'armor', name: 'Armor', icon: '⛨', desc: '-3% damage taken per level', max: 8, base: 60, growth: 1.55 },
    { id: 'greed', name: 'Coin Greed', icon: '◎', desc: '+10% coins earned per level', max: 10, base: 50, growth: 1.5 },
    { id: 'magnet', name: 'Magnet Range', icon: '∪', desc: '+12% pickup range per level', max: 8, base: 35, growth: 1.5 },
    { id: 'weapon', name: 'Starting Weapon', icon: '✦', desc: 'Start each run with a bonus upgrade level', max: 3, base: 250, growth: 2.2 }
  ];
  const defaultSave = () => ({
    coins: 0, bestWave: 0, highScore: 0, runsCompleted: 0,
    meta: { damage: 0, hp: 0, armor: 0, greed: 0, magnet: 0, weapon: 0 },
    settings: { sound: true, music: true, shake: true }
  });
  function loadSave() {
    const d = defaultSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        Object.assign(d, s);
        d.meta = Object.assign(defaultSave().meta, s.meta || {});
        d.settings = Object.assign(defaultSave().settings, s.settings || {});
      }
    } catch (e) {}
    return d;
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  let save = loadSave();
  // ---------------------------------------------------------------- Daily Gauntlet twists
  // Fair standardized loadout: meta-shop upgrades are ignored during the Daily Gauntlet.
  const DAILY_MODS = {
    'Hyper-Swarm':  { desc: '2x spawn rate, enemies have 30% less HP, +40% score', spawn: 2.0, ehp: 0.7, score: 1.4 },
    'Glass Cannon': { desc: '+70% damage, but your core has only 60 max HP', dmg: 1.7, hpFlat: 60 },
    'Crit Frenzy':  { desc: '+30% crit chance and +1.0x crit damage on every shot', critAdd: 0.30, critMultAdd: 1.0 },
    'Boss Rush':    { desc: 'An Orb Weaver boss every 2nd wave, +25% score', bossEvery: 2, score: 1.25 },
    'Overclock':    { desc: '+35% fire rate, but enemies move 20% faster', fire: 1.35, espeed: 1.2 }
  };
  const DAILY_MOD_NAMES = Object.keys(DAILY_MODS);
  const NO_MODS = { spawn: 1, ehp: 1, score: 1, dmg: 1, hpFlat: 0, critAdd: 0, critMultAdd: 0, bossEvery: 3, fire: 1, espeed: 1 };
  let mods = Object.assign({}, NO_MODS);
  const ZERO_META = { damage: 0, hp: 0, armor: 0, greed: 0, magnet: 0, weapon: 0 };
  const effMeta = () => (run && run.daily ? ZERO_META : save.meta);
  const metaCost = (def, lvl) => Math.round(def.base * Math.pow(def.growth, lvl) / 5) * 5;

  // ---------------------------------------------------------------- upgrades
  const UPGRADES = [
    { id: 'twin', name: 'Twin Shot', icon: '⇉', color: '#3ef0ff', max: 5, desc: (l) => '+' + 1 + ' projectile per shot (spread)' },
    { id: 'chain', name: 'Chain Lightning', icon: '⚡', color: '#9fd8ff', max: 5, desc: (l) => l ? 'Zaps more enemies, more often, harder' : 'Periodically zaps the nearest enemy and chains to others' },
    { id: 'saw', name: 'Orbiting Sawblades', icon: '✺', color: '#ffd24a', max: 5, desc: (l) => l ? '+1 sawblade, more damage' : 'Blades orbit your core and shred anything they touch' },
    { id: 'rail', name: 'Piercing Railgun', icon: '➤', color: '#ff3ea5', max: 5, desc: (l) => l ? 'Faster, wider, harder rail shots' : 'Fires a piercing beam through every enemy in a line' },
    { id: 'missile', name: 'Homing Missiles', icon: '➹', color: '#ff8a3e', max: 5, desc: (l) => l ? '+1 missile, bigger blasts' : 'Launches homing missiles that explode on impact' },
    { id: 'frost', name: 'Frost Nova', icon: '❄', color: '#8ff3ff', max: 5, desc: (l) => l ? 'Bigger, stronger, more frequent nova' : 'Periodic frost blast damages and slows nearby enemies' },
    { id: 'crit', name: 'Crit Surge', icon: '✸', color: '#ff5c7a', max: 5, desc: () => '+10% crit chance, +25% crit damage' },
    { id: 'magnet', name: 'Magnet Field', icon: '∪', color: '#b18cff', max: 5, desc: () => '+35% pickup radius' },
    { id: 'shield', name: 'Shield Regen', icon: '◉', color: '#4dff9a', max: 5, desc: (l) => l ? 'Stronger shield, faster regeneration' : 'Energy shield absorbs hits and regenerates over time' },
    { id: 'speed', name: 'Attack Speed', icon: '»', color: '#ffe66d', max: 5, desc: () => '+12% fire rate for all weapons' },
    { id: 'damage', name: 'Overcharge', icon: '⚔', color: '#ff9f43', max: 5, desc: () => '+18% damage for all weapons' },
    { id: 'thruster', name: 'Ion Thrusters', icon: '➳', color: '#7cf7c4', max: 4, desc: () => '+10% move speed, +15 max HP' }
  ];
  const UPG_BY_ID = {};
  UPGRADES.forEach((u) => { UPG_BY_ID[u.id] = u; });

  // ---------------------------------------------------------------- canvas
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const stage = $('stage');
  let W = 360, H = 640, DPR = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(200, Math.floor(r.width));
    H = Math.max(200, Math.floor(r.height));
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  // Fold/unfold & rotation: re-fit the canvas (incl. DPR change between cover and inner displays) and keep an
  // active floating joystick inside the new canvas bounds. Run state (player, enemies, wave) is untouched.
  function onViewportChange() {
    resize();
    if (input.active) {
      input.ox = Math.max(0, Math.min(W, input.ox));
      input.oy = Math.max(0, Math.min(H, input.oy));
    }
  }
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('orientationchange', () => { onViewportChange(); setTimeout(onViewportChange, 150); setTimeout(onViewportChange, 400); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);
  if (window.ResizeObserver) { try { new ResizeObserver(onViewportChange).observe(stage); } catch (e) {} }
  resize();

  // ---------------------------------------------------------------- state
  const STATE = { MENU: 'menu', PLAY: 'play', LEVELUP: 'levelup', PAUSE: 'pause', REVIVE: 'revive', GAMEOVER: 'gameover', SHOP: 'shop', SETTINGS: 'settings', AD: 'ad' };
  let state = STATE.MENU;
  let returnScreen = STATE.MENU;
  let timeScale = 1;
  let hitStop = 0;
  let globalTime = 0;

  const cam = { x: 0, y: 0, shake: 0, shakeX: 0, shakeY: 0 };
  let player = null;
  let run = null;

  let enemies = [], bullets = [], ebullets = [], missiles = [], gems = [], coins = [], particles = [], texts = [], effects = [], stars = [];
  let grid = null; // spatial hash

  function newRun(daily) {
    // Daily Gauntlet: deterministic UTC-seeded RNG + standardized loadout; normal runs use Math.random.
    gameplayRng = daily ? mulberry32(daily.seed32) : Math.random;
    mods = Object.assign({}, NO_MODS, daily ? (DAILY_MODS[daily.modifier] || {}) : {});
    const m = daily ? ZERO_META : save.meta;
    const maxHp = mods.hpFlat || 100 + m.hp * 10;
    player = {
      x: 0, y: 0, vx: 0, vy: 0, r: 15, angle: -Math.PI / 2,
      hp: maxHp, maxHp, shield: 0, shieldMax: 0, shieldDelay: 0,
      invuln: 0, hurtFlash: 0, fireCd: 0, muzzle: 0,
      chainCd: 1.5, railCd: 2.5, missileCd: 2, frostCd: 3, sawAngle: 0, sawHitCd: new Map(),
      trail: []
    };
    run = {
      time: 0, wave: 1, waveTime: 0, waveDur: 25, spawnAcc: 0, boss: null, bossDefeated: false,
      level: 1, xp: 0, xpNeed: xpForLevel(1), pendingLevelUps: 0,
      score: 0, kills: 0, coins: 0, combo: 0, comboTimer: 0,
      revived: false, doubled: false, rerollUsed: false, banked: false, bosses: 0, daily: daily || null, league: null,
      ups: {}, choices: [], announce: null, hintTimer: 6, over: false
    };
    const startW = m.weapon | 0;
    if (startW >= 1) run.ups.speed = Math.min(startW, 2);
    if (startW >= 3) run.ups.twin = 1;
    enemies = []; bullets = []; ebullets = []; missiles = []; gems = []; coins = []; particles = []; texts = []; effects = [];
    cam.x = 0; cam.y = 0; cam.shake = 0;
    hitStop = 0;
    recomputeStats();
    player.hp = player.maxHp;
    startWave(1);
  }

  function xpForLevel(l) { return Math.floor(4 + l * 3 + Math.pow(l, 1.45) * 1.2); }

  let stats = {};
  function recomputeStats() {
    const u = run ? run.ups : {};
    const m = effMeta();
    const L = (id) => u[id] | 0;
    stats = {
      damage: 12 * (1 + 0.06 * m.damage) * (1 + 0.18 * L('damage')) * mods.dmg,
      fireInterval: 0.42 / (1 + 0.12 * L('speed')) / mods.fire,
      projectiles: 1 + L('twin'),
      critChance: Math.min(0.95, 0.05 + 0.10 * L('crit') + mods.critAdd),
      critMult: 2 + 0.25 * L('crit') + mods.critMultAdd,
      speedMul: 1 + 0.12 * L('speed'),
      moveSpeed: 215 * (1 + 0.10 * L('thruster')),
      pickupRadius: 135 * (1 + 0.12 * m.magnet) * (1 + 0.35 * L('magnet')),
      armor: Math.min(0.6, 0.03 * m.armor),
      greed: 1 + 0.10 * m.greed,
      sawCount: L('saw') ? 1 + L('saw') : 0,
      sawDamage: 9 * (1 + 0.3 * L('saw')),
      chainLevel: L('chain'),
      railLevel: L('rail'),
      missileLevel: L('missile'),
      frostLevel: L('frost'),
      shieldLevel: L('shield')
    };
    if (player) {
      const newMax = (mods.hpFlat || 100 + m.hp * 10) + 15 * L('thruster');
      if (newMax > player.maxHp) player.hp += newMax - player.maxHp;
      player.maxHp = newMax;
      const sMax = stats.shieldLevel ? 20 + 12 * stats.shieldLevel : 0;
      if (sMax > player.shieldMax) player.shield += sMax - player.shieldMax;
      player.shieldMax = sMax;
    }
  }

  // ---------------------------------------------------------------- enemies
  const ETYPES = {
    chaser:   { r: 13, hp: 20, speed: 78, dmg: 9, xp: 1, score: 10, color: '#ff4d6d', sides: 0 },
    splitter: { r: 20, hp: 55, speed: 52, dmg: 14, xp: 3, score: 30, color: '#b46bff', sides: 6 },
    shard:    { r: 9,  hp: 10, speed: 120, dmg: 6, xp: 1, score: 8, color: '#d7a6ff', sides: 3 },
    dasher:   { r: 13, hp: 30, speed: 70, dmg: 14, xp: 2, score: 22, color: '#ffb02e', sides: 3 },
    orbiter:  { r: 15, hp: 40, speed: 95, dmg: 12, xp: 2, score: 26, color: '#3effb0', sides: 4 },
    boss:     { r: 48, hp: 900, speed: 46, dmg: 24, xp: 40, score: 600, color: '#ff3ea5', sides: 8 }
  };

  function hpScale(wave) { return 1 + (wave - 1) * 0.24 + Math.pow(Math.max(0, wave - 8), 1.3) * 0.05; }

  function spawnEnemy(type, x, y, opts) {
    const t = ETYPES[type];
    const wave = run.wave;
    const isBoss = type === 'boss';
    const hp = (isBoss ? (420 + wave * 230) * (1 + wave * 0.06) : t.hp * hpScale(wave)) * mods.ehp;
    const e = {
      type, x, y, vx: 0, vy: 0, r: t.r, hp, maxHp: hp,
      speed: t.speed * (1 + Math.min(0.5, wave * 0.025)) * mods.espeed,
      dmg: t.dmg * (1 + wave * 0.04),
      xp: t.xp, score: t.score, color: t.color, sides: t.sides,
      flash: 0, slow: 0, slowT: 0, rot: rand(0, TAU), spin: rand(-2, 2),
      state: 'move', timer: rand(0.5, 2), dashX: 0, dashY: 0, kx: 0, ky: 0,
      orbitDir: gameplayRng() < 0.5 ? 1 : -1, orbitR: rand(130, 190),
      phase: 0, attackCd: 2.5, summonCd: 6, spawnAnim: 0.35, boss: isBoss, dead: false,
      seed: gameplayRng() * 100
    };
    if (opts) Object.assign(e, opts);
    enemies.push(e);
    return e;
  }

  function spawnPosAround(minD, maxD) {
    const a = rand(0, TAU);
    const viewR = Math.hypot(W, H) / 2;
    // spawn just past the screen edge (corner distance on portrait is large, so bias toward edges)
    const edge = Math.min(viewR, Math.max(W, H) / 2 + 40);
    const d = Math.max(minD || 0, edge + rand(20, maxD ? maxD * 0.6 : 80));
    return { x: cam.x + Math.cos(a) * d, y: cam.y + Math.sin(a) * d };
  }

  function pickEnemyType() {
    const w = run.wave;
    const r = gameplayRng();
    if (w <= 1) return 'chaser';
    if (w === 2) return r < 0.75 ? 'chaser' : 'dasher';
    if (w === 3) return r < 0.6 ? 'chaser' : r < 0.85 ? 'dasher' : 'splitter';
    if (w < 6) return r < 0.5 ? 'chaser' : r < 0.7 ? 'dasher' : r < 0.88 ? 'splitter' : 'orbiter';
    return r < 0.4 ? 'chaser' : r < 0.62 ? 'dasher' : r < 0.82 ? 'splitter' : 'orbiter';
  }

  const isBossWave = (w) => w % (mods.bossEvery || 3) === 0;

  function startWave(w) {
    run.wave = w;
    run.waveTime = 0;
    run.waveDur = isBossWave(w) ? 9999 : 22 + Math.min(10, w);
    run.spawnAcc = 0;
    run.bossDefeated = false;
    if (isBossWave(w)) {
      const p = spawnPosAround(60, 120);
      run.boss = spawnEnemy('boss', p.x, p.y);
      run.boss.spawnAnim = 1.0;
      announce('WAVE ' + w + ' · BOSS', '#ff3ea5');
      SFX('boss');
      shake(10);
    } else {
      announce('WAVE ' + w, '#3ef0ff');
      SFX('wave');
    }
    // burst of enemies at wave start
    {
      const n = Math.min(18, 5 + w * 1.5) | 0;
      for (let i = 0; i < n; i++) { const p = spawnPosAround(20, 160); spawnEnemy(pickEnemyType(), p.x, p.y); }
    }
    window.OrbitAudio && window.OrbitAudio.setIntensity(Math.min(1, w / 10));
  }

  function announce(text, color) { run.announce = { text, color, t: 0, dur: 2.0 }; }

  function updateSpawning(dt) {
    const w = run.wave;
    run.waveTime += dt;
    if (!isBossWave(w) && run.waveTime >= run.waveDur) { startWave(w + 1); return; }
    if (isBossWave(w) && run.bossDefeated) { run.boss = null; startWave(w + 1); return; }
    const rate = (isBossWave(w) ? 0.35 : 1.3) + w * (isBossWave(w) ? 0.15 : 0.38) + run.waveTime * (isBossWave(w) ? 0.005 : 0.03); // enemies per second
    run.spawnAcc += rate * mods.spawn * dt;
    const cap = Math.min(170, 40 + w * 10);
    while (run.spawnAcc >= 1) {
      run.spawnAcc -= 1;
      if (enemies.length >= cap) continue;
      const p = spawnPosAround(20, 140);
      spawnEnemy(pickEnemyType(), p.x, p.y);
    }
  }

  // spatial hash
  const CELL = 64;
  function buildGrid() {
    grid = new Map();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const key = Math.floor(e.x / CELL) + ',' + Math.floor(e.y / CELL);
      let arr = grid.get(key);
      if (!arr) { arr = []; grid.set(key, arr); }
      arr.push(e);
    }
  }
  function queryNear(x, y, radius, out) {
    out.length = 0;
    const x0 = Math.floor((x - radius) / CELL), x1 = Math.floor((x + radius) / CELL);
    const y0 = Math.floor((y - radius) / CELL), y1 = Math.floor((y + radius) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const arr = grid.get(cx + ',' + cy);
      if (arr) for (let i = 0; i < arr.length; i++) out.push(arr[i]);
    }
    return out;
  }
  const _near = [];
  function nearestEnemy(x, y, maxDist, exclude) {
    let best = null, bd = maxDist * maxDist;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead || (exclude && exclude.has(e))) continue;
      const d = dist2(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ---------------------------------------------------------------- effects helpers
  function shake(amount) { if (save.settings.shake) cam.shake = Math.min(26, cam.shake + amount); }
  function burst(x, y, color, count, speed, size, dirAngle, spread) {
    for (let i = 0; i < count; i++) {
      if (particles.length > 700) break;
      let a;
      if (dirAngle == null) a = vrand(0, TAU);
      else a = dirAngle + vrand(-(spread || 1), spread || 1);
      const s = vrand(speed * 0.3, speed);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: vrand(0.3, 0.7), maxLife: 0.7, size: vrand(size * 0.5, size), color, drag: 3.2, shape: Math.random() < 0.5 ? 0 : 1, rot: vrand(0, TAU) });
    }
  }
  function ring(x, y, color, maxR, dur, width) { effects.push({ kind: 'ring', x, y, color, r: 4, maxR, t: 0, dur, width: width || 4 }); }
  function floatText(x, y, text, color, size, crit) {
    if (texts.length > 80) texts.shift();
    texts.push({ x: x + vrand(-6, 6), y, text, color, size, t: 0, dur: crit ? 0.95 : 0.7, vy: crit ? -70 : -55, crit });
  }

  // ---------------------------------------------------------------- damage
  function rollDamage(base) {
    const crit = gameplayRng() < stats.critChance;
    return { dmg: base * (crit ? stats.critMult : 1), crit };
  }

  function damageEnemy(e, base, opts) {
    if (e.dead) return;
    opts = opts || {};
    const r = opts.noCrit ? { dmg: base, crit: false } : rollDamage(base);
    e.hp -= r.dmg;
    e.flash = r.crit ? 0.14 : 0.09;
    const dx = opts.dx || 0, dy = opts.dy || 0;
    if (!e.boss) { e.kx += dx * (opts.knock || 60); e.ky += dy * (opts.knock || 60); }
    if (opts.showText !== false) floatText(e.x, e.y - e.r - 4, String(Math.round(r.dmg)), r.crit ? '#ffe14a' : '#ffffff', r.crit ? 20 : 13, r.crit);
    if (opts.hitStop !== false) hitStop = Math.max(hitStop, r.crit ? 0.05 : 0.028);
    if (r.crit) { SFX('crit'); burst(e.x, e.y, '#ffe14a', 5, 220, 3, Math.atan2(dy, dx), 0.8); }
    else SFX('hit');
    if (e.hp <= 0) killEnemy(e, Math.atan2(dy, dx));
  }

  function killEnemy(e, dirAngle) {
    if (e.dead) return;
    e.dead = true;
    run.kills++;
    run.combo++;
    run.comboTimer = 2.2;
    const mult = 1 + Math.min(2, Math.floor(run.combo / 10) * 0.25);
    run.score += Math.round(e.score * mult * mods.score);
    burst(e.x, e.y, e.color, e.boss ? 70 : e.r > 16 ? 22 : 12, e.boss ? 420 : 260, e.boss ? 6 : 4, dirAngle, e.boss ? Math.PI : 1.3);
    burst(e.x, e.y, '#ffffff', e.boss ? 20 : 4, 160, 2.5);
    ring(e.x, e.y, e.color, e.r * (e.boss ? 5 : 3), e.boss ? 0.6 : 0.32, e.boss ? 8 : 3);
    effects.push({ kind: 'boom', x: e.x, y: e.y, color: e.color, r: e.r, t: 0, dur: e.boss ? 0.6 : 0.26, boss: e.boss });
    // drops
    const gemCount = e.boss ? 18 : e.type === 'splitter' ? 3 : 1;
    for (let i = 0; i < gemCount; i++) {
      gems.push({ x: e.x + rand(-8, 8), y: e.y + rand(-8, 8), vx: rand(-80, 80), vy: rand(-80, 80), value: e.boss ? 4 : 1, r: e.boss ? 6 : 4.5, t: 0, pulled: false });
    }
    const coinChance = e.boss ? 1 : 0.16;
    const coinCount = e.boss ? 12 : 1;
    if (gameplayRng() < coinChance) {
      for (let i = 0; i < coinCount; i++) coins.push({ x: e.x + rand(-10, 10), y: e.y + rand(-10, 10), vx: rand(-120, 120), vy: rand(-120, 120), value: 1, r: 5.5, t: 0, pulled: false });
    }
    if (e.type === 'splitter') {
      for (let i = 0; i < 2; i++) {
        const a = rand(0, TAU);
        spawnEnemy('shard', e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14, { spawnAnim: 0.2 });
      }
    }
    if (e.boss) {
      run.bossDefeated = true;
      run.bosses++;
      SFX('bigkill'); shake(22); hitStop = 0.25;
      floatText(e.x, e.y - e.r - 10, 'BOSS DOWN!', '#ffd24a', 26, true);
      effects.push({ kind: 'flash', t: 0, dur: 0.35, color: 'rgba(255,255,255,' });
      // clear enemy bullets as a reward
      ebullets.length = 0;
    } else {
      SFX('kill');
      shake(e.r > 16 ? 4 : 2);
      hitStop = Math.max(hitStop, 0.035);
    }
  }

  // ---------------------------------------------------------------- input
  const input = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0, kx: 0, ky: 0, mx: 0, my: 0 };
  const JOY_RADIUS = 58;

  function pointerAllowed() { return state === STATE.PLAY; }
  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio();
    if (!pointerAllowed()) return;
    if (input.active) return;
    input.active = true; input.id = e.pointerId;
    const rect = canvas.getBoundingClientRect();
    input.ox = e.clientX - rect.left; input.oy = e.clientY - rect.top;
    input.dx = 0; input.dy = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!input.active || e.pointerId !== input.id) return;
    const rect = canvas.getBoundingClientRect();
    let dx = e.clientX - rect.left - input.ox;
    let dy = e.clientY - rect.top - input.oy;
    const len = Math.hypot(dx, dy);
    if (len > JOY_RADIUS) {
      // floating stick: drag the origin along when pulled beyond radius
      input.ox += dx * (1 - JOY_RADIUS / len);
      input.oy += dy * (1 - JOY_RADIUS / len);
      dx *= JOY_RADIUS / len; dy *= JOY_RADIUS / len;
    }
    input.dx = dx / JOY_RADIUS; input.dy = dy / JOY_RADIUS;
    e.preventDefault();
  });
  const endPointer = (e) => {
    if (e.pointerId !== input.id) return;
    input.active = false; input.id = null; input.dx = 0; input.dy = 0;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const keys = {};
  window.addEventListener('keydown', (e) => {
    unlockAudio();
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === STATE.PLAY) pauseGame();
      else if (state === STATE.PAUSE) resumeGame();
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  function keyVec() {
    let x = 0, y = 0;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) y -= 1;
    if (keys.KeyS || keys.ArrowDown) y += 1;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }

  let audioUnlocked = false;
  function unlockAudio() {
    const A = window.OrbitAudio;
    if (!A) return;
    A.unlock();
    if (!audioUnlocked) {
      audioUnlocked = true;
      A.setMuted(!save.settings.sound);
      if (save.settings.music && save.settings.sound) A.startMusic();
    }
  }

  // ---------------------------------------------------------------- player + weapons
  function updatePlayer(dt) {
    const p = player;
    let ix = input.active ? input.dx : 0, iy = input.active ? input.dy : 0;
    const kv = keyVec();
    if (kv.x || kv.y) { ix = kv.x; iy = kv.y; }
    const mag = Math.min(1, Math.hypot(ix, iy));
    const targetVx = ix * stats.moveSpeed * (mag < 0.15 ? 0 : 1);
    const targetVy = iy * stats.moveSpeed * (mag < 0.15 ? 0 : 1);
    const accel = 14;
    p.vx = lerp(p.vx, targetVx, Math.min(1, accel * dt));
    p.vy = lerp(p.vy, targetVy, Math.min(1, accel * dt));
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (Math.hypot(p.vx, p.vy) > 20) {
      p.trail.push({ x: p.x, y: p.y, t: 0 });
      if (p.trail.length > 14) p.trail.shift();
    }
    for (const t of p.trail) t.t += dt;
    p.trail = p.trail.filter((t) => t.t < 0.35);

    if (p.invuln > 0) p.invuln -= dt;
    if (p.hurtFlash > 0) p.hurtFlash -= dt;
    if (p.muzzle > 0) p.muzzle -= dt;

    // shield regen
    if (p.shieldMax > 0) {
      if (p.shieldDelay > 0) p.shieldDelay -= dt;
      else if (p.shield < p.shieldMax) p.shield = Math.min(p.shieldMax, p.shield + (4 + 2.5 * stats.shieldLevel) * dt);
    }

    let target = nearestEnemy(p.x, p.y, 620);
    // Boss pressure: keep chipping the boss even when minions swarm closer
    if (run.boss && !run.boss.dead && target !== run.boss) {
      const bd = Math.hypot(run.boss.x - p.x, run.boss.y - p.y);
      if (bd < 640 && p.bossToggle) target = run.boss;
    }
    // auto fire main gun
    p.fireCd -= dt;
    if (target && p.fireCd <= 0) {
      p.fireCd += stats.fireInterval;
      p.bossToggle = !p.bossToggle;
      const baseA = Math.atan2(target.y - p.y, target.x - p.x);
      p.angle = baseA;
      const n = stats.projectiles;
      const spread = 0.14;
      for (let i = 0; i < n; i++) {
        const a = baseA + (i - (n - 1) / 2) * spread;
        bullets.push({ x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, r: 4.5, dmg: stats.damage, life: 1.4, pierce: ((run.ups.twin | 0) >= 4 ? 2 : 1) + (target.boss ? 4 : 0), hit: null, kind: 'bolt' });
      }
      p.muzzle = 0.06;
      SFX('shoot');
    } else if (!target) {
      if (Math.hypot(p.vx, p.vy) > 20) p.angle = Math.atan2(p.vy, p.vx);
    }

    updateSaws(dt, target);
    updateChain(dt);
    updateRail(dt, target);
    updateMissiles(dt);
    updateFrost(dt);
  }

  function updateSaws(dt) {
    const p = player;
    if (!stats.sawCount) return;
    p.sawAngle += dt * 3.4;
    const orbit = 62;
    for (const [e, cd] of p.sawHitCd) { if (cd - dt <= 0 || e.dead) p.sawHitCd.delete(e); else p.sawHitCd.set(e, cd - dt); }
    for (let i = 0; i < stats.sawCount; i++) {
      const a = p.sawAngle + (i / stats.sawCount) * TAU;
      const sx = p.x + Math.cos(a) * orbit, sy = p.y + Math.sin(a) * orbit;
      queryNear(sx, sy, 20 + 50, _near);
      for (const e of _near) {
        if (e.dead || p.sawHitCd.has(e)) continue;
        const rr = e.r + 13;
        if (dist2(sx, sy, e.x, e.y) < rr * rr) {
          p.sawHitCd.set(e, 0.3);
          const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
          damageEnemy(e, stats.sawDamage * (stats.damage / 12), { dx: (e.x - p.x) / d, dy: (e.y - p.y) / d, knock: 40, hitStop: false });
          SFX('saw');
          burst(sx, sy, '#ffd24a', 3, 160, 2.5);
        }
      }
    }
  }

  function updateChain(dt) {
    const p = player;
    if (!stats.chainLevel) return;
    p.chainCd -= dt * stats.speedMul;
    if (p.chainCd > 0) return;
    const first = nearestEnemy(p.x, p.y, 300);
    if (!first) { p.chainCd = 0.25; return; }
    const lvl = stats.chainLevel;
    p.chainCd = Math.max(0.7, 2.3 - 0.25 * lvl);
    const jumps = 2 + lvl;
    const hitSet = new Set();
    const pts = [{ x: p.x, y: p.y }];
    let cur = first;
    const dmg = stats.damage * (0.9 + 0.25 * lvl);
    for (let j = 0; j < jumps && cur; j++) {
      hitSet.add(cur);
      pts.push({ x: cur.x, y: cur.y });
      const from = cur;
      damageEnemy(cur, dmg, { hitStop: false, knock: 0 });
      burst(cur.x, cur.y, '#9fd8ff', 4, 140, 2.5);
      cur = nearestEnemy(from.x, from.y, 150, hitSet);
    }
    effects.push({ kind: 'lightning', pts, t: 0, dur: 0.22 });
    SFX('lightning');
  }

  function updateRail(dt, target) {
    const p = player;
    if (!stats.railLevel) return;
    p.railCd -= dt * stats.speedMul;
    if (p.railCd > 0 || !target) return;
    const lvl = stats.railLevel;
    p.railCd = Math.max(1.6, 3.8 - 0.35 * lvl);
    const a = Math.atan2(target.y - p.y, target.x - p.x);
    const dx = Math.cos(a), dy = Math.sin(a);
    const width = 12 + 3 * lvl;
    const len = 900;
    const dmg = stats.damage * (2.2 + 0.6 * lvl);
    for (const e of enemies) {
      if (e.dead) continue;
      const rx = e.x - p.x, ry = e.y - p.y;
      const along = rx * dx + ry * dy;
      if (along < -e.r || along > len) continue;
      const perp = Math.abs(rx * dy - ry * dx);
      if (perp < width + e.r) damageEnemy(e, dmg, { dx, dy, knock: 120 });
    }
    effects.push({ kind: 'rail', x: p.x, y: p.y, dx, dy, len, width, t: 0, dur: 0.32 });
    shake(6);
    SFX('rail');
  }

  function updateMissiles(dt) {
    const p = player;
    if (stats.missileLevel) {
      p.missileCd -= dt * stats.speedMul;
      if (p.missileCd <= 0 && enemies.length) {
        const lvl = stats.missileLevel;
        p.missileCd = Math.max(1.0, 2.6 - 0.25 * lvl);
        const n = 1 + Math.floor(lvl / 2);
        for (let i = 0; i < n; i++) {
          const a = rand(0, TAU);
          missiles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, angle: a, target: null, life: 3.5, dmg: stats.damage * (1.6 + 0.35 * lvl), blast: 46 + 6 * lvl, trail: 0 });
        }
        SFX('missile');
      }
    }
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      m.life -= dt;
      if (!m.target || m.target.dead) m.target = nearestEnemy(m.x, m.y, 700);
      if (m.target) {
        const want = Math.atan2(m.target.y - m.y, m.target.x - m.x);
        let diff = want - m.angle;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        m.angle += clamp(diff, -7 * dt, 7 * dt);
      }
      const spd = 380;
      m.vx = Math.cos(m.angle) * spd; m.vy = Math.sin(m.angle) * spd;
      m.x += m.vx * dt; m.y += m.vy * dt;
      m.trail -= dt;
      if (m.trail <= 0) { m.trail = 0.025; particles.push({ x: m.x, y: m.y, vx: vrand(-20, 20), vy: vrand(-20, 20), life: 0.3, maxLife: 0.3, size: 3, color: '#ffb36b', drag: 2, shape: 0, rot: 0 }); }
      let hit = false;
      queryNear(m.x, m.y, 8 + 50, _near);
      for (const e of _near) {
        if (e.dead) continue;
        const rr = e.r + 6;
        if (dist2(m.x, m.y, e.x, e.y) < rr * rr) { hit = true; break; }
      }
      if (hit || m.life <= 0) {
        if (hit) explode(m.x, m.y, m.blast, m.dmg);
        missiles.splice(i, 1);
      }
    }
  }

  function explode(x, y, radius, dmg) {
    queryNear(x, y, radius + 50, _near);
    for (const e of _near) {
      if (e.dead) continue;
      const rr = radius + e.r;
      if (dist2(x, y, e.x, e.y) < rr * rr) {
        const d = Math.hypot(e.x - x, e.y - y) || 1;
        damageEnemy(e, dmg, { dx: (e.x - x) / d, dy: (e.y - y) / d, knock: 140 });
      }
    }
    ring(x, y, '#ff9f43', radius, 0.3, 5);
    burst(x, y, '#ff9f43', 14, 280, 4);
    burst(x, y, '#fff1c2', 6, 180, 3);
    shake(4);
    SFX('explode');
  }

  function updateFrost(dt) {
    const p = player;
    if (!stats.frostLevel) return;
    p.frostCd -= dt * stats.speedMul;
    if (p.frostCd > 0) return;
    const lvl = stats.frostLevel;
    p.frostCd = Math.max(2.6, 5.2 - 0.4 * lvl);
    const radius = 120 + 18 * lvl;
    const dmg = stats.damage * (0.8 + 0.3 * lvl);
    for (const e of enemies) {
      if (e.dead) continue;
      const rr = radius + e.r;
      if (dist2(p.x, p.y, e.x, e.y) < rr * rr) {
        e.slow = e.boss ? 0.25 : 0.55; e.slowT = 2.2 + 0.3 * lvl;
        damageEnemy(e, dmg, { hitStop: false, knock: 0 });
      }
    }
    effects.push({ kind: 'frost', x: p.x, y: p.y, maxR: radius, t: 0, dur: 0.5 });
    SFX('frost');
  }

  function hurtPlayer(amount, srcX, srcY) {
    const p = player;
    if (p.invuln > 0 || state !== STATE.PLAY) return;
    let dmg = amount * (1 - stats.armor);
    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, dmg);
      p.shield -= absorbed; dmg -= absorbed;
      SFX('shieldhit');
      ring(p.x, p.y, '#3ef0ff', 40, 0.25, 3);
    }
    p.shieldDelay = 4;
    if (dmg > 0) p.hp -= dmg;
    p.invuln = 0.7;
    p.hurtFlash = 0.25;
    shake(10);
    hitStop = Math.max(hitStop, 0.06);
    SFX('hurt');
    if (srcX != null) {
      const a = Math.atan2(p.y - srcY, p.x - srcX);
      p.vx += Math.cos(a) * 260; p.vy += Math.sin(a) * 260;
      burst(p.x, p.y, '#ff4d6d', 10, 220, 3, a, 1);
    }
    if (p.hp <= 0) { p.hp = 0; onPlayerDeath(); }
  }

  // ---------------------------------------------------------------- enemy AI
  function updateEnemies(dt) {
    const p = player;
    buildGrid();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (e.spawnAnim > 0) { e.spawnAnim -= dt; continue; }
      if (e.flash > 0) e.flash -= dt;
      let slowMul = 1;
      if (e.slowT > 0) { e.slowT -= dt; slowMul = 1 - e.slow; if (e.slowT <= 0) e.slow = 0; }
      const dx = p.x - e.x, dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      e.rot += e.spin * dt;
      e.timer -= dt;
      let mvx = 0, mvy = 0;
      switch (e.type) {
        case 'dasher': {
          if (e.state === 'move') {
            mvx = nx * e.speed; mvy = ny * e.speed;
            if (d < 260 && e.timer <= 0) { e.state = 'windup'; e.timer = 0.6; e.dashX = nx; e.dashY = ny; SFX('dashwarn'); }
          } else if (e.state === 'windup') {
            mvx = -nx * 20; mvy = -ny * 20;
            e.dashX = nx; e.dashY = ny;
            if (e.timer <= 0) { e.state = 'dash'; e.timer = 0.42; }
          } else if (e.state === 'dash') {
            mvx = e.dashX * e.speed * 6.2; mvy = e.dashY * e.speed * 6.2;
            if (e.timer <= 0) { e.state = 'recover'; e.timer = 0.5; }
          } else {
            mvx = nx * e.speed * 0.3; mvy = ny * e.speed * 0.3;
            if (e.timer <= 0) { e.state = 'move'; e.timer = rand(1.2, 2.2); }
          }
          break;
        }
        case 'orbiter': {
          if (e.state === 'move') {
            // spiral in until reaching orbit radius
            const radial = d > e.orbitR ? 1 : -0.4;
            const tx = -ny * e.orbitDir, ty = nx * e.orbitDir;
            mvx = (nx * radial * 0.9 + tx * 0.8) * e.speed;
            mvy = (ny * radial * 0.9 + ty * 0.8) * e.speed;
            if (Math.abs(d - e.orbitR) < 30 && e.timer <= 0) { e.state = 'windup'; e.timer = 0.5; }
          } else if (e.state === 'windup') {
            if (e.timer <= 0) { e.state = 'lunge'; e.timer = 0.55; e.dashX = nx; e.dashY = ny; }
          } else if (e.state === 'lunge') {
            mvx = e.dashX * e.speed * 4; mvy = e.dashY * e.speed * 4;
            if (e.timer <= 0) { e.state = 'retreat'; e.timer = 0.7; }
          } else {
            mvx = -nx * e.speed * 1.2; mvy = -ny * e.speed * 1.2;
            if (e.timer <= 0) { e.state = 'move'; e.timer = rand(1.5, 3); e.orbitDir *= -1; }
          }
          break;
        }
        case 'boss': {
          const want = 170;
          const radial = d > want + 30 ? 1 : d < want - 40 ? -0.5 : 0;
          const tx = -ny, ty = nx;
          // rubber-band: the boss never lets a fleeing player stall the wave
          const chase = d > 320 ? 1 + Math.min(4, (d - 320) / 120) : 1;
          mvx = (nx * radial + tx * 0.45) * e.speed * 1.25 * chase;
          mvy = (ny * radial + ty * 0.45) * e.speed * 1.25 * chase;
          e.attackCd -= dt; e.summonCd -= dt;
          if (e.attackCd <= 0) {
            e.phase = (e.phase + 1) % 3;
            e.attackCd = Math.max(1.4, 2.8 - run.wave * 0.05);
            if (e.phase === 0) bossRadial(e, 14 + Math.min(10, run.wave), 150);
            else if (e.phase === 1) bossAimedSpread(e, 5, 230);
            else bossSpiral(e);
          }
          if (e.summonCd <= 0) {
            e.summonCd = 7;
            for (let k = 0; k < 3 + Math.floor(run.wave / 3); k++) {
              const a = rand(0, TAU);
              spawnEnemy(gameplayRng() < 0.5 ? 'chaser' : 'shard', e.x + Math.cos(a) * 60, e.y + Math.sin(a) * 60, { spawnAnim: 0.4 });
            }
          }
          break;
        }
        default: { // chaser, splitter, shard
          const wob = Math.sin(globalTime * 3 + e.seed) * 0.25;
          mvx = (nx - ny * wob) * e.speed;
          mvy = (ny + nx * wob) * e.speed;
        }
      }
      // separation
      if (!e.boss) {
        queryNear(e.x, e.y, e.r + 30, _near);
        let sx = 0, sy = 0;
        for (const o of _near) {
          if (o === e || o.dead) continue;
          const ox = e.x - o.x, oy = e.y - o.y;
          const dd = ox * ox + oy * oy;
          const minD = e.r + o.r;
          if (dd < minD * minD && dd > 0.001) {
            const dl = Math.sqrt(dd);
            sx += (ox / dl) * (minD - dl); sy += (oy / dl) * (minD - dl);
          }
        }
        mvx += sx * 6; mvy += sy * 6;
      }
      // knockback decay
      e.kx *= Math.max(0, 1 - 8 * dt); e.ky *= Math.max(0, 1 - 8 * dt);
      e.vx = mvx * slowMul + e.kx; e.vy = mvy * slowMul + e.ky;
      e.x += e.vx * dt; e.y += e.vy * dt;

      // contact damage
      const rr = e.r + p.r - 2;
      if (dist2(e.x, e.y, p.x, p.y) < rr * rr) hurtPlayer(e.dmg, e.x, e.y);

      // despawn far-away stragglers by teleporting them closer (keeps pressure up)
      if (!e.boss && d > Math.hypot(W, H) * 1.4) {
        const np = spawnPosAround(10, 80);
        e.x = np.x; e.y = np.y;
      }
    }
    if (enemies.some((e) => e.dead)) enemies = enemies.filter((e) => !e.dead);
  }

  function bossRadial(e, n, spd) {
    const off = rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * TAU;
      ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 6, dmg: e.dmg * 0.6, life: 5 });
    }
    ring(e.x, e.y, '#ff3ea5', e.r * 2, 0.3, 3);
  }
  function bossAimedSpread(e, n, spd) {
    const a0 = Math.atan2(player.y - e.y, player.x - e.x);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i - (n - 1) / 2) * 0.18;
      ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 7, dmg: e.dmg * 0.7, life: 4 });
    }
  }
  function bossSpiral(e) {
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < 6; i++) {
        const a = e.rot * 2 + (i / 6) * TAU + k * 0.2;
        ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * (120 + k * 30), vy: Math.sin(a) * (120 + k * 30), r: 5.5, dmg: e.dmg * 0.5, life: 5 });
      }
    }
  }

  // ---------------------------------------------------------------- projectiles & pickups
  function updateBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      let remove = b.life <= 0;
      if (!remove) {
        queryNear(b.x, b.y, b.r + 50, _near);
        for (const e of _near) {
          if (e.dead) continue;
          if (b.hit && b.hit.has(e)) continue;
          const rr = e.r + b.r;
          if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
            const d = Math.hypot(b.vx, b.vy) || 1;
            damageEnemy(e, b.dmg, { dx: b.vx / d, dy: b.vy / d, knock: 70 });
            burst(b.x, b.y, '#bffcff', 3, 140, 2, Math.atan2(-b.vy, -b.vx), 0.9);
            if (b.pierce > 0) { b.pierce--; if (!b.hit) b.hit = new Set(); b.hit.add(e); }
            else { remove = true; break; }
          }
        }
      }
      if (remove) bullets.splice(i, 1);
    }

    for (let i = ebullets.length - 1; i >= 0; i--) {
      const b = ebullets[i];
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      let remove = b.life <= 0;
      const rr = b.r + player.r - 3;
      if (!remove && dist2(b.x, b.y, player.x, player.y) < rr * rr) {
        hurtPlayer(b.dmg, b.x, b.y);
        remove = true;
        burst(b.x, b.y, '#ff3ea5', 5, 150, 2.5);
      }
      if (remove) ebullets.splice(i, 1);
    }
  }

  function updatePickups(dt) {
    const p = player;
    const pr = stats.pickupRadius;
    const collect = (arr, isCoin) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        const g = arr[i];
        g.t += dt;
        const d = Math.hypot(p.x - g.x, p.y - g.y) || 1;
        if (!g.pulled && d < pr) g.pulled = true;
        // gems older than 6s drift toward the player from anywhere (anti-frustration)
        if (!g.pulled && g.t > 6) g.pulled = true;
        if (g.pulled) {
          const pull = 420 + (1 - Math.min(1, d / pr)) * 500 + g.t * 200;
          g.vx = lerp(g.vx, ((p.x - g.x) / d) * pull, Math.min(1, 12 * dt));
          g.vy = lerp(g.vy, ((p.y - g.y) / d) * pull, Math.min(1, 12 * dt));
        } else {
          g.vx *= Math.max(0, 1 - 4 * dt); g.vy *= Math.max(0, 1 - 4 * dt);
        }
        g.x += g.vx * dt; g.y += g.vy * dt;
        if (d < p.r + g.r + 4) {
          arr.splice(i, 1);
          if (isCoin) {
            run.coins += g.value;
            SFX('coin');
            burst(g.x, g.y, '#ffd24a', 4, 120, 2.5);
          } else {
            gainXp(g.value);
            SFX('gem');
            burst(g.x, g.y, '#3ef0ff', 3, 100, 2);
          }
        }
      }
    };
    collect(gems, false);
    collect(coins, true);
  }

  function gainXp(v) {
    run.xp += v;
    while (run.xp >= run.xpNeed) {
      run.xp -= run.xpNeed;
      run.level++;
      run.xpNeed = xpForLevel(run.level);
      run.pendingLevelUps++;
    }
    if (run.pendingLevelUps > 0 && state === STATE.PLAY) openLevelUp();
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.life -= dt;
      if (q.life <= 0) { particles.splice(i, 1); continue; }
      const drag = Math.max(0, 1 - q.drag * dt);
      q.vx *= drag; q.vy *= drag;
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.rot += dt * 6;
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.t += dt;
      t.y += t.vy * dt;
      t.vy *= Math.max(0, 1 - 2 * dt);
      if (t.t >= t.dur) texts.splice(i, 1);
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      f.t += dt;
      if (f.kind === 'ring' || f.kind === 'frost') f.r = lerp(4, f.maxR, Math.min(1, f.t / f.dur));
      if (f.t >= f.dur) effects.splice(i, 1);
    }
    if (run && run.announce) { run.announce.t += dt; if (run.announce.t > run.announce.dur) run.announce = null; }
  }

  // ---------------------------------------------------------------- screens / DOM
  const screens = {
    menu: $('menuScreen'), level: $('levelScreen'), pause: $('pauseScreen'), revive: $('reviveScreen'),
    over: $('gameOverScreen'), shop: $('shopScreen'), settings: $('settingsScreen')
  };
  const hud = $('hud');
  function showOnly(name) {
    for (const k in screens) screens[k].classList.toggle('hidden', k !== name);
  }
  function refreshMenu() {
    $('menuBestWave').textContent = save.bestWave;
    $('menuHighScore').textContent = fmtNum(save.highScore);
    $('menuCoins').textContent = fmtNum(save.coins);
    if (typeof refreshDailyButtons === 'function') refreshDailyButtons();
  }
  function goMenu() {
    state = STATE.MENU;
    showOnly('menu');
    hud.classList.add('hidden');
    refreshMenu();
    if (!player) menuBackdrop();
  }
  function menuBackdrop() {
    // idle background: a few drifting enemies around a decorative core
    run = null; player = null;
    enemies = []; bullets = []; ebullets = []; missiles = []; gems = []; coins = []; particles = []; texts = []; effects = [];
    cam.x = 0; cam.y = 0;
  }

  // HUD cache to avoid layout thrash
  const hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function setWidth(id, pct) { const v = pct.toFixed(1); if (hudCache[id] !== v) { hudCache[id] = v; $(id).style.width = v + '%'; } }
  function updateHud() {
    if (!run || !player) return;
    setWidth('hpFill', clamp(player.hp / player.maxHp, 0, 1) * 100);
    setWidth('shieldFill', player.shieldMax > 0 ? clamp(player.shield / player.maxHp, 0, 1) * 100 : 0);
    setText('hpText', Math.ceil(player.hp) + (player.shieldMax > 0 ? ' +' + Math.ceil(player.shield) : '') + ' / ' + player.maxHp);
    setWidth('xpFill', clamp(run.xp / run.xpNeed, 0, 1) * 100);
    setText('levelLabel', 'LV ' + run.level);
    setText('waveLabel', (run.daily ? 'DAILY · ' : '') + 'WAVE ' + run.wave);
    $('waveLabel').classList.toggle('daily', !!run.daily);
    setText('waveTimer', isBossWave(run.wave) ? 'BOSS' : fmtTime(run.waveDur - run.waveTime));
    setText('scoreHud', fmtNum(run.score));
    setText('coinHudVal', fmtNum(run.coins * stats.greed));
    setText('killHudVal', String(run.kills));
    const bw = $('bossWrap');
    if (run.boss && !run.boss.dead) {
      bw.classList.remove('hidden');
      setWidth('bossFill', clamp(run.boss.hp / run.boss.maxHp, 0, 1) * 100);
      setText('bossName', 'ORB WEAVER · WAVE ' + run.wave);
    } else bw.classList.add('hidden');
    $('hint').classList.toggle('hidden', run.hintTimer <= 0);
  }

  // ---------------- level-up
  function rollChoices() {
    const pool = UPGRADES.filter((u) => (run.ups[u.id] | 0) < u.max);
    const out = [];
    while (out.length < 3 && pool.length) {
      const i = Math.floor(gameplayRng() * pool.length);
      out.push(pool.splice(i, 1)[0]);
    }
    // fallback if everything is maxed: offer stat boosts
    while (out.length < 3) out.push({ id: 'heal', name: 'Repair Core', icon: '✚', color: '#4dff9a', max: 99, desc: () => 'Restore 35% HP' });
    return out;
  }
  function renderCards() {
    const wrap = $('cards');
    wrap.innerHTML = '';
    run.choices.forEach((u) => {
      const lvl = run.ups[u.id] | 0;
      const btn = document.createElement('button');
      btn.className = 'card' + (lvl === 0 ? ' new' : '');
      btn.style.setProperty('--card-color', u.color);
      btn.dataset.id = u.id;
      const lvlText = u.id === 'heal' ? 'CONSUMABLE' : lvl === 0 ? 'NEW!' : 'LV ' + lvl + ' → ' + (lvl + 1) + ' / ' + u.max;
      btn.innerHTML = '<div class="card-icon"></div><div class="card-body"><div class="card-name"></div><div class="card-desc"></div><div class="card-lvl"></div></div>';
      btn.querySelector('.card-icon').innerHTML = svgIcon(u.id);
      btn.querySelector('.card-name').textContent = u.name;
      btn.querySelector('.card-desc').textContent = u.desc(lvl);
      btn.querySelector('.card-lvl').textContent = lvlText;
      btn.addEventListener('click', () => chooseUpgrade(u));
      wrap.appendChild(btn);
    });
    const rb = $('rerollBtn');
    rb.disabled = run.rerollUsed;
    if (run.rerollUsed) rb.textContent = 'Reroll used'; else rb.innerHTML = svgIcon('video') + '<span>Watch Ad · Reroll Upgrades</span>';
  }
  function openLevelUp() {
    state = STATE.LEVELUP;
    run.rerollUsed = false;
    run.choices = rollChoices();
    renderCards();
    showOnly('level');
    input.active = false; input.dx = 0; input.dy = 0;
    SFX('levelup');
    ring(player.x, player.y, '#3ef0ff', 120, 0.5, 5);
  }
  function chooseUpgrade(u) {
    if (state !== STATE.LEVELUP) return;
    if (u.id === 'heal') { player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.35); SFX('heal'); }
    else { run.ups[u.id] = (run.ups[u.id] | 0) + 1; recomputeStats(); }
    SFX('card');
    run.pendingLevelUps--;
    if (run.pendingLevelUps > 0) { run.rerollUsed = false; run.choices = rollChoices(); renderCards(); return; }
    state = STATE.PLAY;
    showOnly(null);
  }
  async function reroll() {
    if (state !== STATE.LEVELUP || run.rerollUsed) return;
    SFX('ui');
    const prev = state;
    state = STATE.AD;
    const res = await window.AdManager.showRewarded('reroll');
    state = prev;
    if (res && res.rewarded) {
      run.rerollUsed = true;
      run.choices = rollChoices();
      renderCards();
      SFX('card');
    }
  }

  // ---------------- pause
  function pauseGame() {
    if (state !== STATE.PLAY) return;
    state = STATE.PAUSE;
    input.active = false; input.dx = 0; input.dy = 0;
    const list = $('pauseBuild');
    list.innerHTML = '';
    const ids = Object.keys(run.ups).filter((k) => run.ups[k] > 0);
    if (!ids.length) list.innerHTML = '<span class="build-chip">No upgrades yet</span>';
    ids.forEach((k) => {
      const s = document.createElement('span');
      s.className = 'build-chip';
      s.innerHTML = svgIcon(k) + '<span></span>';
      s.querySelector('span').textContent = UPG_BY_ID[k].name + ' ' + run.ups[k];
      list.appendChild(s);
    });
    showOnly('pause');
  }
  function resumeGame() {
    if (state !== STATE.PAUSE) return;
    state = STATE.PLAY;
    showOnly(null);
  }
  function quitRun() {
    if (state !== STATE.PAUSE) return;
    // quitting counts as finishing the run; bank the coins earned
    bankRun(false);
    goMenu();
  }

  // ---------------- death / revive / game over
  let reviveCountdown = 0;
  const REVIVE_WINDOW = 8;
  function onPlayerDeath() {
    burst(player.x, player.y, '#3ef0ff', 40, 360, 5);
    burst(player.x, player.y, '#ffffff', 16, 220, 3);
    ring(player.x, player.y, '#ff4d6d', 160, 0.6, 6);
    shake(20);
    SFX('bigkill');
    input.active = false; input.dx = 0; input.dy = 0;
    if (!run.revived) {
      state = STATE.REVIVE;
      reviveCountdown = REVIVE_WINDOW;
      showOnly('revive');
    } else {
      endRun();
    }
  }
  async function doRevive() {
    if (state !== STATE.REVIVE) return;
    SFX('ui');
    state = STATE.AD;
    const res = await window.AdManager.showRewarded('revive');
    if (res && res.rewarded) {
      run.revived = true;
      player.hp = player.maxHp;
      player.shield = player.shieldMax;
      player.invuln = 3;
      // shockwave clears nearby enemies
      const R = 280;
      for (const e of enemies) {
        if (e.dead) continue;
        if (dist2(e.x, e.y, player.x, player.y) < (R + e.r) * (R + e.r)) {
          if (e.boss) damageEnemy(e, e.maxHp * 0.08, { noCrit: true, hitStop: false });
          else { e.hp = 0; killEnemy(e, Math.atan2(e.y - player.y, e.x - player.x)); }
        }
      }
      ebullets.length = 0;
      ring(player.x, player.y, '#3ef0ff', R, 0.6, 10);
      effects.push({ kind: 'flash', t: 0, dur: 0.4, color: 'rgba(62,240,255,' });
      SFX('revive');
      state = STATE.PLAY;
      showOnly(null);
    } else {
      endRun();
    }
  }
  function skipRevive() { if (state === STATE.REVIVE) endRun(); }

  function coinsEarned() { return Math.floor(run.coins * stats.greed) + run.wave * 2 + Math.floor(run.kills / 25); }

  function bankRun(countAsCompleted) {
    if (!run || run.banked) return 0;
    run.banked = true;
    const earned = coinsEarned();
    save.coins += earned;
    if (countAsCompleted !== false) save.runsCompleted++;
    // Daily Gauntlet runs use a standardized loadout, so they don't touch normal-mode records.
    const newBest = !run.daily && (run.wave > save.bestWave || run.score > save.highScore);
    if (!run.daily) {
      save.bestWave = Math.max(save.bestWave, run.wave);
      save.highScore = Math.max(save.highScore, Math.floor(run.score));
    }
    persist();
    run.earned = earned;
    run.newBest = newBest;
    run.league = reportLeague(run);
    return earned;
  }

  function endRun() {
    if (!run || state === STATE.GAMEOVER) return;
    state = STATE.GAMEOVER;
    bankRun(true);
    $('goWave').textContent = run.wave;
    $('goScore').textContent = fmtNum(run.score);
    $('goKills').textContent = run.kills;
    $('goTime').textContent = fmtTime(run.time);
    $('goCoins').textContent = fmtNum(run.earned);
    $('goDoubled').classList.add('hidden');
    $('newBest').classList.toggle('hidden', !run.newBest);
    renderCompetitiveResult();
    const db = $('doubleBtn');
    db.disabled = false;
    db.classList.remove('hidden');
    db.innerHTML = svgIcon('video') + '<span>Watch Ad · 2x Coins</span>';
    showOnly('over');
    shareFeedbackUntil = 0;
    hud.classList.add('hidden');
    SFX('gameover');
  }

  async function doubleCoins() {
    if (state !== STATE.GAMEOVER || run.doubled) return;
    SFX('ui');
    state = STATE.AD;
    const res = await window.AdManager.showRewarded('double_coins');
    state = STATE.GAMEOVER;
    if (res && res.rewarded) {
      run.doubled = true;
      save.coins += run.earned;
      persist();
      $('goCoins').textContent = fmtNum(run.earned * 2);
      $('goDoubled').classList.remove('hidden');
      $('doubleBtn').classList.add('hidden');
      SFX('buy');
      refreshMenu();
    }
  }

  function startRun(daily) {
    if (window.SocialCompetitive && social && social.isOpen()) social.close();
    newRun(daily || null);
    state = STATE.PLAY;
    showOnly(null);
    hud.classList.remove('hidden');
    SFX('ui');
  }

  async function playAgain() {
    if (state !== STATE.GAMEOVER) return;
    SFX('ui');
    state = STATE.AD;
    // Interstitial ONLY here: Game Over -> Play Again. Rules enforced in AdManager.
    await window.AdManager.showInterstitial({ placement: 'gameover_play_again', runsCompleted: save.runsCompleted, inCombat: false });
    // After a Daily Gauntlet run, "Play Again" returns to the menu (a new daily try must go through the attempt rules).
    if (run && run.daily) { goMenu(); return; }
    startRun();
  }

  /* ======================= Social & Competitive (shared engine) ======================= */
  // Weekly leagues (Bronze -> Apex), UTC-seeded Daily Gauntlet, Challenge-a-Friend.
  // Stage 1 = offline LocalGhostAdapter: no network, no PII, no server.
  let social = null;

  // League points per run: score + waves cleared + bosses defeated (diminishing on score so
  // long runs help but don't trivialize the weekly ladder).
  function leaguePointsFor(r) {
    const wavesCleared = Math.max(0, r.wave - 1);
    return Math.round(Math.min(400, Math.sqrt(Math.max(0, r.score)) * 1.6) + wavesCleared * 8 + r.bosses * 45);
  }
  function reportLeague(r) {
    if (!social) return null;
    try {
      if (r.daily) {
        const res = social.completeDaily(Math.floor(r.score));
        const extra = social.reportScore({ points: Math.max(0, r.wave - 1) * 4 + r.bosses * 25, score: Math.floor(r.score) });
        return { daily: true, best: res.best, improved: res.improved, points: (res.league ? res.league.points : 0) + extra.points, rank: extra.rankAfter };
      }
      const res = social.reportScore({ points: leaguePointsFor(r), score: Math.floor(r.score) });
      return { daily: false, points: res.points, rank: res.rankAfter };
    } catch (e) { console.warn('league report', e); return null; }
  }
  function tierName() {
    try { return window.SocialCompetitive.TIERS[social.state.league.tier].name; } catch (e) { return 'League'; }
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function renderCompetitiveResult() {
    const L = run.league;
    const box = $('goLeague');
    if (!box) return;
    if (!L) { box.classList.add('hidden'); } else {
      box.classList.remove('hidden');
      const dailyTxt = L.daily ? svgIcon('calendar') + '<span>Daily Gauntlet · ' + esc(run.daily.modifier) + ' · Best today ' + fmtNum(L.best) + (L.improved ? ' · NEW BEST' : '') + '</span>' : '';
      box.innerHTML = (dailyTxt ? '<div class="go-league-line">' + dailyTxt + '</div>' : '') +
        '<div class="go-league-line">' + svgIcon('trophy') + '<span>+' + fmtNum(L.points) + ' league pts · ' + esc(tierName()) + ' #' + L.rank + '</span></div>';
    }
    $('goTitle').textContent = run.daily ? 'GAUNTLET OVER' : 'RUN OVER';
    refreshDailyButtons();
  }
  function playDaily() {
    if (!social) return;
    SFX('ui');
    const st = social.dailyStatus();
    if (st.canPlayFree) { social.startDaily(); return; }
    social.open('daily'); // hub explains attempts and offers the opt-in rewarded extra attempt
  }
  function shareRun() {
    if (!social || !run) return;
    SFX('ui');
    const score = Math.floor(run.score);
    const seed = run.daily ? run.daily.date : 'W' + run.wave;
    shareFeedbackUntil = Date.now() + 2600;
    social.shareChallenge(score, seed).then((r) => {
      const b = $('goShareBtn');
      shareFeedbackUntil = Date.now() + 2600;
      if (b) {
        if (r && r.method === 'failed') b.textContent = 'Could not share';
        else b.innerHTML = svgIcon('check') + '<span>' + (r && r.method === 'copied' ? 'Copied! Send it to a friend' : 'Challenge sent!') + '</span>';
      }
    }).catch(() => {});
  }
  let shareFeedbackUntil = 0;
  function refreshDailyButtons() {
    if (!social) return;
    const st = social.dailyStatus();
    const ch = social.dailyInfo();
    const label = st.canPlayFree ? (st.attemptsUsed === 0 ? 'FREE TRY' : 'TRY READY')
      : st.adLeft > 0 ? 'AD FOR +1 TRY' : 'DONE · ' + fmtNum(st.best);
    const mb = $('dailyBtn');
    if (mb) mb.innerHTML = '<span class="daily-main">' + svgIcon('calendar') + ' DAILY GAUNTLET</span> <small class="daily-sub"></small>';
    const sub = mb && mb.querySelector('.daily-sub');
    if (sub) { sub.textContent = ch.modifier + ' · ' + label + (st.streak > 1 ? ' · ' : ''); if (st.streak > 1) sub.insertAdjacentHTML('beforeend', svgIcon('flame') + st.streak); }
    const gb = $('goShareBtn');
    if (gb && Date.now() > shareFeedbackUntil) gb.innerHTML = svgIcon('share') + '<span>Challenge a Friend · ' + fmtNum(run ? run.score : 0) + '</span>';
  }
  function initSocial() {
    if (!window.SocialCompetitive) return;
    try {
      social = window.SocialCompetitive.init({
        gameId: 'orbit-breaker',
        gameName: 'Orbit Breaker',
        callsignPrefix: 'ORBIT-',
        adapter: 'local', // 'local' | 'pgs' | 'supabase' | 'lootlocker' (docs/social-competitive-frameworks.md)
        adManager: window.AdManager,
        launcherSelector: '#btn-trophy',
        floatingLauncher: false,
        dailyModifiers: DAILY_MOD_NAMES,
        hooks: {
          startDaily: function (ch) {
            ch.modifierDesc = (DAILY_MODS[ch.modifier] || {}).desc || '';
            if (state === STATE.PLAY || state === STATE.PAUSE || state === STATE.LEVELUP || state === STATE.REVIVE) bankRun(false);
            startRun(ch);
            announce('DAILY GAUNTLET · ' + ch.modifier.toUpperCase(), '#ffd24a');
          },
          grantReward: function (r) {
            if (r && r.coins) { save.coins += Math.round(r.coins); persist(); refreshMenu(); SFX('buy'); }
          },
          getShareScore: function () {
            return Math.max(save.highScore, social ? social.state.daily.best : 0);
          },
          playSound: function (n) { SFX(n === 'rankUp' ? 'levelup' : 'ui'); }
        }
      });
    } catch (e) { console.warn('SocialCompetitive init', e); social = null; }
    if (!social) { ['btn-trophy', 'dailyBtn', 'goShareBtn'].forEach((id) => { const el = $(id); if (el) el.classList.add('hidden'); }); return; }
    refreshDailyButtons();
    setInterval(() => { if (state === STATE.MENU || state === STATE.GAMEOVER) refreshDailyButtons(); }, 2000);
  }

  // ---------------- shop
  function renderShop() {
    $('shopCoins').textContent = fmtNum(save.coins);
    const list = $('shopList');
    list.innerHTML = '';
    META_DEFS.forEach((def) => {
      const lvl = save.meta[def.id] | 0;
      const maxed = lvl >= def.max;
      const cost = metaCost(def, lvl);
      const row = document.createElement('div');
      row.className = 'shop-item';
      let pips = '';
      for (let i = 0; i < def.max; i++) pips += '<span class="pip' + (i < lvl ? ' on' : '') + '"></span>';
      row.innerHTML = '<div class="shop-icon"></div><div class="shop-info"><div class="shop-name"></div><div class="shop-desc"></div><div class="shop-pips">' + pips + '</div></div>';
      row.querySelector('.shop-icon').innerHTML = svgIcon(def.id);
      row.querySelector('.shop-name').textContent = def.name + '  ·  Lv ' + lvl;
      row.querySelector('.shop-desc').textContent = def.desc;
      const b = document.createElement('button');
      b.className = 'btn shop-buy' + (maxed ? ' maxed' : '');
      if (maxed) b.textContent = 'MAX'; else b.innerHTML = svgIcon('coin') + '<span>' + fmtNum(cost) + '</span>';
      b.disabled = maxed;
      b.dataset.id = def.id;
      b.addEventListener('click', () => buyMeta(def));
      row.appendChild(b);
      list.appendChild(row);
    });
  }
  function buyMeta(def) {
    const lvl = save.meta[def.id] | 0;
    if (lvl >= def.max) return;
    const cost = metaCost(def, lvl);
    if (save.coins < cost) { SFX('deny'); return; }
    save.coins -= cost;
    save.meta[def.id] = lvl + 1;
    persist();
    SFX('buy');
    renderShop();
    refreshMenu();
  }
  function openShop(from) {
    returnScreen = from;
    state = STATE.SHOP;
    renderShop();
    showOnly('shop');
    SFX('ui');
  }
  function closeShop() {
    SFX('ui');
    if (returnScreen === STATE.GAMEOVER) { state = STATE.GAMEOVER; showOnly('over'); }
    else goMenu();
  }

  // ---------------- settings
  function renderSettings() {
    const s = save.settings;
    const setT = (id, on) => { const el = $(id); el.setAttribute('aria-pressed', on ? 'true' : 'false'); el.textContent = on ? 'ON' : 'OFF'; };
    setT('soundToggle', s.sound);
    setT('musicToggle', s.music);
    setT('shakeToggle', s.shake);
    const c = window.AdManager ? window.AdManager.getConsentStatus() : null;
    $('consentInfo').textContent = c ? 'Ad consent status: ' + c.status + (c.simulated ? ' (simulated in browser)' : '') : '';
  }
  function openSettings(from) {
    returnScreen = from;
    state = STATE.SETTINGS;
    renderSettings();
    showOnly('settings');
    SFX('ui');
  }
  function closeSettings() {
    SFX('ui');
    goMenu();
  }
  function applyAudioSettings() {
    const A = window.OrbitAudio;
    if (!A) return;
    A.setMuted(!save.settings.sound);
    if (save.settings.sound && save.settings.music) A.startMusic(); else A.stopMusic();
  }
  let resetArmed = false;
  function resetProgress() {
    const b = $('resetBtn');
    if (!resetArmed) { resetArmed = true; b.textContent = 'CONFIRM?'; setTimeout(() => { resetArmed = false; b.textContent = 'RESET'; }, 3000); return; }
    resetArmed = false; b.textContent = 'RESET';
    const settings = save.settings;
    save = defaultSave();
    save.settings = settings;
    persist();
    refreshMenu();
    SFX('deny');
  }

  // ---------------- button bindings
  function bindUI() {
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', (e) => { unlockAudio(); fn(e); }); };
    on('playBtn', () => { if (state === STATE.MENU) startRun(); });
    on('dailyBtn', () => { if (state === STATE.MENU || state === STATE.GAMEOVER) playDaily(); });
    on('goShareBtn', shareRun);
    on('shopBtn', () => openShop(STATE.MENU));
    on('settingsBtn', () => openSettings(STATE.MENU));
    on('pauseBtn', pauseGame);
    on('resumeBtn', resumeGame);
    on('quitBtn', quitRun);
    on('rerollBtn', reroll);
    on('reviveBtn', doRevive);
    on('skipReviveBtn', skipRevive);
    on('doubleBtn', doubleCoins);
    on('againBtn', playAgain);
    on('goShopBtn', () => { if (state === STATE.GAMEOVER) openShop(STATE.GAMEOVER); });
    on('goMenuBtn', () => { if (state === STATE.GAMEOVER) goMenu(); });
    on('shopBackBtn', closeShop);
    on('settingsBackBtn', closeSettings);
    on('soundToggle', () => { save.settings.sound = !save.settings.sound; persist(); applyAudioSettings(); renderSettings(); SFX('ui'); });
    on('musicToggle', () => { save.settings.music = !save.settings.music; persist(); applyAudioSettings(); renderSettings(); SFX('ui'); });
    on('shakeToggle', () => { save.settings.shake = !save.settings.shake; persist(); renderSettings(); SFX('ui'); });
    on('privacyBtn', async () => { SFX('ui'); if (window.AdManager) await window.AdManager.showPrivacyOptions(); renderSettings(); });
    on('resetBtn', resetProgress);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state === STATE.PLAY) pauseGame();
    });
    // unlock audio on any first interaction
    ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, { passive: true }));
  }


  // ---------------------------------------------------------------- v2 art: illustrated sprites, painted nebula, neon bloom
  const ART_SRC = {
    bg: 'assets/bg-space.webp', player: 'assets/ship-player.png',
    chaser: 'assets/enemy-chaser.png', splitter: 'assets/enemy-splitter.png', shard: 'assets/enemy-shard.png',
    dasher: 'assets/enemy-dasher.png', orbiter: 'assets/enemy-orbiter.png', boss: 'assets/boss-weaver.png'
  };
  const ART = {};
  const ART_TINT = {}; // pre-rendered tinted silhouettes for hit flashes / frost (avoids per-frame compositing tricks)
  function makeTint(img, color) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }
  Object.keys(ART_SRC).forEach((k) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      if (k === 'bg') return;
      try { ART_TINT[k] = { white: makeTint(im, '#ffffff'), frost: makeTint(im, '#8fe6ff'), hurt: makeTint(im, '#ff4d6d') }; } catch (e) {}
    };
    im.src = ART_SRC[k];
    ART[k] = im;
  });
  const artOk = (k) => { const im = ART[k]; return !!(im && im.complete && im.naturalWidth > 0); };

  // Soft radial glow sprites (cached) for additive bloom
  const GLOW = {};
  function glowSprite(color) {
    if (GLOW[color]) return GLOW[color];
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, color);
    rg.addColorStop(0.25, color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 1;
    g.fillStyle = rg;
    g.fillRect(0, 0, 64, 64);
    // fade the mid tones
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.4, 'rgba(0,0,0,0.45)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    GLOW[color] = c;
    return c;
  }
  function drawGlow(x, y, radius, color, alpha) {
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }
  // Convert a hex color to a cached rgba-free glow key; non-hex colors fall back to cyan-white
  const glowKey = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#bffcff');

  // Draw a sprite centered, rotated so its painted nose (pointing UP in the source art) faces 'angle' (canvas radians, 0 = +x)
  function drawSprite(key, x, y, size, angle, opts) {
    const im = ART[key];
    const o = opts || {};
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.PI / 2);
    if (o.scaleX || o.scaleY) ctx.scale(o.scaleX || 1, o.scaleY || 1);
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.drawImage(im, -size / 2, -size / 2, size, size);
    const t = ART_TINT[key];
    if (t) {
      if (o.frost) { ctx.globalAlpha = (o.alpha == null ? 1 : o.alpha) * 0.55; ctx.drawImage(t.frost, -size / 2, -size / 2, size, size); }
      if (o.flash > 0) { ctx.globalAlpha = (o.alpha == null ? 1 : o.alpha) * Math.min(1, o.flash); ctx.drawImage(o.hurt ? t.hurt : t.white, -size / 2, -size / 2, size, size); }
    }
    ctx.restore();
  }

  // Animated engine plume: additive teardrop flame pointing backwards along -y in local space (sprite nose is -y after rotation)
  function drawPlume(len, wid, color, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(255,255,255,' + (0.95 * alpha) + ')');
    g.addColorStop(0.25, color.replace('ALPHA', String(0.85 * alpha)));
    g.addColorStop(1, color.replace('ALPHA', '0'));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-wid, 0);
    ctx.quadraticCurveTo(-wid * 0.6, len * 0.6, 0, len);
    ctx.quadraticCurveTo(wid * 0.6, len * 0.6, wid, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- rendering
  function drawBackground() {
    const painted = artOk('bg');
    if (painted) {
      // Painted deep-space nebula, cover-fitted and oversized so a slow parallax drift never reveals edges.
      const im = ART.bg;
      const scale = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.22;
      const dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
      const mx = (dw - W) / 2, my = (dh - H) / 2;
      // smooth bounded drift (never wraps, never shows seams)
      const ox = Math.sin(cam.x * 0.0009) * mx * 0.9;
      const oy = Math.sin(cam.y * 0.0009) * my * 0.9;
      ctx.drawImage(im, (W - dw) / 2 + ox, (H - dh) / 2 + oy, dw, dh);
      // darken for sprite contrast + vignette
      ctx.fillStyle = 'rgba(3,4,16,0.34)';
      ctx.fillRect(0, 0, W, H);
    } else {
      const g = ctx.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H * 0.45, Math.max(W, H) * 0.8);
      g.addColorStop(0, '#0e1333');
      g.addColorStop(1, '#04050d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const neb = [[0.2, 0.3, '#3a1d7a'], [0.8, 0.7, '#0d4a66'], [0.6, 0.15, '#5a1648']];
      for (let i = 0; i < neb.length; i++) {
        const px = ((neb[i][0] * W - cam.x * 0.08) % (W * 1.5) + W * 1.5) % (W * 1.5) - W * 0.25;
        const py = ((neb[i][1] * H - cam.y * 0.08) % (H * 1.5) + H * 1.5) % (H * 1.5) - H * 0.25;
        const rg = ctx.createRadialGradient(px, py, 0, px, py, Math.max(W, H) * 0.45);
        rg.addColorStop(0, neb[i][2] + '55');
        rg.addColorStop(1, neb[i][2] + '00');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }
    }

    // parallax starfield layers (drift over the painting; a few bright stars get cross-shaped sparkle)
    const layers = painted ? [[0.18, 1.0, 0.45], [0.42, 1.6, 0.75], [0.7, 2.2, 0.9]] : [[0.25, 1.1, 0.35], [0.5, 1.7, 0.6]];
    for (const [par, size, alpha] of layers) {
      const cell = 140;
      const ox = cam.x * par, oy = cam.y * par;
      const x0 = Math.floor((ox - W / 2) / cell) - 1, x1 = Math.floor((ox + W / 2) / cell) + 1;
      const y0 = Math.floor((oy - H / 2) / cell) - 1, y1 = Math.floor((oy + H / 2) / cell) + 1;
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
        for (let k = 0; k < 3; k++) {
          const hx = hash2(cx * 7 + k, cy * 13 + Math.round(par * 100));
          const hy = hash2(cx * 11 + k * 3, cy * 5 + 17);
          const sx = cx * cell + hx * cell - ox + W / 2;
          const sy = cy * cell + hy * cell - oy + H / 2;
          const tw = 0.55 + 0.45 * Math.sin(globalTime * 2 + hx * 20);
          const ss = size * (0.6 + hy);
          ctx.globalAlpha = alpha * tw;
          ctx.fillStyle = hy > 0.8 ? '#cfe6ff' : hy > 0.5 ? '#e8dcff' : '#ffffff';
          ctx.fillRect(sx, sy, ss, ss);
          if (painted && hy > 0.93) {
            ctx.globalAlpha = alpha * tw * 0.55;
            ctx.fillRect(sx - ss * 1.6, sy + ss * 0.35, ss * 4.2, Math.max(0.6, ss * 0.3));
            ctx.fillRect(sx + ss * 0.35, sy - ss * 1.6, Math.max(0.6, ss * 0.3), ss * 4.2);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    // faint holographic navigation grid (near layer) keeps a sense of motion without muddying the nebula
    const gs = 80;
    const left = cam.x - W / 2, top = cam.y - H / 2;
    ctx.lineWidth = 1;
    ctx.strokeStyle = painted ? 'rgba(110,150,255,0.07)' : 'rgba(90,120,220,0.13)';
    ctx.beginPath();
    for (let x = Math.floor(left / gs) * gs; x < left + W + gs; x += gs) { const sx = Math.round(x - left) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, H); }
    for (let y = Math.floor(top / gs) * gs; y < top + H + gs; y += gs) { const sy = Math.round(y - top) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(W, sy); }
    ctx.stroke();
    ctx.fillStyle = painted ? 'rgba(140,190,255,0.16)' : 'rgba(120,160,255,0.22)';
    for (let x = Math.floor(left / gs) * gs; x < left + W + gs; x += gs) {
      for (let y = Math.floor(top / gs) * gs; y < top + H + gs; y += gs) {
        ctx.fillRect(x - left - 1.2, y - top - 1.2, 2.4, 2.4);
      }
    }

    if (painted) {
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.78);
      vg.addColorStop(0, 'rgba(0,0,10,0)');
      vg.addColorStop(1, 'rgba(0,0,10,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function poly(x, y, r, sides, rot) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * TAU;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  const ENEMY_SPRITE_SCALE = { chaser: 3.3, splitter: 3.1, shard: 3.4, dasher: 3.6, orbiter: 3.5, boss: 3.0 };
  function enemyFacing(e) {
    const p = player;
    const toPlayer = p ? Math.atan2(p.y - e.y, p.x - e.x) : Math.PI / 2;
    if (e.type === 'dasher') {
      if (e.state === 'windup' || e.state === 'dash') return Math.atan2(e.dashY, e.dashX);
      return toPlayer;
    }
    if (e.type === 'orbiter' && (e.state === 'lunge')) return Math.atan2(e.dashY, e.dashX);
    if (e.type === 'shard') return e.rot; // splinters tumble
    return toPlayer;
  }
  function drawEnemy(e, sx, sy) {
    const flash = e.flash > 0;
    const spawn = e.spawnAnim > 0 ? 1 - e.spawnAnim / (e.boss ? 1 : 0.35) : 1;
    const scale = clamp(spawn, 0.05, 1) * (e.spawnAnim > 0 ? 1 + Math.sin(spawn * Math.PI) * 0.25 : 1);
    const r = e.r * scale;
    const key = e.type;
    if (artOk(key)) {
      const size = e.r * (ENEMY_SPRITE_SCALE[key] || 3.2) * scale;
      const face = enemyFacing(e);
      ctx.save();
      // spawn-in: holographic ring
      if (e.spawnAnim > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 0.8 * (1 - spawn);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, e.r * (2.4 - spawn * 1.2), 0, TAU); ctx.stroke();
        ctx.restore();
      }
      // under-glow so each class reads instantly against the nebula
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = e.boss ? 0.55 + 0.2 * Math.sin(globalTime * 5) : 0.38;
      drawGlow(sx, sy, size * (e.boss ? 0.62 : 0.55), e.slow > 0 ? '#8ff3ff' : glowKey(e.color), pulse * scale);
      ctx.restore();

      // thruster glow behind moving enemies (dashers flare when dashing)
      if (e.type === 'dasher' || e.type === 'orbiter') {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(face + Math.PI / 2);
        ctx.translate(0, size * 0.36);
        const boost = (e.type === 'dasher' && e.state === 'dash') || (e.type === 'orbiter' && e.state === 'lunge') ? 2.2 : 1;
        const fl = size * 0.28 * boost * (0.85 + 0.15 * Math.sin(globalTime * 30 + e.seed));
        drawPlume(fl, size * 0.07, e.type === 'dasher' ? 'rgba(255,170,60,ALPHA)' : 'rgba(80,255,200,ALPHA)', 0.9 * scale);
        ctx.restore();
      }

      // boss: rotating energy halo + orbiting nodes behind the hull
      if (e.boss) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.globalCompositeOperation = 'lighter';
        ctx.rotate(globalTime * 0.6);
        ctx.strokeStyle = 'rgba(255,62,165,0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 14]);
        ctx.beginPath(); ctx.arc(0, 0, size * 0.5, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.rotate(-globalTime * 1.1);
        ctx.strokeStyle = 'rgba(170,110,255,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, size * 0.56, 0, TAU); ctx.stroke();
        for (let k = 0; k < 3; k++) {
          const a = globalTime * 1.5 + (k / 3) * TAU;
          drawGlow(Math.cos(a) * r * 1.45, Math.sin(a) * r * 1.45, 14, '#ff3ea5', 0.9);
        }
        ctx.restore();
        // pulsing core bloom
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(sx, sy, r * (0.75 + 0.1 * Math.sin(globalTime * 6)), '#ff4fa8', 0.55 * scale);
        ctx.restore();
      }

      // drop shadow for depth
      ctx.save();
      ctx.globalAlpha = 0.35 * scale;
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(sx + size * 0.04, sy + size * 0.08, size * 0.36, size * 0.3, 0, 0, TAU); ctx.fill();
      ctx.restore();

      const bob = e.type === 'shard' ? 1 : 1 + Math.sin(globalTime * 4 + e.seed) * 0.025;
      drawSprite(key, sx, sy, size * bob, face, {
        flash: flash ? Math.min(1, e.flash / 0.08) * (e.boss ? 0.38 : 0.55) : 0,
        frost: e.slow > 0,
        alpha: e.spawnAnim > 0 ? 0.35 + 0.65 * spawn : 1
      });

      if (e.type === 'dasher' && e.state === 'windup') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(globalTime * 30);
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(sx, sy, size * 0.55, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      if (e.type === 'orbiter' && e.state === 'windup') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#bffff0'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(sx, sy, size * 0.52, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      if (e.type === 'dasher' && e.state === 'windup' && player) {
        // telegraph line
        ctx.save();
        ctx.strokeStyle = 'rgba(255,176,46,0.55)';
        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + e.dashX * 280, sy + e.dashY * 280); ctx.stroke();
        ctx.restore();
      }
      if (!e.boss && e.maxHp > 60 && e.hp < e.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(sx - e.r, sy - e.r - 12, e.r * 2, 4);
        ctx.fillStyle = '#ff6b8a';
        ctx.fillRect(sx - e.r, sy - e.r - 12, e.r * 2 * clamp(e.hp / e.maxHp, 0, 1), 4);
      }
      return;
    }
    // fallback: original vector shapes if art has not loaded
    ctx.save();
    ctx.translate(sx, sy);
    if (e.slow > 0) { ctx.shadowColor = '#8ff3ff'; ctx.shadowBlur = 12; }
    else { ctx.shadowColor = e.color; ctx.shadowBlur = e.boss ? 26 : 10; }
    const fill = flash ? '#ffffff' : e.slow > 0 ? '#7fdcff' : e.color;
    ctx.fillStyle = fill;
    ctx.strokeStyle = flash ? '#ffffff' : 'rgba(255,255,255,0.75)';
    ctx.lineWidth = e.boss ? 3 : 1.5;
    if (e.sides === 0 || e.type === 'chaser' || e.type === 'boss') { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke(); }
    else { ctx.rotate(e.rot); poly(0, 0, r, e.sides, 0); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  function drawPlayer(sx, sy) {
    const p = player;
    const sprite = artOk('player');
    // trail
    if (sprite) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        const a = (1 - t.t / 0.35) * 0.28;
        drawGlow(t.x - cam.x + W / 2, t.y - cam.y + H / 2, p.r * (1.6 - t.t / 0.35), '#3ef0ff', a);
      }
      ctx.restore();
    } else {
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        const a = (1 - t.t / 0.35) * 0.35;
        ctx.fillStyle = 'rgba(62,240,255,' + a + ')';
        ctx.beginPath(); ctx.arc(t.x - cam.x + W / 2, t.y - cam.y + H / 2, p.r * (1 - t.t / 0.35) * 0.8, 0, TAU); ctx.fill();
      }
    }
    const dead = state === STATE.REVIVE || state === STATE.GAMEOVER;
    if (dead && state === STATE.GAMEOVER) return;
    ctx.save();
    ctx.translate(sx, sy);
    if (p.invuln > 0 && Math.floor(globalTime * 16) % 2 === 0 && p.invuln < 2.9) ctx.globalAlpha = 0.45;
    // outer orbit ring
    ctx.save();
    ctx.rotate(globalTime * 1.8);
    ctx.strokeStyle = 'rgba(62,240,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, p.r + 13, (p.r + 13) * 0.42, 0, 0, TAU); ctx.stroke();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    drawGlow(p.r + 13, 0, 8, '#3ef0ff', 0.9);
    ctx.restore();
    ctx.fillStyle = '#d8feff';
    ctx.beginPath(); ctx.arc(p.r + 13, 0, 2.6, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.rotate(-globalTime * 1.3 + 1);
    ctx.strokeStyle = 'rgba(255,62,165,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, 0, p.r + 9, (p.r + 9) * 0.5, 0, 0, TAU); ctx.stroke();
    ctx.restore();

    // shield bubble
    if (p.shieldMax > 0 && p.shield > 0) {
      const a = 0.25 + 0.5 * (p.shield / p.shieldMax);
      ctx.save();
      const sg = ctx.createRadialGradient(0, 0, p.r + 6, 0, 0, p.r + 19);
      sg.addColorStop(0, 'rgba(77,255,154,0)');
      sg.addColorStop(1, 'rgba(77,255,154,' + (a * 0.35) + ')');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(0, 0, p.r + 19, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(120,255,180,' + a + ')';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#4dff9a'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(0, 0, p.r + 18, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    if (p.invuln > 2.0) { // revive invincibility aura
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, p.r + 22 + Math.sin(globalTime * 12) * 3, 0, TAU); ctx.stroke();
    }

    ctx.rotate(p.angle);
    if (sprite) {
      const size = p.r * 3.9;
      const moving = Math.hypot(p.vx, p.vy) > 20;
      // twin thruster plumes from the two rear engines (local +x is the nose)
      ctx.save();
      ctx.rotate(Math.PI / 2); // plume helper points along +y; rotate so +y is behind the ship (-x)
      const flick = 0.85 + 0.15 * Math.sin(globalTime * 40) + Math.random() * 0.08;
      const len = size * (moving ? 0.42 : 0.26) * flick;
      for (const off of [-size * 0.105, size * 0.105]) {
        ctx.save();
        ctx.translate(0, size * 0.40);
        ctx.translate(off, 0);
        drawPlume(len, size * 0.045, 'rgba(70,220,255,ALPHA)', 1);
        drawPlume(len * 0.55, size * 0.025, 'rgba(190,150,255,ALPHA)', 0.8);
        ctx.restore();
      }
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(0, 0, size * 0.55, '#3ef0ff', 0.22);
      ctx.restore();
      ctx.rotate(-Math.PI / 2); // drawSprite expects nose-up art and adds +PI/2 itself
      ctx.globalAlpha *= 1;
      const flashAmt = p.hurtFlash > 0 ? Math.min(1, p.hurtFlash / 0.25) * 0.85 : 0;
      // draw in world orientation: undo nothing else
      drawSprite('player', 0, 0, size, 0, { flash: flashAmt, hurt: true });
      if (p.muzzle > 0) {
        ctx.save();
        ctx.rotate(Math.PI / 2);
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(size * 0.5, 0, 12 + Math.random() * 4, '#bffcff', 0.95);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(size * 0.5, 0, 3.5, 0, TAU); ctx.fill();
        ctx.restore();
      }
    } else {
      ctx.shadowColor = '#3ef0ff'; ctx.shadowBlur = 18;
      ctx.fillStyle = p.hurtFlash > 0 ? '#ff6b8a' : '#dffcff';
      ctx.beginPath();
      ctx.moveTo(p.r * 1.35, 0);
      ctx.lineTo(-p.r * 0.7, p.r * 0.95);
      ctx.lineTo(-p.r * 0.3, 0);
      ctx.lineTo(-p.r * 0.7, -p.r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3ef0ff'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();

    // orbiting sawblades: glowing energy discs
    if (stats.sawCount && run) {
      for (let i = 0; i < stats.sawCount; i++) {
        const a = p.sawAngle + (i / stats.sawCount) * TAU;
        const x = sx + Math.cos(a) * 62, y = sy + Math.sin(a) * 62;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(x, y, 26, '#ffd24a', 0.55);
        ctx.restore();
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(globalTime * 14);
        ctx.shadowColor = '#ffd24a'; ctx.shadowBlur = 12;
        const bg = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
        bg.addColorStop(0, '#fffbe6'); bg.addColorStop(0.5, '#ffe79a'); bg.addColorStop(1, '#ff9f1c');
        ctx.fillStyle = bg;
        ctx.beginPath();
        const teeth = 8;
        for (let k = 0; k < teeth * 2; k++) {
          const rr = k % 2 === 0 ? 14 : 9;
          const aa = (k / (teeth * 2)) * TAU;
          if (k === 0) ctx.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr); else ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#3a2a00';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.strokeStyle = 'rgba(255,210,74,0.16)';
      ctx.setLineDash([4, 8]);
      ctx.beginPath(); ctx.arc(sx, sy, 62, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawBackground();

    // camera shake
    ctx.save();
    ctx.translate(cam.shakeX, cam.shakeY);
    const ox = -cam.x + W / 2, oy = -cam.y + H / 2;
    const onScreen = (x, y, m) => x > cam.x - W / 2 - m && x < cam.x + W / 2 + m && y > cam.y - H / 2 - m && y < cam.y + H / 2 + m;

    // menu decorative scene
    if (!player) {
      drawMenuScene(ox, oy);
      ctx.restore();
      return;
    }

    // effects under entities
    for (const f of effects) {
      if (f.kind === 'frost') {
        const k = f.t / f.dur;
        ctx.fillStyle = 'rgba(143,243,255,' + (0.22 * (1 - k)) + ')';
        ctx.beginPath(); ctx.arc(f.x + ox, f.y + oy, f.r, 0, TAU); ctx.fill();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(120,220,255,' + (0.4 * (1 - k)) + ')';
        ctx.lineWidth = 12;
        ctx.beginPath(); ctx.arc(f.x + ox, f.y + oy, f.r, 0, TAU); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = 'rgba(220,252,255,' + (1 - k) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(f.x + ox, f.y + oy, f.r, 0, TAU); ctx.stroke();
      }
    }

    // pickups
    for (const g of gems) {
      if (!onScreen(g.x, g.y, 20)) continue;
      const x = g.x + ox, y = g.y + oy + Math.sin(g.t * 5) * 1.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(x, y, g.r * 3.2, g.value > 1 ? '#b18cff' : '#3ef0ff', 0.55);
      ctx.restore();
      ctx.save();
      ctx.translate(x, y); ctx.rotate(Math.PI / 4 + g.t * 2);
      ctx.shadowColor = '#3ef0ff'; ctx.shadowBlur = 10;
      ctx.fillStyle = g.value > 1 ? '#b18cff' : '#5ff6ff';
      ctx.fillRect(-g.r, -g.r, g.r * 2, g.r * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(-g.r * 0.4, -g.r * 0.4, g.r * 0.8, g.r * 0.8);
      ctx.restore();
    }
    for (const c of coins) {
      if (!onScreen(c.x, c.y, 20)) continue;
      const x = c.x + ox, y = c.y + oy;
      const w = Math.abs(Math.cos(c.t * 6)) * c.r + 1;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(x, y, c.r * 3, '#ffd24a', 0.5);
      ctx.restore();
      ctx.save();
      ctx.shadowColor = '#ffd24a'; ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffd24a';
      ctx.beginPath(); ctx.ellipse(x, y, w, c.r, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }

    // enemies
    for (const e of enemies) {
      if (!onScreen(e.x, e.y, 80)) continue;
      drawEnemy(e, e.x + ox, e.y + oy);
    }

    // player bullets
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const b of bullets) {
      const x = b.x + ox, y = b.y + oy;
      const tx = x - b.vx * 0.03, ty = y - b.vy * 0.03;
      // outer bloom trail
      ctx.strokeStyle = 'rgba(40,190,255,0.28)';
      ctx.lineWidth = b.r * 3.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
      // mid plasma trail
      ctx.strokeStyle = 'rgba(90,235,255,0.6)';
      ctx.lineWidth = b.r * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - b.vx * 0.022, y - b.vy * 0.022); ctx.stroke();
      drawGlow(x, y, b.r * 3.4, '#3ef0ff', 0.75);
      // white-hot core
      ctx.strokeStyle = 'rgba(240,255,255,0.95)';
      ctx.lineWidth = b.r * 0.8;
      ctx.beginPath(); ctx.moveTo(x + b.vx * 0.004, y + b.vy * 0.004); ctx.lineTo(x - b.vx * 0.012, y - b.vy * 0.012); ctx.stroke();
    }
    ctx.restore();

    // missiles
    for (const m of missiles) {
      ctx.save();
      ctx.translate(m.x + ox, m.y + oy);
      ctx.rotate(m.angle);
      // exhaust plume
      ctx.save();
      ctx.translate(-6, 0); ctx.rotate(Math.PI / 2);
      drawPlume(12 + Math.random() * 6, 3.2, 'rgba(255,150,50,ALPHA)', 0.95);
      ctx.restore();
      ctx.shadowColor = '#ff8a3e'; ctx.shadowBlur = 10;
      const mg = ctx.createLinearGradient(0, -4, 0, 4);
      mg.addColorStop(0, '#ffe2b8'); mg.addColorStop(0.5, '#ffb36b'); mg.addColorStop(1, '#c9551a');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-2, 3.6); ctx.lineTo(-6, 4.4); ctx.lineTo(-6, -4.4); ctx.lineTo(-2, -3.6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60,20,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ff3ea5';
      ctx.fillRect(-1, -3.2, 2.5, 6.4);
      ctx.restore();
    }

    // enemy bullets
    ctx.save();
    for (const b of ebullets) {
      if (!onScreen(b.x, b.y, 20)) continue;
      const x = b.x + ox, y = b.y + oy;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(x, y, b.r * 3.2, '#ff3ea5', 0.85);
      ctx.restore();
      const eg = ctx.createRadialGradient(x - b.r * 0.3, y - b.r * 0.3, 0.5, x, y, b.r);
      eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.45, '#ff9ad4'); eg.addColorStop(1, '#d4177a');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(x, y, b.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,240,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, b.r, 0, TAU); ctx.stroke();
    }
    ctx.restore();

    drawPlayer(player.x + ox, player.y + oy);

    // effects over entities
    for (const f of effects) {
      const k = f.t / f.dur;
      if (f.kind === 'ring') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = f.color;
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.lineWidth = (f.width * (1 - k) + 1) * 3.2;
        ctx.beginPath(); ctx.arc(f.x + ox, f.y + oy, f.r, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = f.width * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(f.x + ox, f.y + oy, f.r, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.lineWidth = Math.max(0.8, f.width * (1 - k) * 0.35);
        ctx.beginPath(); ctx.arc(f.x + ox, f.y + oy, f.r, 0, TAU); ctx.stroke();
        ctx.restore();
      } else if (f.kind === 'boom') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const br = f.r * (f.boss ? 4.5 : 3.2) * (0.35 + 0.65 * k);
        drawGlow(f.x + ox, f.y + oy, br, glowKey(f.color), (1 - k) * 0.9);
        drawGlow(f.x + ox, f.y + oy, br * 0.45, '#ffffff', (1 - k) * 0.45);
        ctx.restore();
      } else if (f.kind === 'lightning') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(80,170,255,' + (0.45 * (1 - k)) + ')';
        ctx.lineWidth = 9;
        ctx.beginPath();
        for (let i = 0; i < f.pts.length - 1; i++) {
          const a = f.pts[i], b = f.pts[i + 1];
          ctx.moveTo(a.x + ox, a.y + oy);
          const segs = 5;
          for (let s = 1; s < segs; s++) {
            const t = s / segs;
            const jx = vrand(-8, 8), jy = vrand(-8, 8);
            ctx.lineTo(lerp(a.x, b.x, t) + jx + ox, lerp(a.y, b.y, t) + jy + oy);
          }
          ctx.lineTo(b.x + ox, b.y + oy);
        }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(235,248,255,' + (1 - k) + ')';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      } else if (f.kind === 'rail') {
        const w = f.width * (1 - k) * 2;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.globalAlpha = 1 - k * 0.6;
        ctx.strokeStyle = 'rgba(255,62,165,0.55)';
        ctx.lineWidth = w * 2.2;
        ctx.beginPath(); ctx.moveTo(f.x + ox, f.y + oy); ctx.lineTo(f.x + f.dx * f.len + ox, f.y + f.dy * f.len + oy); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, w * 0.6);
        ctx.beginPath(); ctx.moveTo(f.x + ox, f.y + oy); ctx.lineTo(f.x + f.dx * f.len + ox, f.y + f.dy * f.len + oy); ctx.stroke();
        ctx.restore();
      }
    }

    // particles (additive neon sparks + debris)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const q of particles) {
      const a = clamp(q.life / q.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = q.color;
      if (q.shape) {
        ctx.save(); ctx.translate(q.x + ox, q.y + oy); ctx.rotate(q.rot);
        ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size * (0.5 + a));
        ctx.restore();
      } else {
        drawGlow(q.x + ox, q.y + oy, q.size * 2.6 * (0.4 + a * 0.6), glowKey(q.color), a * 0.7);
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(q.x + ox, q.y + oy, q.size * (0.4 + a * 0.6), 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // floating damage numbers
    ctx.textAlign = 'center';
    for (const t of texts) {
      const k = t.t / t.dur;
      const pop = t.crit ? 1 + Math.max(0, 0.25 - t.t) * 2.5 : 1;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      ctx.font = '900 ' + Math.round(t.size * pop) + 'px system-ui, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(t.text, t.x + ox, t.y + oy);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x + ox, t.y + oy);
      if (t.crit && t.t < 0.3) { ctx.font = '800 10px system-ui, sans-serif'; ctx.fillStyle = '#ff9f43'; ctx.fillText('CRIT', t.x + ox, t.y + oy - t.size); }
    }
    ctx.globalAlpha = 1;

    // joystick
    if (input.active && state === STATE.PLAY) {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.arc(input.ox, input.oy, JOY_RADIUS, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(62,240,255,0.55)';
      ctx.beginPath(); ctx.arc(input.ox + input.dx * JOY_RADIUS, input.oy + input.dy * JOY_RADIUS, 24, 0, TAU); ctx.fill();
    }

    // combo
    if (run.combo >= 10 && state === STATE.PLAY) {
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.fillStyle = '#ffd6e8';
      ctx.globalAlpha = clamp(run.comboTimer / 0.6, 0, 1);
      ctx.fillText(run.combo + ' COMBO', W / 2, H * 0.2);
      ctx.globalAlpha = 1;
    }

    // wave announcement
    if (run.announce) {
      const a = run.announce;
      const k = a.t / a.dur;
      const alpha = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
      ctx.globalAlpha = alpha;
      let aSize = Math.round(Math.min(W * 0.1, 44));
      ctx.font = '900 ' + aSize + 'px system-ui, sans-serif';
      const aWidth = ctx.measureText(a.text).width;
      if (aWidth > W - 24) { aSize = Math.max(16, Math.floor(aSize * (W - 24) / aWidth)); ctx.font = '900 ' + aSize + 'px system-ui, sans-serif'; }
      ctx.fillStyle = a.color;
      ctx.shadowColor = a.color; ctx.shadowBlur = 20;
      ctx.fillText(a.text, W / 2, H * 0.32 - k * 10);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // hurt vignette
    if (player.hurtFlash > 0) {
      const a = player.hurtFlash / 0.25;
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      vg.addColorStop(0, 'rgba(255,40,80,0)');
      vg.addColorStop(1, 'rgba(255,40,80,' + (0.55 * a) + ')');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
    if (player.hp > 0 && player.hp < player.maxHp * 0.3 && state === STATE.PLAY) {
      const a = 0.2 + 0.15 * Math.sin(globalTime * 6);
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
      vg.addColorStop(0, 'rgba(255,40,80,0)');
      vg.addColorStop(1, 'rgba(255,40,80,' + a + ')');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
    // full-screen flash effects
    for (const f of effects) {
      if (f.kind === 'flash') {
        ctx.fillStyle = f.color + (0.6 * (1 - f.t / f.dur)) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }
  }

  let menuOrbs = null;
  function drawMenuScene(ox, oy) {
    if (!menuOrbs) {
      menuOrbs = [];
      for (let i = 0; i < 16; i++) menuOrbs.push({ a: vrand(0, TAU), d: vrand(120, 320), s: vrand(0.2, 0.6) * (Math.random() < 0.5 ? 1 : -1), type: vpick(['chaser', 'splitter', 'dasher', 'orbiter']), r: vrand(8, 18) });
    }
    // decorative hero ship drifting in the middle of the menu backdrop
    if (artOk('player')) {
      const bob = Math.sin(globalTime * 1.3) * 6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ox, oy + bob, 90, '#3ef0ff', 0.25);
      ctx.restore();
    }
    for (const o of menuOrbs) {
      o.a += o.s * 0.016;
      const x = Math.cos(o.a) * o.d, y = Math.sin(o.a) * o.d * 1.2;
      const t = ETYPES[o.type];
      if (artOk(o.type)) {
        const face = o.a + (o.s > 0 ? Math.PI / 2 : -Math.PI / 2);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(x + ox, y + oy, o.r * 2.6, glowKey(t.color), 0.25);
        ctx.restore();
        drawSprite(o.type, x + ox, y + oy, o.r * (ENEMY_SPRITE_SCALE[o.type] || 3.2), face, { alpha: 0.7 });
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.translate(x + ox, y + oy);
      ctx.rotate(o.a * 2);
      ctx.fillStyle = t.color; ctx.shadowColor = t.color; ctx.shadowBlur = 10;
      if (t.sides === 0) { ctx.beginPath(); ctx.arc(0, 0, o.r, 0, TAU); ctx.fill(); }
      else { poly(0, 0, o.r, t.sides, 0); ctx.fill(); }
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- main loop
  function updateCamera(dt) {
    if (!player) return;
    // smooth follow with slight look-ahead in movement direction
    const tx = player.x + player.vx * 0.18, ty = player.y + player.vy * 0.18;
    const k = 1 - Math.exp(-7 * dt);
    cam.x = lerp(cam.x, tx, k);
    cam.y = lerp(cam.y, ty, k);
    if (cam.shake > 0) {
      cam.shake = Math.max(0, cam.shake - dt * 40);
      cam.shakeX = vrand(-cam.shake, cam.shake);
      cam.shakeY = vrand(-cam.shake, cam.shake);
    } else { cam.shakeX = 0; cam.shakeY = 0; }
  }

  function updateGame(dt) {
    run.time += dt;
    if (run.hintTimer > 0 && (input.active || keyVec().x || keyVec().y)) run.hintTimer -= dt * 2;
    else if (run.hintTimer > 0) run.hintTimer -= dt * 0.3;
    if (run.comboTimer > 0) { run.comboTimer -= dt; if (run.comboTimer <= 0) run.combo = 0; }
    updateSpawning(dt);
    updatePlayer(dt);
    updateEnemies(dt);
    updateBullets(dt);
    updatePickups(dt);
  }

  let lastT = performance.now();
  let fps = 60, fpsAcc = 0, fpsN = 0;
  function frame(now) {
    let dt = (now - lastT) / 1000;
    lastT = now;
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, 1 / 20);
    globalTime += dt;
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }

    // hit-stop: brief freeze on impact for punch
    let simDt = dt;
    if (hitStop > 0) { hitStop -= dt; simDt = dt * 0.08; }

    try {
      if (state === STATE.PLAY && run) {
        updateGame(simDt);
        updateParticles(simDt);
        updateCamera(dt);
      } else if (state === STATE.REVIVE) {
        reviveCountdown -= dt;
        $('reviveTimerFill').style.width = clamp(reviveCountdown / REVIVE_WINDOW, 0, 1) * 100 + '%';
        updateParticles(dt * 0.3);
        updateCamera(dt);
        if (reviveCountdown <= 0) endRun();
      } else {
        updateParticles(dt);
        updateCamera(dt);
      }
      if (run && state !== STATE.MENU) updateHud();
      render();
    } catch (err) {
      // keep the loop alive but surface the error for debugging
      window.__orbitLastError = String(err && err.stack || err);
      console.error(err);
    }
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    resize();
    // The Competitive Hub overlay is appended to <body> (z 70). #app is position:fixed, which creates a
    // stacking context, so modals inside it could never paint above the hub. Move the simulated ad and the
    // privacy dialog to <body> so rewarded videos (e.g. extra Daily Gauntlet attempts) show above the hub.
    ['adModal', 'privacyModal'].forEach((id) => { const el = $(id); if (el && el.parentElement !== document.body) document.body.appendChild(el); });
    bindUI();
    goMenu();
    // Social & Competitive engine initializes BEFORE AdManager.init(): the (simulated) UMP consent
    // prompt can hold init until the player answers, and the hub/daily must not wait on it.
    initSocial();
    if (window.AdManager) {
      window.AdManager.init().then(() => window.AdManager.showBanner()).catch((e) => console.warn('AdManager init', e));
    }
    requestAnimationFrame((t) => { lastT = t; frame(t); });
  }

  // Debug/testing hooks (read-only helpers; no gameplay effect unless invoked)
  window.OrbitBreaker = {
    get state() { return state; },
    get run() { return run; },
    get player() { return player; },
    get enemies() { return enemies; },
    get fps() { return fps; },
    get stats() { return stats; },
    get save() { return save; },
    get social() { return social; },
    get mods() { return mods; },
    rngSample: (n) => { const out = []; for (let i = 0; i < (n || 5); i++) out.push(gameplayRng()); return out; },
    startRun, openLevelUp, pauseGame,
    giveXp: (v) => gainXp(v),
    spawn: (type, n) => { for (let i = 0; i < (n || 1); i++) { const p = spawnPosAround(0, 60); spawnEnemy(type, p.x, p.y, { spawnAnim: 0 }); } },
    killPlayer: () => { player.invuln = 0; player.shield = 0; hurtPlayer(1e9, player.x, player.y); },
    skipToWave: (w) => startWave(w),
    addCoins: (n) => { save.coins += n; persist(); refreshMenu(); },
    setGod: (v) => { godMode = !!v; },
    STATE
  };
  let godMode = false;
  const _hurt = hurtPlayer;
  hurtPlayer = function (amount, sx, sy) { if (godMode) return; return _hurt(amount, sx, sy); };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
