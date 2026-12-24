/* Bistro Empire - top-down arcade-idle chef & restaurant expansion (MVP)
 * Self-contained, offline-ready for the Capacitor Android WebView.
 * Loop: cook at stations -> carry stacked plates -> serve seated customers -> collect cash piles
 *       -> stand on glowing Unlock Pads to grow the restaurant -> open the next venue (prestige).
 */
(function () {
  'use strict';

  const Audio = window.GameAudio || { unlock: function () {}, play: function () {}, setMuted: function () {}, isMuted: function () { return false; }, toggle: function () { return false; } };
  const Ads = window.AdManager;
  const $ = function (id) { return document.getElementById(id); };

  const SAVE_KEY = 'bistroEmpire.save.v1';
  const SAVE_VERSION = 1;

  /* ======================= Content ======================= */

  const DISHES = {
    grill:    { name: 'Burger',   icon: '🍔', color: '#d98a3c', value: 4 },
    pizza:    { name: 'Pizza',    icon: '🍕', color: '#f2b23c', value: 9 },
    ramen:    { name: 'Ramen',    icon: '🍜', color: '#f07a4a', value: 18 },
    dessert:  { name: 'Cake',     icon: '🍰', color: '#f29ac0', value: 34 },
    espresso: { name: 'Latte',    icon: '☕', color: '#b07a4a', value: 60 },
    sushi:    { name: 'Sushi',    icon: '🍣', color: '#ff8f7a', value: 100 }
  };
  const STATION_ORDER = ['grill', 'pizza', 'ramen', 'dessert', 'espresso', 'sushi'];
  const STATION_NAMES = { grill: 'Grill', pizza: 'Pizza Oven', ramen: 'Ramen Bar', dessert: 'Dessert Counter', espresso: 'Espresso Machine', sushi: 'Sushi Bar' };

  const VENUES = [
    { name: 'Food Truck Plaza', floor: ['#f3dcb4', '#e9cd9f'], accent: '#d9534f', wall: '#b8453f', wing: '#f6e3bf' },
    { name: 'Corner Bistro',    floor: ['#f0d3a8', '#e4c294'], accent: '#3f8f6a', wall: '#2f6f52', wing: '#f4dcbb' },
    { name: 'Neon Sushi Hall',  floor: ['#3a3358', '#322c4d'], accent: '#ff4fd8', wall: '#7a2fd6', wing: '#443a66', dark: true },
    { name: 'Rooftop Penthouse', floor: ['#e8e0d0', '#dbd1bd'], accent: '#c9a24a', wall: '#8a6a2a', wing: '#efe8da' }
  ];
  const ENDLESS_NAMES = ['Sky Garden', 'Harbor Pier', 'Castle Kitchen', 'Moon Diner', 'Starlight Lounge'];

  function venueInfo(idx) {
    const base = VENUES[idx % VENUES.length];
    let name;
    if (idx < VENUES.length) name = VENUES[idx].name;
    else {
      const n = idx - VENUES.length;
      name = ENDLESS_NAMES[n % ENDLESS_NAMES.length] + ' ' + (Math.floor(n / ENDLESS_NAMES.length) + 2);
    }
    return Object.assign({}, base, { name: name, index: idx });
  }

  // World layout (world units). Base floor x 0..720, expandable wing x 720..1140.
  const WORLD = { w: 1140, baseW: 720, h: 1320, wallH: 120 };
  const STATION_POS = {
    grill:    { x: 160, y: 205 },
    pizza:    { x: 490, y: 205 },
    ramen:    { x: 300, y: 395 },
    dessert:  { x: 920, y: 205 },
    espresso: { x: 920, y: 395 },
    sushi:    { x: 920, y: 585 }
  };
  const STATION_W = 130, STATION_H = 74;

  const TABLES = [
    { id: 't0', x: 170, y: 640 },
    { id: 't1', x: 520, y: 640 },
    { id: 't2', x: 170, y: 880 },
    { id: 't3', x: 520, y: 880 },
    { id: 't4', x: 345, y: 1100 },
    { id: 't5', x: 930, y: 790 },
    { id: 't6', x: 930, y: 1030 }
  ];
  const TABLE_R = 46;

  // Unlock pads per venue. requires: previous pads that must be bought first.
  const PADS = [
    { id: 'table1',   type: 'table',   target: 't1',       cost: 50,   label: 'New Table',          icon: '🪑', x: 520, y: 760 },
    { id: 'pizza',    type: 'station', target: 'pizza',    cost: 120,  label: 'Pizza Oven',         icon: '🍕', x: 490, y: 315, req: ['table1'] },
    { id: 'waiter1',  type: 'waiter',                       cost: 250,  label: 'Hire Waiter',        icon: '🧑‍🍳', x: 345, y: 560, req: ['pizza'] },
    { id: 'table2',   type: 'table',   target: 't2',       cost: 320,  label: 'New Table',          icon: '🪑', x: 170, y: 1000, req: ['pizza'] },
    { id: 'chef1',    type: 'chef',    target: 'grill',    cost: 400,  label: 'Hire Line Chef',     icon: '👨‍🍳', x: 160, y: 330, req: ['waiter1'] },
    { id: 'ramen',    type: 'station', target: 'ramen',    cost: 560,  label: 'Ramen Bar',          icon: '🍜', x: 300, y: 500, req: ['chef1'] },
    { id: 'table3',   type: 'table',   target: 't3',       cost: 680,  label: 'New Table',          icon: '🪑', x: 520, y: 1000, req: ['ramen'] },
    { id: 'wing',     type: 'wing',                         cost: 800,  label: 'Expand Dining Wing', icon: '🏗️', x: 620, y: 760, req: ['table3'] },
    { id: 'dessert',  type: 'station', target: 'dessert',  cost: 1100, label: 'Dessert Counter',    icon: '🍰', x: 920, y: 310, req: ['wing'] },
    { id: 'table5',   type: 'table',   target: 't5',       cost: 1350, label: 'New Table',          icon: '🪑', x: 930, y: 910, req: ['wing'] },
    { id: 'waiter2',  type: 'waiter',                       cost: 1600, label: 'Hire Waiter',        icon: '🧑‍🍳', x: 800, y: 700, req: ['dessert'] },
    { id: 'espresso', type: 'station', target: 'espresso', cost: 2000, label: 'Espresso Machine',   icon: '☕', x: 920, y: 500, req: ['dessert'] },
    { id: 'table4',   type: 'table',   target: 't4',       cost: 2400, label: 'New Table',          icon: '🪑', x: 345, y: 1215, req: ['table5'] },
    { id: 'chef2',    type: 'chef',    target: 'pizza',    cost: 2800, label: 'Hire Line Chef',     icon: '👨‍🍳', x: 600, y: 330, req: ['espresso'] },
    { id: 'sushi',    type: 'station', target: 'sushi',    cost: 3400, label: 'Sushi Bar',          icon: '🍣', x: 920, y: 690, req: ['espresso'] },
    { id: 'table6',   type: 'table',   target: 't6',       cost: 4200, label: 'New Table',          icon: '🪑', x: 930, y: 1150, req: ['sushi'] }
  ];
  const PORTAL = { x: 345, y: 860 };

  function venueCostMult(v) { return Math.pow(7, v); }
  function venueValueMult(v) { return Math.pow(4.2, v); }

  /* ======================= Utils ======================= */

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function finite(n, d) { n = Number(n); return isFinite(n) ? n : (d || 0); }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const SUFFIX = ['', 'K', 'M', 'B', 'T', 'aa', 'ab', 'ac', 'ad', 'ae', 'af'];
  function fmt(n) {
    n = finite(n);
    const neg = n < 0; n = Math.abs(n);
    if (n < 1000) { const s = n < 10 && n % 1 !== 0 ? n.toFixed(1) : String(Math.floor(n)); return (neg ? '-' : '') + s; }
    let i = 0;
    while (n >= 1000 && i < SUFFIX.length - 1) { n /= 1000; i++; }
    const s = n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2);
    return (neg ? '-' : '') + s.replace(/\.0+$/, '') + SUFFIX[i];
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* ======================= State ======================= */

  function freshState() {
    return {
      v: SAVE_VERSION,
      cash: 0,
      venue: 0,
      stars: 0,
      unlocked: {},      // padId -> true (current venue)
      padPaid: {},       // padId -> amount paid so far
      muted: false,
      turboUntil: 0,     // epoch ms
      vipUntil: 0,
      lastSeen: Date.now(),
      stats: { served: 0, earned: 0, pads: 0, venues: 0, collected: 0 },
      lp: { servedSteps: 0 },
      rate: 0            // measured cash per second (EMA)
    };
  }

  let state = freshState();

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return false;
      state = Object.assign(freshState(), s);
      state.cash = Math.max(0, finite(state.cash));
      state.venue = Math.max(0, Math.floor(finite(state.venue)));
      state.stars = Math.max(0, Math.floor(finite(state.stars)));
      state.unlocked = state.unlocked && typeof state.unlocked === 'object' ? state.unlocked : {};
      state.padPaid = state.padPaid && typeof state.padPaid === 'object' ? state.padPaid : {};
      state.stats = Object.assign(freshState().stats, state.stats || {});
      state.lp = Object.assign({ servedSteps: 0 }, state.lp || {});
      return true;
    } catch (e) { return false; }
  }

  function save() {
    try {
      state.lastSeen = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) { /* storage may be unavailable */ }
  }

  /* ======================= World (runtime) ======================= */

  const world = {
    chef: null,
    stations: [], tables: [], pads: [], customers: [], staff: [], piles: [],
    particles: [], floaters: [], flyers: [], confetti: [],
    portal: null,
    spawnTimer: 0,
    time: 0,
    shake: 0,
    rng: Math.random,
    daily: false
  };

  function makeChef() {
    return { x: 345, y: 760, vx: 0, vy: 0, face: 1, dir: 'down', walk: 0, stack: [], moving: false, cap: 5, r: 20, speed: 215 };
  }

  function isUnlocked(id) { return !!state.unlocked[id]; }
  function padById(id) { for (let i = 0; i < PADS.length; i++) if (PADS[i].id === id) return PADS[i]; return null; }
  function padCost(p) { return Math.ceil(p.cost * venueCostMult(world.daily ? 0 : state.venue)); }

  function wingOpen() { return world.daily ? false : isUnlocked('wing'); }

  function unlockedStations() {
    const list = ['grill'];
    PADS.forEach(function (p) { if (p.type === 'station' && isUnlocked(p.id)) list.push(p.target); });
    if (world.daily) return rush.stations.slice();
    return list;
  }
  function unlockedTables() {
    const list = ['t0'];
    PADS.forEach(function (p) { if (p.type === 'table' && isUnlocked(p.id)) list.push(p.target); });
    if (world.daily) return rush.tables.slice();
    return list;
  }
  function hiredWaiters() {
    if (world.daily) return 0;
    let n = 0; PADS.forEach(function (p) { if (p.type === 'waiter' && isUnlocked(p.id)) n++; }); return n;
  }
  function hiredChefs() {
    const map = {};
    if (world.daily) return map;
    PADS.forEach(function (p) { if (p.type === 'chef' && isUnlocked(p.id)) map[p.target] = (map[p.target] || 0) + 1; });
    return map;
  }

  function starMult() { return world.daily ? 1 : 1 + 0.25 * state.stars; }
  function turboActive() { return !world.daily && Date.now() < state.turboUntil; }
  function vipActive() { return !world.daily && Date.now() < state.vipUntil; }
  function feverActive() { return combo.fever > 0; }

  function dishValue(type) {
    const d = DISHES[type] || DISHES.grill;
    let v = d.value * (world.daily ? 1 : venueValueMult(state.venue)) * starMult();
    if (vipActive()) v *= 3;
    if (turboActive()) v *= 1.5;
    if (feverActive()) v *= 2;
    if (world.daily && rush.mod) v *= rush.mod.tip;
    return v;
  }

  const combo = { count: 0, timer: 0, fever: 0 };

  function buildWorld() {
    world.stations = STATION_ORDER.map(function (k) {
      const p = STATION_POS[k];
      return { type: k, x: p.x, y: p.y, stock: 0, cookT: 0, autoT: 0, pop: 0, unlocked: false };
    });
    world.tables = TABLES.map(function (t) {
      return { id: t.id, x: t.x, y: t.y, unlocked: false, customer: null, reserved: null, eatT: 0, served: 0 };
    });
    world.pads = PADS.map(function (p) { return Object.assign({}, p, { visible: false, done: false, pulse: 0, ringFlash: 0 }); });
    world.customers = [];
    world.staff = [];
    world.piles = [];
    world.particles = []; world.floaters = []; world.flyers = []; world.confetti = [];
    world.portal = null;
    world.spawnTimer = 0.3;
    if (!world.chef) world.chef = makeChef();
    world.chef.stack = [];
    world.chef.x = 345; world.chef.y = 760;
    syncUnlocks();
  }

  function syncUnlocks() {
    const st = unlockedStations(), tb = unlockedTables(), chefs = hiredChefs();
    world.stations.forEach(function (s) {
      s.unlocked = st.indexOf(s.type) >= 0;
      s.chefs = chefs[s.type] || 0;
    });
    world.tables.forEach(function (t) { t.unlocked = tb.indexOf(t.id) >= 0; });
    // pads: visible if not done and all reqs done
    world.pads.forEach(function (p) {
      p.done = world.daily ? true : isUnlocked(p.id);
      const reqOk = !p.req || p.req.every(function (r) { return isUnlocked(r); });
      p.visible = !world.daily && !p.done && reqOk;
    });
    // staff
    const want = [];
    const wc = hiredWaiters();
    for (let i = 0; i < wc; i++) want.push({ role: 'waiter', idx: i });
    Object.keys(chefs).forEach(function (k) { for (let i = 0; i < chefs[k]; i++) want.push({ role: 'chef', station: k }); });
    // rebuild staff if counts differ
    if (want.length !== world.staff.length || want.some(function (w, i) { const s = world.staff[i]; return !s || s.role !== w.role || s.station !== w.station; })) {
      world.staff = want.map(function (w, i) {
        if (w.role === 'chef') {
          const s = stationByType(w.station);
          return { role: 'chef', station: w.station, x: s.x, y: s.y - STATION_H / 2 - 26, face: 1, walk: 0, bob: Math.random() * 6 };
        }
        return { role: 'waiter', idx: w.idx, x: 345 + (w.idx ? 60 : -60), y: 470, face: 1, walk: 0, stack: [], task: null, state: 'idle', cap: 3, speed: 175, wait: 0 };
      });
    }
    const allDone = !world.daily && PADS.every(function (p) { return isUnlocked(p.id); });
    if (allDone && !world.portal) world.portal = { x: PORTAL.x, y: PORTAL.y, t: 0, stand: 0 };
    if (!allDone) world.portal = null;
  }

  function stationByType(k) { for (let i = 0; i < world.stations.length; i++) if (world.stations[i].type === k) return world.stations[i]; return null; }
  function tableById(id) { for (let i = 0; i < world.tables.length; i++) if (world.tables[i].id === id) return world.tables[i]; return null; }

  /* ======================= FX helpers ======================= */

  function burst(x, y, n, color, speed, size) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (speed || 120) * (0.4 + Math.random() * 0.8);
      world.particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, life: 0.5 + Math.random() * 0.4, t: 0, color: color, size: (size || 5) * (0.6 + Math.random() * 0.8), g: 200 });
    }
  }
  function heart(x, y) {
    world.particles.push({ x: x, y: y, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 30, life: 1.0, t: 0, heart: true, size: 12 + Math.random() * 6, g: -10 });
  }
  function steam(x, y) {
    world.particles.push({ x: x + (Math.random() - 0.5) * 16, y: y, vx: (Math.random() - 0.5) * 12, vy: -30 - Math.random() * 20, life: 0.9, t: 0, steam: true, size: 6 + Math.random() * 5, g: -5 });
  }
  function confettiBurst(x, y, n) {
    const cols = ['#ff5f6d', '#ffc94d', '#4fe08a', '#4fc3ff', '#d77aff', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, s = 220 + Math.random() * 260;
      world.confetti.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, life: 1.6 + Math.random(), t: 0, color: cols[i % cols.length], w: 6 + Math.random() * 5, h: 9 + Math.random() * 6 });
    }
  }
  function floater(x, y, text, color, size) {
    world.floaters.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 20, t: 0, life: 1.1 });
  }
  function flyCash(x, y, tx, ty, color) {
    world.flyers.push({ x: x, y: y, sx: x, sy: y, tx: tx, ty: ty, t: 0, dur: 0.35 + Math.random() * 0.15, color: color || '#7ee07a', arc: 30 + Math.random() * 40 });
  }

  /* ======================= Economy ======================= */

  let rateAccum = 0, rateTimer = 0;
  function addCash(v, silent) {
    v = Math.max(0, finite(v));
    if (world.daily) { rush.cash += v; return; }
    state.cash += v;
    state.stats.earned += v;
    rateAccum += v;
    if (!silent) cashBump();
  }
  function cashBump() {
    const el = $('res-cash-box');
    if (!el) return;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }

  // Revenue per minute estimate used by Investor / offline.
  function revenuePerSec() {
    const measured = Math.max(finite(state.rate), 0);
    // structural estimate: tables served by chef/staff
    const tables = unlockedTables().length;
    const sts = unlockedStations();
    let avg = 0; sts.forEach(function (k) { avg += DISHES[k].value; }); avg /= Math.max(1, sts.length);
    const staffFactor = 0.35 + 0.25 * hiredWaiters() + 0.2 * Object.keys(hiredChefs()).length;
    const structural = tables * avg * venueValueMult(state.venue) * starMult() * 0.12 * (1 + staffFactor);
    return Math.max(measured, structural * 0.5, 1);
  }
  function investorAmount() { return Math.max(60 * venueValueMult(state.venue), revenuePerSec() * 360); }

  /* ======================= League points ======================= */

  let social = null;
  let lpBuffer = 0, lpTimer = 0;
  function awardLP(points) {
    if (world.daily || points <= 0) return;
    lpBuffer += points;
  }
  function flushLP(dt) {
    lpTimer += dt;
    if (lpTimer < 2.5) return;
    lpTimer = 0;
    if (lpBuffer > 0 && social) {
      try { social.reportScore({ points: Math.round(lpBuffer), mode: 'play', score: Math.round(state.stats.served) }); } catch (e) {}
    }
    lpBuffer = 0;
  }

  /* ======================= Input: floating joystick + keyboard ======================= */

  const input = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, dx: 0, dy: 0, keys: {}, moved: false };
  const JOY_R = 58;

  function bindInput(canvas) {
    canvas.addEventListener('pointerdown', function (e) {
      if (uiBlocking()) return;
      Audio.unlock();
      input.active = true; input.id = e.pointerId;
      const r = canvas.getBoundingClientRect();
      input.ox = e.clientX - r.left; input.oy = e.clientY - r.top;
      input.x = input.ox; input.y = input.oy; input.dx = 0; input.dy = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!input.active || e.pointerId !== input.id) return;
      const r = canvas.getBoundingClientRect();
      input.x = e.clientX - r.left; input.y = e.clientY - r.top;
      let dx = input.x - input.ox, dy = input.y - input.oy;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > JOY_R) {
        // floating: drag the base along
        input.ox += dx * (1 - JOY_R / len); input.oy += dy * (1 - JOY_R / len);
        dx = dx * JOY_R / len; dy = dy * JOY_R / len;
      }
      input.dx = dx / JOY_R; input.dy = dy / JOY_R;
      if (len > 8 && !input.moved) { input.moved = true; hideHint(); }
      e.preventDefault();
    });
    const end = function (e) {
      if (e.pointerId !== input.id) return;
      input.active = false; input.id = null; input.dx = 0; input.dy = 0;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', end);
    window.addEventListener('keydown', function (e) {
      const k = e.key;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].indexOf(k) >= 0) {
        input.keys[k.toLowerCase()] = true; hideHint(); Audio.unlock();
        if (k.indexOf('Arrow') === 0) e.preventDefault();
      }
    });
    window.addEventListener('keyup', function (e) { input.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', function () { input.keys = {}; input.active = false; input.dx = 0; input.dy = 0; });
  }

  function inputVector() {
    let dx = input.active ? input.dx : 0, dy = input.active ? input.dy : 0;
    const k = input.keys;
    if (k.arrowleft || k.a) dx -= 1;
    if (k.arrowright || k.d) dx += 1;
    if (k.arrowup || k.w) dy -= 1;
    if (k.arrowdown || k.s) dy += 1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 1) { dx /= len; dy /= len; }
    return { dx: dx, dy: dy, mag: Math.min(1, len) };
  }

  function hideHint() { const h = $('hint'); if (h) h.classList.add('gone'); }

  function uiBlocking() {
    if (document.querySelector('.modal-backdrop:not(.hidden)')) return true;
    if (social && social.isOpen && social.isOpen()) return true;
    if (Ads && Ads.isAdInProgress && Ads.isAdInProgress()) return true;
    return false;
  }

  /* ======================= Collision ======================= */

  function obstacles() {
    const obs = [];
    world.stations.forEach(function (s) {
      if (!s.unlocked) return;
      obs.push({ x: s.x - STATION_W / 2, y: s.y - STATION_H / 2 - 30, w: STATION_W, h: STATION_H + 30 });
    });
    world.tables.forEach(function (t) {
      if (!t.unlocked) return;
      obs.push({ x: t.x - TABLE_R - 26, y: t.y - TABLE_R + 4, w: (TABLE_R + 26) * 2, h: TABLE_R * 2 - 8 });
    });
    return obs;
  }

  function resolveCircleRect(e, r, o) {
    const cx = clamp(e.x, o.x, o.x + o.w), cy = clamp(e.y, o.y, o.y + o.h);
    let dx = e.x - cx, dy = e.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    if (d2 > 0.0001) {
      const d = Math.sqrt(d2);
      e.x = cx + dx / d * r; e.y = cy + dy / d * r;
    } else {
      // center inside rect: push out along smallest axis
      const left = e.x - o.x, right = o.x + o.w - e.x, top = e.y - o.y, bottom = o.y + o.h - e.y;
      const m = Math.min(left, right, top, bottom);
      if (m === left) e.x = o.x - r; else if (m === right) e.x = o.x + o.w + r; else if (m === top) e.y = o.y - r; else e.y = o.y + o.h + r;
    }
  }

  function moveEntity(e, dx, dy, r) {
    const maxX = wingOpen() || world.daily === false && isUnlocked('wing') ? WORLD.w : WORLD.baseW;
    e.x += dx;
    const obs = obstaclesCache;
    for (let i = 0; i < obs.length; i++) resolveCircleRect(e, r, obs[i]);
    e.y += dy;
    for (let i = 0; i < obs.length; i++) resolveCircleRect(e, r, obs[i]);
    e.x = clamp(e.x, r + 8, maxX - r - 8);
    e.y = clamp(e.y, WORLD.wallH + r + 4, WORLD.h - r - 10);
  }
  let obstaclesCache = [];

  /* ======================= Customers ======================= */

  const SKINS = ['#f6c9a0', '#e8b088', '#c98a5e', '#9c6440', '#f9d8b8'];
  const SHIRTS = ['#e85d5d', '#4f8fe8', '#f0b43c', '#7a5fd6', '#3fb58a', '#e87ab0', '#5a6478', '#f28c3c'];

  function freeTable() {
    const list = world.tables.filter(function (t) { return t.unlocked && !t.customer; });
    if (!list.length) return null;
    return list[Math.floor(world.rng() * list.length)];
  }

  function spawnCustomer() {
    const t = freeTable();
    if (!t) return false;
    const sts = unlockedStations();
    const order = sts[Math.floor(world.rng() * sts.length)];
    const door = doorPos();
    const c = {
      x: door.x, y: door.y + 30, table: t, order: order, state: 'arriving',
      skin: SKINS[Math.floor(world.rng() * SKINS.length)], shirt: SHIRTS[Math.floor(world.rng() * SHIRTS.length)],
      hair: ['#3a2416', '#1c1c1c', '#8a5a2a', '#d9a441', '#6b2f2f'][Math.floor(world.rng() * 5)],
      eatT: 0, patience: 0, bob: Math.random() * 6, face: 1, walk: 0, happy: 0, speed: 150, seatSide: world.rng() < 0.5 ? -1 : 1
    };
    t.customer = c;
    world.customers.push(c);
    return true;
  }

  function doorPos() { return { x: wingOpen() ? 570 : 360, y: WORLD.h - 20 }; }

  function updateCustomers(dt) {
    // spawn
    const spawnGap = world.daily ? rush.mod.spawnGap : Math.max(0.9, 2.6 - unlockedTables().length * 0.18);
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      if (spawnCustomer()) world.spawnTimer = spawnGap * (0.7 + world.rng() * 0.6);
      else world.spawnTimer = 0.5;
    }
    for (let i = world.customers.length - 1; i >= 0; i--) {
      const c = world.customers[i];
      c.walk += dt * 9;
      if (c.state === 'arriving') {
        const tx = c.table.x + c.seatSide * (TABLE_R + 22), ty = c.table.y + 6;
        if (moveToward(c, tx, ty, c.speed, dt)) { c.state = 'waiting'; c.patience = 0; }
      } else if (c.state === 'waiting') {
        c.patience += dt;
      } else if (c.state === 'eating') {
        c.eatT -= dt;
        if (Math.random() < dt * 1.5) heart(c.x + (Math.random() - 0.5) * 20, c.y - 40);
        if (c.eatT <= 0) {
          c.state = 'leaving';
          c.happy = 1;
          dropCash(c);
        }
      } else if (c.state === 'leaving') {
        const d = doorPos();
        if (moveToward(c, d.x, d.y + 40, c.speed * 1.1, dt)) world.customers.splice(i, 1);
      }
    }
  }

  function moveToward(e, tx, ty, speed, dt) {
    const dx = tx - e.x, dy = ty - e.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 4) return true;
    const step = Math.min(d, speed * dt);
    e.x += dx / d * step; e.y += dy / d * step;
    if (Math.abs(dx) > 1) e.face = dx > 0 ? 1 : -1;
    return d - step < 4;
  }

  function dropCash(c) {
    const t = c.table;
    const val = dishValue(c.order) * (0.9 + world.rng() * 0.2);
    world.piles.push({ x: t.x + (Math.random() - 0.5) * 20, y: t.y + TABLE_R + 26, value: val, t: 0, pop: 1, vx: 0, vy: 0, collecting: false });
    t.customer = null;
  }

  /* ======================= Serving / cooking ======================= */

  function serveInterval() {
    let iv = 0.16;
    if (turboActive()) iv *= 0.5;
    return iv;
  }
  function cookInterval() {
    let iv = 0.55;
    if (turboActive()) iv *= 0.5;
    if (world.daily && rush.mod) iv /= rush.mod.cook;
    return iv;
  }

  let chefCookT = 0, chefServeT = 0;

  function updateChefActions(dt) {
    const chef = world.chef;
    chef.cap = world.daily ? 4 : 5 + Math.min(5, state.venue) + Math.floor(state.stars / 4);
    // cooking / pickup
    chefCookT -= dt;
    let nearStation = null;
    world.stations.forEach(function (s) {
      if (!s.unlocked) return;
      if (dist(chef.x, chef.y, s.x, s.y + 10) < 105) nearStation = s;
    });
    if (nearStation && chef.stack.length < chef.cap && chefCookT <= 0) {
      chefCookT = nearStation.stock > 0 ? serveInterval() * 0.8 : cookInterval();
      if (nearStation.stock > 0) nearStation.stock--;
      chef.stack.push(nearStation.type);
      nearStation.pop = 1;
      steam(nearStation.x, nearStation.y - 30);
      burst(chef.x, chef.y - 50 - chef.stack.length * 7, 3, '#fff4d6', 60, 4);
      Audio.play('cook', chef.stack.length);
      try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {}
    }
    if (nearStation && Math.random() < dt * 3) steam(nearStation.x + (Math.random() - 0.5) * 40, nearStation.y - 20);
    // serving
    chefServeT -= dt;
    if (chef.stack.length && chefServeT <= 0) {
      for (let i = 0; i < world.tables.length; i++) {
        const t = world.tables[i];
        if (!t.unlocked || !t.customer || t.customer.state !== 'waiting') continue;
        if (dist(chef.x, chef.y, t.x, t.y) > 125) continue;
        // prefer a matching dish in the stack, otherwise serve the top dish
        let idx = chef.stack.lastIndexOf(t.customer.order);
        if (idx < 0) idx = chef.stack.length - 1;
        const dish = chef.stack.splice(idx, 1)[0];
        serveTable(t, dish, chef.x, chef.y, true);
        chefServeT = serveInterval();
        break;
      }
    }
  }

  function serveTable(t, dish, fromX, fromY, byPlayer) {
    const c = t.customer;
    if (!c) return;
    c.state = 'eating';
    c.eatT = world.daily ? 1.6 : 2.6;
    c.servedDish = dish;
    world.flyers.push({ x: fromX, y: fromY - 40, sx: fromX, sy: fromY - 40, tx: t.x, ty: t.y - 6, t: 0, dur: 0.28, dish: dish, arc: 50 });
    for (let i = 0; i < 3; i++) setTimeout(function () { heart(t.x + (Math.random() - 0.5) * 30, t.y - 40); }, i * 120);
    if (!world.daily) state.stats.served++; else rush.served++;
    if (byPlayer || world.daily) {
      combo.count = combo.timer > 0 ? combo.count + 1 : 1;
      combo.timer = 3.2;
      if (combo.count >= 6 && combo.fever <= 0 && !world.daily) {
        combo.fever = 8;
        Audio.play('fever');
        toast('🔥', 'FEVER MODE!', 'Tips x2 for 8 seconds');
        confettiBurst(world.chef.x, world.chef.y - 40, 30);
      }
    }
    const mult = combo.count >= 3 ? ' x' + combo.count : '';
    if (combo.count >= 3) floater(t.x, t.y - 70, 'COMBO' + mult, '#ffd166', 18);
    Audio.play('serve', combo.count);
    if (world.daily) {
      rush.comboMax = Math.max(rush.comboMax, combo.count);
      rush.score += Math.round(100 * (1 + Math.min(combo.count, 20) * 0.1) * (dish === c.order ? 1.25 : 1) * rush.mod.score);
    } else {
      awardLP(1);
    }
  }

  /* ======================= Cash piles ======================= */

  function updatePiles(dt) {
    const chef = world.chef;
    for (let i = world.piles.length - 1; i >= 0; i--) {
      const p = world.piles[i];
      p.t += dt; p.pop = Math.max(0, p.pop - dt * 3);
      const dChef = dist(p.x, p.y, chef.x, chef.y);
      let target = null;
      if (dChef < 120) target = chef;
      if (!target) {
        for (let j = 0; j < world.staff.length; j++) {
          const s = world.staff[j];
          if (s.role === 'waiter' && dist(p.x, p.y, s.x, s.y) < 90) { target = s; break; }
        }
      }
      if (target) {
        p.collecting = true;
        const dx = target.x - p.x, dy = target.y - p.y, d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        const sp = 520 + p.t * 200;
        p.x += dx / d * sp * dt; p.y += dy / d * sp * dt;
        if (d < 22) {
          world.piles.splice(i, 1);
          collectCash(p.value, target.x, target.y);
        }
      }
    }
  }

  let cashSoundStep = 0;
  function collectCash(v, x, y) {
    addCash(v);
    if (!world.daily) state.stats.collected += v;
    floater(x + (Math.random() - 0.5) * 20, y - 60, '+$' + fmt(v), '#a8ff9a', 19);
    burst(x, y - 10, 5, '#9dff8a', 90, 4);
    cashSoundStep = (cashSoundStep + 1) % 12;
    Audio.play('cash', cashSoundStep);
    if (world.daily) rush.score += Math.round(v * 3);
  }

  /* ======================= Pads ======================= */

  let padTickT = 0;
  function updatePads(dt) {
    if (world.daily) return;
    const chef = world.chef;
    padTickT -= dt;
    world.pads.forEach(function (p) {
      if (!p.visible) return;
      p.pulse += dt;
      const cost = padCost(p);
      const paid = finite(state.padPaid[p.id]);
      if (dist(chef.x, chef.y, p.x, p.y) < 58 && state.cash > 0 && paid < cost) {
        const rate = Math.max(cost / 1.4, 5) * (turboActive() ? 1.6 : 1);
        const amt = Math.min(state.cash, cost - paid, rate * dt);
        if (amt > 0) {
          state.cash -= amt;
          state.padPaid[p.id] = paid + amt;
          if (Math.random() < dt * 22) flyCash(chef.x, chef.y - 20, p.x, p.y, '#9dff8a');
          if (padTickT <= 0) { padTickT = 0.07; Audio.play('padTick', (paid + amt) / cost); }
        }
      }
      if (finite(state.padPaid[p.id]) >= cost - 0.001) completePad(p);
    });
    // portal
    if (world.portal) {
      world.portal.t += dt;
      if (dist(chef.x, chef.y, world.portal.x, world.portal.y) < 62) {
        world.portal.stand += dt;
        if (world.portal.stand > 0.45 && !portalPrompted) { portalPrompted = true; openVenueModal(); }
      } else {
        world.portal.stand = 0;
        if (!modalOpen('venue-modal')) portalPrompted = false;
      }
    }
  }
  let portalPrompted = false;

  function completePad(p) {
    p.visible = false; p.done = true;
    state.unlocked[p.id] = true;
    delete state.padPaid[p.id];
    state.stats.pads++;
    syncUnlocks();
    confettiBurst(p.x, p.y, 46);
    burst(p.x, p.y, 18, '#9dff8a', 200, 6);
    world.shake = 0.25;
    Audio.play('unlock');
    try { if (navigator.vibrate) navigator.vibrate([20, 30, 20]); } catch (e) {}
    let desc = '';
    if (p.type === 'table') desc = 'More customers can sit down!';
    else if (p.type === 'station') desc = STATION_NAMES[p.target] + ' is cooking ' + DISHES[p.target].name + '!';
    else if (p.type === 'waiter') desc = 'A waiter now serves tables & collects cash.';
    else if (p.type === 'chef') desc = 'A line chef keeps the ' + STATION_NAMES[p.target] + ' stocked.';
    else if (p.type === 'wing') desc = 'The dining wing is open!';
    toast(p.icon, 'Unlocked: ' + p.label, desc);
    awardLP(p.type === 'wing' ? 40 : 20);
    if (world.portal) { toast('🏆', 'All upgrades complete!', 'Step into the golden portal to open the next venue.'); }
    flash();
    save();
  }

  /* ======================= Staff AI ======================= */

  function updateStaff(dt) {
    world.staff.forEach(function (s) {
      if (s.role === 'chef') {
        s.bob += dt * 6;
        const st = stationByType(s.station);
        if (st && st.unlocked) {
          st.autoT += dt * (turboActive() ? 2 : 1);
          if (st.autoT >= 1.3) {
            st.autoT = 0;
            if (st.stock < 6) { st.stock++; st.pop = 1; steam(st.x, st.y - 30); }
          }
        }
        return;
      }
      // waiter
      s.walk += dt * 9;
      const speed = s.speed * (turboActive() ? 1.6 : 1);
      if (!s.task || !taskValid(s)) s.task = pickWaiterTask(s);
      const task = s.task;
      if (!task) {
        // idle: wander back to kitchen pass
        moveToward(s, 345 + (s.idx ? 70 : -70), 480, speed * 0.6, dt);
        return;
      }
      if (task.kind === 'pickup') {
        const st = stationByType(task.station);
        if (moveToward(s, st.x, st.y + STATION_H / 2 + 40, speed, dt)) {
          s.wait += dt;
          if (st.stock > 0 && s.stack.length < s.cap) {
            if (s.wait >= 0.12) { s.wait = 0; st.stock--; s.stack.push(st.type); Audio.play('cook', s.stack.length); }
          } else if (s.stack.length >= s.cap || (s.stack.length > 0 && st.stock <= 0)) {
            s.task = null;
          } else if (s.wait > 2.5) { s.task = null; }
        }
      } else if (task.kind === 'serve') {
        const t = tableById(task.table);
        if (moveToward(s, t.x, t.y + TABLE_R + 34, speed, dt)) {
          if (t.customer && t.customer.state === 'waiting' && s.stack.length) {
            let idx = s.stack.lastIndexOf(t.customer.order);
            if (idx < 0) idx = s.stack.length - 1;
            const dish = s.stack.splice(idx, 1)[0];
            serveTable(t, dish, s.x, s.y, false);
          }
          t.reserved = null;
          s.task = null;
        }
      } else if (task.kind === 'cash') {
        const pile = task.pile;
        if (world.piles.indexOf(pile) < 0) { s.task = null; return; }
        moveToward(s, pile.x, pile.y, speed, dt);
      }
    });
  }

  function taskValid(s) {
    const t = s.task;
    if (!t) return false;
    if (t.kind === 'serve') {
      const tb = tableById(t.table);
      return tb && tb.customer && tb.customer.state === 'waiting' && s.stack.length > 0;
    }
    if (t.kind === 'cash') return world.piles.indexOf(t.pile) >= 0;
    if (t.kind === 'pickup') { const st = stationByType(t.station); return st && st.unlocked; }
    return false;
  }

  function pickWaiterTask(s) {
    // 1) serve if carrying food
    if (s.stack.length) {
      let best = null, bd = 1e9;
      world.tables.forEach(function (t) {
        if (!t.unlocked || !t.customer || t.customer.state !== 'waiting') return;
        if (t.reserved && t.reserved !== s) return;
        const d = dist(s.x, s.y, t.x, t.y);
        if (d < bd) { bd = d; best = t; }
      });
      if (best) { best.reserved = s; return { kind: 'serve', table: best.id }; }
    }
    // 2) collect cash piles
    let pile = null, pd = 1e9;
    world.piles.forEach(function (p) {
      if (p.collecting || p.claimedBy && p.claimedBy !== s) return;
      const d = dist(s.x, s.y, p.x, p.y);
      if (d < pd) { pd = d; pile = p; }
    });
    if (pile && (s.stack.length === 0 || pd < 260)) { pile.claimedBy = s; return { kind: 'cash', pile: pile }; }
    // 3) pick up stock
    if (s.stack.length < s.cap) {
      let st = null, sd = 1e9;
      world.stations.forEach(function (x) {
        if (!x.unlocked) return;
        const d = dist(s.x, s.y, x.x, x.y) - x.stock * 60;
        if (d < sd) { sd = d; st = x; }
      });
      if (st) return { kind: 'pickup', station: st.type };
    }
    if (pile) { pile.claimedBy = s; return { kind: 'cash', pile: pile }; }
    return null;
  }

  /* ======================= Stations passive stock ======================= */

  function updateStations(dt) {
    world.stations.forEach(function (s) {
      s.pop = Math.max(0, s.pop - dt * 4);
      if (!s.unlocked) return;
      // stations slowly prepare a little stock on their own so staff always have something to carry
      if (!s.chefs) {
        s.autoT += dt * (turboActive() ? 2 : 1);
        if (s.autoT >= 4.5) { s.autoT = 0; if (s.stock < 2) { s.stock++; s.pop = 1; } }
      }
    });
  }

  /* ======================= Daily Dinner Rush ======================= */

  const RUSH_SECONDS = 60;
  const RUSH_MODIFIERS = {
    'Classic Service':  { cook: 1,   tip: 1,   spawnGap: 1.4, score: 1 },
    'Espresso Rush':    { cook: 1.5, tip: 1,   spawnGap: 1.1, score: 1 },
    'Big Tippers':      { cook: 1,   tip: 1.6, spawnGap: 1.6, score: 1.1 },
    'Packed House':     { cook: 1.2, tip: 1.2, spawnGap: 0.8, score: 1 },
    "Critic's Night":  { cook: 0.85, tip: 1.4, spawnGap: 1.3, score: 1.3 }
  };
  const RUSH_MODIFIER_NAMES = Object.keys(RUSH_MODIFIERS);

  const rush = {
    active: false, phase: 'idle', ch: null, mod: RUSH_MODIFIERS['Classic Service'],
    countdown: 0, elapsed: 0, served: 0, cash: 0, score: 0, comboMax: 0,
    stations: ['grill', 'pizza', 'ramen'], tables: ['t0', 't1', 't2', 't3'],
    pausedAt: 0, result: null, target: null, lastCount: -1
  };

  function startRush(ch) {
    if (rush.active) return;
    ['offline-modal', 'investor-modal', 'settings-modal', 'reset-modal', 'venue-modal'].forEach(function (id) { $(id).classList.add('hidden'); });
    $('rush-result-modal').classList.add('hidden');
    $('rush-quit-modal').classList.add('hidden');
    rush.active = true; rush.phase = 'countdown'; rush.ch = ch;
    rush.mod = RUSH_MODIFIERS[ch.modifier] || RUSH_MODIFIERS['Classic Service'];
    world.daily = true;
    world.rng = mulberry32((ch.seed32 | 0) ^ 0x51f0a3c7);
    buildWorld();
    // fair layout for everyone
    world.stations.forEach(function (s) { s.stock = 2; });
    rush.countdown = 3; rush.elapsed = 0; rush.served = 0; rush.cash = 0; rush.score = 0; rush.comboMax = 0;
    rush.lastCount = -1; rush.result = null;
    combo.count = 0; combo.timer = 0; combo.fever = 0;
    world.chef.x = 345; world.chef.y = 780;
    const inc = social && social.state.incoming;
    rush.target = inc && !inc.beaten ? inc : null;
    $('rush-hud').classList.remove('hidden');
    $('boost-timers').classList.add('hidden');
    $('carry-chip').classList.add('hidden');
    $('rush-day').textContent = '#' + ch.dayNumber;
    $('rush-mod').textContent = ch.date + ' (UTC) · ' + ch.modifier + ' · attempt ' + ch.attempt;
    const tgt = $('rush-target');
    if (rush.target) { tgt.textContent = '🎯 Beat ' + rush.target.callsign + ': ' + fmt(rush.target.score); tgt.classList.remove('hidden'); }
    else tgt.classList.add('hidden');
    showRushCount(3);
    updateRushHud();
    Audio.play('boost');
  }

  function showRushCount(n) {
    const c = $('rush-count');
    c.textContent = n > 0 ? String(n) : 'SERVE!';
    c.classList.remove('hidden');
    c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    Audio.play(n > 0 ? 'count' : 'go');
  }

  function updateRush(dt) {
    if (!rush.active) return;
    if (rush.phase === 'countdown') {
      rush.countdown -= dt;
      const n = Math.ceil(rush.countdown);
      if (n !== rush.lastCount && n > 0) { rush.lastCount = n; showRushCount(n); }
      if (rush.countdown <= 0) { rush.phase = 'running'; showRushCount(0); setTimeout(function () { $('rush-count').classList.add('hidden'); }, 700); }
      return;
    }
    if (rush.phase !== 'running') return;
    rush.elapsed += dt;
    if (rush.elapsed >= RUSH_SECONDS) endRush(false);
  }

  function updateRushHud() {
    if (!rush.active) return;
    const left = Math.max(0, RUSH_SECONDS - rush.elapsed);
    $('rush-timer').textContent = left.toFixed(1);
    $('rush-served').textContent = String(rush.served);
    $('rush-combo').textContent = 'x' + Math.max(1, combo.timer > 0 ? combo.count : 1);
    $('rush-score').textContent = fmt(rush.score);
    $('rush-timebar-fill').style.width = (left / RUSH_SECONDS * 100).toFixed(1) + '%';
  }

  function endRush(early) {
    if (!rush.active) return;
    rush.active = false; rush.phase = 'done';
    $('rush-count').classList.add('hidden');
    $('rush-quit-modal').classList.add('hidden');
    const score = Math.round(rush.score + rush.served * 10);
    let res = null;
    if (social) { try { res = social.completeDaily(score); } catch (e) {} }
    rush.result = { score: score, res: res };
    world.daily = false;
    world.rng = Math.random;
    buildWorld();
    $('rush-hud').classList.add('hidden');
    $('boost-timers').classList.remove('hidden');
    $('rush-result-kicker').textContent = 'DAILY DINNER RUSH' + (rush.ch ? ' #' + rush.ch.dayNumber : '');
    $('rush-result-title').textContent = early ? 'Service ended' : 'Dinner service over!';
    $('rush-result-score').textContent = fmt(score);
    $('rush-result-detail').textContent = rush.served + ' orders served · best combo x' + Math.max(1, rush.comboMax) + ' · $' + fmt(rush.cash) + ' in tips';
    const best = social ? finite(social.state.daily.best) : score;
    $('rush-result-sub').textContent = (res && res.improved ? 'New daily best! ' : 'Today\'s best: ' + fmt(best) + ' · ') + (res && res.league ? '+' + res.league.points + ' league points' : '');
    $('rush-result-modal').classList.remove('hidden');
    Audio.play('milestone');
  }

  /* ======================= Venue prestige ======================= */

  function starsForNextVenue() { return 1 + Math.floor(state.venue / 2); }

  function openVenueModal() {
    const next = venueInfo(state.venue + 1);
    $('venue-title').textContent = '🏆 Open ' + next.name + '?';
    $('venue-text').textContent = 'Opening a new venue resets this restaurant\'s cash and floor upgrades, but awards permanent Empire Stars.';
    const s = starsForNextVenue();
    $('venue-stars').textContent = '+' + s;
    $('venue-note').textContent = 'Each ⭐ = +25% tips forever. Currently ' + state.stars + ' ⭐ (x' + starMult().toFixed(2) + ').';
    $('venue-modal').classList.remove('hidden');
    Audio.play('click');
  }

  function openNextVenue() {
    const s = starsForNextVenue();
    state.venue++;
    state.stars += s;
    state.stats.venues++;
    state.cash = 0;
    state.unlocked = {};
    state.padPaid = {};
    portalPrompted = false;
    buildWorld();
    world.chef.x = 345; world.chef.y = 760;
    $('venue-modal').classList.add('hidden');
    confettiBurst(world.chef.x, world.chef.y - 60, 90);
    flash();
    Audio.play('venue');
    const v = venueInfo(state.venue);
    toast('🏆', 'Welcome to ' + v.name + '!', '+' + s + ' Empire Stars · tips x' + starMult().toFixed(2));
    awardLP(150);
    save();
    renderHud(true);
  }

  /* ======================= Offline earnings ======================= */

  let pendingOffline = 0;
  function checkOffline() {
    const last = finite(state.lastSeen, Date.now());
    const away = (Date.now() - last) / 1000;
    if (away < 120) return;
    const capped = Math.min(away, 4 * 3600);
    const staff = hiredWaiters() + Object.keys(hiredChefs()).length;
    const efficiency = 0.25 + Math.min(0.35, staff * 0.1);
    const amt = revenuePerSec() * capped * efficiency;
    if (amt < 5) return;
    pendingOffline = amt;
    const mins = Math.round(away / 60);
    $('offline-time').textContent = 'You were away for ' + (mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm') + (away > 4 * 3600 ? ' (capped at 4h)' : '') + '.';
    $('offline-amount').textContent = fmt(amt);
    $('offline-note').textContent = staff ? 'Your hired staff kept the kitchen running.' : 'Your prep cooks kept a few dishes coming.';
    $('offline-modal').classList.remove('hidden');
    Audio.play('offline');
  }

  /* ======================= UI ======================= */

  const els = {};
  function cacheEls() {
    ['res-cash', 'res-rate', 'venue-name', 'venue-progress', 'star-count', 'star-mult', 'venue-bar-fill', 'btn-mute', 'btn-settings-mute'].forEach(function (id) { els[id] = $(id); });
  }
  let lastHud = 0;
  function renderHud(force) {
    const now = performance.now();
    if (!force && now - lastHud < 100) return;
    lastHud = now;
    els['res-cash'].textContent = '$' + fmt(state.cash);
    els['res-rate'].textContent = '$' + fmt(revenuePerSec() * 60) + '/min';
    const v = venueInfo(state.venue);
    els['venue-name'].textContent = v.name;
    const done = PADS.filter(function (p) { return isUnlocked(p.id); }).length;
    els['venue-progress'].textContent = done + '/' + PADS.length;
    els['venue-bar-fill'].style.width = (done / PADS.length * 100).toFixed(1) + '%';
    els['star-count'].textContent = String(state.stars);
    els['star-mult'].textContent = 'x' + (1 + 0.25 * state.stars).toFixed(2);
    const carry = $('carry-chip');
    if (carry && !world.daily) {
      carry.classList.remove('hidden');
      $('carry-chip-text').textContent = '🍽️ ' + world.chef.stack.length + '/' + world.chef.cap;
    }
    // boosts
    const nowMs = Date.now();
    const turboLeft = (state.turboUntil - nowMs) / 1000, vipLeft = (state.vipUntil - nowMs) / 1000;
    $('timer-turbo').classList.toggle('hidden', !(turboLeft > 0) || world.daily);
    $('timer-vip').classList.toggle('hidden', !(vipLeft > 0) || world.daily);
    $('timer-fever').classList.toggle('hidden', !(combo.fever > 0) || world.daily);
    if (turboLeft > 0) { $('timer-turbo-val').textContent = fmtTime(turboLeft); $('turbo-sub').innerHTML = 'Active ' + fmtTime(turboLeft); $('btn-turbo').classList.add('active-boost'); }
    else { $('turbo-sub').innerHTML = '<span class="ad-tag">Ad</span> 3 min'; $('btn-turbo').classList.remove('active-boost'); }
    if (vipLeft > 0) { $('timer-vip-val').textContent = fmtTime(vipLeft); $('vip-sub').innerHTML = 'Active ' + fmtTime(vipLeft); $('btn-vip').classList.add('active-boost'); }
    else { $('vip-sub').innerHTML = '<span class="ad-tag">Ad</span> 3x tips 60s'; $('btn-vip').classList.remove('active-boost'); }
    // investor availability
    const inv = $('btn-investor');
    inv.classList.toggle('pulse', investorReady && !world.daily);
    $('investor-sub').innerHTML = investorReady ? '<span class="ad-tag">Ad</span> +$' + fmt(investorAmount()) : 'Back in ' + fmtTime(investorCooldown);
    const muted = Audio.isMuted();
    els['btn-mute'].innerHTML = muted ? '<svg class="ui-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>' : '<svg class="ui-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
    els['btn-settings-mute'].textContent = muted ? 'Off' : 'On';
  }

  function toast(icon, title, sub) {
    const stack = $('toast-stack');
    if (!stack) return;
    const t = document.createElement('div');
    t.className = 'toast';
    const i = document.createElement('span'); i.className = 't-icon'; i.textContent = icon;
    const d = document.createElement('div');
    const b = document.createElement('b'); b.textContent = title; d.appendChild(b);
    if (sub) { const s = document.createElement('small'); s.textContent = sub; d.appendChild(s); }
    t.appendChild(i); t.appendChild(d);
    stack.appendChild(t);
    while (stack.children.length > 3) stack.removeChild(stack.firstChild);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 320); }, 2600);
  }

  function flash() { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
  function modalOpen(id) { return !$(id).classList.contains('hidden'); }

  /* ======================= Rewarded boosts ======================= */

  let investorReady = false, investorCooldown = 45, adBusy = false;

  async function watchRewarded(placement) {
    if (adBusy) return false;
    adBusy = true;
    input.active = false; input.dx = 0; input.dy = 0;
    try {
      if (!Ads || !Ads.showRewarded) return false;
      const r = await Ads.showRewarded(placement);
      return !!(r && r.rewarded);
    } catch (e) { return false; }
    finally { adBusy = false; }
  }

  function bindUI() {
    $('btn-mute').addEventListener('click', function () { Audio.unlock(); state.muted = Audio.toggle(); Audio.play('click'); renderHud(true); save(); });
    $('btn-settings-mute').addEventListener('click', function () { state.muted = Audio.toggle(); Audio.play('click'); renderHud(true); save(); });
    $('btn-settings').addEventListener('click', function () { Audio.play('click'); $('settings-modal').classList.remove('hidden'); });
    $('btn-settings-close').addEventListener('click', function () { $('settings-modal').classList.add('hidden'); });
    $('btn-privacy').addEventListener('click', function () { if (Ads && Ads.showPrivacyPreferences) Ads.showPrivacyPreferences(); });
    $('btn-reset').addEventListener('click', function () { $('reset-modal').classList.remove('hidden'); });
    $('btn-reset-cancel').addEventListener('click', function () { $('reset-modal').classList.add('hidden'); });
    $('btn-reset-confirm').addEventListener('click', function () {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      state = freshState();
      world.daily = false; rush.active = false;
      buildWorld();
      $('reset-modal').classList.add('hidden'); $('settings-modal').classList.add('hidden');
      save(); renderHud(true);
    });
    $('btn-settings-share').addEventListener('click', function () {
      $('settings-modal').classList.add('hidden');
      if (social) { try { social.shareChallenge(shareScore()); } catch (e) {} }
    });

    // Investor
    $('btn-investor').addEventListener('click', function () {
      Audio.play('click');
      if (world.daily) return;
      if (!investorReady) { toast('💼', 'Investor on the way', 'Next offer in ' + fmtTime(investorCooldown)); return; }
      $('investor-amount').textContent = fmt(investorAmount());
      $('investor-modal').classList.remove('hidden');
    });
    $('btn-investor-close').addEventListener('click', function () { $('investor-modal').classList.add('hidden'); investorReady = false; investorCooldown = 60; });
    $('btn-investor-watch').addEventListener('click', async function () {
      $('investor-modal').classList.add('hidden');
      const amt = investorAmount();
      if (await watchRewarded('investor_suitcase')) {
        addCash(amt);
        investorReady = false; investorCooldown = 90;
        confettiBurst(world.chef.x, world.chef.y - 40, 50);
        floater(world.chef.x, world.chef.y - 80, '+$' + fmt(amt), '#a8ff9a', 26);
        toast('💼', 'Investment received!', '+$' + fmt(amt));
        Audio.play('reward');
        save();
      }
    });
    // Turbo
    $('btn-turbo').addEventListener('click', async function () {
      Audio.play('click');
      if (world.daily) return;
      if (await watchRewarded('turbo_boost')) {
        state.turboUntil = Math.max(Date.now(), state.turboUntil) + 180000;
        toast('⚡', '2x Turbo!', 'Faster movement, cooking & serving for 3 min');
        Audio.play('boost'); save(); renderHud(true);
      }
    });
    // VIP limo
    $('btn-vip').addEventListener('click', async function () {
      Audio.play('click');
      if (world.daily) return;
      if (await watchRewarded('vip_limo')) {
        state.vipUntil = Math.max(Date.now(), state.vipUntil) + 60000;
        toast('🚗', 'VIP Limo Rush!', '3x tips for 60 seconds');
        Audio.play('boost'); save(); renderHud(true);
      }
    });
    // Offline
    $('btn-offline-claim').addEventListener('click', function () {
      addCash(pendingOffline); pendingOffline = 0;
      $('offline-modal').classList.add('hidden'); Audio.play('cash'); save();
    });
    $('btn-offline-double').addEventListener('click', async function () {
      const amt = pendingOffline;
      $('offline-modal').classList.add('hidden');
      const ok = await watchRewarded('offline_double');
      addCash(ok ? amt * 2 : amt); pendingOffline = 0;
      if (ok) { toast('💰', 'Doubled!', '+$' + fmt(amt * 2) + ' offline earnings'); Audio.play('reward'); }
      save();
    });
    // Venue
    $('btn-venue-confirm').addEventListener('click', openNextVenue);
    $('btn-venue-cancel').addEventListener('click', function () { $('venue-modal').classList.add('hidden'); world.chef.y += 90; portalPrompted = true; setTimeout(function () { portalPrompted = false; }, 1500); });
    // Rush
    $('btn-rush-quit').addEventListener('click', function () { if (rush.active) $('rush-quit-modal').classList.remove('hidden'); });
    $('btn-rush-quit-yes').addEventListener('click', function () { endRush(true); });
    $('btn-rush-quit-no').addEventListener('click', function () { $('rush-quit-modal').classList.add('hidden'); });
    $('btn-rush-back').addEventListener('click', function () { $('rush-result-modal').classList.add('hidden'); });
    $('btn-rush-board').addEventListener('click', function () { $('rush-result-modal').classList.add('hidden'); if (social) social.open('daily'); });
    $('btn-rush-share').addEventListener('click', function () {
      if (social && rush.result) { try { social.shareChallenge(rush.result.score, rush.ch ? String(rush.ch.dayNumber) : undefined); } catch (e) {} }
    });
    // backdrop click closes non-critical modals
    ['settings-modal', 'investor-modal'].forEach(function (id) {
      $(id).addEventListener('click', function (e) { if (e.target === $(id)) $(id).classList.add('hidden'); });
    });
  }

  function shareScore() {
    const dailyBest = social ? finite(social.state.daily.best) : 0;
    return Math.max(dailyBest, Math.round(finite(state.stats.served)));
  }

  function updateInvestor(dt) {
    if (investorReady) return;
    investorCooldown -= dt;
    if (investorCooldown <= 0) {
      investorReady = true;
      if (!world.daily) { Audio.play('investor'); toast('💼', 'An investor arrived!', 'Tap Investor for 6 min of revenue'); }
    }
  }

  /* ======================= Social ======================= */

  function initSocial() {
    if (!window.SocialCompetitive) return;
    try {
      social = window.SocialCompetitive.init({
        gameId: 'bistro-empire',
        gameName: 'Bistro Empire',
        callsignPrefix: 'BISTRO-',
        adapter: 'local',
        adManager: Ads,
        launcherSelector: '#btn-trophy',
        dailyModifiers: RUSH_MODIFIER_NAMES,
        hooks: {
          startDaily: function (ch) { startRush(ch); },
          grantReward: function (r) {
            if (r && r.coins) {
              const amt = Math.max(revenuePerSec() * 600, 100 * venueValueMult(state.venue)) * (r.coins / 100);
              addCash(amt);
              toast('🏅', 'League reward: +$' + fmt(amt), r.reason || 'Weekly league payout');
              save();
            }
          },
          getShareScore: shareScore,
          playSound: function (n) { Audio.play(n === 'rankUp' ? 'milestone' : 'click'); }
        }
      });
    } catch (e) { social = null; }
  }

  /* ======================= Canvas & camera ======================= */

  const canvas = $('game-canvas');
  const overlayCanvas = $('overlay-canvas');
  let renderer3d = null;
  let ctx = null;
  if (window.Bistro3D && window.THREE && overlayCanvas) {
    try {
      renderer3d = window.Bistro3D.create(canvas, overlayCanvas);
    } catch (e) {
      console.warn('3D init failed, falling back to 2D:', e);
      renderer3d = null;
    }
  }
  if (!renderer3d) ctx = canvas.getContext('2d');
  let vw = 390, vh = 700, dpr = 1, scale = 1;
  const cam = { x: 345, y: 760 };

  function resize() {
    const stage = $('stage');
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    vw = Math.max(1, Math.floor(r.width));
    vh = Math.max(1, Math.floor(r.height));
    if (renderer3d) {
      renderer3d.resize(vw, vh);
    } else {
      canvas.width = Math.floor(vw * dpr);
      canvas.height = Math.floor(vh * dpr);
    }
    // Fit: narrow cover screens show ~600 world units across; wider screens show more of the floor.
    const targetWorldW = vw < 380 ? 600 : vw < 600 ? 660 : 800;
    scale = vw / targetWorldW;
    // never zoom out so far that the floor is a tiny strip vertically on short screens
    if (vh / scale < 520) scale = vh / 520;
    if (vw / scale > WORLD.w + 160) scale = vw / (WORLD.w + 160);
  }

  function updateCamera(dt) {
    const c = world.chef;
    const halfW = vw / scale / 2, halfH = vh / scale / 2;
    const maxX = wingOpen() ? WORLD.w : WORLD.baseW;
    let tx = c.x, ty = c.y - 30;
    if (halfW * 2 >= maxX + 80) tx = (maxX) / 2; else tx = clamp(tx, halfW - 40, maxX - halfW + 40);
    if (halfH * 2 >= WORLD.h + 60) ty = WORLD.h / 2 - 10; else ty = clamp(ty, halfH - 30, WORLD.h - halfH + 30);
    const k = 1 - Math.pow(0.0015, dt);
    cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, ty, k);
  }

  /* ======================= Rendering ======================= */

  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawFloor(v) {
    const maxX = WORLD.w;
    // outside
    ctx.fillStyle = '#241509';
    ctx.fillRect(-400, -400, WORLD.w + 800, WORLD.h + 800);
    // tiles
    const T = 60;
    for (let y = 0; y < WORLD.h; y += T) {
      for (let x = 0; x < maxX; x += T) {
        const wing = x >= WORLD.baseW;
        const odd = ((x / T) + (y / T)) % 2 === 0;
        let col = odd ? v.floor[0] : v.floor[1];
        if (wing && !wingOpen()) col = '#2e1e12';
        else if (wing) col = odd ? v.wing : v.floor[1];
        ctx.fillStyle = col;
        ctx.fillRect(x, y, T, T);
      }
    }
    // wing wall / barrier
    if (!wingOpen()) {
      ctx.fillStyle = '#5a3a22';
      ctx.fillRect(WORLD.baseW - 10, 0, 20, WORLD.h);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.fillRect(WORLD.baseW + 10, 0, 400, WORLD.h);
      // construction sign
      ctx.save();
      ctx.translate(WORLD.baseW + 200, 760);
      ctx.fillStyle = '#f2c14e'; rr(-110, -40, 220, 80, 12); ctx.fill();
      ctx.strokeStyle = '#3a2416'; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#3a2416'; ctx.font = '900 26px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🏗️ COMING', 0, -12); ctx.fillText('SOON', 0, 18);
      ctx.restore();
    } else {
      // archway opening in divider
      ctx.fillStyle = v.accent;
      ctx.fillRect(WORLD.baseW - 6, 0, 12, 560);
      ctx.fillRect(WORLD.baseW - 6, 960, 12, WORLD.h - 960);
    }
    // kitchen wall
    ctx.fillStyle = v.wall;
    ctx.fillRect(-40, -40, WORLD.w + 80, WORLD.wallH + 40);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    for (let x = -40; x < WORLD.w + 40; x += 48) ctx.fillRect(x, 20, 44, WORLD.wallH - 30);
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.fillRect(-40, WORLD.wallH, WORLD.w + 80, 10);
    // venue sign
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillText(v.name.toUpperCase(), 362, 66);
    ctx.fillStyle = '#fff3d6'; ctx.fillText(v.name.toUpperCase(), 360, 62);
    ctx.restore();
    // entrance door mat
    const d = doorPos();
    ctx.fillStyle = v.accent;
    rr(d.x - 80, WORLD.h - 26, 160, 26, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '800 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ENTRANCE', d.x, WORLD.h - 12);
    // plants in corners
    drawPlant(40, WORLD.wallH + 40);
    drawPlant((wingOpen() ? WORLD.w : WORLD.baseW) - 40, WORLD.h - 60);
  }

  function drawPlant(x, y) {
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y + 16, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a35a32'; rr(x - 14, y, 28, 20, 5); ctx.fill();
    ctx.fillStyle = '#3f9a4a';
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.45; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 14, y - 6 + Math.sin(a) * 14, 9, 18, a + Math.PI / 2, 0, Math.PI * 2); ctx.fill(); }
  }

  function drawStation(s, time) {
    const x = s.x, y = s.y;
    if (!s.unlocked) {
      // faint silhouette of a future station
      if ((s.type === 'dessert' || s.type === 'espresso' || s.type === 'sushi') && !wingOpen()) return;
      ctx.save(); ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#000'; rr(x - STATION_W / 2, y - STATION_H / 2, STATION_W, STATION_H, 12); ctx.fill();
      ctx.restore();
      return;
    }
    const d = DISHES[s.type];
    const pop = 1 + s.pop * 0.08;
    ctx.save();
    ctx.translate(x, y); ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; rr(-STATION_W / 2 + 4, -STATION_H / 2 + 10, STATION_W, STATION_H, 12); ctx.fill();
    // body
    const bodyCol = { grill: '#5a5f6b', pizza: '#b5532f', ramen: '#8a3b2e', dessert: '#c77aa0', espresso: '#3b3b46', sushi: '#2f5d62' }[s.type];
    ctx.fillStyle = bodyCol; rr(-STATION_W / 2, -STATION_H / 2, STATION_W, STATION_H, 12); ctx.fill();
    // counter top
    ctx.fillStyle = '#f4ead8'; rr(-STATION_W / 2 + 6, -STATION_H / 2 + 6, STATION_W - 12, STATION_H - 26, 8); ctx.fill();
    // type-specific detail
    if (s.type === 'grill') {
      ctx.fillStyle = '#2b2d33'; rr(-STATION_W / 2 + 12, -STATION_H / 2 + 10, STATION_W - 24, STATION_H - 34, 5); ctx.fill();
      ctx.strokeStyle = '#555a66'; ctx.lineWidth = 2;
      for (let i = -40; i <= 40; i += 12) { ctx.beginPath(); ctx.moveTo(i, -STATION_H / 2 + 12); ctx.lineTo(i, STATION_H / 2 - 26); ctx.stroke(); }
      const fl = 0.6 + Math.sin(time * 12) * 0.3;
      ctx.fillStyle = 'rgba(255,' + Math.floor(120 + fl * 80) + ',40,' + fl + ')';
      for (let i = -30; i <= 30; i += 20) { ctx.beginPath(); ctx.ellipse(i, STATION_H / 2 - 30, 6, 9 + fl * 4, 0, 0, Math.PI * 2); ctx.fill(); }
    } else if (s.type === 'pizza') {
      ctx.fillStyle = '#3a2218'; ctx.beginPath(); ctx.arc(0, -6, 22, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.arc(0, -6, 15, Math.PI, 0); ctx.fill();
    }
    // icon
    ctx.font = '30px system-ui, "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d.icon, s.type === 'grill' || s.type === 'pizza' ? 40 : 0, -4);
    // label
    ctx.fillStyle = '#fff'; ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(STATION_NAMES[s.type].toUpperCase(), 0, STATION_H / 2 - 11);
    // stock plates
    for (let i = 0; i < s.stock; i++) drawPlate(s.type, -STATION_W / 2 + 18 + i * 14, -STATION_H / 2 - 4, 0.75);
    ctx.restore();
  }

  function drawPlate(type, x, y, sc) {
    const d = DISHES[type] || DISHES.grill;
    ctx.save();
    ctx.translate(x, y); ctx.scale(sc || 1, sc || 1);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(1, 3, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, 0, 17, 7.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9d2c5'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = d.color; ctx.beginPath(); ctx.ellipse(0, -1, 10, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.font = '13px system-ui, "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d.icon, 0, -7);
    ctx.restore();
  }

  function drawTable(t, time) {
    if (!t.unlocked) {
      ctx.save(); ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(t.x, t.y, TABLE_R, TABLE_R * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    const x = t.x, y = t.y;
    // chairs
    ctx.fillStyle = '#8a4b2a';
    rr(x - TABLE_R - 36, y - 18, 26, 36, 6); ctx.fill();
    rr(x + TABLE_R + 10, y - 18, 26, 36, 6); ctx.fill();
    // table shadow + top
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 10, TABLE_R + 4, TABLE_R * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a8643a'; ctx.beginPath(); ctx.ellipse(x, y + 4, TABLE_R, TABLE_R * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbf4e6'; ctx.beginPath(); ctx.ellipse(x, y, TABLE_R, TABLE_R * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e2d4bc'; ctx.lineWidth = 2; ctx.stroke();
    // tablecloth runner
    ctx.fillStyle = 'rgba(220,80,70,.55)'; rr(x - 10, y - TABLE_R * 0.7, 20, TABLE_R * 1.4, 4); ctx.fill();
    const c = t.customer;
    if (c && (c.state === 'waiting' || c.state === 'eating')) {
      // customer seated on chair
      drawPerson(x + c.seatSide * (TABLE_R + 23), y + 4, { skin: c.skin, shirt: c.shirt, hair: c.hair, face: -c.seatSide, walk: 0, seated: true, bob: Math.sin(time * 3 + c.bob) * 1.5 });
      if (c.state === 'eating' && c.servedDish) drawPlate(c.servedDish, x, y - 2, 0.9);
      if (c.state === 'waiting') drawOrderBubble(x, y - 78, c, time);
    }
  }

  function drawOrderBubble(x, y, c, time) {
    const d = DISHES[c.order];
    const bob = Math.sin(time * 4 + c.bob) * 3;
    y += bob;
    ctx.save();
    ctx.fillStyle = '#fff';
    rr(x - 28, y - 26, 56, 48, 14); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 8, y + 20); ctx.lineTo(x + 8, y + 20); ctx.lineTo(x, y + 32); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e0cfae'; ctx.lineWidth = 2; rr(x - 28, y - 26, 56, 48, 14); ctx.stroke();
    ctx.font = '28px system-ui, "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d.icon, x, y - 1);
    ctx.restore();
  }

  // Generic top-down/three-quarter person
  function drawPerson(x, y, o) {
    const bob = o.bob != null ? o.bob : (o.walk ? Math.abs(Math.sin(o.walk)) * 3 : 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(0, 16, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, -bob);
    const face = o.face || 1;
    // legs
    if (!o.seated) {
      const sw = o.walk ? Math.sin(o.walk) * 5 : 0;
      ctx.fillStyle = o.pants || '#2f3340';
      rr(-11, 4 + sw * 0.4, 9, 14, 4); ctx.fill();
      rr(2, 4 - sw * 0.4, 9, 14, 4); ctx.fill();
    }
    // body
    ctx.fillStyle = o.shirt; rr(-16, -16, 32, 26, 10); ctx.fill();
    if (o.apron) { ctx.fillStyle = o.apron; rr(-11, -12, 22, 22, 6); ctx.fill(); }
    // arms
    ctx.fillStyle = o.shirt;
    ctx.beginPath(); ctx.arc(-17, -4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(17, -4, 6, 0, Math.PI * 2); ctx.fill();
    // head
    ctx.fillStyle = o.skin; ctx.beginPath(); ctx.arc(0, -28, 14, 0, Math.PI * 2); ctx.fill();
    // hair
    if (!o.hat) {
      ctx.fillStyle = o.hair || '#3a2416';
      ctx.beginPath(); ctx.arc(0, -31, 14.5, Math.PI, 0); ctx.fill();
    }
    // eyes
    ctx.fillStyle = '#2a1a10';
    const ex = face * 3;
    ctx.beginPath(); ctx.arc(-4 + ex, -27, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5 + ex, -27, 1.8, 0, Math.PI * 2); ctx.fill();
    // smile
    ctx.strokeStyle = '#7a3b2a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ex, -23, 4, 0.2, Math.PI - 0.2); ctx.stroke();
    if (o.hat) {
      // chef hat
      ctx.fillStyle = '#ffffff';
      rr(-12, -44, 24, 10, 3); ctx.fill();
      ctx.beginPath(); ctx.arc(-8, -46, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(8, -46, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -51, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = o.hatBand || '#e8e0d0'; ctx.fillRect(-12, -37, 24, 3);
    }
    ctx.restore();
  }

  function drawStack(x, y, stack, bob) {
    const n = stack.length;
    for (let i = 0; i < n; i++) {
      drawPlate(stack[i], x, y - 58 - bob - i * 8, 0.95);
    }
    if (n) {
      for (let k = 0; k < 2; k++) {
        const ph = (world.time * 0.8 + k * 0.5) % 1;
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 * (1 - ph)) + ')';
        ctx.beginPath(); ctx.arc(x + Math.sin(ph * 8 + k) * 6, y - 66 - bob - n * 8 - ph * 26, 4 + ph * 5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawChef(time) {
    const c = world.chef;
    const bob = c.moving ? Math.abs(Math.sin(c.walk)) * 3 : Math.sin(time * 2.5) * 1.2;
    if (turboActive()) {
      ctx.save(); ctx.globalAlpha = 0.35 + Math.sin(time * 10) * 0.1;
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(c.x, c.y + 14, 30, 12, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    drawPerson(c.x, c.y, { skin: '#f6c9a0', shirt: '#ffffff', apron: '#e8543f', pants: '#2f3340', face: c.face, walk: c.moving ? c.walk : 0, hat: true, hatBand: '#e8543f', bob: bob });
    drawStack(c.x, c.y, c.stack, bob);
    if (combo.fever > 0 && !world.daily) {
      ctx.font = '22px system-ui, "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🔥', c.x + 26, c.y - 50);
    }
  }

  function drawStaff() {
    world.staff.forEach(function (s) {
      if (s.role === 'chef') {
        const st = stationByType(s.station);
        if (!st || !st.unlocked) return;
        drawPerson(s.x, s.y, { skin: '#e8b088', shirt: '#ffffff', apron: '#3f6fd6', face: 1, walk: 0, hat: true, hatBand: '#3f6fd6', bob: Math.abs(Math.sin(s.bob)) * 2 });
      } else {
        drawPerson(s.x, s.y, { skin: '#f9d8b8', shirt: '#2f3340', apron: '#f4ead8', face: s.face, walk: s.walk, bob: Math.abs(Math.sin(s.walk)) * 2.5 });
        // bow tie
        ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(s.x, s.y - 15, 3, 0, Math.PI * 2); ctx.fill();
        drawStack(s.x, s.y, s.stack, 0);
      }
    });
  }

  function drawCustomersWalking() {
    world.customers.forEach(function (c) {
      if (c.state !== 'arriving' && c.state !== 'leaving') return;
      drawPerson(c.x, c.y, { skin: c.skin, shirt: c.shirt, hair: c.hair, face: c.face, walk: c.walk });
    });
  }

  function drawPiles(time) {
    world.piles.forEach(function (p) {
      const pop = 1 + p.pop * 0.6;
      ctx.save();
      ctx.translate(p.x, p.y + Math.sin(time * 5 + p.x) * 2); ctx.scale(pop, pop);
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 40);
      glow.addColorStop(0, 'rgba(140,255,130,.55)'); glow.addColorStop(1, 'rgba(140,255,130,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
      // cash stack
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i % 2 ? '#5cc95a' : '#7ee07a';
        rr(-16, -4 - i * 5, 32, 9, 3); ctx.fill();
        ctx.strokeStyle = '#2f8a36'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.fillStyle = '#1f5e26'; ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, -12);
      ctx.restore();
    });
  }

  function drawPads(time) {
    world.pads.forEach(function (p) {
      if (!p.visible) return;
      const cost = padCost(p);
      const paid = finite(state.padPaid[p.id]);
      const prog = clamp(paid / cost, 0, 1);
      const pulse = 1 + Math.sin(time * 3 + p.x) * 0.04;
      const afford = state.cash > 0;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.scale(pulse, pulse);
      // glow
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 70);
      g.addColorStop(0, afford ? 'rgba(120,255,140,.45)' : 'rgba(180,220,180,.25)'); g.addColorStop(1, 'rgba(120,255,140,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.fill();
      // pad
      ctx.fillStyle = afford ? '#3fcf62' : '#6f9a78';
      rr(-46, -34, 92, 68, 16); ctx.fill();
      ctx.fillStyle = afford ? '#6df08a' : '#8fb597';
      rr(-40, -29, 80, 56, 12); ctx.fill();
      // progress fill from bottom
      if (prog > 0) {
        ctx.save(); rr(-40, -29, 80, 56, 12); ctx.clip();
        ctx.fillStyle = 'rgba(255,230,120,.85)'; ctx.fillRect(-40, 27 - 56 * prog, 80, 56 * prog);
        ctx.restore();
      }
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -time * 20;
      rr(-46, -34, 92, 68, 16); ctx.stroke(); ctx.setLineDash([]);
      // progress ring
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, 54, 0, Math.PI * 2); ctx.stroke();
      if (prog > 0) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, 54, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke(); }
      // text
      ctx.fillStyle = '#123d1c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '20px system-ui, "Segoe UI Emoji", sans-serif'; ctx.fillText(p.icon, 0, -12);
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.fillText('$' + fmt(Math.max(0, cost - paid)), 0, 8);
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.fillText(p.label.toUpperCase(), 0, 22);
      ctx.restore();
    });
  }

  function drawPortal(time) {
    const p = world.portal;
    if (!p) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 110);
    g.addColorStop(0, 'rgba(255,220,100,.7)'); g.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 110, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(time * 0.8);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = i % 2 ? '#ffe08a' : '#ffb52e';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 62, -0.12, 0.12); ctx.closePath(); ctx.fill();
    }
    ctx.rotate(-time * 0.8);
    ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8a21a'; ctx.lineWidth = 5; ctx.stroke();
    ctx.font = '34px system-ui, "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏆', 0, -4);
    ctx.rotate(0);
    ctx.fillStyle = '#3a2416'; ctx.font = '900 12px system-ui, sans-serif';
    ctx.fillText('NEXT VENUE', 0, 24);
    ctx.restore();
    // label above
    ctx.save();
    ctx.font = '900 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#3a2416'; ctx.fillText('OPEN ' + venueInfo(state.venue + 1).name.toUpperCase(), p.x + 2, p.y - 84);
    ctx.fillStyle = '#ffe9a8'; ctx.fillText('OPEN ' + venueInfo(state.venue + 1).name.toUpperCase(), p.x, p.y - 86);
    ctx.restore();
  }

  function drawFx(dt) {
    world.flyers.forEach(function (f) {
      const t = clamp(f.t / f.dur, 0, 1);
      const x = lerp(f.sx, f.tx, t), y = lerp(f.sy, f.ty, t) - Math.sin(t * Math.PI) * f.arc;
      if (f.dish) drawPlate(f.dish, x, y, 1);
      else {
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * 6);
        ctx.fillStyle = '#7ee07a'; rr(-10, -5, 20, 10, 2); ctx.fill();
        ctx.strokeStyle = '#2f8a36'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
      }
    });
    world.particles.forEach(function (p) {
      const a = clamp(1 - p.t / p.life, 0, 1);
      ctx.save(); ctx.globalAlpha = a;
      if (p.heart) {
        ctx.font = p.size * 1.6 + 'px system-ui, "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('❤️', p.x, p.y);
      } else if (p.steam) {
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + p.t), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });
    world.confetti.forEach(function (c) {
      ctx.save(); ctx.globalAlpha = clamp(1 - c.t / c.life, 0, 1);
      ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.fillStyle = c.color; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    });
    world.floaters.forEach(function (f) {
      const a = clamp(1 - f.t / f.life, 0, 1);
      ctx.save(); ctx.globalAlpha = a;
      ctx.font = '900 ' + f.size + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,16,8,.7)';
      ctx.strokeText(f.text, f.x, f.y - f.t * 50);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 50);
      ctx.restore();
    });
  }

  function drawJoystick() {
    if (!input.active) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(input.ox, input.oy, JOY_R, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.6; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.globalAlpha = 0.75; ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(input.ox + input.dx * JOY_R, input.oy + input.dy * JOY_R, 26, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function render(dt) {
    const stEl = $('stage');
    if (stEl && (Math.abs(stEl.clientWidth - vw) > 1 || Math.abs(stEl.clientHeight - vh) > 1)) resize();
    const v = venueInfo(world.daily ? 0 : state.venue);
    if (renderer3d) {
      renderer3d.render({
        world: world,
        state: state,
        venue: v,
        cam: cam,
        dt: dt,
        wingOpen: wingOpen(),
        feverActive: feverActive(),
        turboActive: turboActive(),
        padCost: padCost,
        fmt: fmt,
        stationByType: stationByType,
        input: input,
        inputVec: inputVector(),
        joyR: JOY_R
      });
      return;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#241509';
    ctx.fillRect(0, 0, vw, vh);
    ctx.save();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(scale, scale);
    let sx = 0, sy = 0;
    if (world.shake > 0) { sx = (Math.random() - 0.5) * 14 * world.shake; sy = (Math.random() - 0.5) * 14 * world.shake; }
    ctx.translate(-cam.x + sx, -cam.y + sy);
    drawFloor(v);
    drawPads(world.time);
    drawPortal(world.time);
    // depth-sorted drawables
    const items = [];
    world.stations.forEach(function (s) { items.push({ y: s.y + STATION_H / 2 - 30, f: function () { drawStation(s, world.time); } }); });
    world.tables.forEach(function (t) { items.push({ y: t.y + TABLE_R * 0.7, f: function () { drawTable(t, world.time); } }); });
    items.push({ y: world.chef.y + 16, f: function () { drawChef(world.time); } });
    world.staff.forEach(function (s) { items.push({ y: s.y + 16, f: function () { drawStaffOne(s); } }); });
    world.customers.forEach(function (c) { if (c.state === 'arriving' || c.state === 'leaving') items.push({ y: c.y + 16, f: function () { drawPerson(c.x, c.y, { skin: c.skin, shirt: c.shirt, hair: c.hair, face: c.face, walk: c.walk }); } }); });
    world.piles.forEach(function (p) { items.push({ y: p.y + 2, f: function () { drawPiles_one(p); } }); });
    items.sort(function (a, b) { return a.y - b.y; });
    items.forEach(function (it) { it.f(); });
    drawFx(dt);
    ctx.restore();
    drawJoystick();
    if (world.daily) drawRushTint();
  }

  function drawStaffOne(s) {
    if (s.role === 'chef') {
      const st = stationByType(s.station);
      if (!st || !st.unlocked) return;
      drawPerson(s.x, s.y, { skin: '#e8b088', shirt: '#ffffff', apron: '#3f6fd6', face: 1, walk: 0, hat: true, hatBand: '#3f6fd6', bob: Math.abs(Math.sin(s.bob)) * 2 });
    } else {
      drawPerson(s.x, s.y, { skin: '#f9d8b8', shirt: '#2f3340', apron: '#f4ead8', face: s.face, walk: s.walk, bob: Math.abs(Math.sin(s.walk)) * 2.5 });
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(s.x, s.y - 15 - Math.abs(Math.sin(s.walk)) * 2.5, 3, 0, Math.PI * 2); ctx.fill();
      drawStack(s.x, s.y, s.stack, 0);
    }
  }
  function drawPiles_one(p) {
    const time = world.time;
    const pop = 1 + p.pop * 0.6;
    ctx.save();
    ctx.translate(p.x, p.y + Math.sin(time * 5 + p.x) * 2); ctx.scale(pop, pop);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 40);
    glow.addColorStop(0, 'rgba(140,255,130,.55)'); glow.addColorStop(1, 'rgba(140,255,130,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? '#5cc95a' : '#7ee07a';
      rr(-16, -4 - i * 5, 32, 9, 3); ctx.fill();
      ctx.strokeStyle = '#2f8a36'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.fillStyle = '#1f5e26'; ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, -12);
    ctx.restore();
  }
  function drawRushTint() {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = 'rgba(190,100,255,.8)'; ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, vw - 6, vh - 6);
    ctx.restore();
  }

  /* ======================= Main loop ======================= */

  let lastT = performance.now();
  let saveTimer = 0, stepTimer = 0, lpServedCheck = 0;
  let paused = false;

  function update(dt) {
    world.time += dt;
    obstaclesCache = obstacles();
    const blocked = uiBlocking() || document.hidden;
    const chef = world.chef;

    // chef movement
    let mv = blocked ? { dx: 0, dy: 0, mag: 0 } : inputVector();
    if (rush.active && rush.phase === 'countdown') mv = { dx: 0, dy: 0, mag: 0 };
    const speed = chef.speed * (turboActive() ? 1.5 : 1);
    const mag = Math.min(1, Math.sqrt(mv.dx * mv.dx + mv.dy * mv.dy));
    chef.moving = mag > 0.08;
    if (chef.moving) {
      const px = chef.x, py = chef.y;
      moveEntity(chef, mv.dx * speed * dt, mv.dy * speed * dt, chef.r);
      chef.walk += dt * 12 * Math.max(0.4, mag);
      if (Math.abs(mv.dx) > 0.1) chef.face = mv.dx > 0 ? 1 : -1;
      stepTimer -= dt;
      if (stepTimer <= 0 && (chef.x !== px || chef.y !== py)) { stepTimer = 0.3; Audio.play('step'); }
    }

    const rushFrozen = rush.active && rush.phase === 'countdown';
    if (!blocked) updateRush(dt);
    const simRunning = !blocked && !rushFrozen && !(rush.phase === 'done' && modalOpen('rush-result-modal'));
    if (simRunning) {
      updateStations(dt);
      updateChefActions(dt);
      updateCustomers(dt);
      updateStaff(dt);
      updatePiles(dt);
      updatePads(dt);
      // combo timers
      if (combo.timer > 0) { combo.timer -= dt; if (combo.timer <= 0) combo.count = 0; }
      if (combo.fever > 0) combo.fever -= dt;
    }

    // fx always animate
    world.particles.forEach(function (p) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; });
    world.particles = world.particles.filter(function (p) { return p.t < p.life; });
    world.confetti.forEach(function (c) { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 380 * dt; c.vx *= 0.98; c.rot += c.vr * dt; });
    world.confetti = world.confetti.filter(function (c) { return c.t < c.life; });
    world.floaters.forEach(function (f) { f.t += dt; });
    world.floaters = world.floaters.filter(function (f) { return f.t < f.life; });
    world.flyers.forEach(function (f) { f.t += dt; });
    world.flyers = world.flyers.filter(function (f) { return f.t < f.dur; });
    world.shake = Math.max(0, world.shake - dt);

    if (!world.daily) {
      updateInvestor(dt);
      // revenue rate EMA (per second)
      rateTimer += dt;
      if (rateTimer >= 5) {
        const inst = rateAccum / rateTimer;
        state.rate = state.rate > 0 ? state.rate * 0.7 + inst * 0.3 : inst;
        rateAccum = 0; rateTimer = 0;
      }
      // league points for served milestones (every 10 orders = 5 LP)
      const steps = Math.floor(state.stats.served / 10);
      if (steps > state.lp.servedSteps) { awardLP((steps - state.lp.servedSteps) * 5); state.lp.servedSteps = steps; }
      flushLP(dt);
    }
    updateCamera(dt);
    renderHud(false);
    updateRushHud();

    saveTimer += dt;
    if (saveTimer > 5) { saveTimer = 0; save(); }
  }

  function frame(now) {
    let dt = (now - lastT) / 1000;
    lastT = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);
    try { update(dt); render(dt); } catch (e) { if (!frame.errored) { frame.errored = true; console.error(e); } }
    requestAnimationFrame(frame);
  }

  /* ======================= Boot ======================= */

  function boot() {
    cacheEls();
    const hadSave = load();
    Audio.setMuted(!!state.muted);
    buildWorld();
    bindInput(canvas);
    bindUI();
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    if (window.ResizeObserver) { try { new ResizeObserver(resize).observe($('stage')); } catch (e) {} }

    initSocial(); // BEFORE ads: the browser consent prompt can hold Ads.init until the player answers
    if (Ads && Ads.init) Ads.init().catch(function () {});

    if (hadSave) checkOffline();
    save();
    renderHud(true);
    lastT = performance.now();
    requestAnimationFrame(frame);

    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) save();
      else { lastT = performance.now(); if (!world.daily && !modalOpen('offline-modal')) checkOffline(); }
    });

    // Debug/testing hooks (no gameplay effect)
    window.BistroEmpire = {
      state: function () { return state; },
      world: function () { return world; },
      rush: function () { return rush; },
      social: function () { return social; },
      giveCash: function (n) { state.cash += n; },
      teleport: function (x, y) { world.chef.x = x; world.chef.y = y; },
      pads: function () { return world.pads.filter(function (p) { return p.visible; }).map(function (p) { return { id: p.id, x: p.x, y: p.y, cost: padCost(p), paid: finite(state.padPaid[p.id]) }; }); },
      view: function () { return { vw: vw, vh: vh, scale: scale, cam: { x: cam.x, y: cam.y }, dpr: dpr, is3D: !!(renderer3d && renderer3d.isWebGL()) }; },
      unlockAll: function () { PADS.forEach(function (p) { state.unlocked[p.id] = true; }); syncUnlocks(); },
      save: save
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
