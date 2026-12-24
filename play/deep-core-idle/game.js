/* Deep Core Idle - Incremental Mining & Factory Tycoon (MVP)
 * Self-contained, no external dependencies. Works offline in a Capacitor WebView.
 */
(function () {
  'use strict';

  const SAVE_KEY = 'deepCoreIdle.save.v1';
  const SAVE_VERSION = 1;
  const AUTOSAVE_MS = 5000;

  /* ======================= Balance data ======================= */

  const RIGS = [
    { id: 'nano',    name: 'Nano-Drill',       icon: '🔩', baseCost: 15,   growth: 1.12, baseDps: 0.5,    desc: 'Tiny swarm of self-replicating drill bots' },
    { id: 'plasma',  name: 'Plasma Cutter',    icon: '🔥', baseCost: 120,  growth: 1.13, baseDps: 4,      desc: 'Superheated plasma slices through rock' },
    { id: 'magma',   name: 'Magma Siphon',     icon: '🌋', baseCost: 1400, growth: 1.14, baseDps: 32,     desc: 'Pumps molten ore straight to the refinery' },
    { id: 'drone',   name: 'Drone Swarm',      icon: '🛸', baseCost: 1.8e4, growth: 1.14, baseDps: 240,   desc: 'Autonomous mining drones, 24/7' },
    { id: 'orbital', name: 'Orbital Smelter',  icon: '🛰️', baseCost: 2.4e5, growth: 1.15, baseDps: 1800,  desc: 'Orbital mirrors melt entire strata' },
    { id: 'quantum', name: 'Quantum Bore',     icon: '⚛️', baseCost: 3.2e6, growth: 1.15, baseDps: 1.4e4, desc: 'Tunnels through probability itself' },
    { id: 'void',    name: 'Void Harvester',   icon: '🕳️', baseCost: 4.5e7, growth: 1.16, baseDps: 1.1e5, desc: 'Folds ore out of subspace' },
    { id: 'forge',   name: 'Core Forge',       icon: '💠', baseCost: 7e8,  growth: 1.16, baseDps: 9e5,   desc: 'Taps the planet\'s core directly' }
  ];

  const TAP_UPGRADE = { baseCost: 25, growth: 1.35, basePower: 1, perLevel: 1 };

  const MILESTONES = [10, 25, 50, 100, 200, 500];

  const STRATA = [
    { name: 'Crust',        from: 0,    top: '#5a4632', bottom: '#3a2b1e', ore: '#ffb547' },
    { name: 'Basalt',       from: 100,  top: '#2f3440', bottom: '#1c2029', ore: '#ff8a3d' },
    { name: 'Obsidian',     from: 250,  top: '#1a1426', bottom: '#0d0a14', ore: '#c77dff' },
    { name: 'Plasma Vein',  from: 500,  top: '#3a0f1f', bottom: '#1d0710', ore: '#ff4d7a' },
    { name: 'Quantum Core', from: 1000, top: '#06263a', bottom: '#02121d', ore: '#3fe0ff' }
  ];

  const DEPTH_TARGET = 500;      // prestige unlock depth (m)
  const DEPTH_COEF = 4.2;        // depth = 4.2 * runOre^0.38
  const DEPTH_EXP = 0.38;

  const OFFLINE_MIN_SECONDS = 60;
  const OFFLINE_CAP_BASE_H = 4;
  const OFFLINE_EFF_BASE = 0.5;

  const OVERDRIVE_SECONDS = 15 * 60;
  const CRATE_COOLDOWN_S = 5 * 60;
  const CRATE_MINUTES = 10;

  const TECH = [
    { id: 'drillbit',  name: 'Diamond Drill Bits', icon: '💎', max: 5, costs: [1, 3, 6, 10, 15], desc: function (l) { return '+50% tap power per level (now +' + (50 * l) + '%)'; } },
    { id: 'servo',     name: 'Servo Overclock',    icon: '⚙️', max: 5, costs: [2, 4, 8, 14, 22], desc: function (l) { return '+20% rig output per level (now +' + (20 * l) + '%)'; } },
    { id: 'battery',   name: 'Deep Battery',       icon: '🔋', max: 4, costs: [1, 3, 6, 10],     desc: function (l) { return '+2h offline cap per level (now ' + (OFFLINE_CAP_BASE_H + 2 * l) + 'h)'; } },
    { id: 'sleepeff',  name: 'Sleep-Mode Refinery', icon: '🌙', max: 5, costs: [2, 4, 7, 11, 16], desc: function (l) { return '+10% offline efficiency per level (now ' + Math.round((OFFLINE_EFF_BASE + 0.1 * l) * 100) + '%)'; } },
    { id: 'headstart', name: 'Head Start',         icon: '🚀', max: 3, costs: [3, 8, 15],        desc: function (l) { return 'Start each rebirth with ' + (5 * l) + ' Nano-Drills'; } },
    { id: 'crit',      name: 'Critical Resonance', icon: '🎯', max: 4, costs: [2, 5, 9, 14],     desc: function (l) { return '+5% tap crit chance per level (now ' + (5 + 5 * l) + '%)'; } },
    { id: 'magnet',    name: 'Geode Magnet',       icon: '🧲', max: 3, costs: [3, 7, 12],        desc: function (l) { return 'Golden Geodes appear ' + (20 * l) + '% more often'; } },
    { id: 'shardamp',  name: 'Shard Amplifier',    icon: '🔮', max: 5, costs: [5, 10, 18, 28, 40], desc: function (l) { return 'Each Dark Matter Shard gives +' + (10 + 2 * l) + '% production'; } },
    { id: 'overdrive', name: 'Overdrive Capacitor', icon: '⚡', max: 3, costs: [4, 9, 16],       desc: function (l) { return '+5 min Overdrive duration per level (now ' + (15 + 5 * l) + ' min)'; } }
  ];

  const ACHIEVEMENTS = [
    { id: 'tap1',    name: 'First Strike',      desc: 'Tap the drill 1 time',          gems: 1,  check: function (s) { return s.stats.taps >= 1; }, prog: function (s) { return [s.stats.taps, 1]; } },
    { id: 'tap100',  name: 'Jackhammer',        desc: 'Tap the drill 100 times',       gems: 2,  check: function (s) { return s.stats.taps >= 100; }, prog: function (s) { return [s.stats.taps, 100]; } },
    { id: 'tap1000', name: 'Drill Sergeant',    desc: 'Tap the drill 1,000 times',     gems: 5,  check: function (s) { return s.stats.taps >= 1000; }, prog: function (s) { return [s.stats.taps, 1000]; } },
    { id: 'ore1k',   name: 'Ore Hauler',        desc: 'Mine 1K ore in total',          gems: 1,  check: function (s) { return s.stats.totalOre >= 1e3; }, prog: function (s) { return [s.stats.totalOre, 1e3]; } },
    { id: 'ore1m',   name: 'Ore Baron',         desc: 'Mine 1M ore in total',          gems: 3,  check: function (s) { return s.stats.totalOre >= 1e6; }, prog: function (s) { return [s.stats.totalOre, 1e6]; } },
    { id: 'ore1b',   name: 'Ore Tycoon',        desc: 'Mine 1B ore in total',          gems: 6,  check: function (s) { return s.stats.totalOre >= 1e9; }, prog: function (s) { return [s.stats.totalOre, 1e9]; } },
    { id: 'ore1t',   name: 'Planet Cracker',    desc: 'Mine 1T ore in total',          gems: 12, check: function (s) { return s.stats.totalOre >= 1e12; }, prog: function (s) { return [s.stats.totalOre, 1e12]; } },
    { id: 'rig1',    name: 'Automation Begins', desc: 'Own 1 rig',                     gems: 1,  check: function (s) { return totalRigs(s) >= 1; }, prog: function (s) { return [totalRigs(s), 1]; } },
    { id: 'rig50',   name: 'Factory Floor',     desc: 'Own 50 rigs',                   gems: 3,  check: function (s) { return totalRigs(s) >= 50; }, prog: function (s) { return [totalRigs(s), 50]; } },
    { id: 'rig200',  name: 'Industrial Empire', desc: 'Own 200 rigs',                  gems: 6,  check: function (s) { return totalRigs(s) >= 200; }, prog: function (s) { return [totalRigs(s), 200]; } },
    { id: 'd100',    name: 'Into the Basalt',   desc: 'Reach 100m depth',              gems: 2,  check: function (s) { return s.stats.maxDepth >= 100; }, prog: function (s) { return [s.stats.maxDepth, 100]; } },
    { id: 'd250',    name: 'Obsidian Depths',   desc: 'Reach 250m depth',              gems: 3,  check: function (s) { return s.stats.maxDepth >= 250; }, prog: function (s) { return [s.stats.maxDepth, 250]; } },
    { id: 'd500',    name: 'Plasma Diver',      desc: 'Reach 500m depth',              gems: 5,  check: function (s) { return s.stats.maxDepth >= 500; }, prog: function (s) { return [s.stats.maxDepth, 500]; } },
    { id: 'd1000',   name: 'Quantum Pioneer',   desc: 'Reach 1,000m depth',            gems: 10, check: function (s) { return s.stats.maxDepth >= 1000; }, prog: function (s) { return [s.stats.maxDepth, 1000]; } },
    { id: 'geo1',    name: 'Geode Hunter',      desc: 'Catch 1 Golden Geode',          gems: 2,  check: function (s) { return s.stats.geodes >= 1; }, prog: function (s) { return [s.stats.geodes, 1]; } },
    { id: 'geo10',   name: 'Geode Magnet',      desc: 'Catch 10 Golden Geodes',        gems: 5,  check: function (s) { return s.stats.geodes >= 10; }, prog: function (s) { return [s.stats.geodes, 10]; } },
    { id: 'pre1',    name: 'Reborn',            desc: 'Rebirth 1 time',                gems: 5,  check: function (s) { return s.stats.prestiges >= 1; }, prog: function (s) { return [s.stats.prestiges, 1]; } },
    { id: 'pre5',    name: 'Cycle Master',      desc: 'Rebirth 5 times',               gems: 10, check: function (s) { return s.stats.prestiges >= 5; }, prog: function (s) { return [s.stats.prestiges, 5]; } },
    { id: 'combo25', name: 'Rhythm Driller',    desc: 'Reach a 25-hit tap combo',      gems: 3,  check: function (s) { return s.stats.maxCombo >= 25; }, prog: function (s) { return [s.stats.maxCombo, 25]; } }
  ];

  // Gem Refinery: permanent +10% production per level, bought with gems.
  const GEM_REFINERY = { baseCost: 5, growth: 1.6, bonus: 0.10 };

  /* ======================= Utilities ======================= */

  function $(id) { return document.getElementById(id); }
  function finite(n, fallback) { return typeof n === 'number' && isFinite(n) ? n : (fallback || 0); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd', 'Td'];
  function fmt(n) {
    if (n === Infinity) return '∞';
    n = finite(n, 0);
    if (n < 0) return '-' + fmt(-n);
    if (n < 1000) {
      if (n < 10 && Math.abs(n - Math.round(n)) > 0.049) return n.toFixed(1);
      return String(Math.floor(n));
    }
    let tier = Math.floor(Math.log10(n) / 3);
    if (tier < SUFFIX.length) {
      let scaled = n / Math.pow(10, tier * 3);
      if (scaled >= 999.995) { scaled /= 1000; tier++; }
      if (tier < SUFFIX.length) {
        const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
        return scaled.toFixed(digits) + SUFFIX[tier];
      }
    }
    return n.toExponential(2).replace('+', '');
  }
  function fmtInt(n) { return fmt(Math.floor(finite(n, 0))); }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(finite(sec, 0)));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + 'h ' + m + 'm';
    if (m > 0) return m + 'm ' + s + 's';
    return s + 's';
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.ceil(finite(sec, 0)));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* ======================= State ======================= */

  function newState() {
    const rigs = {};
    RIGS.forEach(function (r) { rigs[r.id] = 0; });
    const tech = {};
    TECH.forEach(function (t) { tech[t.id] = 0; });
    return {
      version: SAVE_VERSION,
      ore: 0,
      runOre: 0,          // ore earned this rebirth (drives depth)
      gems: 0,
      dm: 0,              // spendable Dark Matter Shards
      dmTotal: 0,         // lifetime Dark Matter Shards (drives production bonus)
      rigs: rigs,
      tapLevel: 0,
      tech: tech,
      gemRefinery: 0,
      achievements: {},   // id -> true when claimed
      bulk: 1,
      overdriveUntil: 0,
      crateReadyAt: 0,
      lastSavedAt: Date.now(),
      settings: { muted: false, shake: true },
      league: { depthSteps: 0, strata: 0, rushBest: 0, seeded: false },
      stats: {
        taps: 0, totalOre: 0, maxDepth: 0, geodes: 0, prestiges: 0, maxCombo: 0,
        crits: 0, crates: 0, adsWatched: 0, playSeconds: 0, startedAt: Date.now()
      }
    };
  }

  let state = newState();

  function sanitize(raw) {
    const s = newState();
    if (!raw || typeof raw !== 'object') return s;
    s.ore = Math.max(0, finite(raw.ore));
    s.runOre = Math.max(0, finite(raw.runOre));
    s.gems = Math.max(0, Math.floor(finite(raw.gems)));
    s.dm = Math.max(0, Math.floor(finite(raw.dm)));
    s.dmTotal = Math.max(s.dm, Math.floor(finite(raw.dmTotal)));
    RIGS.forEach(function (r) { s.rigs[r.id] = Math.max(0, Math.floor(finite(raw.rigs && raw.rigs[r.id]))); });
    TECH.forEach(function (t) { s.tech[t.id] = clamp(Math.floor(finite(raw.tech && raw.tech[t.id])), 0, t.max); });
    s.tapLevel = Math.max(0, Math.floor(finite(raw.tapLevel)));
    s.gemRefinery = Math.max(0, Math.floor(finite(raw.gemRefinery)));
    if (raw.achievements && typeof raw.achievements === 'object') {
      ACHIEVEMENTS.forEach(function (a) { if (raw.achievements[a.id]) s.achievements[a.id] = true; });
    }
    s.bulk = raw.bulk === 'max' ? 'max' : (raw.bulk === 10 ? 10 : 1);
    s.overdriveUntil = Math.max(0, finite(raw.overdriveUntil));
    s.crateReadyAt = Math.max(0, finite(raw.crateReadyAt));
    s.lastSavedAt = finite(raw.lastSavedAt, Date.now());
    if (raw.settings) {
      s.settings.muted = !!raw.settings.muted;
      s.settings.shake = raw.settings.shake !== false;
    }
    if (raw.league && typeof raw.league === 'object') {
      s.league.depthSteps = Math.max(0, Math.floor(finite(raw.league.depthSteps)));
      s.league.strata = Math.max(0, Math.floor(finite(raw.league.strata)));
      s.league.rushBest = Math.max(0, finite(raw.league.rushBest));
      s.league.seeded = !!raw.league.seeded;
    }
    if (raw.stats && typeof raw.stats === 'object') {
      Object.keys(s.stats).forEach(function (k) { s.stats[k] = Math.max(0, finite(raw.stats[k], s.stats[k])); });
    }
    return s;
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return sanitize(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  let savingDisabled = false;
  function save() {
    if (savingDisabled) return;
    state.lastSavedAt = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
  }

  /* ======================= Economy math ======================= */

  function totalRigs(s) {
    let n = 0;
    RIGS.forEach(function (r) { n += s.rigs[r.id] || 0; });
    return n;
  }

  function milestoneMult(level) {
    let m = 1;
    for (let i = 0; i < MILESTONES.length; i++) if (level >= MILESTONES[i]) m *= 2;
    return m;
  }
  function nextMilestone(level) {
    for (let i = 0; i < MILESTONES.length; i++) if (level < MILESTONES[i]) return MILESTONES[i];
    return null;
  }
  function prevMilestone(level) {
    let p = 0;
    for (let i = 0; i < MILESTONES.length; i++) if (level >= MILESTONES[i]) p = MILESTONES[i];
    return p;
  }

  function shardBonusPer() { return 0.10 + 0.02 * (state.tech.shardamp || 0); }
  function dmMult() { return 1 + state.dmTotal * shardBonusPer(); }
  function gemMult() { return 1 + GEM_REFINERY.bonus * state.gemRefinery; }
  function rigTechMult() { return 1 + 0.20 * (state.tech.servo || 0); }
  function overdriveActive() { return Date.now() < state.overdriveUntil; }
  function overdriveMult() { return overdriveActive() ? 2 : 1; }
  function globalMult() { return dmMult() * gemMult() * overdriveMult(); }

  function rigUnitDps(rig, level) {
    const lvl = level == null ? state.rigs[rig.id] : level;
    return rig.baseDps * milestoneMult(Math.max(1, lvl)) * rigTechMult() * globalMult();
  }
  function rigDps(rig) { return state.rigs[rig.id] * rigUnitDps(rig); }

  function baseDps() {
    let d = 0;
    RIGS.forEach(function (r) { d += state.rigs[r.id] * r.baseDps * milestoneMult(Math.max(1, state.rigs[r.id])); });
    return d * rigTechMult() * dmMult() * gemMult();
  }
  function dps() { return baseDps() * overdriveMult(); }

  function tapPower() {
    const base = TAP_UPGRADE.basePower + TAP_UPGRADE.perLevel * state.tapLevel;
    const tech = 1 + 0.5 * (state.tech.drillbit || 0);
    // Taps stay relevant: at least 1% of current rig DPS (excluding overdrive).
    const scaled = Math.max(base, baseDps() * 0.01);
    return scaled * tech * globalMult();
  }
  function critChance() { return 0.05 + 0.05 * (state.tech.crit || 0); }

  function depthOf(runOre) {
    runOre = Math.max(0, finite(runOre));
    if (runOre <= 0) return 0;
    return DEPTH_COEF * Math.pow(runOre, DEPTH_EXP);
  }
  function depth() { return depthOf(state.runOre); }

  function stratumIndex(d) {
    let idx = 0;
    for (let i = 0; i < STRATA.length; i++) if (d >= STRATA[i].from) idx = i;
    return idx;
  }

  function shardsForDepth(d) {
    d = finite(d);
    // small tolerance so a displayed "500.0m" always qualifies
    if (d < DEPTH_TARGET - 0.05) return 0;
    return Math.floor(Math.pow(d / 100, 1.5) / 5);
  }
  function prestigeGain() { return shardsForDepth(depth()); }

  // Geometric series costs.
  function rigCostOne(rig, owned) { return rig.baseCost * Math.pow(rig.growth, owned); }
  function rigBulkCost(rig, owned, n) {
    if (n <= 0) return 0;
    const r = rig.growth;
    return rigCostOne(rig, owned) * (Math.pow(r, n) - 1) / (r - 1);
  }
  function rigMaxAffordable(rig, owned, ore) {
    const r = rig.growth;
    const first = rigCostOne(rig, owned);
    ore = finite(ore);
    if (!(ore >= first) || !isFinite(first)) return 0;
    const n = Math.floor(Math.log(1 + ore * (r - 1) / first) / Math.log(r));
    let k = clamp(finite(n), 0, 100000);
    // correct floating point edge cases
    while (k > 0 && rigBulkCost(rig, owned, k) > ore) k--;
    while (rigBulkCost(rig, owned, k + 1) <= ore) k++;
    return k;
  }
  function tapCost() { return TAP_UPGRADE.baseCost * Math.pow(TAP_UPGRADE.growth, state.tapLevel); }
  function gemRefineryCost() { return Math.ceil(GEM_REFINERY.baseCost * Math.pow(GEM_REFINERY.growth, state.gemRefinery)); }

  function buyPlan(rig) {
    const owned = state.rigs[rig.id];
    if (state.bulk === 'max') {
      const n = rigMaxAffordable(rig, owned, state.ore);
      if (n <= 0) return { n: 0, cost: rigCostOne(rig, owned), label: 'MAX' };
      return { n: n, cost: rigBulkCost(rig, owned, n), label: 'MAX +' + n };
    }
    const n = state.bulk;
    return { n: n, cost: rigBulkCost(rig, owned, n), label: 'x' + n };
  }

  function offlineParams() {
    return {
      capSeconds: (OFFLINE_CAP_BASE_H + 2 * (state.tech.battery || 0)) * 3600,
      efficiency: Math.min(1, OFFLINE_EFF_BASE + 0.1 * (state.tech.sleepeff || 0))
    };
  }
  function computeOffline(elapsedSec, rate) {
    const p = offlineParams();
    const elapsed = Math.max(0, finite(elapsedSec));
    const counted = Math.min(elapsed, p.capSeconds);
    const earned = Math.max(0, finite(rate) * counted * p.efficiency);
    return { elapsed: elapsed, counted: counted, capped: elapsed > p.capSeconds, efficiency: p.efficiency, capSeconds: p.capSeconds, earned: earned };
  }

  function crateValue() {
    // 10 minutes of current DPS (with overdrive), with a tap-based floor for brand-new players.
    return Math.max(dps() * CRATE_MINUTES * 60, tapPower() * 60, 50);
  }

  function addOre(amount) {
    amount = Math.max(0, finite(amount));
    state.ore += amount;
    state.runOre += amount;
    state.stats.totalOre += amount;
  }

  /* ======================= DOM refs ======================= */

  const els = {};
  ['res-ore', 'res-dps', 'res-gems', 'res-dm', 'res-dm-bonus', 'btn-mute', 'btn-settings', 'shaft-wrap', 'shaft-canvas',
    'depth-value', 'depth-strata', 'depth-next', 'combo-meter', 'combo-text', 'combo-fill', 'overdrive-indicator',
    'overdrive-hud-timer', 'tap-hint', 'btn-overdrive', 'overdrive-title', 'overdrive-sub', 'btn-crate', 'crate-sub',
    'btn-prestige-quick', 'prestige-quick-sub', 'panel', 'rig-list', 'tap-upgrade-card', 'bulk-toggle', 'tech-list',
    'tech-summary', 'awards-list', 'awards-summary', 'prestige-card', 'stats-list', 'tabs', 'badge-tech', 'badge-awards',
    'badge-core', 'offline-modal', 'offline-time', 'offline-amount', 'offline-note', 'btn-offline-double', 'btn-offline-claim',
    'prestige-modal', 'prestige-gain', 'prestige-gain-note', 'btn-prestige-bonus', 'btn-prestige-confirm', 'btn-prestige-cancel',
    'settings-modal', 'btn-settings-mute', 'btn-settings-shake', 'btn-privacy', 'btn-reset', 'btn-settings-close', 'settings-info',
    'reset-modal', 'btn-reset-confirm', 'btn-reset-cancel', 'toast-stack', 'flash', 'geode-catch'
  ].forEach(function (id) { els[id] = $(id); });

  const Audio = window.GameAudio || { play: function () {}, setMuted: function () {}, unlock: function () {} };
  const Ads = window.AdManager;

  /* ======================= Toasts ======================= */


  /* ======================= Inline SVG icons (no system emoji) ======================= */
  const SVG_PATHS = {
    trophy: '<path fill="#ffc94a" stroke="#8a5a10" stroke-width="1.2" d="M7 3h10v5a5 5 0 0 1-10 0z"/><path fill="none" stroke="#e0a62e" stroke-width="1.8" d="M7 5H4.5a2.5 2.5 0 0 0 2.7 3.5M17 5h2.5a2.5 2.5 0 0 1-2.7 3.5"/><path fill="#c98a1e" d="M11 12.5h2V16h-2z"/><path fill="#ffc94a" stroke="#8a5a10" stroke-width="1" d="M7.5 16h9v2.5h-9z"/><path fill="#fff3c4" d="M9 4.5h1.5v3.5H9z"/>',
    medal: '<path fill="#e0483a" d="M7 2h4l2 7-4 1z"/><path fill="#3a78d6" d="M17 2h-4l-2 7 4 1z"/><circle cx="12" cy="15" r="6" fill="#ffc94a" stroke="#8a5a10" stroke-width="1.2"/><circle cx="12" cy="15" r="3.2" fill="#ffe9a0"/>',
    sound: '<path fill="#f1d28a" d="M4 9h3.5L12 5v14l-4.5-4H4z"/><path fill="none" stroke="#f1d28a" stroke-width="1.8" stroke-linecap="round" d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path fill="#b9a57a" d="M4 9h3.5L12 5v14l-4.5-4H4z"/><path stroke="#ff6b6b" stroke-width="2" stroke-linecap="round" d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
    gear: '<path fill="#d9b46a" stroke="#6e4c14" stroke-width="1" d="M10.2 2h3.6l.5 2.6 1.6.9 2.4-1.1 2.5 2.5-1.1 2.4.9 1.6 2.6.5v3.6l-2.6.5-.9 1.6 1.1 2.4-2.5 2.5-2.4-1.1-1.6.9-.5 2.6h-3.6l-.5-2.6-1.6-.9-2.4 1.1-2.5-2.5 1.1-2.4-.9-1.6L1.8 13.4V9.8l2.6-.5.9-1.6-1.1-2.4 2.5-2.5 2.4 1.1 1.6-.9z"/><circle cx="12" cy="11.6" r="3.2" fill="#2a2016"/>',
    bolt: '<path fill="#ffe066" stroke="#c98a00" stroke-width="1" stroke-linejoin="round" d="M13.5 2L5 13.5h5.5L9.5 22 19 10h-5.8z"/>',
    crate: '<path fill="#b5793a" stroke="#5e3a14" stroke-width="1.2" d="M3.5 6.5h17v13h-17z"/><path fill="#d99a52" d="M3.5 6.5h17v3h-17z"/><path stroke="#6e4518" stroke-width="1.6" d="M4 19l16-12M4 7l16 12"/><path fill="#8fd3ff" stroke="#2a6f9e" stroke-width=".8" d="M12 10.5l2.2 2.3L12 15.3l-2.2-2.5z"/>',
    star: '<path fill="#c891ff" stroke="#5a2396" stroke-width="1" stroke-linejoin="round" d="M12 2.5l2.7 6 6.5.6-4.9 4.3 1.5 6.4L12 16.4l-5.8 3.4 1.5-6.4L2.8 9.1l6.5-.6z"/>',
    pick: '<path fill="none" stroke="#b5793a" stroke-width="2.6" stroke-linecap="round" d="M8 21L15 8"/><path fill="#c9d3e0" stroke="#4a5568" stroke-width="1" d="M3 9c5-5 13-5 18 0-2-1-4.5-1.6-6.5-1L12 5.5 9.5 8C7.5 7.4 5 8 3 9z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2" fill="#f3e6c8" stroke="#7a5a22" stroke-width="1.2"/><path fill="#d9533a" d="M3.5 7a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v3h-17z"/><path stroke="#7a5a22" stroke-width="1.8" stroke-linecap="round" d="M8 3v4M16 3v4"/><circle cx="12" cy="15" r="2.6" fill="#ffc94a" stroke="#8a5a10" stroke-width=".8"/>',
    close: '<path stroke="#f1d28a" stroke-width="2.6" stroke-linecap="round" d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    share: '<path fill="#f1d28a" d="M3 11.5L21 3.5l-4.5 17-5-6.5z"/><path fill="#c9a45a" d="M11.5 14l9.5-10.5-7.5 11.8z"/>',
    target: '<circle cx="12" cy="12" r="9" fill="#f4efe4" stroke="#8a2a2a" stroke-width="1"/><circle cx="12" cy="12" r="6" fill="#e0483a"/><circle cx="12" cy="12" r="3" fill="#f4efe4"/><circle cx="12" cy="12" r="1.3" fill="#e0483a"/>',
    warn: '<path fill="#ffc94a" stroke="#8a5a10" stroke-width="1.2" stroke-linejoin="round" d="M12 3l9.5 17h-19z"/><path stroke="#3a2606" stroke-width="2.2" stroke-linecap="round" d="M12 9v5"/><circle cx="12" cy="17" r="1.3" fill="#3a2606"/>',
    rock: '<path fill="#8a7560" stroke="#3e3226" stroke-width="1.2" stroke-linejoin="round" d="M4 15l3-7 6-3.5 6 3 2 6.5-4 5.5H8z"/><path fill="#b39c82" d="M7 8l6-3.5 1.5 4-4 2.5z"/><path fill="#6fdc8c" d="M14 13l2-1 1 2.5-2 1z"/>',
    gem: '<path fill="#7feeff" stroke="#0b6f8e" stroke-width="1" stroke-linejoin="round" d="M7 4h10l4 5-9 11L3 9z"/><path fill="#d6fbff" d="M7 4h10l-2 5H9z"/><path fill="#3fc4e6" d="M3 9h6l3 11z"/>',
    diamond: '<path fill="#bff4ff" stroke="#0b6f8e" stroke-width="1" stroke-linejoin="round" d="M6 3.5h12l3.5 5.5L12 21 2.5 9z"/><path fill="none" stroke="#ffffff" stroke-width=".9" d="M2.5 9h19M6 3.5L9 9l3 12M18 3.5L15 9l-3 12"/>',
    battery: '<rect x="3" y="7" width="16" height="10" rx="2" fill="#2f3b2a" stroke="#9ad36a" stroke-width="1.2"/><rect x="19.5" y="10" width="2" height="4" rx=".6" fill="#9ad36a"/><rect x="5" y="9" width="9" height="6" rx="1" fill="#7ed957"/><path fill="#ffe066" d="M11.5 7.5L8.5 12.5h2.2l-1 4 3.6-5.2h-2.2z"/>',
    moon: '<path fill="#d9c8ff" stroke="#6a4fb0" stroke-width="1" d="M14.5 3a9 9 0 1 0 6.5 14.5A7.5 7.5 0 0 1 14.5 3z"/><circle cx="17.5" cy="5.5" r="1" fill="#fff3c4"/>',
    rocket: '<path fill="#e8edf5" stroke="#4a5568" stroke-width="1" d="M12 2c3.5 2.5 5 6.5 5 10l-2 3H9l-2-3c0-3.5 1.5-7.5 5-10z"/><path fill="#e0483a" d="M7.5 12L4.5 17l3.5-1zM16.5 12l3 5-3.5-1z"/><circle cx="12" cy="9" r="2" fill="#3fc4e6" stroke="#0b6f8e" stroke-width=".8"/><path fill="#ffb13d" d="M10 16h4l-2 6z"/>',
    magnet: '<path fill="none" stroke="#d9533a" stroke-width="4.5" d="M6.5 4v7a5.5 5.5 0 0 0 11 0V4"/><path stroke="#e8edf5" stroke-width="4.5" d="M6.5 4v3.5M17.5 4v3.5"/>',
    crystal: '<path fill="#c891ff" stroke="#5a2396" stroke-width="1" stroke-linejoin="round" d="M12 2l5 6-2 13h-6L7 8z"/><path fill="#ecd9ff" d="M12 2l-5 6h5z"/><path fill="#9a5fe0" d="M12 8h5l-2 13h-3z"/>',
    core: '<circle cx="12" cy="12" r="9" fill="none" stroke="#b5793a" stroke-width="2.5"/><circle cx="12" cy="12" r="5.5" fill="#ff7a2a"/><circle cx="12" cy="12" r="2.8" fill="#ffe08a"/><path stroke="#e2b45a" stroke-width="2" d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>'
  };
  function svgIcon(name, cls) {
    return '<svg class="svg-ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (SVG_PATHS[name] || SVG_PATHS.star) + '</svg>';
  }
  const TECH_SVG = { drillbit: 'diamond', servo: 'gear', battery: 'battery', sleepeff: 'moon', headstart: 'rocket', crit: 'target', magnet: 'magnet', shardamp: 'crystal', overdrive: 'bolt' };
  const EMOJI_SVG = {
    '\u{1F31F}': 'star', '\u{1F6F8}': 'crate', '\u{1F4E6}': 'crate', '\u26A1': 'bolt', '\u{1F48E}': 'gem', '\u26A0\uFE0F': 'warn', '\u26A0': 'warn',
    '\u26CF\uFE0F': 'pick', '\u26CF': 'pick', '\u{1F52E}': 'crystal', '\u{1FAA8}': 'rock', '\u{1F3C6}': 'trophy', '\u{1F3C5}': 'medal', '\u{1F4E4}': 'share'
  };
  function toast(icon, title, sub, cls) {
    const t = document.createElement('div');
    t.className = 'toast' + (cls ? ' ' + cls : '');
    t.innerHTML = '<span class="t-icon"></span><div><b></b><small></small></div>';
    t.querySelector('.t-icon').innerHTML = svgIcon(EMOJI_SVG[icon] || 'star');
    t.querySelector('b').textContent = title;
    t.querySelector('small').textContent = sub || '';
    els['toast-stack'].appendChild(t);
    while (els['toast-stack'].children.length > 3) els['toast-stack'].firstChild.remove();
    setTimeout(function () {
      t.classList.add('out');
      setTimeout(function () { t.remove(); }, 320);
    }, 3200);
  }

  /* ======================= Canvas shaft renderer ======================= */

  const canvas = els['shaft-canvas'];
  const ctx = canvas.getContext('2d');
  let cw = 300, ch = 200, dpr = 1;

  function resizeCanvas() {
    const rect = els['shaft-wrap'].getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const prevW = cw;
    cw = Math.max(1, Math.floor(rect.width));
    // Fold/unfold: keep a flying Golden Geode at the same relative position across the shaft
    try { if (prevW > 1 && cw !== prevW && geode && geode.active) geode.x *= cw / prevW; } catch (e) { /* geode not initialised yet */ }
    ch = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(cw * dpr);
    canvas.height = Math.floor(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const particles = [];
  const floaters = [];
  const MAX_PARTICLES = 260;

  /* ======================= Illustrated 2.5D art (v2) ======================= */
  const ART = {};
  const ART_FILES = { bg: 'bg-mine', drill: 'drill-head', geode: 'geode', drone: 'drone' };
  Object.keys(ART_FILES).forEach(function (k) {
    const im = new Image();
    im.decoding = 'async';
    im.src = 'assets/' + ART_FILES[k] + '.webp';
    ART[k] = im;
  });
  function artReady(im) { return !!(im && im.complete && im.naturalWidth > 0); }

  // Painted mine backdrop, cover-scaled, ping-pong parallax with scroll + depth-based colour grading
  const STRATA_GRADE = [
    { tint: 'rgba(255,150,60,0.00)', op: 'source-over', dark: 0.00 },   // Crust: warm painted default
    { tint: 'rgba(70,90,140,0.22)', op: 'color', dark: 0.12 },         // Basalt: cool slate
    { tint: 'rgba(110,50,190,0.62)', op: 'color', dark: 0.26 },        // Obsidian: violet gloom
    { tint: 'rgba(230,40,80,0.55)', op: 'color', dark: 0.10 },         // Plasma Vein: crimson heat
    { tint: 'rgba(20,170,230,0.62)', op: 'color', dark: 0.18 }         // Quantum Core: cyan glow
  ];
  function drawBackdrop(c, w, h, scr, d) {
    const idx = stratumIndex(d);
    const cur = STRATA[idx];
    const next = STRATA[Math.min(idx + 1, STRATA.length - 1)];
    let blend = 0;
    if (next !== cur) { const dist = next.from - d; if (dist < 15) blend = clamp(1 - dist / 15, 0, 1); }
    const bg = ART.bg;
    if (artReady(bg)) {
      const s = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
      const iw = bg.naturalWidth * s, ih = bg.naturalHeight * s;
      const extra = Math.max(0, ih - h);
      let y = 0;
      if (extra > 0) {
        const period = extra * 2;
        const p = (scr * 0.45) % period;
        y = -(p <= extra ? p : period - p);
      }
      const x = (w - iw) / 2;
      c.drawImage(bg, x - 12, y - 12, iw + 24, ih + 24);
      // colour grading by stratum (cross-faded near boundaries)
      const gA = STRATA_GRADE[idx], gB = STRATA_GRADE[Math.min(idx + 1, STRATA_GRADE.length - 1)];
      [[gA, 1 - blend], [gB, blend]].forEach(function (pair) {
        const g = pair[0], a = pair[1];
        if (a <= 0.01) return;
        if (g.dark > 0) { c.fillStyle = 'rgba(0,0,0,' + (g.dark * a).toFixed(3) + ')'; c.fillRect(-12, -12, w + 24, h + 24); }
        const alpha = parseFloat(g.tint.split(',')[3]);
        if (alpha > 0) {
          c.save();
          c.globalCompositeOperation = g.op;
          c.globalAlpha = a;
          c.fillStyle = g.tint;
          c.fillRect(-12, -12, w + 24, h + 24);
          c.restore();
        }
      });
      // pulsing lantern light (warm flicker on the side walls)
      const t = performance.now() / 1000;
      const flick = 0.75 + 0.15 * Math.sin(t * 7.3) + 0.1 * Math.sin(t * 13.1 + 1.7);
      [[w * 0.13, h * 0.30], [w * 0.87, h * 0.30], [w * 0.13, h * 0.78], [w * 0.87, h * 0.78]].forEach(function (p, i) {
        const r = Math.max(40, w * 0.22);
        const lg = c.createRadialGradient(p[0], p[1], 2, p[0], p[1], r);
        const k = flick * (0.9 + 0.1 * Math.sin(t * 5 + i));
        lg.addColorStop(0, 'rgba(255,190,90,' + (0.22 * k).toFixed(3) + ')');
        lg.addColorStop(1, 'rgba(255,150,40,0)');
        c.fillStyle = lg;
        c.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
      });
      // warm magma glow rising from below, stronger deeper down
      const mg = c.createLinearGradient(0, h * 0.55, 0, h);
      const heat = 0.18 + 0.22 * clamp(d / 1000, 0, 1);
      mg.addColorStop(0, 'rgba(255,90,20,0)');
      mg.addColorStop(1, 'rgba(255,110,30,' + heat.toFixed(3) + ')');
      c.fillStyle = mg; c.fillRect(-12, h * 0.55, w + 24, h * 0.45 + 12);
      // vignette keeps HUD text readable
      const vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
      c.fillStyle = vg; c.fillRect(-12, -12, w + 24, h + 24);
      // drifting dust motes
      c.fillStyle = 'rgba(255,220,160,.35)';
      for (let i = 0; i < 14; i++) {
        const mx = ((i * 97.3) % 100) / 100 * w + Math.sin(t * 0.6 + i) * 6;
        const my = (((i * 53.7) % 100) / 100 * h + scr * 0.25 + t * 6) % h;
        c.globalAlpha = 0.25 + 0.2 * Math.sin(t * 2 + i);
        c.fillRect(mx, my, 1.6, 1.6);
      }
      c.globalAlpha = 1;
    } else {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, cur.top); g.addColorStop(1, cur.bottom);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    return blend > 0.5 ? next.ore : cur.ore;
  }

  // Illustrated hero drill rig: tip lands at groundY; gentle drilling vibration + tap squash
  function drawDrillSprite(c, cx, groundY, h, pulse, angle, od, flash, topY) {
    const img = ART.drill;
    if (!artReady(img)) return false;
    const dh = h * (1 + pulse * 0.05);
    const dw = dh * img.naturalWidth / img.naturalHeight;
    const bob = Math.sin(angle * 9) * 1.2 + pulse * 3;
    const tipY = groundY + 6 + bob;
    const top = tipY - dh;
    // brass suspension pipe if the rig doesn't reach the top of the shaft
    if (top > topY + 2) {
      const pw = Math.max(8, dw * 0.13);
      const pg = c.createLinearGradient(cx - pw, 0, cx + pw, 0);
      pg.addColorStop(0, '#5a3d14'); pg.addColorStop(0.45, '#e2b45a'); pg.addColorStop(1, '#4a3110');
      c.fillStyle = pg; c.fillRect(cx - pw / 2, topY, pw, top - topY + 8);
      c.fillStyle = 'rgba(0,0,0,.35)';
      for (let y = topY + 10; y < top; y += 22) c.fillRect(cx - pw / 2 - 2, y, pw + 4, 3);
    }
    c.save();
    c.translate(cx + Math.sin(angle * 23) * (0.6 + pulse * 1.2), 0);
    c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 14; c.shadowOffsetY = 4;
    c.drawImage(img, -dw / 2, top, dw, dh);
    c.restore();
    if (od) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const og = c.createRadialGradient(cx, top + dh * 0.5, 4, cx, top + dh * 0.5, dh * 0.7);
      og.addColorStop(0, 'rgba(255,200,80,.28)'); og.addColorStop(1, 'rgba(255,160,40,0)');
      c.fillStyle = og; c.fillRect(cx - dh, top - dh * 0.2, dh * 2, dh * 1.4);
      c.restore();
    }
    // glowing tip light
    const tipColor = od ? '#ffd166' : '#7fe9ff';
    c.save();
    c.globalCompositeOperation = 'lighter';
    const tg = c.createRadialGradient(cx, tipY - 2, 1, cx, tipY - 2, 16 + flash * 18);
    tg.addColorStop(0, tipColor); tg.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.55 + flash * 0.45;
    c.fillStyle = tg; c.fillRect(cx - 40, tipY - 42, 80, 80);
    c.restore();
    return true;
  }

  // Layered impact glow at the drill contact point + hot rock pit
  function drawPitGlow(c, cx, groundY, od, flash) {
    const pit = c.createRadialGradient(cx, groundY + 6, 2, cx, groundY + 6, 60);
    pit.addColorStop(0, od ? 'rgba(255,220,120,.75)' : 'rgba(255,170,70,.6)');
    pit.addColorStop(0.5, 'rgba(255,110,30,.25)');
    pit.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = pit;
    c.fillRect(cx - 70, groundY - 40, 140, 110);
    if (flash > 0.05) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255,220,140,' + (flash * 0.7).toFixed(3) + ')';
      c.lineWidth = 2;
      c.beginPath(); c.ellipse(cx, groundY + 4, 20 + (1 - flash) * 40, 7 + (1 - flash) * 12, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
  }

  function drawOverdriveVignette(c, w, h) {
    const t = performance.now() / 1000;
    const k = 0.75 + 0.25 * Math.sin(t * 4);
    const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(255,200,80,0)');
    g.addColorStop(1, 'rgba(255,180,50,' + (0.38 * k).toFixed(3) + ')');
    c.save(); c.globalCompositeOperation = 'lighter';
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.restore();
  }

  // Illustrated Golden Geode / Supply Drone with radiant aura
  function drawBonusSprite(c, type, x, y, t, vx, size) {
    const img = type === 'geode' ? ART.geode : ART.drone;
    c.save();
    c.translate(x, y);
    const pulse = 0.7 + 0.3 * Math.sin(t * 6);
    if (type === 'geode') {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.rotate(t * 0.6);
      for (let i = 0; i < 10; i++) {
        c.rotate(Math.PI * 2 / 10);
        const rg = c.createLinearGradient(0, 0, size * 1.3, 0);
        rg.addColorStop(0, 'rgba(255,215,110,' + (0.35 * pulse).toFixed(3) + ')');
        rg.addColorStop(1, 'rgba(255,190,60,0)');
        c.fillStyle = rg;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(size * 1.3, -size * 0.12); c.lineTo(size * 1.3, size * 0.12); c.closePath(); c.fill();
      }
      c.restore();
      const ag = c.createRadialGradient(0, 0, size * 0.2, 0, 0, size * 0.95);
      ag.addColorStop(0, 'rgba(255,225,140,' + (0.55 * pulse).toFixed(3) + ')');
      ag.addColorStop(1, 'rgba(255,180,40,0)');
      c.fillStyle = ag; c.beginPath(); c.arc(0, 0, size * 0.95, 0, Math.PI * 2); c.fill();
    } else {
      const ag = c.createRadialGradient(0, 0, size * 0.2, 0, 0, size * 0.9);
      ag.addColorStop(0, 'rgba(90,220,255,' + (0.35 * pulse).toFixed(3) + ')');
      ag.addColorStop(1, 'rgba(60,200,255,0)');
      c.fillStyle = ag; c.beginPath(); c.arc(0, 0, size * 0.9, 0, Math.PI * 2); c.fill();
    }
    if (artReady(img)) {
      const w = size * (type === 'geode' ? 1 : 1.35);
      const h = w * img.naturalHeight / img.naturalWidth;
      c.save();
      if (type !== 'geode' && vx < 0) c.scale(-1, 1);
      if (type === 'geode') c.rotate(Math.sin(t * 2) * 0.12);
      c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 10; c.shadowOffsetY = 3;
      c.drawImage(img, -w / 2, -h / 2, w, h);
      c.restore();
      if (type === 'geode') {
        // twinkling sparkles
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) {
          const a = t * 1.7 + i * Math.PI / 2;
          const sx = Math.cos(a) * size * 0.55, sy = Math.sin(a * 1.3) * size * 0.45;
          const s = 2 + 2.5 * Math.abs(Math.sin(t * 5 + i));
          c.fillStyle = 'rgba(255,250,220,.9)';
          c.beginPath(); c.moveTo(sx, sy - s * 2); c.lineTo(sx + s * 0.6, sy); c.lineTo(sx, sy + s * 2); c.lineTo(sx - s * 0.6, sy); c.closePath();
          c.moveTo(sx - s * 2, sy); c.lineTo(sx, sy + s * 0.6); c.lineTo(sx + s * 2, sy); c.lineTo(sx, sy - s * 0.6); c.closePath(); c.fill();
        }
        c.restore();
      }
    } else {
      c.fillStyle = type === 'geode' ? '#ffd166' : '#9fb3d9';
      c.beginPath(); c.arc(0, 0, size * 0.4, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  let scroll = 0;          // vertical scroll of strata texture (px)
  let drillAngle = 0;
  let drillPulse = 0;      // tap squash
  let shakeTime = 0;
  let visualDepth = 0;
  let beamFlash = 0;

  function spawnParticles(x, y, count, color, speed, upward) {
    for (let i = 0; i < count; i++) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const a = upward ? (-Math.PI / 2 + (Math.random() - 0.5) * 2.2) : Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.9);
      const isOre = Math.random() < 0.35;
      particles.push({
        x: x, y: y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.45 + Math.random() * 0.5, age: 0,
        size: isOre ? 2.5 + Math.random() * 3 : 1 + Math.random() * 2,
        color: isOre ? color : (Math.random() < 0.5 ? '#ffd27a' : '#fff4d6'),
        ore: isOre, glow: isOre
      });
    }
  }

  function floater(x, y, text, color, size) {
    if (floaters.length > 40) floaters.shift();
    floaters.push({ x: x + (Math.random() - 0.5) * 30, y: y, text: text, color: color, size: size || 16, age: 0, life: 1.0, vy: -42 - Math.random() * 20 });
  }

  // Geode / supply drone fly-by
  const geode = { active: false, type: 'geode', x: 0, y: 0, vx: 0, t: 0, nextIn: 35, caught: false };
  function scheduleGeode(first) {
    const magnet = 1 - 0.2 * (state.tech.magnet || 0);
    const base = first ? 25 : 50 + Math.random() * 40;
    geode.nextIn = base * magnet;
  }
  function launchGeode() {
    geode.active = true;
    geode.caught = false;
    geode.type = Math.random() < 0.7 ? 'geode' : 'drone';
    const fromLeft = Math.random() < 0.5;
    geode.x = fromLeft ? -40 : cw + 40;
    geode.vx = (fromLeft ? 1 : -1) * (cw / (7 + Math.random() * 2));
    geode.y = ch * (0.2 + Math.random() * 0.3);
    geode.t = 0;
    Audio.play('geodeSpawn');
  }

  function drawStrata() {
    return drawBackdrop(ctx, cw, ch, scroll, visualDepth);
  }


  function drawRig() {
    const cx = cw / 2;
    const groundY = ch * 0.70;
    const od = overdriveActive();
    const headH = Math.min(ch * 0.64, cw * 0.42, 230);
    if (!drawDrillSprite(ctx, cx, groundY, headH, drillPulse, drillAngle, od, beamFlash, -10)) {
      ctx.fillStyle = '#9aa6c2'; ctx.fillRect(cx - 7, -10, 14, groundY);
    }
    drawPitGlow(ctx, cx, groundY, od, beamFlash);
    return { cx: cx, tipY: groundY + 4 };
  }


  function drawGeode() {
    if (!geode.active) return;
    const bob = Math.sin(geode.t * 3) * 8;
    const x = geode.x, y = geode.y + bob;
    const size = Math.max(46, Math.min(64, cw * 0.16));
    drawBonusSprite(ctx, geode.type, x, y, geode.t, geode.vx, size);
    // position the invisible catch button over it
    const btn = els['geode-catch'];
    btn.style.left = x + 'px';
    btn.style.top = y + 'px';
  }


  function renderShaft(dt) {
    ctx.save();
    if (shakeTime > 0 && state.settings.shake) {
      const m = shakeTime * 14;
      ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
    }
    const oreColor = drawStrata();
    const rig = drawRig();

    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) { particles.splice(i, 1); continue; }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = a;
      if (p.glow) { ctx.shadowColor = p.color; ctx.shadowBlur = 8; } else { ctx.shadowBlur = 0; }
      ctx.fillStyle = p.color;
      if (p.ore) {
        // glowing rock / crystal chunk with a lit facet
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot = (p.rot || 0) + 0.08);
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.2); ctx.lineTo(p.size, -p.size * 0.2); ctx.lineTo(p.size * 0.6, p.size); ctx.lineTo(-p.size * 0.7, p.size * 0.8); ctx.lineTo(-p.size, -p.size * 0.3);
        ctx.closePath(); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        ctx.beginPath(); ctx.moveTo(0, -p.size * 1.2); ctx.lineTo(p.size, -p.size * 0.2); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else {
        // fiery drill spark: short glowing streak along its velocity
        const sp = Math.hypot(p.vx, p.vy) || 1;
        const len = Math.min(14, 3 + sp * 0.035);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1.2, p.size * 0.9); ctx.lineCap = 'round';
        ctx.shadowColor = '#ff9a2e'; ctx.shadowBlur = 6;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx / sp * len, p.y - p.vy / sp * len); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;

    drawGeode();
    if (overdriveActive()) drawOverdriveVignette(ctx, cw, ch);

    // floating numbers
    ctx.textAlign = 'center';
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      ctx.font = '900 ' + f.size + 'px system-ui, sans-serif';
      const half = ctx.measureText(f.text).width / 2 + 4;
      const fx = clamp(f.x, half, Math.max(half, cw - half));
      f.age += dt;
      if (f.age >= f.life) { floaters.splice(i, 1); continue; }
      f.y += f.vy * dt;
      const a = 1 - Math.pow(f.age / f.life, 2);
      ctx.globalAlpha = a;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,.7)';
      ctx.strokeText(f.text, fx, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    return { rig: rig, oreColor: oreColor };
  }

  /* ======================= Gameplay actions ======================= */

  let combo = 0;
  let comboTimer = 0;
  let lastStratum = 0;
  let hintHidden = false;

  function comboMult() { return 1 + Math.min(combo, 50) * 0.02; }

  function drillTap(px, py) {
    if (Ads && Ads.isAdInProgress && Ads.isAdInProgress()) return;
    Audio.unlock();
    if (!hintHidden) { hintHidden = true; els['tap-hint'].style.display = 'none'; }

    combo = comboTimer > 0 ? combo + 1 : 1;
    comboTimer = 1.1;
    if (combo > state.stats.maxCombo) state.stats.maxCombo = combo;

    const crit = Math.random() < critChance();
    const gain = tapPower() * comboMult() * (crit ? 7 : 1);
    addOre(gain);
    state.stats.taps++;
    if (crit) state.stats.crits++;

    const cx = cw / 2, tipY = ch * 0.70 + 8;
    spawnParticles(cx, tipY, crit ? 22 : 10, crit ? '#ffffff' : stratumOreColor(), crit ? 260 : 190, true);
    floater(cx + (Math.random() - 0.5) * 60, tipY - 20, '+' + fmt(gain) + (crit ? ' CRIT!' : ''), crit ? '#ffffff' : '#ffd27a', crit ? 22 : 16);
    drillPulse = 1;
    beamFlash = 1;
    if (crit) shakeTime = 0.25;
    Audio.play('tap', combo);
    if (crit) Audio.play('crit');
    if (navigator.vibrate && crit) { try { navigator.vibrate(15); } catch (e) {} }
    updateComboHud();
    checkProgress();
  }

  function stratumOreColor() { return STRATA[stratumIndex(visualDepth)].ore; }

  function updateComboHud() {
    if (combo >= 3 && comboTimer > 0) {
      els['combo-meter'].classList.remove('hidden');
      els['combo-text'].textContent = combo + ' combo  x' + comboMult().toFixed(2);
      els['combo-fill'].style.width = (clamp(comboTimer / 1.1, 0, 1) * 100) + '%';
    } else {
      els['combo-meter'].classList.add('hidden');
    }
  }

  function catchGeode() {
    if (!geode.active || geode.caught) return;
    geode.caught = true;
    geode.active = false;
    els['geode-catch'].classList.add('hidden');
    state.stats.geodes++;
    const bonus = Math.max(dps() * 120, tapPower() * 40, 30);
    addOre(bonus);
    const gemDrop = Math.random() < 0.35 ? 1 + Math.floor(Math.random() * 2) : 0;
    state.gems += gemDrop;
    spawnParticles(geode.x, geode.y, 40, '#ffd166', 280, false);
    floater(geode.x, geode.y - 10, '+' + fmt(bonus) + ' ore', '#ffd166', 20);
    if (gemDrop) floater(geode.x, geode.y + 16, '+' + gemDrop + ' gem' + (gemDrop > 1 ? 's' : ''), '#3fe0ff', 16);
    Audio.play('geode');
    toast(geode.type === 'geode' ? '🌟' : '🛸', (geode.type === 'geode' ? 'Golden Geode' : 'Supply Drone') + ' caught!', '+' + fmt(bonus) + ' ore' + (gemDrop ? ' and +' + gemDrop + ' gems' : ''));
    scheduleGeode(false);
    awardLP(geode.type === 'geode' ? 15 : 8, geode.type === 'geode' ? 'Golden Geode caught' : 'Supply Drone caught');
    checkProgress();
    renderAll();
  }

  function buyRig(rigId) {
    const rig = RIGS.filter(function (r) { return r.id === rigId; })[0];
    if (!rig) return;
    const plan = buyPlan(rig);
    if (plan.n <= 0 || !(state.ore >= plan.cost) || !isFinite(plan.cost)) { Audio.play('deny'); return; }
    const before = state.rigs[rig.id];
    state.ore -= plan.cost;
    state.rigs[rig.id] += plan.n;
    const after = state.rigs[rig.id];
    let ms = false;
    MILESTONES.forEach(function (m) {
      if (before < m && after >= m) {
        ms = true;
        toast('⚡', rig.name + ' milestone!', 'Level ' + m + ' reached: output doubled (now x' + milestoneMult(m) + ')', 'ms');
      }
    });
    Audio.play(ms ? 'milestone' : (plan.n > 1 ? 'bulk' : 'buy'));
    let lp = Math.min(12, plan.n);
    MILESTONES.forEach(function (m) { if (before < m && after >= m) lp += 25; });
    awardLP(lp, ms ? rig.name + ' milestone' : null);
    renderAll();
    checkProgress();
  }

  function buyTap() {
    const c = tapCost();
    if (!(state.ore >= c)) { Audio.play('deny'); return; }
    state.ore -= c;
    state.tapLevel++;
    Audio.play('buy');
    renderAll();
  }

  function buyTech(id) {
    const t = TECH.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    const lvl = state.tech[id];
    if (lvl >= t.max) return;
    const cost = t.costs[lvl];
    if (state.dm < cost) { Audio.play('deny'); return; }
    state.dm -= cost;
    state.tech[id] = lvl + 1;
    Audio.play('milestone');
    toast(t.icon, t.name + ' Lv ' + (lvl + 1), t.desc(lvl + 1));
    renderAll();
    save();
  }

  function buyGemRefinery() {
    const c = gemRefineryCost();
    if (state.gems < c) { Audio.play('deny'); return; }
    state.gems -= c;
    state.gemRefinery++;
    Audio.play('gem');
    toast('💎', 'Gem Refinery Lv ' + state.gemRefinery, '+' + Math.round(GEM_REFINERY.bonus * state.gemRefinery * 100) + '% production');
    renderAll();
  }

  function claimAchievement(id) {
    const a = ACHIEVEMENTS.filter(function (x) { return x.id === id; })[0];
    if (!a || state.achievements[id] || !a.check(state)) return;
    state.achievements[id] = true;
    state.gems += a.gems;
    Audio.play('gem');
    toast('💎', '+' + a.gems + ' gems', a.name + ' claimed', 'ach');
    renderAll();
    save();
  }

  /* ---------- Rewarded placements ---------- */

  let rewardBusy = false;
  async function watchRewarded(placement) {
    if (rewardBusy) return false;
    rewardBusy = true;
    try {
      if (!Ads || !Ads.showRewarded) return false;
      const res = await Ads.showRewarded(placement);
      if (res && res.rewarded) { state.stats.adsWatched++; return true; }
      if (res && res.error) toast('⚠️', 'Ad unavailable', 'Please try again in a moment.');
      else if (res && !res.busy) toast('ℹ️', 'No reward', 'The ad was closed before it finished.');
      return false;
    } catch (e) {
      return false;
    } finally {
      rewardBusy = false;
    }
  }

  async function activateOverdrive() {
    if (overdriveActive()) {
      toast('⚡', 'Overdrive active', fmtClock((state.overdriveUntil - Date.now()) / 1000) + ' remaining');
      return;
    }
    const ok = await watchRewarded('overdrive_2x');
    if (!ok) return;
    const dur = OVERDRIVE_SECONDS + 5 * 60 * (state.tech.overdrive || 0);
    state.overdriveUntil = Date.now() + dur * 1000;
    Audio.play('boost');
    toast('⚡', '2x Overdrive engaged!', fmtTime(dur) + ' of double production');
    renderAll();
    save();
  }

  async function openCrate() {
    const now = Date.now();
    if (now < state.crateReadyAt) {
      toast('📦', 'Crate recharging', 'Ready in ' + fmtClock((state.crateReadyAt - now) / 1000));
      return;
    }
    const ok = await watchRewarded('supply_crate');
    if (!ok) return;
    const v = crateValue();
    addOre(v);
    state.crateReadyAt = Date.now() + CRATE_COOLDOWN_S * 1000;
    state.stats.crates++;
    Audio.play('reward');
    floater(cw / 2, ch * 0.5, '+' + fmt(v), '#4dff9a', 22);
    spawnParticles(cw / 2, ch * 0.6, 40, '#4dff9a', 260, true);
    toast('📦', 'Supply Crate opened!', '+' + fmt(v) + ' ore');
    renderAll();
    checkProgress();
    save();
  }

  /* ---------- Offline earnings ---------- */

  let pendingOffline = 0;
  function showOfflineModal(info) {
    pendingOffline = info.earned;
    els['offline-time'].textContent = 'Your rigs mined for ' + fmtTime(info.counted) + ' while you were away' + (info.capped ? ' (capped at ' + fmtTime(info.capSeconds) + ')' : '') + '.';
    els['offline-amount'].textContent = fmt(info.earned);
    els['offline-note'].textContent = 'Offline efficiency ' + Math.round(info.efficiency * 100) + '%. Watch a short ad to double it.';
    els['offline-modal'].classList.remove('hidden');
    Audio.play('offline');
  }
  function collectOffline(mult) {
    if (pendingOffline <= 0) { els['offline-modal'].classList.add('hidden'); return; }
    const amt = pendingOffline * mult;
    addOre(amt);
    pendingOffline = 0;
    els['offline-modal'].classList.add('hidden');
    Audio.play('reward');
    toast('⛏️', 'Offline earnings collected', '+' + fmt(amt) + ' ore' + (mult > 1 ? ' (2x)' : ''));
    renderAll();
    checkProgress();
    save();
  }
  function queueOfflineModal(info) {
    if (document.getElementById('consent-modal') || rushActive() || !$('rush-result-modal').classList.contains('hidden')) {
      const iv = setInterval(function () {
        if (!document.getElementById('consent-modal') && !rushActive() && $('rush-result-modal').classList.contains('hidden')) { clearInterval(iv); showOfflineModal(info); }
      }, 250);
    } else {
      showOfflineModal(info);
    }
  }
  function checkOffline() {
    const elapsed = (Date.now() - state.lastSavedAt) / 1000;
    if (!(elapsed >= OFFLINE_MIN_SECONDS)) return;
    const info = computeOffline(elapsed, baseDps());
    if (info.earned >= 1) queueOfflineModal(info);
  }

  /* ---------- Prestige ---------- */

  function openPrestigeModal() {
    const gain = prestigeGain();
    if (gain < 1) {
      switchTab('core');
      toast('🔮', 'Rebirth locked', 'Reach ' + DEPTH_TARGET + 'm depth to collapse the shaft.');
      return;
    }
    els['prestige-gain'].textContent = '+' + fmtInt(gain);
    els['prestige-gain-note'].textContent = 'Each shard: +' + Math.round(shardBonusPer() * 100) + '% permanent production. Current bonus +' + Math.round((dmMult() - 1) * 100) + '%.';
    els['prestige-modal'].classList.remove('hidden');
  }

  function doPrestige(withBonus) {
    const base = prestigeGain();
    if (base < 1) { els['prestige-modal'].classList.add('hidden'); return; }
    const bonus = withBonus ? Math.max(1, Math.ceil(base * 0.25)) : 0;
    const gain = base + bonus;
    state.dm += gain;
    state.dmTotal += gain;
    state.stats.prestiges++;
    state.ore = 0;
    state.runOre = 0;
    state.tapLevel = 0;
    RIGS.forEach(function (r) { state.rigs[r.id] = 0; });
    state.rigs.nano = 5 * (state.tech.headstart || 0);
    visualDepth = 0;
    combo = 0;
    els['prestige-modal'].classList.add('hidden');
    Audio.play('prestige');
    els['flash'].classList.remove('go');
    void els['flash'].offsetWidth;
    els['flash'].classList.add('go');
    awardLP(150 + Math.min(250, gain * 10), 'Core Rebirth #' + state.stats.prestiges);
    toast('🔮', 'Core Rebirth complete!', '+' + fmtInt(gain) + ' Dark Matter Shards' + (bonus ? ' (includes +' + bonus + ' ad bonus)' : ''));
    lastStratum = 0;
    switchTab('rigs');
    renderAll();
    checkProgress();
    save();
  }

  /* ======================= Rendering UI ======================= */

  let activeTab = 'rigs';
  const rigRows = {};
  let tapRow = null;

  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-tab') !== tab); });
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-target') === tab); });
    els['panel'].scrollTop = 0;
    Audio.play('click');
    renderAll();
  }

  function buildRigList() {
    // Tap upgrade card
    const tc = els['tap-upgrade-card'];
    tc.className = 'tap-upgrade card';
    tc.innerHTML =
      '<div class="card-icon">' + svgIcon('pick') + '</div>' +
      '<div class="card-body"><div class="card-name">Tap Drill <span class="lvl"></span></div>' +
      '<div class="card-desc">Manual drilling power</div><div class="card-meta"></div></div>' +
      '<button class="buy-btn"><span class="cost"><span class="ore-icon"></span><span class="c"></span></span><span class="qty">UPGRADE</span></button>';
    tapRow = { root: tc, lvl: tc.querySelector('.lvl'), meta: tc.querySelector('.card-meta'), btn: tc.querySelector('.buy-btn'), cost: tc.querySelector('.c') };
    tapRow.btn.addEventListener('click', buyTap);

    const list = els['rig-list'];
    list.innerHTML = '';
    RIGS.forEach(function (rig) {
      const row = document.createElement('div');
      row.className = 'card';
      row.id = 'rig-' + rig.id;
      row.innerHTML =
        '<div class="card-icon"></div>' +
        '<div class="card-body"><div class="card-name"><span class="nm"></span> <span class="lvl"></span></div>' +
        '<div class="card-desc"></div><div class="card-meta"></div><div class="ms-bar"><div></div></div></div>' +
        '<button class="buy-btn"><span class="cost"><span class="ore-icon"></span><span class="c"></span></span><span class="qty"></span></button>';
      row.querySelector('.card-icon').innerHTML = '<img class="rig-art" src="assets/rig-' + rig.id + '.webp" alt="" decoding="async">';
      row.querySelector('.nm').textContent = rig.name;
      row.querySelector('.card-desc').textContent = rig.desc;
      const btn = row.querySelector('.buy-btn');
      btn.id = 'buy-' + rig.id;
      btn.addEventListener('click', function () { buyRig(rig.id); });
      list.appendChild(row);
      rigRows[rig.id] = { root: row, lvl: row.querySelector('.lvl'), meta: row.querySelector('.card-meta'), bar: row.querySelector('.ms-bar > div'), btn: btn, cost: row.querySelector('.c'), qty: row.querySelector('.qty') };
    });
  }

  function renderRigs() {
    // tap upgrade
    const tcost = tapCost();
    tapRow.lvl.textContent = 'Lv ' + state.tapLevel;
    tapRow.meta.textContent = fmt(tapPower()) + ' ore per tap · crit ' + Math.round(critChance() * 100) + '%';
    tapRow.cost.textContent = fmt(tcost);
    tapRow.btn.classList.toggle('can', state.ore >= tcost);

    RIGS.forEach(function (rig, i) {
      const row = rigRows[rig.id];
      const owned = state.rigs[rig.id];
      // reveal rig once previous rig owned or player can almost afford
      const prevOwned = i === 0 ? 1 : state.rigs[RIGS[i - 1].id];
      const visible = owned > 0 || prevOwned > 0 || state.ore >= rig.baseCost * 0.25 || state.stats.prestiges > 0;
      row.root.classList.toggle('hidden', !visible);
      if (!visible) return;
      row.lvl.textContent = 'Lv ' + owned;
      const unit = rigUnitDps(rig);
      const nm = nextMilestone(owned);
      const pm = prevMilestone(owned);
      row.meta.innerHTML = fmt(rigDps(rig)) + '/s · ' + fmt(unit) + '/s each · <span class="ms">x' + milestoneMult(Math.max(1, owned)) + '</span>' +
        (nm ? ' · next x2 at ' + nm : ' · max milestone');
      row.bar.style.width = nm ? (clamp((owned - pm) / (nm - pm), 0, 1) * 100) + '%' : '100%';
      const plan = buyPlan(rig);
      row.cost.textContent = fmt(plan.cost);
      row.qty.textContent = plan.label;
      const can = plan.n > 0 && state.ore >= plan.cost;
      row.btn.classList.toggle('can', can);
      row.root.classList.toggle('affordable', can);
    });

    document.querySelectorAll('#bulk-toggle button').forEach(function (b) {
      const v = b.getAttribute('data-bulk');
      b.classList.toggle('active', (v === 'max' && state.bulk === 'max') || (v !== 'max' && Number(v) === state.bulk));
    });
  }

  function renderTech() {
    const list = els['tech-list'];
    if (!list.dataset.built) {
      // Gem refinery card first
      const g = document.createElement('div');
      g.className = 'card';
      g.id = 'gem-refinery';
      g.innerHTML =
        '<div class="card-icon">' + svgIcon('gem') + '</div>' +
        '<div class="card-body"><div class="card-name">Gem Refinery <span class="lvl"></span></div>' +
        '<div class="card-desc">Spend gems from achievements & geodes</div><div class="card-meta"></div></div>' +
        '<button class="buy-btn"><span class="cost"><span class="gem-icon"></span><span class="c"></span></span><span class="qty">UPGRADE</span></button>';
      g.querySelector('.buy-btn').addEventListener('click', buyGemRefinery);
      list.appendChild(g);
      TECH.forEach(function (t) {
        const row = document.createElement('div');
        row.className = 'card';
        row.id = 'tech-' + t.id;
        row.innerHTML =
          '<div class="card-icon"></div>' +
          '<div class="card-body"><div class="card-name"><span class="nm"></span> <span class="lvl"></span></div>' +
          '<div class="card-meta"></div></div>' +
          '<button class="buy-btn"><span class="cost"><span class="dm-icon"></span><span class="c"></span></span><span class="qty"></span></button>';
        row.querySelector('.card-icon').innerHTML = svgIcon(TECH_SVG[t.id] || 'crystal');
        row.querySelector('.nm').textContent = t.name;
        row.querySelector('.buy-btn').addEventListener('click', function () { buyTech(t.id); });
        list.appendChild(row);
      });
      list.dataset.built = '1';
    }
    const g = $('gem-refinery');
    g.querySelector('.lvl').textContent = 'Lv ' + state.gemRefinery;
    g.querySelector('.card-meta').textContent = '+' + Math.round(GEM_REFINERY.bonus * state.gemRefinery * 100) + '% production (next +10%)';
    const gc = gemRefineryCost();
    g.querySelector('.c').textContent = fmtInt(gc);
    g.querySelector('.buy-btn').classList.toggle('can-gem', state.gems >= gc);

    let affordable = 0;
    TECH.forEach(function (t) {
      const row = $('tech-' + t.id);
      const lvl = state.tech[t.id];
      row.querySelector('.lvl').textContent = 'Lv ' + lvl + '/' + t.max;
      row.querySelector('.card-meta').textContent = t.desc(lvl);
      const btn = row.querySelector('.buy-btn');
      if (lvl >= t.max) {
        row.querySelector('.c').textContent = 'MAX';
        row.querySelector('.qty').textContent = 'COMPLETE';
        btn.classList.remove('can-dm');
        row.classList.add('done');
      } else {
        const cost = t.costs[lvl];
        row.querySelector('.c').textContent = String(cost);
        row.querySelector('.qty').textContent = 'RESEARCH';
        const can = state.dm >= cost;
        btn.classList.toggle('can-dm', can);
        row.classList.remove('done');
        if (can) affordable++;
      }
    });
    els['tech-summary'].textContent = fmtInt(state.dm) + ' Dark Matter Shards available · earn shards by Rebirth at ' + DEPTH_TARGET + 'm+';
    els['badge-tech'].classList.toggle('hidden', affordable === 0 || activeTab === 'tech');
  }

  function renderAwards() {
    const list = els['awards-list'];
    if (!list.dataset.built) {
      ACHIEVEMENTS.forEach(function (a) {
        const row = document.createElement('div');
        row.className = 'card';
        row.id = 'ach-' + a.id;
        row.innerHTML =
          '<div class="card-icon">' + svgIcon('trophy') + '</div>' +
          '<div class="card-body"><div class="card-name"><span class="nm"></span></div>' +
          '<div class="card-desc"></div><div class="ms-bar"><div></div></div></div>' +
          '<button class="buy-btn"><span class="cost"><span class="gem-icon"></span><span class="c"></span></span><span class="qty"></span></button>';
        row.querySelector('.nm').textContent = a.name;
        row.querySelector('.card-desc').textContent = a.desc;
        row.querySelector('.c').textContent = String(a.gems);
        row.querySelector('.buy-btn').addEventListener('click', function () { claimAchievement(a.id); });
        list.appendChild(row);
      });
      list.dataset.built = '1';
    }
    let claimable = 0, claimed = 0;
    const rows = ACHIEVEMENTS.map(function (a) {
      const done = a.check(state);
      const got = !!state.achievements[a.id];
      if (got) claimed++;
      else if (done) claimable++;
      return { a: a, done: done, got: got };
    });
    rows.sort(function (x, y) {
      const sx = x.got ? 2 : (x.done ? 0 : 1), sy = y.got ? 2 : (y.done ? 0 : 1);
      return sx - sy;
    });
    rows.forEach(function (r) {
      const row = $('ach-' + r.a.id);
      list.appendChild(row);
      const p = r.a.prog(state);
      row.querySelector('.ms-bar > div').style.width = (clamp(finite(p[0]) / p[1], 0, 1) * 100) + '%';
      const btn = row.querySelector('.buy-btn');
      row.classList.toggle('claimable', r.done && !r.got);
      row.classList.toggle('done', r.got);
      if (r.got) { btn.classList.remove('can-gem'); btn.querySelector('.qty').textContent = 'CLAIMED'; }
      else if (r.done) { btn.classList.add('can-gem'); btn.querySelector('.qty').textContent = 'CLAIM'; }
      else { btn.classList.remove('can-gem'); btn.querySelector('.qty').textContent = fmt(Math.min(p[0], p[1])) + '/' + fmt(p[1]); }
    });
    els['awards-summary'].textContent = claimed + '/' + ACHIEVEMENTS.length + ' claimed' + (claimable ? ' · ' + claimable + ' ready to claim!' : '');
    els['badge-awards'].classList.toggle('hidden', claimable === 0 || activeTab === 'awards');
  }

  function renderCore() {
    const d = depth();
    const gain = prestigeGain();
    const card = els['prestige-card'];
    const progress = clamp(d / DEPTH_TARGET, 0, 1);
    card.innerHTML =
      '<h2>Core Rebirth</h2>' +
      '<p>Collapse the shaft at ' + DEPTH_TARGET + 'm+ to harvest Dark Matter Shards.<br>Shards permanently boost all production.</p>' +
      '<div class="prestige-shards"><span class="dm-icon"></span><span>+' + fmtInt(gain) + '</span></div>' +
      '<div class="progress"><div style="width:' + (progress * 100).toFixed(1) + '%"></div></div>' +
      '<p>' + (gain >= 1 ? 'Ready! Depth ' + (d < 1e6 ? d.toFixed(1) : fmt(d)) + 'm' : 'Depth ' + (d < 1e6 ? d.toFixed(1) : fmt(d)) + 'm / ' + DEPTH_TARGET + 'm') + '</p>' +
      '<p>Shards owned: ' + fmtInt(state.dm) + ' · Lifetime: ' + fmtInt(state.dmTotal) + ' · Bonus: +' + Math.round((dmMult() - 1) * 100) + '% (+' + Math.round(shardBonusPer() * 100) + '% each)</p>' +
      '<button class="btn-dm-big' + (gain >= 1 ? ' can' : '') + '" id="btn-prestige-open">' + (gain >= 1 ? 'REBIRTH FOR +' + fmtInt(gain) + ' SHARDS' : 'LOCKED UNTIL ' + DEPTH_TARGET + 'm') + '</button>';
    $('btn-prestige-open').addEventListener('click', function () { if (prestigeGain() >= 1) openPrestigeModal(); else Audio.play('deny'); });
    els['badge-core'].classList.toggle('hidden', gain < 1 || activeTab === 'core');

    const stats = [
      ['Total ore mined', fmt(state.stats.totalOre)],
      ['Current production', fmt(dps()) + '/s'],
      ['Tap power', fmt(tapPower())],
      ['Deepest depth', fmt(state.stats.maxDepth) + 'm'],
      ['Total taps', fmtInt(state.stats.taps)],
      ['Critical hits', fmtInt(state.stats.crits)],
      ['Best combo', fmtInt(state.stats.maxCombo)],
      ['Geodes caught', fmtInt(state.stats.geodes)],
      ['Rebirths', fmtInt(state.stats.prestiges)],
      ['Supply crates', fmtInt(state.stats.crates)],
      ['Rigs owned', fmtInt(totalRigs(state))],
      ['Time played', fmtTime(state.stats.playSeconds)]
    ];
    els['stats-list'].innerHTML = stats.map(function (s) { return '<div class="stat"><small>' + s[0] + '</small><b>' + s[1] + '</b></div>'; }).join('');
  }

  function renderHud() {
    els['res-ore'].textContent = fmt(state.ore);
    els['res-dps'].textContent = fmt(dps()) + '/s' + (overdriveActive() ? ' · x2' : '');
    els['res-gems'].textContent = fmtInt(state.gems);
    els['res-dm'].textContent = fmtInt(state.dm);
    els['res-dm-bonus'].textContent = '+' + Math.round((dmMult() - 1) * 100) + '%';

    const d = depth();
    els['depth-value'].textContent = d < 100 ? d.toFixed(1) : (d < 1e6 ? fmtInt(d) : fmt(d));
    const idx = stratumIndex(d);
    els['depth-strata'].textContent = STRATA[idx].name;
    els['depth-strata'].style.color = STRATA[idx].ore;
    const nextS = STRATA[idx + 1];
    els['depth-next'].textContent = nextS ? 'Next: ' + nextS.name + ' at ' + nextS.from + 'm' : 'Deepest known stratum';

    // boost buttons
    const od = overdriveActive();
    els['btn-overdrive'].classList.toggle('active-boost', od);
    if (od) {
      const rem = (state.overdriveUntil - Date.now()) / 1000;
      els['overdrive-title'].textContent = 'Overdrive ON';
      els['overdrive-sub'].textContent = fmtClock(rem) + ' left';
      els['overdrive-indicator'].classList.remove('hidden');
      els['overdrive-hud-timer'].textContent = fmtClock(rem);
    } else {
      els['overdrive-title'].textContent = '2x Overdrive';
      els['overdrive-sub'].innerHTML = '<span class="ad-tag">Ad</span> ' + (15 + 5 * (state.tech.overdrive || 0)) + ' min';
      els['overdrive-indicator'].classList.add('hidden');
    }
    const crateRem = (state.crateReadyAt - Date.now()) / 1000;
    if (crateRem > 0) {
      els['btn-crate'].classList.add('cooling');
      els['crate-sub'].textContent = 'Ready in ' + fmtClock(crateRem);
    } else {
      els['btn-crate'].classList.remove('cooling');
      els['crate-sub'].innerHTML = '<span class="ad-tag">Ad</span> +' + fmt(crateValue()) + ' ore';
    }
    const gain = prestigeGain();
    els['btn-prestige-quick'].classList.toggle('ready', gain >= 1);
    els['prestige-quick-sub'].textContent = gain >= 1 ? '+' + fmtInt(gain) + ' shards' : Math.max(0, DEPTH_TARGET - d).toFixed(0) + 'm to go';

    els['btn-mute'].innerHTML = svgIcon(state.settings.muted ? 'mute' : 'sound');
  }

  function renderAll() {
    renderHud();
    if (activeTab === 'rigs') renderRigs();
    else if (activeTab === 'tech') renderTech();
    else if (activeTab === 'awards') renderAwards();
    else if (activeTab === 'core') renderCore();
    // badges update regardless of tab
    if (activeTab !== 'tech' || activeTab !== 'awards' || activeTab !== 'core') updateBadges();
  }

  function updateBadges() {
    let techAff = 0;
    TECH.forEach(function (t) { const l = state.tech[t.id]; if (l < t.max && state.dm >= t.costs[l]) techAff++; });
    let claim = 0;
    ACHIEVEMENTS.forEach(function (a) { if (!state.achievements[a.id] && a.check(state)) claim++; });
    els['badge-tech'].classList.toggle('hidden', techAff === 0 || activeTab === 'tech');
    els['badge-awards'].classList.toggle('hidden', claim === 0 || activeTab === 'awards');
    els['badge-core'].classList.toggle('hidden', prestigeGain() < 1 || activeTab === 'core');
  }

  /* ======================= Progress checks ======================= */

  const announced = {};
  function checkProgress() {
    const d = depth();
    if (d > state.stats.maxDepth) state.stats.maxDepth = d;
    if (social) checkDepthLeague();
    const idx = stratumIndex(d);
    if (idx > lastStratum) {
      lastStratum = idx;
      Audio.play('strata');
      toast('🪨', 'New stratum: ' + STRATA[idx].name, 'Depth ' + Math.floor(d) + 'm');
    }
    ACHIEVEMENTS.forEach(function (a) {
      if (!announced[a.id] && !state.achievements[a.id] && a.check(state)) {
        announced[a.id] = true;
        Audio.play('achievement');
        toast('🏆', 'Achievement: ' + a.name, 'Claim ' + a.gems + ' gems in Awards', 'ach');
      }
    });
    if (prestigeGain() >= 1 && !announced.__prestigeReady) {
      announced.__prestigeReady = true;
      toast('🔮', 'Rebirth available!', 'Collapse the shaft for Dark Matter Shards');
    }
    if (prestigeGain() < 1) announced.__prestigeReady = false;
  }

  /* ======================= Main loop ======================= */

  let lastFrame = performance.now();
  let uiTimer = 0;
  let autoTickTimer = 0;
  let hiddenAt = 0;

  function simulate(dt) {
    const rate = dps();
    if (rate > 0) addOre(rate * dt);
    state.stats.playSeconds += dt;
  }

  function frame(now) {
    let dt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 1) dt = 1; // long gaps handled by offline logic
    const adShowing = Ads && Ads.isAdInProgress && Ads.isAdInProgress();
    if (!adShowing && !rushActive()) simulate(dt);

    // visuals
    const d = depth();
    visualDepth += (d - visualDepth) * Math.min(1, dt * 3);
    const rate = dps();
    const scrollSpeed = 18 + Math.min(90, Math.log10(1 + rate) * 14) + (overdriveActive() ? 30 : 0);
    scroll += scrollSpeed * dt;
    drillAngle += dt * (4 + Math.min(10, Math.log10(1 + rate) * 2)) * (overdriveActive() ? 1.8 : 1);
    drillPulse = Math.max(0, drillPulse - dt * 6);
    beamFlash = Math.max(0, beamFlash - dt * 4);
    shakeTime = Math.max(0, shakeTime - dt);
    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) { combo = 0; } updateComboHud(); }

    // auto-drill particles & ticks
    if (rate > 0) {
      autoTickTimer += dt;
      const interval = overdriveActive() ? 0.18 : 0.3;
      if (autoTickTimer >= interval) {
        autoTickTimer = 0;
        const cx = cw / 2, tipY = ch * 0.70 + 8;
        spawnParticles(cx, tipY, 3 + Math.min(6, Math.floor(Math.log10(1 + rate))), stratumOreColor(), 140, true);
        Audio.play('drill');
        if (Math.random() < 0.5) floater(cx + 30 + Math.random() * 30, tipY - 10, '+' + fmt(rate * interval * 3), stratumOreColor(), 12);
      }
    }

    // geode fly-by
    els['geode-catch'].classList.toggle('hidden', !geode.active);
    if (!geode.active) {
      if (!adShowing && !rushActive()) geode.nextIn -= dt;
      if (geode.nextIn <= 0) { launchGeode(); els['geode-catch'].classList.remove('hidden'); }
    } else {
      geode.t += dt;
      geode.x += geode.vx * dt;
      if (geode.x < -60 || geode.x > cw + 60) {
        geode.active = false;
        els['geode-catch'].classList.add('hidden');
        scheduleGeode(false);
      }
    }

    renderShaft(dt);

    uiTimer += dt;
    if (uiTimer >= 0.2) {
      uiTimer = 0;
      renderAll();
      checkProgress();
    }
    requestAnimationFrame(frame);
  }

  /* ======================= Settings ======================= */

  function applyMute() {
    Audio.setMuted(state.settings.muted);
    els['btn-settings-mute'].textContent = state.settings.muted ? 'Off' : 'On';
  }
  function toggleMute() {
    state.settings.muted = !state.settings.muted;
    applyMute();
    if (!state.settings.muted) Audio.play('click');
    renderHud();
    save();
  }
  function openSettings() {
    els['btn-settings-shake'].textContent = state.settings.shake ? 'On' : 'Off';
    applyMute();
    els['settings-info'].textContent = 'Deep Core Idle MVP · auto-saves every 5s · Ads: ' + (Ads && Ads.isNative() ? 'AdMob (native)' : 'browser preview');
    els['settings-modal'].classList.remove('hidden');
  }

  /* ======================= Events ======================= */

  function bindEvents() {
    const shaft = els['shaft-wrap'];
    shaft.addEventListener('pointerdown', function (ev) {
      if (ev.target === els['geode-catch']) return;
      ev.preventDefault();
      drillTap(ev.clientX, ev.clientY);
    });
    els['geode-catch'].addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      catchGeode();
    });
    // prevent long-press context menus / selection
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

    els['btn-mute'].addEventListener('click', toggleMute);
    els['btn-settings'].addEventListener('click', openSettings);
    els['btn-settings-close'].addEventListener('click', function () { els['settings-modal'].classList.add('hidden'); save(); });
    els['btn-settings-mute'].addEventListener('click', toggleMute);
    els['btn-settings-shake'].addEventListener('click', function () {
      state.settings.shake = !state.settings.shake;
      els['btn-settings-shake'].textContent = state.settings.shake ? 'On' : 'Off';
      save();
    });
    els['btn-privacy'].addEventListener('click', function () {
      if (Ads && Ads.showPrivacyPreferences) Ads.showPrivacyPreferences();
    });
    els['btn-reset'].addEventListener('click', function () { els['reset-modal'].classList.remove('hidden'); });
    els['btn-reset-cancel'].addEventListener('click', function () { els['reset-modal'].classList.add('hidden'); });
    els['btn-reset-confirm'].addEventListener('click', function () {
      // stop autosave/pagehide handlers from writing the old state back before reload
      savingDisabled = true;
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      window.removeEventListener('beforeunload', save);
      window.location.reload();
    });

    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-target')); });
    });
    document.querySelectorAll('#bulk-toggle button').forEach(function (b) {
      b.addEventListener('click', function () {
        const v = b.getAttribute('data-bulk');
        state.bulk = v === 'max' ? 'max' : Number(v);
        Audio.play('click');
        renderRigs();
      });
    });

    els['btn-overdrive'].addEventListener('click', activateOverdrive);
    els['btn-crate'].addEventListener('click', openCrate);
    els['btn-prestige-quick'].addEventListener('click', openPrestigeModal);

    els['btn-offline-claim'].addEventListener('click', function () { collectOffline(1); });
    els['btn-offline-double'].addEventListener('click', async function () {
      els['btn-offline-double'].disabled = true;
      const ok = await watchRewarded('offline_double');
      els['btn-offline-double'].disabled = false;
      if (ok) collectOffline(2);
    });

    els['btn-prestige-cancel'].addEventListener('click', function () { els['prestige-modal'].classList.add('hidden'); });
    els['btn-prestige-confirm'].addEventListener('click', function () { doPrestige(false); });
    els['btn-prestige-bonus'].addEventListener('click', async function () {
      els['btn-prestige-bonus'].disabled = true;
      const ok = await watchRewarded('prestige_bonus');
      els['btn-prestige-bonus'].disabled = false;
      if (ok) doPrestige(true);
    });

    // Fold/unfold & rotation: re-fit shaft (+ rush) canvases now and after the WebView settles. Save state is untouched.
    function onViewportChange() {
      resizeCanvas();
      if (rush && rush.active) resizeRushCanvas();
    }
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', function () { onViewportChange(); setTimeout(onViewportChange, 150); setTimeout(onViewportChange, 400); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);
    if (window.ResizeObserver) {
      try {
        const ro = new ResizeObserver(onViewportChange);
        ro.observe(els['shaft-wrap']);
        if ($('rush-area')) ro.observe($('rush-area'));
      } catch (e) {}
    }

    // Background/foreground: save when hidden, compute offline earnings on return
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        hiddenAt = Date.now();
        save();
      } else {
        const away = hiddenAt ? (Date.now() - hiddenAt) / 1000 : 0;
        hiddenAt = 0;
        lastFrame = performance.now();
        if (away >= OFFLINE_MIN_SECONDS && pendingOffline <= 0 && els['offline-modal'].classList.contains('hidden')) {
          const info = computeOffline(away, baseDps());
          if (info.earned >= 1) queueOfflineModal(info);
        }
      }
    });
    window.addEventListener('pagehide', save);
    window.addEventListener('beforeunload', save);
    window.addEventListener('blur', function () { /* keep running; nothing */ });
  }


  /* ======================= Social & Competitive (shared engine) ======================= */
  // Weekly leagues (Bronze -> Apex), UTC-seeded Daily Core Rush, Challenge-a-Friend.
  // Stage 1 uses the offline LocalGhostAdapter: no network, no PII, no server.

  let social = null;
  const DEPTH_LP_STEP = 10;          // one league-point award per 10m of lifetime-best depth
  const DEPTH_LP_CAP = 300;          // deepest milestone that awards points (keeps late game from flooding)

  function lpState() {
    if (!state.league || typeof state.league !== 'object') state.league = { depthSteps: 0, strata: 0, rushBest: 0 };
    return state.league;
  }

  function awardLP(points, label) {
    if (!social || !(points > 0)) return null;
    let res = null;
    try { res = social.reportScore({ points: Math.round(points) }); } catch (e) { return null; }
    if (label) toast('🏆', '+' + Math.round(points) + ' league pts', label + (res ? ' · League #' + res.rankAfter : ''), 'lp');
    return res;
  }

  // Depth milestones: based on lifetime best depth, so Core Rebirths never re-award them.
  function checkDepthLeague() {
    const L = lpState();
    const best = Math.min(DEPTH_LP_CAP, finite(state.stats.maxDepth));
    const steps = Math.floor((best + 0.05) / DEPTH_LP_STEP);
    if (steps > (L.depthSteps || 0)) {
      const gained = steps - (L.depthSteps || 0);
      L.depthSteps = steps;
      awardLP(gained * 8, 'Depth milestone ' + (steps * DEPTH_LP_STEP) + 'm');
    }
    const st = stratumIndex(finite(state.stats.maxDepth));
    if (st > (L.strata || 0)) {
      const gained = st - (L.strata || 0);
      L.strata = st;
      awardLP(gained * 40, 'New stratum: ' + STRATA[st].name);
    }
  }

  function initSocial() {
    if (!window.SocialCompetitive) return;
    try {
      social = window.SocialCompetitive.init({
        gameId: 'deep-core-idle',
        gameName: 'Deep Core Idle',
        callsignPrefix: 'CORE',
        adapter: 'local', // 'local' | 'pgs' | 'supabase' | 'lootlocker' (see docs/social-competitive-frameworks.md)
        adManager: Ads,
        launcherSelector: '#btn-trophy',
        dailyModifiers: RUSH_MODIFIER_NAMES,
        hooks: {
          startDaily: function (ch) { startRush(ch); },
          grantReward: function (r) {
            // Weekly season payout: coins -> ore (10 min of production, with a floor for new miners)
            if (r && r.coins) {
              const amt = Math.max(dps() * 600, tapPower() * 200, 100) * (r.coins / 100);
              addOre(amt);
              toast('🏅', 'League reward: +' + fmt(amt) + ' ore', r.reason || 'Weekly league payout');
              renderAll(); save();
            }
          },
          getShareScore: function () {
            const dailyBest = social ? finite(social.state.daily.best) : 0;
            return Math.max(dailyBest, finite(lpState().rushBest), Math.round(finite(state.stats.maxDepth) * 10));
          },
          playSound: function (n) { Audio.play(n === 'rankUp' ? 'milestone' : 'click'); }
        }
      });
    } catch (e) { social = null; }
    // Existing saves: record already-reached milestones without a retroactive point dump.
    const L = lpState();
    if (!L.seeded) {
      L.depthSteps = Math.floor((Math.min(DEPTH_LP_CAP, finite(state.stats.maxDepth)) + 0.05) / DEPTH_LP_STEP);
      L.strata = stratumIndex(finite(state.stats.maxDepth));
      L.seeded = true;
    }
    bindRushEvents();
  }

  /* ---------- Daily Core Rush: 60s UTC-seeded sprint ---------- */

  const RUSH_SECONDS = 60;
  const RUSH_COUNTDOWN = 3;
  const RUSH_MODIFIERS = {
    'Standard Core':        { tap: 1,   critBonus: 0,    critMult: 5, comboWindow: 0.9,  comboStep: 0.03, geodeGap: [8, 12],  geodeMult: 25 },
    'Golden Geode Storm':   { tap: 1,   critBonus: 0,    critMult: 5, comboWindow: 0.9,  comboStep: 0.03, geodeGap: [4, 6.5], geodeMult: 30 },
    'Critical Resonance':   { tap: 0.9, critBonus: 0.15, critMult: 6, comboWindow: 0.9,  comboStep: 0.03, geodeGap: [8, 12],  geodeMult: 25 },
    'Combo Overdrive':      { tap: 0.9, critBonus: 0,    critMult: 5, comboWindow: 1.35, comboStep: 0.05, geodeGap: [8, 12],  geodeMult: 25 },
    'Dense Rock':           { tap: 0.7, critBonus: 0.05, critMult: 8, comboWindow: 1.0,  comboStep: 0.03, geodeGap: [7, 10],  geodeMult: 35 }
  };
  const RUSH_MODIFIER_NAMES = Object.keys(RUSH_MODIFIERS);

  function mulberry32Local(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rush = {
    active: false, phase: 'idle', ch: null, mod: RUSH_MODIFIERS['Standard Core'], rng: Math.random,
    countdown: 0, elapsed: 0, ore: 0, taps: 0, crits: 0, geodesCaught: 0, combo: 0, comboTimer: 0, maxCombo: 0,
    geode: { active: false, x: 0, y: 0, vx: 0, t: 0 }, nextGeodeAt: 0,
    particles: [], floaters: [], scroll: 0, drillAngle: 0, pulse: 0, flash: 0, shake: 0,
    pausedAt: 0, pausedTotal: 0, lastT: 0, raf: 0, score: 0, result: null, target: null
  };
  const rc = $('rush-canvas');
  const rctx = rc ? rc.getContext('2d') : null;
  let rw = 300, rh = 400, rdpr = 1;

  function rushActive() { return rush.active; }

  function resizeRushCanvas() {
    if (!rc) return;
    const rect = $('rush-area').getBoundingClientRect();
    rdpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const prevRW = rw;
    rw = Math.max(1, Math.floor(rect.width));
    if (prevRW > 1 && rw !== prevRW && rush && rush.geode && rush.geode.active) rush.geode.x *= rw / prevRW;
    rh = Math.max(1, Math.floor(rect.height));
    rc.width = Math.floor(rw * rdpr);
    rc.height = Math.floor(rh * rdpr);
  }

  function rushDepth() { return depthOf(rush.ore); }
  // Score = depth drilled (x10) + ore bonus + Golden Geode bonus. Pure function of the run.
  function rushScoreNow() {
    return Math.round(rushDepth() * 10) + Math.floor(rush.ore / 5) + rush.geodesCaught * 150;
  }
  function rushComboMult() { return 1 + Math.min(rush.combo, 40) * rush.mod.comboStep; }

  function startRush(ch) {
    if (!rc || rush.active) return;
    // close any open game modals so the rush owns the screen
    ['offline-modal', 'prestige-modal', 'settings-modal', 'reset-modal'].forEach(function (id) { els[id].classList.add('hidden'); });
    $('rush-result-modal').classList.add('hidden');
    $('rush-quit-modal').classList.add('hidden');
    rush.active = true;
    rush.phase = 'countdown';
    rush.ch = ch;
    rush.mod = RUSH_MODIFIERS[ch.modifier] || RUSH_MODIFIERS['Standard Core'];
    rush.rng = mulberry32Local((ch.seed32 | 0) ^ 0x5bd1e995);
    rush.countdown = RUSH_COUNTDOWN;
    rush.elapsed = 0; rush.ore = 0; rush.taps = 0; rush.crits = 0; rush.geodesCaught = 0;
    rush.combo = 0; rush.comboTimer = 0; rush.maxCombo = 0;
    rush.geode.active = false;
    rush.nextGeodeAt = 3 + rush.rng() * 3;
    rush.particles = []; rush.floaters = [];
    rush.scroll = 0; rush.pulse = 0; rush.flash = 0; rush.shake = 0;
    rush.pausedAt = 0; rush.pausedTotal = 0;
    rush.score = 0; rush.result = null;
    const inc = social && social.state.incoming;
    rush.target = inc && !inc.beaten ? inc : null;
    $('rush-overlay').classList.remove('hidden');
    $('rush-day').textContent = '#' + ch.dayNumber;
    $('rush-mod').textContent = ch.date + ' (UTC) · ' + ch.modifier + ' · attempt ' + ch.attempt;
    $('rush-hint').style.display = '';
    $('rush-geode').classList.add('hidden');
    const tgt = $('rush-target');
    if (rush.target) { tgt.textContent = 'Beat ' + rush.target.callsign + ': ' + fmtInt(rush.target.score); tgt.classList.remove('hidden'); }
    else tgt.classList.add('hidden');
    $('rush-combo').classList.add('hidden');
    resizeRushCanvas();
    showRushCount(RUSH_COUNTDOWN);
    updateRushHud();
    Audio.play('boost');
    rush.lastT = performance.now();
    cancelAnimationFrame(rush.raf);
    rush.raf = requestAnimationFrame(rushFrame);
  }

  function showRushCount(n) {
    const c = $('rush-count');
    c.textContent = n > 0 ? String(n) : 'DRILL!';
    c.classList.remove('hidden');
    c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
  }

  function rushTap() {
    if (!rush.active || rush.phase !== 'running') return;
    if (Ads && Ads.isAdInProgress && Ads.isAdInProgress()) return;
    Audio.unlock();
    $('rush-hint').style.display = 'none';
    rush.combo = rush.comboTimer > 0 ? rush.combo + 1 : 1;
    rush.comboTimer = rush.mod.comboWindow;
    if (rush.combo > rush.maxCombo) rush.maxCombo = rush.combo;
    const crit = rush.rng() < 0.06 + rush.mod.critBonus;
    const gain = 6 * rush.mod.tap * rushComboMult() * (crit ? rush.mod.critMult : 1);
    rush.ore += gain;
    rush.taps++;
    if (crit) rush.crits++;
    const cx = rw / 2, tipY = rh * 0.66 + 8;
    rushParticles(cx, tipY, crit ? 20 : 9, crit ? '#ffffff' : STRATA[stratumIndex(rushDepth())].ore, crit ? 260 : 190);
    rushFloater(cx + (Math.random() - 0.5) * 70, tipY - 20, '+' + fmt(gain) + (crit ? ' CRIT!' : ''), crit ? '#ffffff' : '#ffd27a', crit ? 22 : 16);
    rush.pulse = 1; rush.flash = 1;
    if (crit) rush.shake = 0.22;
    Audio.play('tap', rush.combo);
    if (crit) Audio.play('crit');
    if (navigator.vibrate && crit) { try { navigator.vibrate(15); } catch (e) {} }
  }

  function rushCatchGeode() {
    if (!rush.active || rush.phase !== 'running' || !rush.geode.active) return;
    rush.geode.active = false;
    scheduleNextRushGeode();
    $('rush-geode').classList.add('hidden');
    rush.geodesCaught++;
    const bonus = 6 * rush.mod.geodeMult;
    rush.ore += bonus;
    rushParticles(rush.geode.x, rush.geode.y, 40, '#ffd166', 280);
    rushFloater(rush.geode.x, rush.geode.y - 10, '+' + fmt(bonus) + ' ore', '#ffd166', 20);
    Audio.play('geode');
    if (navigator.vibrate) { try { navigator.vibrate([20, 30, 20]); } catch (e) {} }
  }

  function scheduleNextRushGeode() {
    rush.nextGeodeAt = rush.elapsed + rush.mod.geodeGap[0] + rush.rng() * (rush.mod.geodeGap[1] - rush.mod.geodeGap[0]);
  }

  function launchRushGeode() {
    const g = rush.geode;
    g.active = true;
    const fromLeft = rush.rng() < 0.5;
    g.x = fromLeft ? -40 : rw + 40;
    g.vx = (fromLeft ? 1 : -1) * (rw / (5.5 + rush.rng() * 1.5));
    g.y = rh * (0.18 + rush.rng() * 0.32);
    g.t = 0;
    Audio.play('geodeSpawn');
  }

  function rushParticles(x, y, count, color, speed) {
    for (let i = 0; i < count; i++) {
      if (rush.particles.length > 260) rush.particles.shift();
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = speed * (0.4 + Math.random() * 0.9);
      rush.particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.45 + Math.random() * 0.5, age: 0,
        size: 1.5 + Math.random() * 3, color: Math.random() < 0.6 ? color : '#fff4d6' });
    }
  }
  function rushFloater(x, y, text, color, size) {
    if (rush.floaters.length > 40) rush.floaters.shift();
    rush.floaters.push({ x: x, y: y, text: text, color: color, size: size || 16, age: 0, life: 0.9 });
  }

  function rushNow() { return performance.now(); }

  function rushFrame(now) {
    if (!rush.active) return;
    let dt = (now - rush.lastT) / 1000;
    rush.lastT = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    const adShowing = Ads && Ads.isAdInProgress && Ads.isAdInProgress();
    const paused = document.hidden || adShowing || !$('rush-quit-modal').classList.contains('hidden');

    if (!paused) {
      if (rush.phase === 'countdown') {
        const before = Math.ceil(rush.countdown);
        rush.countdown -= dt;
        const after = Math.ceil(rush.countdown);
        if (rush.countdown <= 0) {
          rush.phase = 'running';
          showRushCount(0);
          setTimeout(function () { $('rush-count').classList.add('hidden'); }, 600);
          Audio.play('strata');
        } else if (after !== before) { showRushCount(after); Audio.play('click'); }
      } else if (rush.phase === 'running') {
        rush.elapsed += dt;
        if (rush.comboTimer > 0) { rush.comboTimer -= dt; if (rush.comboTimer <= 0) rush.combo = 0; }
        // seeded Golden Geodes
        if (!rush.geode.active && rush.elapsed >= rush.nextGeodeAt && rush.elapsed < RUSH_SECONDS - 3) launchRushGeode();
        if (rush.geode.active) {
          rush.geode.t += dt;
          rush.geode.x += rush.geode.vx * dt;
          if (rush.geode.x < -60 || rush.geode.x > rw + 60) {
            rush.geode.active = false;
            scheduleNextRushGeode();
          }
        }
        if (rush.elapsed >= RUSH_SECONDS) { rush.elapsed = RUSH_SECONDS; finishRush(false); }
      }
    }

    // visuals run even while paused
    const d = rushDepth();
    rush.scroll += (20 + Math.min(160, rush.combo * 3)) * dt;
    rush.drillAngle += dt * (4 + Math.min(12, rush.combo * 0.25));
    rush.pulse = Math.max(0, rush.pulse - dt * 6);
    rush.flash = Math.max(0, rush.flash - dt * 4);
    rush.shake = Math.max(0, rush.shake - dt);
    renderRush(dt, d);
    updateRushHud();
    if (rush.active) rush.raf = requestAnimationFrame(rushFrame);
  }

  function updateRushHud() {
    const left = Math.max(0, RUSH_SECONDS - rush.elapsed);
    $('rush-timer').textContent = left.toFixed(1);
    $('rush-timer').classList.toggle('low', left <= 10 && rush.phase === 'running');
    $('rush-timebar-fill').style.width = (left / RUSH_SECONDS * 100) + '%';
    const d = rushDepth();
    $('rush-depth').textContent = d < 100 ? d.toFixed(1) : fmtInt(d);
    $('rush-score').textContent = fmtInt(rushScoreNow());
    const cb = $('rush-combo');
    if (rush.combo >= 3 && rush.comboTimer > 0) {
      cb.classList.remove('hidden');
      cb.textContent = rush.combo + ' combo  x' + rushComboMult().toFixed(2);
    } else cb.classList.add('hidden');
  }

  function renderRush(dt, d) {
    if (!rctx) return;
    const c = rctx;
    c.setTransform(rdpr, 0, 0, rdpr, 0, 0);
    c.save();
    if (rush.shake > 0 && state.settings.shake) c.translate((Math.random() - 0.5) * rush.shake * 16, (Math.random() - 0.5) * rush.shake * 16);
    drawBackdrop(c, rw, rh, rush.scroll, d);

    // drill rig (illustrated)
    const cx = rw / 2, groundY = rh * 0.66;
    const headH = Math.min(rh * 0.60, rw * 0.42, 250);
    if (!drawDrillSprite(c, cx, groundY, headH, rush.pulse, rush.drillAngle, true, rush.flash, -10)) {
      c.fillStyle = '#9aa6c2'; c.fillRect(cx - 7, -10, 14, groundY);
    }
    drawPitGlow(c, cx, groundY, true, rush.flash);

    // particles
    for (let i = rush.particles.length - 1; i >= 0; i--) {
      const p = rush.particles[i];
      p.age += dt;
      if (p.age >= p.life) { rush.particles.splice(i, 1); continue; }
      p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      c.globalAlpha = 1 - p.age / p.life;
      const sp = Math.hypot(p.vx, p.vy) || 1;
      const len = Math.min(14, 3 + sp * 0.035);
      c.save(); c.globalCompositeOperation = 'lighter';
      c.strokeStyle = p.color; c.lineWidth = Math.max(1.2, p.size * 0.9); c.lineCap = 'round';
      c.shadowColor = '#ff9a2e'; c.shadowBlur = 6;
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx / sp * len, p.y - p.vy / sp * len); c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;
    drawOverdriveVignette(c, rw, rh);

    // golden geode
    const gb = $('rush-geode');
    if (rush.geode.active) {
      const gg = rush.geode;
      const x = gg.x, y = gg.y + Math.sin(gg.t * 3) * 8;
      drawBonusSprite(c, 'geode', x, y, gg.t, 1, 62);
      gb.style.left = x + 'px'; gb.style.top = y + 'px';
      gb.classList.remove('hidden');
    } else gb.classList.add('hidden');

    // floaters
    c.textAlign = 'center';
    for (let i = rush.floaters.length - 1; i >= 0; i--) {
      const f = rush.floaters[i];
      f.age += dt;
      if (f.age >= f.life) { rush.floaters.splice(i, 1); continue; }
      f.y -= 60 * dt;
      const a = 1 - Math.pow(f.age / f.life, 2);
      c.globalAlpha = a;
      c.font = '900 ' + f.size + 'px system-ui, sans-serif';
      const fx = clamp(f.x, 40, Math.max(40, rw - 40));
      c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(f.text, fx, f.y);
      c.fillStyle = f.color; c.fillText(f.text, fx, f.y);
    }
    c.globalAlpha = 1;
    c.restore();
  }

  function finishRush(early) {
    if (!rush.active || rush.phase === 'done') return;
    rush.phase = 'done';
    cancelAnimationFrame(rush.raf);
    $('rush-quit-modal').classList.add('hidden');
    rush.geode.active = false;
    const score = rushScoreNow();
    rush.score = score;
    let res = null;
    if (social) { try { res = social.completeDaily(score); } catch (e) { res = null; } }
    const L = lpState();
    const prevBest = finite(L.rushBest);
    if (score > prevBest) L.rushBest = score;
    const reward = Math.max(dps() * 180, tapPower() * 60, 60) * (res && res.improved ? 1.5 : 1);
    addOre(reward);
    $('rush-result-kicker').textContent = 'DAILY CORE RUSH · ' + (rush.ch ? rush.ch.date : '') + (early ? ' · ENDED EARLY' : '');
    $('rush-result-title').textContent = res && res.improved ? (prevBest > 0 || (social && social.state.daily.attemptsUsed > 1) ? 'New best today!' : "Time's up!") : "Time's up!";
    if (early) $('rush-result-title').textContent = 'Rush ended';
    $('rush-result-score').textContent = fmtInt(score);
    $('rush-result-detail').textContent = 'Depth ' + rushDepth().toFixed(1) + 'm · ' + fmt(rush.ore) + ' ore · ' + rush.taps + ' taps · ' +
      rush.geodesCaught + (rush.geodesCaught === 1 ? ' geode · ' : ' geodes · ') + 'best combo ' + rush.maxCombo;
    let sub = '';
    if (res) sub += 'Best today ' + fmtInt(res.best) + ' · +' + res.league.points + ' league pts (#' + res.league.rankAfter + ') · ';
    sub += 'Reward +' + fmt(reward) + ' ore for your mine';
    const inc = social && social.state.incoming;
    if (inc) sub += inc.beaten ? ' · Beat ' + inc.callsign + '!' : ' · ' + inc.callsign + "'s target: " + fmtInt(inc.score);
    if (social) {
      const st = social.dailyStatus();
      sub += ' · Attempts left today: ' + (st.canPlayFree ? 'bonus ready' : st.adLeft > 0 ? st.adLeft + ' (via video)' : '0');
    }
    $('rush-result-sub').textContent = sub;
    $('rush-overlay').classList.add('hidden');
    rush.active = false;
    $('rush-result-modal').classList.remove('hidden');
    Audio.play('prestige');
    if (navigator.vibrate) { try { navigator.vibrate([30, 40, 60]); } catch (e) {} }
    renderAll();
    save();
  }

  function shareRushScore() {
    if (!social) return;
    social.shareChallenge(rush.score || undefined, rush.ch ? rush.ch.date : undefined).then(function (r) {
      toast('📤', r.method === 'copied' ? 'Challenge copied to clipboard!' : r.method === 'failed' ? 'Could not share' : 'Challenge shared!', 'Send it to a friend and see who drills deeper');
    });
  }

  function bindRushEvents() {
    const area = $('rush-area');
    if (!area) return;
    area.addEventListener('pointerdown', function (ev) {
      if (ev.target === $('rush-geode')) return;
      ev.preventDefault();
      rushTap();
    });
    $('rush-geode').addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      rushCatchGeode();
    });
    $('btn-rush-quit').addEventListener('click', function () {
      if (!rush.active) return;
      if (rush.phase === 'countdown') { return; } // ignore during countdown
      $('rush-quit-modal').classList.remove('hidden');
    });
    $('btn-rush-quit-yes').addEventListener('click', function () { finishRush(true); });
    $('btn-rush-quit-no').addEventListener('click', function () { $('rush-quit-modal').classList.add('hidden'); });
    $('btn-rush-share').addEventListener('click', shareRushScore);
    $('btn-rush-board').addEventListener('click', function () {
      $('rush-result-modal').classList.add('hidden');
      if (social) social.open('daily');
    });
    $('btn-rush-back').addEventListener('click', function () { $('rush-result-modal').classList.add('hidden'); });
    window.addEventListener('resize', function () { if (rush.active) resizeRushCanvas(); });
  }

  /* ======================= Init ======================= */

  function init() {
    const loaded = load();
    if (loaded) state = loaded;
    lastStratum = stratumIndex(depth());
    visualDepth = depth();
    ACHIEVEMENTS.forEach(function (a) { if (state.achievements[a.id] || a.check(state)) announced[a.id] = true; });
    applyMute();
    document.querySelectorAll('[data-ico]').forEach(function (el) { el.innerHTML = svgIcon(el.getAttribute('data-ico')); });
    resizeCanvas();
    buildRigList();
    bindEvents();
    scheduleGeode(true);
    if (loaded) checkOffline();
    save();
    renderAll();
    setInterval(save, AUTOSAVE_MS);
    requestAnimationFrame(frame);

    initSocial(); // before ads: the browser consent prompt can hold Ads.init until the player answers

    if (Ads && Ads.init) {
      Ads.init().catch(function () { /* ads must never block gameplay */ });
    }

    // Debug/testing hooks (used by automated verification; harmless in production)
    window.DeepCoreIdle = {
      getState: function () { return state; },
      math: {
        fmt: fmt, depthOf: depthOf, shardsForDepth: shardsForDepth, computeOffline: computeOffline,
        rigBulkCost: rigBulkCost, rigMaxAffordable: rigMaxAffordable, milestoneMult: milestoneMult,
        dps: dps, baseDps: baseDps, tapPower: tapPower, crateValue: crateValue, depth: depth, prestigeGain: prestigeGain
      },
      get social() { return social; },
      rush: rush,
      actions: { startRush: startRush, finishRush: finishRush, awardLP: awardLP, addOre: addOre, doPrestige: doPrestige, buyRig: buyRig, catchGeode: catchGeode, save: save, checkOffline: checkOffline, launchGeode: launchGeode },
      rigs: RIGS
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
