/* Prism Sort — core game: hex color-stack puzzle with auto-merge chain reactions.
 * Self-contained (no dependencies). Uses PrismAudio and AdManager globals.
 */
(function () {
  'use strict';

  var SAVE_KEY = 'prismSortSave.v1';
  var CLEAR_AT = 10;
  var UNDO_COST = 60;
  var SHUFFLE_COST = 40;

  // Original palette; each color also has a distinct symbol (color-blind friendly).
  var COLORS = [
    { name: 'Coral',  base: '#ff5a6e', light: '#ff9aa8', dark: '#b8283c', sym: 'circle' },
    { name: 'Amber',  base: '#ffb02e', light: '#ffd98a', dark: '#b86f00', sym: 'triangle' },
    { name: 'Lime',   base: '#6fdc3c', light: '#b6f59a', dark: '#3a8f16', sym: 'square' },
    { name: 'Teal',   base: '#1fd1c1', light: '#8ff0e7', dark: '#0b847a', sym: 'diamond' },
    { name: 'Sky',    base: '#3d9bff', light: '#9cccff', dark: '#1a5fb4', sym: 'star' },
    { name: 'Violet', base: '#a66bff', light: '#d0b3ff', dark: '#6532b8', sym: 'plus' },
    { name: 'Pink',   base: '#ff5fc8', light: '#ffb0e4', dark: '#b0257f', sym: 'cross' },
    { name: 'Pearl',  base: '#e8e6f5', light: '#ffffff', dark: '#8d89ad', sym: 'ring' }
  ];
  var DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  function $(id) { return document.getElementById(id); }
  function key(q, r) { return q + ',' + r; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeInOutQuad(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function easeOutBack(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function todayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function yesterdayStr() { var d = new Date(); d.setDate(d.getDate() - 1); return todayStr(d); }
  function hexCells(radius) {
    var out = [];
    for (var q = -radius; q <= radius; q++) {
      for (var r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) out.push([q, r]);
    }
    return out;
  }
  function hexDist(a, b) { return (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[0] + a[1] - b[0] - b[1])) / 2; }

  var audio = window.PrismAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var ads = window.AdManager;

  // ------------------------------------------------------------ persistence
  var defaultSave = {
    coins: 120,
    level: 1,
    bestLevel: 1,
    endlessBest: 0,
    settings: { sound: true, haptics: true },
    daily: { last: '', streak: 0 },
    tutorialDone: false,
    stats: { clears: 0 },
    run: null
  };
  var save = loadSave();

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        var out = clone(defaultSave);
        Object.keys(s).forEach(function (k) { out[k] = s[k]; });
        out.settings = Object.assign({}, defaultSave.settings, s.settings || {});
        out.daily = Object.assign({}, defaultSave.daily, s.daily || {});
        out.stats = Object.assign({}, defaultSave.stats, s.stats || {});
        return out;
      }
    } catch (e) {}
    return clone(defaultSave);
  }
  var saveTimer = null;
  function persist() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () {
      saveTimer = null;
      try {
        save.run = (G && screen === 'game' && !G.over && !G.won) ? snapshotRun() : (G && screen !== 'game' ? save.run : null);
        localStorage.setItem(SAVE_KEY, JSON.stringify(save));
      } catch (e) {}
    }, 120);
  }
  function haptic(pattern) {
    if (!save.settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  // ------------------------------------------------------------ level design
  function levelConfig(n) {
    var radius = n >= 12 ? 3 : 2;
    var colors = Math.min(COLORS.length, 3 + Math.floor((n - 1) / 3));
    var locked = n < 3 ? 0 : Math.min(radius === 2 ? 6 : 10, 1 + Math.floor((n - 2) / 2));
    var target = Math.min(45, 4 + Math.floor((n - 1) * 1.1));
    var prefill = n < 2 ? 4 : Math.min(radius === 2 ? 7 : 12, 4 + Math.floor(n / 4));
    return { level: n, radius: radius, colors: colors, locked: locked, target: target, prefill: prefill, mixedChance: clamp((n - 4) * 0.03, 0, 0.35) };
  }
  function utcToday() { return new Date().toISOString().slice(0, 10); }
  // Daily Challenge: same config + same seeded RNG (board prefill and every tray piece) for everyone on a UTC date.
  function dailyConfig(mod) {
    var cfg = { level: 0, radius: 3, colors: 5, locked: 4, target: 16, prefill: 7, mixedChance: 0.2 };
    if (mod === 'Extra locked cells') cfg.locked = 8;
    else if (mod === 'One extra color') cfg.colors = 6;
    else if (mod === 'Combo rush') cfg.mixedChance = 0.08;
    else if (mod === 'Tight board') { cfg.radius = 2; cfg.locked = 5; cfg.prefill = 6; cfg.target = 12; }
    return cfg;
  }
  function endlessConfig(clears) {
    var tier = Math.floor(clears / 8);
    return { level: 0, radius: 3, colors: Math.min(COLORS.length, 4 + Math.floor(tier / 2)), locked: Math.min(8, tier), target: 0, prefill: 6, mixedChance: clamp(0.1 + tier * 0.02, 0, 0.35) };
  }

  // ------------------------------------------------------------ game state
  var G = null;
  var screen = 'home';

  var pendingSeed = null, pendingDaily = null;
  function newRun(mode, level, resume) {
    if (resume && save.run && save.run.mode === mode && save.run.cells && (mode !== 'daily' || save.run.dailyDate === utcToday())) {
      G = save.run;
      if (!G.cfg) G.cfg = mode === 'endless' ? endlessConfig(0) : mode === 'daily' ? dailyConfig(G.dailyMod) : levelConfig(G.level);
    } else {
      var cfg = mode === 'endless' ? endlessConfig(0) : mode === 'daily' ? dailyConfig(pendingDaily && pendingDaily.modifier) : levelConfig(level);
      G = {
        mode: mode, level: level, cfg: cfg,
        cells: {}, tray: [null, null, null], temp: null, tempUnlocked: false,
        score: 0, clears: 0, moves: 0, coinsEarned: 0,
        rngState: pendingSeed != null ? (pendingSeed | 0) : (((Date.now() & 0xffffffff) ^ (level * 7919)) | 0),
        dailyDate: mode === 'daily' && pendingDaily ? pendingDaily.date : null,
        dailyMod: mode === 'daily' && pendingDaily ? pendingDaily.modifier : null,
        over: false, won: false, revived: false,
        tutorial: mode === 'levels' && level === 1 && !save.tutorialDone,
        trayGen: 0, streak: 0, endlessLockedTier: 0, endlessColors: 4
      };
      buildBoard(cfg);
      fillTray();
    }
    G.undo = null;
    resetVisuals();
    updateHud();
    persist();
  }

  function rnd() {
    G.rngState = (G.rngState + 0x6D2B79F5) | 0;
    var t = G.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ri(n) { return Math.floor(rnd() * n); }
  function shuffleArr(a) { for (var i = a.length - 1; i > 0; i--) { var j = ri(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function buildBoard(cfg) {
    var list = hexCells(cfg.radius);
    G.cells = {};
    list.forEach(function (c) { G.cells[key(c[0], c[1])] = { q: c[0], r: c[1], locked: false, stack: [] }; });
    var outer = list.filter(function (c) { return hexDist(c, [0, 0]) === cfg.radius; });
    var inner = list.filter(function (c) { var d = hexDist(c, [0, 0]); return d > 0 && d < cfg.radius; });
    shuffleArr(outer); shuffleArr(inner);
    var pool = outer.concat(inner);
    for (var i = 0; i < cfg.locked && i < pool.length; i++) G.cells[key(pool[i][0], pool[i][1])].locked = true;
    var open = list.filter(function (c) { return !G.cells[key(c[0], c[1])].locked; });
    shuffleArr(open);
    for (var j = 0; j < cfg.prefill && j < open.length - 4; j++) {
      var cell = G.cells[key(open[j][0], open[j][1])];
      var h = 2 + ri(4);
      var col = ri(cfg.colors);
      for (var k = 0; k < h; k++) cell.stack.push(col);
      if (rnd() < 0.35 && h >= 3) {
        var col2 = ri(cfg.colors);
        var split = 1 + ri(2);
        for (var m = 0; m < split; m++) cell.stack[m] = col2;
      }
    }
  }

  function currentColors() {
    if (G.mode === 'endless') return endlessConfig(G.clears).colors;
    return G.cfg.colors;
  }

  function makePiece() {
    var nc = currentColors();
    var tops = [];
    Object.keys(G.cells).forEach(function (k) { var s = G.cells[k].stack; if (s.length) tops.push(s[s.length - 1]); });
    tops = tops.filter(function (t) { return t < nc; });
    var color = (tops.length && rnd() < 0.6) ? tops[ri(tops.length)] : ri(nc);
    var h = 1 + ri(5);
    if (rnd() < 0.25) h = 2 + ri(3);
    var tiles = [];
    for (var i = 0; i < h; i++) tiles.push(color);
    var mixed = G.mode === 'endless' ? endlessConfig(G.clears).mixedChance : G.cfg.mixedChance;
    if (h >= 3 && rnd() < mixed && nc > 1) {
      var other = ri(nc), guard = 0;
      while (other === color && guard++ < 10) other = ri(nc);
      var bottom = 1 + ri(h - 2);
      for (var b = 0; b < bottom; b++) tiles[b] = other;
    }
    return tiles;
  }
  function fillTray() {
    G.tray = [makePiece(), makePiece(), makePiece()];
    G.trayGen++;
  }

  function snapshotRun() { var s = clone(G); delete s.undo; return s; }

  // ------------------------------------------------------------ rules
  function cellAt(q, r) { return G.cells[key(q, r)] || null; }
  function neighborsOf(cell) {
    var out = [];
    for (var i = 0; i < DIRS.length; i++) {
      var n = cellAt(cell.q + DIRS[i][0], cell.r + DIRS[i][1]);
      if (n) out.push(n);
    }
    return out;
  }
  function topRun(stack) {
    if (!stack.length) return { color: -1, count: 0 };
    var c = stack[stack.length - 1], n = 0;
    for (var i = stack.length - 1; i >= 0 && stack[i] === c; i--) n++;
    return { color: c, count: n };
  }
  function isOpen(cell) { return !!cell && !cell.locked && cell.stack.length === 0; }
  function emptyOpenCells() {
    return Object.keys(G.cells).filter(function (k) { return isOpen(G.cells[k]); }).map(function (k) { return G.cells[k]; });
  }
  function lockedCells() {
    return Object.keys(G.cells).filter(function (k) { return G.cells[k].locked; }).map(function (k) { return G.cells[k]; });
  }

  function isStuck() {
    if (emptyOpenCells().length > 0) return false;
    var trayLeft = G.tray.some(function (p) { return p && p.length; });
    // Board full. Parking a tray piece in an empty temp slot is legal, but only if there is a tray piece.
    if (G.tempUnlocked && !G.temp && trayLeft) return false;
    return true;
  }

  // Resolve merges & shatters after a placement. Mutates G. Returns animation steps.
  function resolve(placedCell) {
    var steps = [];
    var active = [placedCell];
    var combo = 0;
    var guard = 0;
    while (guard++ < 80) {
      // 1) Active cells pull matching top runs from neighbors.
      var pulled = false;
      for (var ai = active.length - 1; ai >= 0 && !pulled; ai--) {
        var A = active[ai];
        if (!A.stack.length) continue;
        var ta = topRun(A.stack);
        var ns = neighborsOf(A).filter(function (n) { return n.stack.length && topRun(n.stack).color === ta.color; });
        if (!ns.length) continue;
        ns.sort(function (a, b) { return topRun(b.stack).count - topRun(a.stack).count; });
        ns.forEach(function (n) {
          var tn = topRun(n.stack);
          var moved = n.stack.splice(n.stack.length - tn.count, tn.count);
          A.stack = A.stack.concat(moved);
          steps.push({ type: 'move', from: key(n.q, n.r), to: key(A.q, A.r), color: ta.color, count: tn.count });
          if (active.indexOf(n) < 0) active.push(n);
        });
        pulled = true;
      }
      if (pulled) continue;

      // 2) Any other adjacent matching pair (e.g. revealed after a shatter)?
      var pair = findAnyMatchingPair(active);
      if (pair) {
        var src = pair.src, dst = pair.dst;
        var ts = topRun(src.stack);
        var mv = src.stack.splice(src.stack.length - ts.count, ts.count);
        dst.stack = dst.stack.concat(mv);
        steps.push({ type: 'move', from: key(src.q, src.r), to: key(dst.q, dst.r), color: ts.color, count: ts.count });
        active = [dst, src];
        continue;
      }

      // 3) Shatter cells whose top run reached CLEAR_AT.
      var toClear = Object.keys(G.cells).map(function (k) { return G.cells[k]; }).filter(function (c) {
        return c.stack.length && topRun(c.stack).count >= CLEAR_AT;
      });
      if (toClear.length) {
        toClear.forEach(function (c) {
          combo++;
          var tr = topRun(c.stack);
          c.stack.splice(c.stack.length - tr.count, tr.count);
          var unlocked = [];
          neighborsOf(c).forEach(function (n) { if (n.locked) { n.locked = false; unlocked.push(key(n.q, n.r)); } });
          steps.push({ type: 'clear', at: key(c.q, c.r), color: tr.color, count: tr.count, combo: combo, unlocked: unlocked });
          if (active.indexOf(c) < 0) active.push(c);
          neighborsOf(c).forEach(function (n) { if (active.indexOf(n) < 0) active.push(n); });
        });
        continue;
      }
      break;
    }
    return steps;
  }

  function findAnyMatchingPair(active) {
    var keys = Object.keys(G.cells);
    for (var i = 0; i < keys.length; i++) {
      var c = G.cells[keys[i]];
      if (!c.stack.length) continue;
      var tc = topRun(c.stack);
      var ns = neighborsOf(c).filter(function (n) { return n.stack.length && topRun(n.stack).color === tc.color; });
      if (!ns.length) continue;
      var group = [c].concat(ns);
      group.sort(function (a, b) {
        var d = topRun(b.stack).count - topRun(a.stack).count;
        if (d) return d;
        var aa = active.indexOf(a) >= 0 ? 1 : 0, bb = active.indexOf(b) >= 0 ? 1 : 0;
        if (aa !== bb) return bb - aa;
        return b.stack.length - a.stack.length;
      });
      var dst = group[0];
      var src = dst === c ? group[1] : c;
      return { src: src, dst: dst };
    }
    return null;
  }

  // ------------------------------------------------------------ visuals state
  var canvas, fxCanvas, ctx2d, r3d = null, DPR = 1, VW = 0, VH = 0;
  var layout = { size: 30, cx: 0, cy: 0, trayY: 0, traySlots: [], tempSlot: null, th: 8, trayH: 100, boardBottom: 0, traySize: 24 };
  var V = null;

  function resetVisuals() {
    V = {
      cells: clone(G.cells), tray: clone(G.tray), temp: clone(G.temp),
      flying: [], particles: [], popups: [], rings: [],
      shake: 0, busy: false, drag: null, hover: null, trayAnim: 0, flash: 0,
      unlockPick: false, cellPulse: {}, lastNow: 0
    };
    computeLayout();
  }
  function syncVisuals() { V.cells = clone(G.cells); V.tray = clone(G.tray); V.temp = clone(G.temp); V.flying = []; }

  function hexToPixel(q, r, size) { return { x: size * Math.sqrt(3) * (q + r / 2), y: size * 1.5 * r }; }

  function computeLayout() {
    if (!canvas || !G || !ctx2d) return;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    VW = rect.width; VH = rect.height;
    DPR = Math.min(window.devicePixelRatio || 1, 3);
    if (r3d && r3d.is3D) {
      if (fxCanvas) {
        fxCanvas.width = Math.round(VW * DPR);
        fxCanvas.height = Math.round(VH * DPR);
        ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0);
      }
      var radius3d = G.cfg.radius || 2;
      r3d.setBoardRadius(radius3d);
      r3d.resize(VW, VH);
      layout.size = Math.max(18, Math.min(VW, VH) * 0.085);
      layout.th = Math.max(4, layout.size * 0.24);
      layout.cx = VW / 2;
      layout.cy = VH * 0.42;
      layout.boardBottom = r3d.boardBottomPx || VH * 0.74;
      layout.trayH = VH - layout.boardBottom;
      layout.trayY = layout.boardBottom + layout.trayH * 0.5;
      layout.traySlots = [r3d.getTrayScreenPos(0), r3d.getTrayScreenPos(1), r3d.getTrayScreenPos(2)];
      layout.tempSlot = r3d.getTrayScreenPos('temp');
      layout.traySize = layout.size * 0.9;
      return;
    }
    canvas.width = Math.round(VW * DPR); canvas.height = Math.round(VH * DPR);
    ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0);
    var radius = G.cfg.radius || 2;
    var trayH = clamp(VH * 0.21, 86, 150);
    var boardH = VH - trayH;
    var headroom = 2.2;
    var sizeW = (VW - 14) / (Math.sqrt(3) * (2 * radius + 1));
    var sizeH = (boardH - 6) / (3 * radius + 2 + headroom);
    var size = Math.max(10, Math.min(sizeW, sizeH, 58));
    layout.size = size;
    layout.th = Math.max(3.5, size * 0.27);
    layout.cx = VW / 2;
    var bottomExtent = size * 1.5 * radius + size;
    var topExtent = size * 1.5 * radius + size + headroom * size;
    layout.cy = (topExtent + (boardH - bottomExtent)) / 2;
    layout.trayY = boardH + trayH * 0.52;
    layout.trayH = trayH;
    layout.boardBottom = boardH;
    var usable = VW - Math.min(70, VW * 0.16);
    var slotW = usable / 3.2;
    layout.traySlots = [];
    for (var i = 0; i < 3; i++) layout.traySlots.push({ x: usable / 2 + (i - 1) * slotW, y: layout.trayY });
    layout.traySize = Math.min(size * 0.92, slotW * 0.37);
    layout.tempSlot = { x: VW - layout.traySize * 1.15 - 10, y: layout.trayY };
  }

  function cellCenter(k) {
    var c = G.cells[k] || V.cells[k];
    if (r3d && r3d.is3D && c) {
      var len = (V && V.cells && V.cells[k]) ? V.cells[k].stack.length : 0;
      return r3d.projectCell(c.q, c.r, len);
    }
    var p = hexToPixel(c.q, c.r, layout.size);
    return { x: layout.cx + p.x, y: layout.cy + p.y };
  }

  // ------------------------------------------------------------ animation
  function runSteps(steps, onDone) {
    V.busy = true;
    var i = 0;
    function next() {
      if (!steps || i >= steps.length) { V.busy = false; syncVisuals(); if (onDone) onDone(); return; }
      var s = steps[i++];
      if (s.type === 'move') animateMove(s, next);
      else if (s.type === 'clear') animateClear(s, next);
      else next();
    }
    next();
  }

  function animateMove(s, done) {
    var fromV = V.cells[s.from], toV = V.cells[s.to];
    var srcTop = fromV.stack.length;
    var count = Math.min(s.count, srcTop);
    var dstBase = toV.stack.length;
    fromV.stack.splice(fromV.stack.length - count, count);
    var fc = cellCenter(s.from), tc = cellCenter(s.to);
    var per = Math.min(70, 260 / Math.max(1, count));
    var dur = 240;
    var startT = performance.now();
    for (var i = 0; i < count; i++) {
      V.flying.push({
        color: s.color,
        fq: fromV.q, fr: fromV.r, fIdx: srcTop - 1 - i,
        tq: toV.q, tr: toV.r, tIdx: dstBase + i,
        sx: fc.x, sy: fc.y - (srcTop - 1 - i) * layout.th,
        tx: tc.x, ty: tc.y - (dstBase + i + 1) * layout.th + layout.th * 0.15,
        delay: i * per, dur: dur, start: startT, landed: false, to: s.to, order: i
      });
    }
    audio.play('fly', count);
    var total = Math.max(0, count - 1) * per + dur;
    setTimeout(function () {
      V.flying.forEach(function (f) { if (!f.landed && f.to === s.to && f.start === startT) landedTile(f); });
      V.flying = V.flying.filter(function (f) { return !f.landed; });
      done();
    }, total + 30);
  }
  function landedTile(f) {
    if (f.landed) return;
    f.landed = true;
    V.cells[f.to].stack.push(f.color);
    V.cellPulse[f.to] = performance.now();
    audio.play('land', f.order);
  }

  function burst(x, y, color, n, spread) {
    for (var j = 0; j < n; j++) {
      var ang = Math.random() * Math.PI * 2, sp = 60 + Math.random() * (spread || 240);
      V.particles.push({
        x: x + (Math.random() - 0.5) * layout.size, y: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 120,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
        size: layout.size * (0.12 + Math.random() * 0.2),
        color: color, life: 0, max: 0.6 + Math.random() * 0.5, shape: Math.random() < 0.5 ? 'hex' : 'rect'
      });
    }
  }

  function animateClear(s, done) {
    var c = V.cells[s.at];
    var tr = topRun(c.stack);
    var n = Math.min(tr.count, s.count);
    var base = c.stack.length - n;
    c.stack.splice(base, n);
    var cc = (r3d && r3d.is3D) ? r3d.projectCell(c.q, c.r, base + n * 0.7) : cellCenter(s.at);
    var col = COLORS[s.color] || COLORS[0];
    if (r3d && r3d.is3D) {
      r3d.spawnShatter(c.q, c.r, base, n, s.color);
    } else {
      for (var i = 0; i < n; i++) {
        var y = cc.y - (base + i + 1) * layout.th;
        burst(cc.x, y, i % 2 ? col.light : col.base, 5);
      }
      V.rings.push({ x: cc.x, y: cc.y - (base + n / 2) * layout.th, r: layout.size * 0.4, life: 0, max: 0.45, color: col.light });
    }
    V.shake = Math.min(16, 6 + s.combo * 2.5);
    V.flash = 0.25;

    var mult = s.combo;
    var gained = s.count * 10 * mult;
    G.score += gained;
    G.clears++;
    save.stats.clears = (save.stats.clears || 0) + 1;
    var coinGain = s.combo >= 2 ? s.combo : 0;
    if (coinGain) { save.coins += coinGain; G.coinsEarned += coinGain; }
    V.popups.push({ x: cc.x, y: cc.y - (base + n) * layout.th - layout.size * 0.6, text: '+' + gained, life: 0, max: 1.0, color: '#ffffff', size: 20 });
    if (s.combo >= 2) V.popups.push({ x: cc.x, y: cc.y - (base + n) * layout.th - layout.size * 1.5, text: 'COMBO x' + s.combo + '  +' + coinGain + ' coins', life: 0, max: 1.2, color: '#ffd24d', size: 20 });
    audio.play('shatter', s.combo);
    haptic(s.combo >= 2 ? [25, 30, 40] : 30);
    showCombo(s.combo);

    s.unlocked.forEach(function (k, idx) {
      if (V.cells[k]) {
        V.cells[k].locked = false;
        if (r3d && r3d.is3D) r3d.spawnUnlockBurst(V.cells[k].q, V.cells[k].r);
      }
      var uc = cellCenter(k);
      if (!(r3d && r3d.is3D)) V.rings.push({ x: uc.x, y: uc.y, r: layout.size * 0.3, life: 0, max: 0.6, color: '#9dffcf' });
      V.popups.push({ x: uc.x, y: uc.y - 24, text: 'UNLOCKED', life: 0, max: 1.1, color: '#1ecdb9', size: 14 });
      setTimeout(function () { audio.play('unlockCell'); }, 120 + idx * 60);
    });
    updateHud();
    setTimeout(done, 340);
  }

  var comboTimer = null;
  function showCombo(cmb) {
    var el = $('combo-badge');
    if (cmb < 2) return;
    el.textContent = 'COMBO x' + cmb;
    el.classList.remove('hidden');
    clearTimeout(comboTimer);
    comboTimer = setTimeout(function () { el.classList.add('hidden'); }, 1400);
  }

  // ------------------------------------------------------------ placement
  function placePiece(source, targetKey) {
    var piece = source.kind === 'tray' ? G.tray[source.index] : G.temp;
    var cell = G.cells[targetKey];
    if (!piece || !piece.length || !isOpen(cell)) return false;
    G.undo = snapshotRun();
    cell.stack = piece.slice();
    if (source.kind === 'tray') G.tray[source.index] = null; else G.temp = null;
    G.moves++;
    V.cells[targetKey].stack = piece.slice();
    if (source.kind === 'tray') V.tray[source.index] = null; else V.temp = null;
    V.cellPulse[targetKey] = performance.now();
    audio.play('place');
    haptic(12);

    var beforeColors = currentColors();
    var steps = resolve(cell);
    var clearedNow = steps.some(function (s) { return s.type === 'clear'; });
    G.streak = clearedNow ? G.streak + 1 : 0;
    updateHud();
    runSteps(steps, function () { afterResolve(beforeColors); });
    return true;
  }

  function endlessProgression() {
    // Endless: every 8 shatters, lock one random empty cell if there is plenty of room.
    var tier = Math.floor(G.clears / 8);
    if (tier > G.endlessLockedTier) {
      G.endlessLockedTier = tier;
      var empties = emptyOpenCells();
      if (lockedCells().length < 8 && empties.length > 8) {
        var c = empties[ri(empties.length)];
        c.locked = true;
        V.cells[key(c.q, c.r)].locked = true;
        toast('A cell got blocked! Shatter next to it to free it.');
      }
    }
  }

  function afterResolve(beforeColors) {
    if (G.tray.every(function (p) { return !p; })) {
      fillTray();
      V.tray = clone(G.tray);
      V.trayAnim = performance.now();
      audio.play('refill');
    }
    if (G.mode === 'endless' || G.mode === 'daily') {
      var nowC = currentColors();
      if (nowC > beforeColors) { toast('New color unlocked: ' + COLORS[nowC - 1].name + '!'); audio.play('newColor'); }
      if (G.mode === 'endless') {
        endlessProgression();
        if (G.score > save.endlessBest) save.endlessBest = G.score;
      }
    }
    if (G.tutorial) {
      if (G.clears > 0 || G.moves >= 4) { G.tutorial = false; save.tutorialDone = true; hideHint(); }
    }
    updateHud();
    if (G.mode === 'levels' && G.clears >= G.cfg.target) { levelComplete(); persist(); return; }
    if (G.mode === 'daily' && G.clears >= G.cfg.target) { dailyComplete(); persist(); return; }
    if (isStuck()) { gameOver(); persist(); return; }
    persist();
  }

  function parkInTemp(source) {
    if (source.kind !== 'tray') return false;
    if (!G.tempUnlocked || G.temp) return false;
    var piece = G.tray[source.index];
    if (!piece) return false;
    G.undo = snapshotRun();
    G.temp = piece; G.tray[source.index] = null;
    V.temp = clone(piece); V.tray[source.index] = null;
    G.moves++;
    audio.play('place'); haptic(10);
    if (G.tray.every(function (p) { return !p; })) { fillTray(); V.tray = clone(G.tray); V.trayAnim = performance.now(); audio.play('refill'); }
    updateHud();
    persist();
    return true;
  }

  // ------------------------------------------------------------ boosters
  function canUndo() { return !!G && !!G.undo && !V.busy && !G.over && !G.won; }
  function doUndo() {
    if (!G.undo) return;
    var u = G.undo;
    G = u; G.undo = null;
    resetVisuals();
    audio.play('reward'); haptic(15);
    toast('Move undone');
    updateHud(); persist();
  }
  function doShuffle() {
    G.undo = snapshotRun();
    fillTray();
    V.tray = clone(G.tray); V.trayAnim = performance.now();
    audio.play('reward'); haptic(15);
    toast('Tray shuffled');
    updateHud(); persist();
  }
  function unlockTemp() {
    G.tempUnlocked = true;
    audio.play('reward'); haptic(20);
    toast('Extra Temp Slot unlocked! Park a tray stack there.');
    updateHud(); persist();
  }
  function clearBlockedCell(k) {
    var c = G.cells[k];
    if (!c) return;
    G.undo = snapshotRun();
    var wasLocked = c.locked;
    c.locked = false;
    var col = c.stack.length ? c.stack[c.stack.length - 1] : 3;
    c.stack = [];
    var cc = cellCenter(k);
    burst(cc.x, cc.y - layout.th, wasLocked ? '#c9c4ee' : COLORS[col].base, 26);
    V.cells[k] = clone(c);
    V.unlockPick = false;
    hideHint();
    audio.play('shatter', 1); haptic(30);
    toast(wasLocked ? 'Blocked cell unlocked!' : 'Cell cleared!');
    updateHud(); persist();
  }
  function revive() {
    var filled = Object.keys(G.cells).map(function (k) { return G.cells[k]; }).filter(function (c) { return c.stack.length; });
    filled.sort(function (a, b) { return a.stack.length - b.stack.length; });
    var victims = filled.slice(0, 3);
    if (victims.length < 3) lockedCells().slice(0, 3 - victims.length).forEach(function (c) { c.locked = false; });
    victims.forEach(function (c, i) {
      setTimeout(function () {
        var k = key(c.q, c.r);
        var cc = cellCenter(k);
        var col = c.stack.length ? c.stack[c.stack.length - 1] : 0;
        c.stack = [];
        if (V.cells[k]) V.cells[k].stack = [];
        burst(cc.x, cc.y, COLORS[col].base, 24);
        audio.play('shatter', i + 1);
      }, i * 180);
    });
    G.over = false; G.revived = true; G.undo = null;
    hideOverlay('game-over');
    audio.play('reward'); haptic([20, 40, 20]);
    toast('Revived!');
    updateHud(); persist();
  }

  // ------------------------------------------------------------ flow
  function levelComplete() {
    G.won = true;
    var stars = G.moves <= G.cfg.target * 2.5 ? 3 : (G.moves <= G.cfg.target * 4 ? 2 : 1);
    var coins = 25 + Math.min(50, G.level * 2) + stars * 5;
    save.coins += coins;
    if (G.level + 1 > save.bestLevel) save.bestLevel = G.level + 1;
    if (save.level < G.level + 1) save.level = G.level + 1;
    $('lc-stars').textContent = '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars);
    $('lc-title').textContent = 'Level ' + G.level + ' Complete!';
    var prevColors = G.cfg.colors;
    var nextColors = levelConfig(G.level + 1).colors;
    var extra = nextColors > prevColors ? ' · New color next: ' + COLORS[nextColors - 1].name : '';
    if (G.level + 1 === 12 && G.cfg.radius === 2) extra += ' · Bigger board next!';
    $('lc-sub').textContent = G.clears + ' prisms shattered in ' + G.moves + ' moves · Score ' + G.score + extra;
    $('lc-coins').textContent = coins;
    var dbl = $('btn-double-reward');
    dbl.disabled = false;
    dbl.innerHTML = '<span class="ad-ico">▶</span> Double coins (watch video)';
    dbl.dataset.coins = String(coins);
    $('btn-lc-share').classList.remove('hidden');
    if (social) {
      try {
        var lr = social.reportScore({ mode: 'level', level: G.level, score: G.score, levelCleared: true });
        $('lc-sub').textContent += ' · +' + lr.points + ' league pts (#' + lr.rankAfter + ')';
      } catch (e) {}
    }
    showOverlay('level-complete');
    audio.play('levelUp'); haptic([30, 50, 30, 50, 60]);
    confetti();
    persist();
  }
  function confetti() {
    for (var j = 0; j < 80; j++) {
      V.particles.push({ x: Math.random() * VW, y: -10 - Math.random() * 100, vx: (Math.random() - 0.5) * 80, vy: 120 + Math.random() * 200, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, size: 4 + Math.random() * 6, color: COLORS[j % COLORS.length].base, life: 0, max: 2.2, shape: 'rect', confetti: true });
    }
  }

  function gameOver() {
    G.over = true;
    var daily = G.mode === 'daily';
    $('btn-go-share').classList.toggle('hidden', !(G.mode === 'endless' || daily));
    $('btn-go-league').classList.toggle('hidden', !daily);
    if (G.mode === 'endless') {
      if (G.score > save.endlessBest) save.endlessBest = G.score;
      $('go-title').textContent = 'Endless Run Over';
      $('go-sub').textContent = G.score >= save.endlessBest ? 'New best score!' : 'Best: ' + save.endlessBest;
      if (social) { try { var er = social.reportScore({ mode: 'endless', score: G.score }); $('go-sub').textContent += ' · +' + er.points + ' league pts (#' + er.rankAfter + ')'; } catch (e) {} }
    } else if (daily) {
      var dres = null;
      if (social) { try { dres = social.completeDaily(G.score); } catch (e) {} }
      $('go-title').textContent = 'Daily Challenge Over';
      $('go-sub').textContent = 'Daily ' + (G.dailyDate || '') + ' · ' + G.clears + '/' + G.cfg.target + ' shattered' + (dres ? ' · Best today ' + dres.best : '');
      save.run = null;
    } else {
      $('go-title').textContent = 'Board Full!';
      $('go-sub').textContent = 'No room left for your stacks. Level ' + G.level + ' · ' + G.clears + '/' + G.cfg.target + ' shattered';
    }
    $('go-score').textContent = 'Score ' + G.score;
    $('btn-revive').classList.toggle('hidden', !!G.revived || daily);
    showOverlay('game-over');
    audio.play('gameOver'); haptic([60, 40, 80]);
    persist();
  }

  async function goNextLevel() {
    var completed = G.level;
    hideOverlay('level-complete');
    if (ads) { try { await ads.maybeShowInterstitial({ placement: 'between_levels', completedLevel: completed }); } catch (e) {} }
    startLevel(completed + 1, false);
  }

  function startLevel(n, resume) {
    hideAllOverlays();
    hideHint();
    screen = 'game';
    newRun('levels', n, resume);
    maybeHint();
  }
  function startEndless(resume) {
    hideAllOverlays();
    hideHint();
    screen = 'game';
    newRun('endless', 0, resume);
  }

  function maybeHint() {
    if (!G) return;
    if (G.tutorial) showHint('Drag a stack from the tray onto an empty hex');
    else if (G.mode === 'levels' && G.level === 3 && lockedCells().length) showHint('🔒 Shatter a stack next to a locked cell to open it', 4000);
    else hideHint();
  }
  var hintTimer = null;
  function showHint(t, ms) {
    var h = $('hint-bubble'); h.textContent = t; h.classList.remove('hidden');
    clearTimeout(hintTimer);
    if (ms) hintTimer = setTimeout(hideHint, ms);
  }
  function hideHint() { $('hint-bubble').classList.add('hidden'); }
  var toastTimer = null;
  function toast(t, ms) {
    var el = $('toast'); el.textContent = t; el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, ms || 1500);
  }

  // ------------------------------------------------------------ HUD / overlays
  function updateHud() {
    $('coin-count').textContent = save.coins;
    updateDailyDot();
    if (!G) return;
    if (G.mode === 'endless') {
      $('level-label').textContent = 'Endless';
      $('goal-text').textContent = 'Best ' + Math.max(save.endlessBest, G.score) + ' · ' + G.clears + ' shattered';
      $('progress-fill').style.width = ((G.clears % 8) / 8 * 100) + '%';
    } else if (G.mode === 'daily') {
      $('level-label').textContent = '📅 Daily';
      $('goal-text').textContent = 'Shatter ' + Math.min(G.clears, G.cfg.target) + ' / ' + G.cfg.target + ' · ' + (G.dailyMod || 'Classic rules');
      $('progress-fill').style.width = clamp(G.clears / G.cfg.target * 100, 0, 100) + '%';
    } else {
      $('level-label').textContent = 'Level ' + G.level;
      $('goal-text').textContent = 'Shatter ' + Math.min(G.clears, G.cfg.target) + ' / ' + G.cfg.target + ' prisms';
      $('progress-fill').style.width = clamp(G.clears / G.cfg.target * 100, 0, 100) + '%';
    }
    $('score-text').textContent = 'Score ' + G.score;
    $('btn-undo').disabled = !G.undo;
    var extraName = $('extra-name');
    extraName.textContent = !G.tempUnlocked ? 'Extra Slot' : 'Clear Cell';
    $('btn-extra').classList.toggle('active', !!G.tempUnlocked);
  }
  function updateDailyDot() {
    $('daily-dot').classList.toggle('hidden', save.daily.last === todayStr());
  }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function hideAllOverlays() {
    ['home-screen', 'level-complete', 'game-over', 'booster-modal', 'extra-modal', 'daily-modal', 'settings-modal', 'how-modal', 'confirm-modal'].forEach(hideOverlay);
  }
  function refreshHome() {
    $('home-best-level').textContent = save.bestLevel;
    $('home-best-endless').textContent = save.endlessBest;
    $('home-coins').textContent = save.coins;
    var resumeLvl = save.run && save.run.mode === 'levels' ? save.run.level : save.level;
    $('home-level-n').textContent = (save.run && save.run.mode === 'levels' ? 'Continue Level ' : 'Level ') + resumeLvl;
    $('home-endless-sub').textContent = save.run && save.run.mode === 'endless' ? 'Continue run' : (save.endlessBest ? 'Best ' + save.endlessBest : 'Beat your best');
    $('coin-count').textContent = save.coins;
    updateDailyDot();
  }
  function goHome() {
    if (G && screen === 'game' && !G.over && !G.won) { try { save.run = snapshotRun(); } catch (e) {} }
    screen = 'home';
    persist();
    refreshHome();
    showOverlay('home-screen');
  }

  // ------------------------------------------------------------ rendering
  function drawHexPath(c, x, y, size) {
    c.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = Math.PI / 180 * (60 * i - 30); // pointy top: vertices at -90, -30, 30, 90, 150, 210
      var px = x + size * Math.cos(a), py = y + size * Math.sin(a);
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
  }
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var rr = clamp((n >> 16) + amt, 0, 255), gg = clamp(((n >> 8) & 255) + amt, 0, 255), bb = clamp((n & 255) + amt, 0, 255);
    return 'rgb(' + rr + ',' + gg + ',' + bb + ')';
  }

  function drawTile(c, x, y, size, th, colorIdx, alpha) {
    var col = COLORS[colorIdx] || COLORS[0];
    c.save();
    if (alpha != null) c.globalAlpha *= alpha;
    var s = size * 0.93;
    var w = Math.sqrt(3) / 2 * s; // half width
    // vertices: top (-90), upper-right (-30), lower-right (30), bottom (90), lower-left (150), upper-left (210)
    var top = [x, y - s], ur = [x + w, y - s / 2], lr = [x + w, y + s / 2], bot = [x, y + s], ll = [x - w, y + s / 2], ul = [x - w, y - s / 2];
    // left side face
    c.beginPath(); c.moveTo(ul[0], ul[1]); c.lineTo(ll[0], ll[1]); c.lineTo(bot[0], bot[1]);
    c.lineTo(bot[0], bot[1] + th); c.lineTo(ll[0], ll[1] + th); c.lineTo(ul[0], ul[1] + th); c.closePath();
    c.fillStyle = col.dark; c.fill();
    // right side face
    c.beginPath(); c.moveTo(bot[0], bot[1]); c.lineTo(lr[0], lr[1]); c.lineTo(ur[0], ur[1]);
    c.lineTo(ur[0], ur[1] + th); c.lineTo(lr[0], lr[1] + th); c.lineTo(bot[0], bot[1] + th); c.closePath();
    c.fillStyle = shade(col.dark, -22); c.fill();
    // top face
    drawHexPath(c, x, y, s);
    var grd = c.createLinearGradient(x - s, y - s, x + s, y + s);
    grd.addColorStop(0, col.light);
    grd.addColorStop(0.45, col.base);
    grd.addColorStop(1, shade(col.base, -25));
    c.fillStyle = grd; c.fill();
    c.lineWidth = Math.max(1, size * 0.05);
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.stroke();
    // glossy highlight
    c.beginPath();
    c.ellipse(x - s * 0.22, y - s * 0.42, s * 0.36, s * 0.14, -0.3, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.30)'; c.fill();
    drawSymbol(c, x, y + s * 0.05, s * 0.3, col.sym);
    c.restore();
  }

  function drawSymbol(c, x, y, r, sym) {
    c.save();
    c.fillStyle = 'rgba(255,255,255,.78)';
    c.beginPath();
    switch (sym) {
      case 'circle': c.arc(x, y, r * 0.8, 0, Math.PI * 2); break;
      case 'triangle': c.moveTo(x, y - r); c.lineTo(x + r * 0.95, y + r * 0.7); c.lineTo(x - r * 0.95, y + r * 0.7); c.closePath(); break;
      case 'square': c.rect(x - r * 0.72, y - r * 0.72, r * 1.44, r * 1.44); break;
      case 'diamond': c.moveTo(x, y - r); c.lineTo(x + r * 0.8, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.8, y); c.closePath(); break;
      case 'star':
        for (var i = 0; i < 10; i++) {
          var rad = i % 2 ? r * 0.45 : r * 1.05;
          var a = -Math.PI / 2 + i * Math.PI / 5;
          var px = x + rad * Math.cos(a), py = y + rad * Math.sin(a);
          if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath(); break;
      case 'plus': { var w = r * 0.36; c.rect(x - w, y - r, w * 2, r * 2); c.rect(x - r, y - w, r * 2, w * 2); break; }
      case 'cross': {
        c.translate(x, y); c.rotate(Math.PI / 4);
        var w2 = r * 0.34;
        c.fillRect(-w2, -r, w2 * 2, r * 2); c.fillRect(-r, -w2, r * 2, w2 * 2);
        c.restore(); return;
      }
      case 'ring':
        c.arc(x, y, r * 0.85, 0, Math.PI * 2); c.lineWidth = r * 0.4; c.strokeStyle = 'rgba(255,255,255,.85)'; c.stroke(); c.restore(); return;
    }
    c.fill();
    c.restore();
  }

  function drawCellBase(c, x, y, size, cell, k, now) {
    var s = size * 0.95;
    c.save();
    if (cell.locked) {
      drawHexPath(c, x, y + 3, s); c.fillStyle = '#1a1540'; c.fill();
      drawHexPath(c, x, y, s);
      var g = c.createLinearGradient(x, y - s, x, y + s);
      g.addColorStop(0, '#4a4378'); g.addColorStop(1, '#2a2454');
      c.fillStyle = g; c.fill();
      c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.15)'; c.stroke();
      var lw = size * 0.34;
      c.fillStyle = '#cfc9f5';
      c.fillRect(x - lw / 2, y - lw * 0.1, lw, lw * 0.75);
      c.beginPath(); c.arc(x, y - lw * 0.1, lw * 0.34, Math.PI, 0); c.lineWidth = lw * 0.18; c.strokeStyle = '#cfc9f5'; c.stroke();
      c.fillStyle = '#2a2454'; c.beginPath(); c.arc(x, y + lw * 0.25, lw * 0.1, 0, Math.PI * 2); c.fill();
    } else {
      drawHexPath(c, x, y + 3, s); c.fillStyle = 'rgba(0,0,0,.35)'; c.fill();
      drawHexPath(c, x, y, s);
      c.fillStyle = cell.stack.length ? '#2a2360' : '#221c52'; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.10)'; c.stroke();
      drawHexPath(c, x, y, s * 0.78); c.strokeStyle = 'rgba(255,255,255,.05)'; c.stroke();
    }
    c.restore();
  }

  function drawStack(c, x, y, size, th, stack, showCount) {
    var n = stack.length;
    for (var i = 0; i < n; i++) drawTile(c, x, y - (i + 1) * th + th * 0.15, size, th, stack[i], 1);
    if (n > 0 && showCount !== false) {
      var tr = topRun(stack);
      if (tr.count >= 6) {
        var by = y - (n + 1) * th - size * 0.2;
        c.save();
        c.font = '800 ' + Math.round(size * 0.4) + 'px system-ui, sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        var label = tr.count + '/' + CLEAR_AT;
        var w = c.measureText(label).width + size * 0.3;
        c.fillStyle = tr.count >= 8 ? 'rgba(255,200,61,.95)' : 'rgba(10,6,30,.75)';
        roundRect(c, x - w / 2, by - size * 0.24, w, size * 0.48, size * 0.24); c.fill();
        c.fillStyle = tr.count >= 8 ? '#2a1d00' : '#fff';
        c.fillText(label, x, by + 1);
        c.restore();
      }
    }
  }

  function drawGhost(c, k, piece) {
    var cell = V.cells[k];
    var p = cellCenter(k);
    var size = layout.size, th = layout.th;
    var n = cell.stack.length;
    for (var i = 0; i < piece.length; i++) drawTile(c, p.x, p.y - (n + i + 1) * th + th * 0.15, size, th, piece[i], 0.5);
    var topC = piece[piece.length - 1];
    var match = neighborsOf(G.cells[k]).some(function (nb) { return nb.stack.length && topRun(nb.stack).color === topC; });
    if (match) {
      c.save(); c.font = '900 ' + Math.round(size * 0.38) + 'px system-ui, sans-serif'; c.textAlign = 'center';
      c.lineWidth = 3; c.strokeStyle = 'rgba(10,6,30,.8)';
      var yy = p.y - (n + piece.length + 1) * th - size * 0.2;
      c.strokeText('MERGE', p.x, yy); c.fillStyle = '#9dffcf'; c.fillText('MERGE', p.x, yy);
      c.restore();
    }
  }

  var bgStars = [];
  function ensureStars() {
    if (bgStars.length) return;
    for (var i = 0; i < 40; i++) bgStars.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.4, p: Math.random() * 6 });
  }

  function render3DOverlay(now, dt) {
    var c = ctx2d;
    c.clearRect(0, 0, VW, VH);

    // Subtle stack count pill badges for tall stacks (top matching run >= 4)
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    Object.keys(V.cells).forEach(function (k) {
      var cell = V.cells[k];
      if (!cell || cell.locked || cell.stack.length < 4) return;
      var tr = topRun(cell.stack);
      if (tr.count < 4) return;
      var p = r3d.projectCell(cell.q, cell.r, cell.stack.length + 0.55);
      var label = String(tr.count);
      var nearClear = tr.count >= 8;
      var pw = label.length > 1 ? 26 : 20, ph = 18;
      roundRect(c, p.x - pw / 2, p.y - ph / 2, pw, ph, 9);
      c.fillStyle = nearClear ? 'rgba(255, 198, 54, 0.96)' : 'rgba(39, 30, 70, 0.84)';
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      c.stroke();
      c.fillStyle = nearClear ? '#361d00' : '#ffffff';
      c.font = '900 11px system-ui, sans-serif';
      c.fillText(label, p.x, p.y + 0.5);
    });
    c.restore();

    // Temp slot label caption underneath the right tray pedestal
    if (r3d.tempSlotWorld) {
      var tp = r3d.projectWorld(r3d.tempSlotWorld.x, -0.05, r3d.tempSlotWorld.z + 1.15);
      c.save();
      c.font = '800 10px system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = G.tempUnlocked ? 'rgba(25, 130, 118, 0.95)' : 'rgba(78, 66, 120, 0.72)';
      c.fillText(G.tempUnlocked ? 'HOLD' : 'EXTRA', tp.x, tp.y);
      c.restore();
    }

    // Confetti & fallback 2D particles
    for (var pi = V.particles.length - 1; pi >= 0; pi--) {
      var pt = V.particles[pi];
      pt.life += dt;
      if (pt.life >= pt.max) { V.particles.splice(pi, 1); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += (pt.confetti ? 140 : 480) * dt; pt.rot += pt.vr * dt;
      var a = 1 - pt.life / pt.max;
      c.save();
      c.translate(pt.x, pt.y); c.rotate(pt.rot);
      c.globalAlpha = a; c.fillStyle = pt.color;
      c.fillRect(-pt.size / 2, -pt.size * 0.35, pt.size, pt.size * 0.7);
      c.restore();
    }

    // Crisp floating score / combo / unlock popups
    for (var qi = V.popups.length - 1; qi >= 0; qi--) {
      var pop = V.popups[qi];
      pop.life += dt;
      if (pop.life >= pop.max) { V.popups.splice(qi, 1); continue; }
      var t = pop.life / pop.max;
      var sc = t < 0.18 ? easeOutBack(t / 0.18) : 1;
      c.save();
      c.translate(pop.x, pop.y - t * 42);
      c.scale(sc, sc);
      c.globalAlpha = t > 0.72 ? (1 - t) / 0.28 : 1;
      c.font = '900 ' + (pop.size || 20) + 'px system-ui, sans-serif';
      c.textAlign = 'center';
      c.lineWidth = 5;
      c.strokeStyle = 'rgba(34, 24, 66, 0.85)';
      c.strokeText(pop.text, 0, 0);
      c.fillStyle = pop.color === '#ffffff' ? '#ffffff' : pop.color;
      c.fillText(pop.text, 0, 0);
      c.restore();
    }

    if (V.flash > 0.01) {
      c.fillStyle = 'rgba(255,255,255,' + (V.flash * 0.3) + ')';
      c.fillRect(0, 0, VW, VH);
      V.flash *= Math.pow(0.0005, dt);
    }
    if (V.shake > 0.05) V.shake *= Math.pow(0.001, dt); else V.shake = 0;
  }

  function render(now) {
    if (!ctx2d || !G || !V) return;
    if (!VW) computeLayout();
    var dt = Math.min(0.05, (now - (V.lastNow || now)) / 1000);
    V.lastNow = now;
    if (V.trayAnim > 0) V.trayAnim = Math.max(0, V.trayAnim - dt * 3.4);
    if (r3d && r3d.is3D) {
      for (var fi = 0; fi < V.flying.length; fi++) {
        var f = V.flying[fi];
        if (!f.landed && (now - f.start - f.delay) >= f.dur) landedTile(f);
      }
      r3d.render(G, V, now, dt);
      render3DOverlay(now, dt);
      return;
    }
    var c = ctx2d;
    c.clearRect(0, 0, VW, VH);

    ensureStars();
    bgStars.forEach(function (s) {
      var a = 0.15 + 0.25 * (0.5 + 0.5 * Math.sin(now / 900 + s.p));
      c.fillStyle = 'rgba(200,190,255,' + a + ')';
      c.beginPath(); c.arc(s.x * VW, s.y * VH, s.r, 0, Math.PI * 2); c.fill();
    });

    c.save();
    if (V.shake > 0.2) {
      c.translate((Math.random() - 0.5) * V.shake, (Math.random() - 0.5) * V.shake);
      V.shake *= Math.pow(0.001, dt);
    } else V.shake = 0;

    var size = layout.size, th = layout.th;
    var keys = Object.keys(V.cells);
    keys.sort(function (a, b) { return V.cells[a].r - V.cells[b].r || V.cells[a].q - V.cells[b].q; });
    var hover = V.hover;

    keys.forEach(function (k) {
      var cell = V.cells[k];
      var p = cellCenter(k);
      drawCellBase(c, p.x, p.y, size, cell, k, now);
      if (hover && hover.kind === 'cell' && hover.key === k) {
        drawHexPath(c, p.x, p.y, size * 0.95);
        c.fillStyle = hover.valid ? 'rgba(61,220,132,.28)' : 'rgba(255,93,115,.28)'; c.fill();
        c.lineWidth = 3; c.strokeStyle = hover.valid ? '#3ddc84' : '#ff5d73'; c.stroke();
      }
      if (V.unlockPick && (cell.locked || cell.stack.length)) {
        var pulse = 0.5 + 0.5 * Math.sin(now / 180);
        drawHexPath(c, p.x, p.y, size * 0.95);
        c.lineWidth = 3; c.strokeStyle = 'rgba(157,255,207,' + (0.5 + 0.5 * pulse) + ')'; c.stroke();
      }
      if (G.tutorial && !cell.locked && !cell.stack.length && !V.drag) {
        var pu = 0.5 + 0.5 * Math.sin(now / 300);
        drawHexPath(c, p.x, p.y, size * 0.7);
        c.strokeStyle = 'rgba(64,224,255,' + (0.15 + 0.3 * pu) + ')'; c.lineWidth = 2; c.stroke();
      }
    });

    keys.forEach(function (k) {
      var cell = V.cells[k];
      var p = cellCenter(k);
      if (cell.stack.length) {
        var pulseT = V.cellPulse[k] ? (now - V.cellPulse[k]) / 180 : 9;
        var sc = pulseT < 1 ? 1 + 0.08 * Math.sin(pulseT * Math.PI) : 1;
        c.save();
        if (sc !== 1) { c.translate(p.x, p.y); c.scale(sc, 2 - sc); c.translate(-p.x, -p.y); }
        drawStack(c, p.x, p.y, size, th, cell.stack, true);
        c.restore();
      }
      if (hover && hover.kind === 'cell' && hover.key === k && hover.valid && V.drag) drawGhost(c, k, V.drag.piece);
    });

    // flying tiles (draw ones that have started; waiting ones stay drawn at source)
    for (var fi = V.flying.length - 1; fi >= 0; fi--) {
      var f = V.flying[fi];
      var t = (now - f.start - f.delay) / f.dur;
      if (t >= 1) { landedTile(f); V.flying.splice(fi, 1); continue; }
      if (t < 0) { drawTile(c, f.sx, f.sy, size, th, f.color, 1); continue; }
      var e = easeInOutQuad(t);
      var x = lerp(f.sx, f.tx, e);
      var y = lerp(f.sy, f.ty, e) - Math.sin(Math.PI * e) * layout.size * 1.1;
      c.save();
      var scl = 1 + 0.12 * Math.sin(Math.PI * e);
      c.translate(x, y); c.scale(scl, scl); c.translate(-x, -y);
      drawTile(c, x, y, size, th, f.color, 1);
      c.restore();
    }

    // tray panel
    var tb = layout.boardBottom;
    roundRect(c, 8, tb + 6, VW - 16, Math.max(20, layout.trayH - 10), 20);
    c.fillStyle = 'rgba(255,255,255,.045)'; c.fill();
    c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,.08)'; c.stroke();

    var ts = layout.traySize, tth = Math.max(3, ts * 0.27);
    var trayIn = V.trayAnim ? clamp((now - V.trayAnim) / 380, 0, 1) : 1;
    for (var ti = 0; ti < 3; ti++) {
      var slot = layout.traySlots[ti];
      drawHexPath(c, slot.x, slot.y + ts * 0.55, ts * 1.05);
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fill();
      var piece = V.tray[ti];
      if (!piece) continue;
      if (V.drag && V.drag.source.kind === 'tray' && V.drag.source.index === ti) continue;
      var scl2 = Math.max(0.01, easeOutBack(trayIn));
      c.save();
      c.translate(slot.x, slot.y); c.scale(scl2, scl2); c.translate(-slot.x, -slot.y);
      var bob = Math.sin(now / 700 + ti) * 1.5;
      drawStack(c, slot.x, slot.y + ts * 0.5 + bob, ts, tth, piece, false);
      c.restore();
    }
    // temp slot
    var tmp = layout.tempSlot;
    c.save();
    drawHexPath(c, tmp.x, tmp.y + ts * 0.55, ts * 0.95);
    if (G.tempUnlocked) {
      c.fillStyle = hover && hover.kind === 'temp' ? 'rgba(61,220,132,.3)' : 'rgba(61,220,132,.10)'; c.fill();
      c.lineWidth = 2; c.strokeStyle = 'rgba(61,220,132,.7)'; c.stroke();
      if (V.temp && !(V.drag && V.drag.source.kind === 'temp')) drawStack(c, tmp.x, tmp.y + ts * 0.5, ts * 0.85, tth * 0.85, V.temp, false);
    } else {
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fill();
      c.setLineDash([4, 4]); c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.25)'; c.stroke();
      c.setLineDash([]);
      c.fillStyle = 'rgba(255,255,255,.45)';
      c.font = '700 ' + Math.max(8, Math.round(ts * 0.34)) + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('SLOT', tmp.x, tmp.y + ts * 0.55);
    }
    c.restore();

    if (V.drag) {
      var d = V.drag;
      c.save();
      c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 18; c.shadowOffsetY = 10;
      drawStack(c, d.x, d.y, size * 1.02, th, d.piece, false);
      c.restore();
    }

    for (var rgi = V.rings.length - 1; rgi >= 0; rgi--) {
      var rg = V.rings[rgi];
      rg.life += dt;
      var rt = rg.life / rg.max;
      if (rt >= 1) { V.rings.splice(rgi, 1); continue; }
      c.beginPath();
      c.arc(rg.x, rg.y, rg.r + rt * size * 2.2, 0, Math.PI * 2);
      c.strokeStyle = rg.color; c.globalAlpha = 1 - rt; c.lineWidth = 4 * (1 - rt) + 1; c.stroke();
      c.globalAlpha = 1;
    }

    for (var pi = V.particles.length - 1; pi >= 0; pi--) {
      var pt = V.particles[pi];
      pt.life += dt;
      if (pt.life >= pt.max) { V.particles.splice(pi, 1); continue; }
      pt.vy += (pt.confetti ? 60 : 700) * dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.rot += pt.vr * dt;
      c.save();
      c.globalAlpha = 1 - pt.life / pt.max;
      c.translate(pt.x, pt.y); c.rotate(pt.rot);
      c.fillStyle = pt.color;
      if (pt.shape === 'hex') { drawHexPath(c, 0, 0, pt.size); c.fill(); }
      else c.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
      c.restore();
    }

    for (var qi = V.popups.length - 1; qi >= 0; qi--) {
      var pp = V.popups[qi];
      pp.life += dt;
      if (pp.life >= pp.max) { V.popups.splice(qi, 1); continue; }
      var qt = pp.life / pp.max;
      c.save();
      c.globalAlpha = qt < 0.7 ? 1 : 1 - (qt - 0.7) / 0.3;
      var scl3 = qt < 0.2 ? Math.max(0.05, easeOutBack(qt / 0.2)) : 1;
      c.translate(clamp(pp.x, 50, VW - 50), pp.y - qt * 40);
      c.scale(scl3, scl3);
      c.font = '900 ' + pp.size + 'px system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 4; c.strokeStyle = 'rgba(10,6,30,.8)';
      c.strokeText(pp.text, 0, 0);
      c.fillStyle = pp.color;
      c.fillText(pp.text, 0, 0);
      c.restore();
    }
    c.restore();

    if (V.flash > 0.01) {
      c.fillStyle = 'rgba(255,255,255,' + (V.flash * 0.35) + ')';
      c.fillRect(0, 0, VW, VH);
      V.flash *= Math.pow(0.0005, dt);
    }
  }

  function loop(now) {
    try { if (G) render(now); } catch (e) { if (!window.__prismRenderErr) { window.__prismRenderErr = e; console.error(e); } }
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------ input
  function pointerPos(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function hitTray(p) {
    if (r3d && r3d.is3D) {
      return r3d.hitTestTray(p.x, p.y, V, G);
    }
    if (p.y < layout.boardBottom) return null;
    var ts = layout.traySize;
    for (var i = 0; i < 3; i++) {
      var s = layout.traySlots[i];
      if (!V.tray[i]) continue;
      if (Math.abs(p.x - s.x) < ts * 1.6 && Math.abs(p.y - s.y) < layout.trayH * 0.55) return { kind: 'tray', index: i };
    }
    if (G.tempUnlocked && V.temp) {
      var t = layout.tempSlot;
      if (Math.abs(p.x - t.x) < ts * 1.3 && Math.abs(p.y - t.y) < layout.trayH * 0.55) return { kind: 'temp' };
    }
    return null;
  }
  function nearestCell(p) {
    if (r3d && r3d.is3D) {
      return r3d.nearestCellAt(p.x, p.y, G.cells);
    }
    var best = null, bd = Infinity;
    Object.keys(G.cells).forEach(function (k) {
      var c = cellCenter(k);
      var d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d < bd) { bd = d; best = k; }
    });
    return { key: best, dist: bd };
  }

  function updateHover(d) {
    if (r3d && r3d.is3D) {
      if (d.source.kind === 'tray' && G.tempUnlocked && !G.temp && r3d.isNearTempSlot(d.x, d.y + 18)) {
        V.hover = { kind: 'temp', valid: true };
        return;
      }
      var nc3 = r3d.nearestCellAt(d.x, d.y + 16, G.cells);
      if (nc3.key && nc3.dist < 1.38) {
        V.hover = { kind: 'cell', key: nc3.key, valid: isOpen(G.cells[nc3.key]) };
      } else {
        V.hover = null;
      }
      return;
    }
    var probe = { x: d.x, y: d.y + layout.size * 0.4 };
    var tmp = layout.tempSlot;
    if (d.source.kind === 'tray' && G.tempUnlocked && !G.temp && probe.y > layout.boardBottom - 10 &&
        Math.hypot(probe.x - tmp.x, probe.y - tmp.y) < layout.traySize * 1.9) {
      V.hover = { kind: 'temp', valid: true };
      return;
    }
    var nc = nearestCell(probe);
    if (nc.key && nc.dist < layout.size * 1.35 && probe.y < layout.boardBottom + layout.size * 0.8) {
      V.hover = { kind: 'cell', key: nc.key, valid: isOpen(G.cells[nc.key]) };
    } else V.hover = null;
  }

  function onPointerDown(e) {
    if (screen !== 'game' || !G || G.over || G.won) return;
    if (ads && ads.isBusy()) return;
    audio.unlock();
    var p = pointerPos(e);
    if (V.unlockPick) {
      var nc = nearestCell(p);
      var okDist = (r3d && r3d.is3D) ? (nc.dist < 1.3) : (nc.dist < layout.size * 1.2 && p.y < layout.boardBottom);
      if (nc.key && okDist) {
        var cell = G.cells[nc.key];
        if (cell.locked || cell.stack.length) clearBlockedCell(nc.key);
        else toast('Pick a locked or filled cell', 900);
      }
      return;
    }
    if (V.busy || V.drag) return;
    var hit = hitTray(p);
    if (hit && hit.kind === 'tempLocked') { openExtraModal(); return; }
    if (!hit && p.y >= layout.boardBottom && !G.tempUnlocked && !(r3d && r3d.is3D)) {
      var t = layout.tempSlot;
      if (Math.abs(p.x - t.x) < layout.traySize * 1.3) { openExtraModal(); return; }
    }
    if (!hit) return;
    var piece = hit.kind === 'tray' ? G.tray[hit.index] : G.temp;
    if (!piece) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    var lift = (r3d && r3d.is3D)
      ? (e.pointerType === 'mouse' ? 22 : 56)
      : (e.pointerType === 'mouse' ? layout.size * 0.9 : layout.size * 1.9);
    V.drag = { source: hit, piece: piece.slice(), x: p.x, y: p.y - lift, lastX: p.x, vx: 0, lift: lift, id: e.pointerId };
    updateHover(V.drag);
    audio.play('pickup');
    haptic(8);
    if (G.tutorial) showHint('Drop it on a glowing empty hex. Match colors to merge!');
    e.preventDefault();
  }
  function onPointerMove(e) {
    if (!V || !V.drag || V.drag.id !== e.pointerId) return;
    var p = pointerPos(e);
    V.drag.vx = (p.x - (V.drag.lastX != null ? V.drag.lastX : p.x));
    V.drag.lastX = p.x;
    V.drag.x = p.x; V.drag.y = p.y - V.drag.lift;
    updateHover(V.drag);
    e.preventDefault();
  }
  function onPointerUp(e) {
    if (!V || !V.drag || V.drag.id !== e.pointerId) return;
    var d = V.drag;
    updateHover(d);
    var h = V.hover;
    V.drag = null; V.hover = null;
    var placed = false;
    if (h && h.valid) {
      if (h.kind === 'temp') placed = parkInTemp(d.source);
      else placed = placePiece(d.source, h.key);
    }
    if (!placed && h && !h.valid) {
      audio.play('invalid');
      var hc = G.cells[h.key];
      toast(hc && hc.locked ? 'That cell is locked' : 'That cell is occupied', 900);
    }
    e.preventDefault();
  }
  function onPointerCancel(e) {
    if (V && V.drag && V.drag.id === e.pointerId) { V.drag = null; V.hover = null; }
  }

  // ------------------------------------------------------------ booster UI flows
  var pendingBooster = null;
  function openBoosterModal(kind) {
    if (!G || V.busy || G.over || G.won || screen !== 'game') return;
    if (kind === 'undo' && !canUndo()) { toast('Nothing to undo yet'); return; }
    pendingBooster = kind;
    var cost = kind === 'undo' ? UNDO_COST : SHUFFLE_COST;
    $('bm-title').textContent = kind === 'undo' ? 'Undo Last Move' : 'Shuffle Tray';
    $('bm-desc').textContent = kind === 'undo' ? 'Take back your last placement (and its merges).' : 'Replace the stacks in your tray with 3 new ones.';
    $('bm-ad-label').textContent = kind === 'undo' ? 'Watch video to Undo' : 'Watch video to Shuffle';
    $('bm-coins-label').textContent = 'Use ' + cost + ' coins (you have ' + save.coins + ')';
    $('bm-coins').disabled = save.coins < cost;
    showOverlay('booster-modal');
    audio.play('tap');
  }
  function applyBooster(kind) { if (kind === 'undo') doUndo(); else if (kind === 'shuffle') doShuffle(); }
  function adFailText(res) {
    if (res && (res.reason === 'not_loaded' || res.reason === 'error')) return 'Ad not ready, try again soon';
    if (res && res.reason === 'ad_busy') return 'Please wait';
    return 'No reward: video not completed';
  }
  async function boosterByAd() {
    var kind = pendingBooster;
    hideOverlay('booster-modal');
    var res = await ads.showRewarded(kind, kind === 'undo' ? 'Undo last move' : 'Shuffle tray');
    if (res.rewarded) applyBooster(kind); else toast(adFailText(res));
  }
  function boosterByCoins() {
    var kind = pendingBooster;
    var cost = kind === 'undo' ? UNDO_COST : SHUFFLE_COST;
    if (save.coins < cost) return;
    save.coins -= cost;
    hideOverlay('booster-modal');
    audio.play('coin');
    applyBooster(kind);
    updateHud(); persist();
  }

  function hasClearable() {
    return lockedCells().length > 0 || Object.keys(G.cells).some(function (k) { return G.cells[k].stack.length > 0; });
  }
  function openExtraModal() {
    if (!G || V.busy || G.over || G.won || screen !== 'game') return;
    audio.play('tap');
    var canSlot = !G.tempUnlocked;
    var canClear = hasClearable();
    if (!canSlot) {
      if (canClear) startClearPick(); else toast('Nothing to clear');
      return;
    }
    $('ex-slot').disabled = false;
    $('ex-clear').disabled = !canClear;
    showOverlay('extra-modal');
  }
  async function extraSlotAd() {
    hideOverlay('extra-modal');
    var res = await ads.showRewarded('extra_slot', 'Unlock Extra Temp Slot');
    if (res.rewarded) unlockTemp(); else toast(adFailText(res));
  }
  async function startClearPick() {
    hideOverlay('extra-modal');
    var res = await ads.showRewarded('clear_blocked', 'Clear 1 Blocked Cell');
    if (res.rewarded) { V.unlockPick = true; showHint('Tap a locked or filled cell to clear it'); audio.play('reward'); }
    else toast(adFailText(res));
  }
  async function reviveAd() {
    var res = await ads.showRewarded('revive', 'Revive: clear 3 lowest stacks');
    if (res.rewarded) revive(); else toast(adFailText(res));
  }
  async function doubleRewardAd() {
    var btn = $('btn-double-reward');
    var coins = parseInt(btn.dataset.coins || '0', 10);
    var res = await ads.showRewarded('double_level_reward', 'Double level coins (+' + coins + ')');
    if (res.rewarded) {
      save.coins += coins;
      btn.disabled = true; btn.textContent = '✓ Coins doubled';
      audio.play('coin'); updateHud(); persist();
    } else toast(adFailText(res));
  }

  // ------------------------------------------------------------ daily bonus
  var DAILY_REWARDS = [50, 60, 75, 90, 110, 140, 200];
  function dailyState() {
    var today = todayStr();
    var claimedToday = save.daily.last === today;
    var streak = save.daily.streak || 0;
    var nextStreak;
    if (claimedToday) nextStreak = Math.max(1, streak);
    else if (save.daily.last === yesterdayStr()) nextStreak = streak + 1;
    else nextStreak = 1;
    var dayIdx = (nextStreak - 1) % 7;
    return { claimedToday: claimedToday, nextStreak: nextStreak, dayIdx: dayIdx, reward: DAILY_REWARDS[dayIdx] };
  }
  function openDaily() {
    var st = dailyState();
    var grid = $('daily-grid');
    grid.innerHTML = '';
    for (var i = 0; i < 7; i++) {
      var cell = document.createElement('div');
      cell.className = 'daily-cell';
      var claimed = st.claimedToday ? i <= st.dayIdx : i < st.dayIdx;
      if (claimed) cell.classList.add('claimed');
      if (i === st.dayIdx && !st.claimedToday) cell.classList.add('today');
      cell.innerHTML = '<span>Day ' + (i + 1) + '</span><span class="coin-ico"></span><b>' + DAILY_REWARDS[i] + '</b>' + (claimed ? '<span>✓</span>' : '');
      grid.appendChild(cell);
    }
    $('btn-claim-daily').disabled = st.claimedToday;
    $('btn-claim-daily').textContent = st.claimedToday ? 'Claimed. Come back tomorrow!' : 'Claim ' + st.reward + ' coins';
    $('btn-claim-daily-x2').disabled = st.claimedToday;
    $('btn-claim-daily-x2').classList.toggle('hidden', st.claimedToday);
    showOverlay('daily-modal');
    audio.play('tap');
  }
  function claimDaily(mult) {
    var st = dailyState();
    if (st.claimedToday) return;
    save.daily.last = todayStr();
    save.daily.streak = st.nextStreak;
    save.coins += st.reward * mult;
    audio.play('coin'); haptic(20);
    updateHud(); persist();
    refreshHome();
    openDaily();
    toast('+' + (st.reward * mult) + ' coins! Day ' + (st.dayIdx + 1) + ' streak');
  }
  async function claimDailyX2() {
    hideOverlay('daily-modal');
    var st = dailyState();
    var res = await ads.showRewarded('daily_double', 'Double Daily Bonus (+' + (st.reward * 2) + ')');
    if (res.rewarded) claimDaily(2);
    else { showOverlay('daily-modal'); toast(adFailText(res)); }
  }

  // ------------------------------------------------------------ settings
  function openSettings() {
    $('toggle-sound').checked = !!save.settings.sound;
    $('toggle-haptics').checked = !!save.settings.haptics;
    $('settings-version').textContent = 'Prism Sort MVP v1.0 · Ads: ' + (ads && ads.isNative() ? 'AdMob (native)' : 'simulated preview') +
      (ads && ads.AD_CONFIG.USE_TEST_IDS ? ' · Google test IDs' : '');
    showOverlay('settings-modal');
    audio.play('tap');
  }

  // ------------------------------------------------------------ wiring
  function bindUI() {
    $('btn-home').onclick = function () { audio.play('tap'); goHome(); };
    $('btn-settings').onclick = openSettings;
    $('btn-home-settings').onclick = openSettings;
    $('btn-settings-close').onclick = function () { hideOverlay('settings-modal'); };
    $('toggle-sound').onchange = function (e) { save.settings.sound = e.target.checked; audio.setEnabled(save.settings.sound); if (save.settings.sound) audio.play('tap'); persist(); };
    $('toggle-haptics').onchange = function (e) { save.settings.haptics = e.target.checked; haptic(15); persist(); };
    $('btn-privacy').onclick = function () { if (ads) ads.showPrivacyOptions(); };
    $('btn-how').onclick = function () { showOverlay('how-modal'); };
    $('btn-how-close').onclick = function () { hideOverlay('how-modal'); };
    $('btn-reset').onclick = function () { showOverlay('confirm-modal'); };
    $('btn-confirm-no').onclick = function () { hideOverlay('confirm-modal'); };
    $('btn-confirm-yes').onclick = function () {
      try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('prismSortConsent'); } catch (e) {}
      save = clone(defaultSave);
      save.run = null;
      G.over = true; // prevent persisting old run
      hideOverlay('confirm-modal'); hideOverlay('settings-modal');
      audio.setEnabled(true);
      goHome();
      save.run = null;
    };

    $('btn-play-levels').onclick = function () {
      audio.unlock(); audio.play('tap');
      var resume = !!(save.run && save.run.mode === 'levels' && !save.run.over && !save.run.won);
      startLevel(resume ? save.run.level : save.level, resume);
    };
    $('btn-play-endless').onclick = function () {
      audio.unlock(); audio.play('tap');
      var resume = !!(save.run && save.run.mode === 'endless' && !save.run.over);
      startEndless(resume);
    };
    $('btn-daily').onclick = openDaily;
    $('btn-home-daily').onclick = openDaily;
    $('btn-daily-close').onclick = function () { hideOverlay('daily-modal'); };
    $('btn-claim-daily').onclick = function () { claimDaily(1); };
    $('btn-claim-daily-x2').onclick = claimDailyX2;

    $('btn-undo').onclick = function () { openBoosterModal('undo'); };
    $('btn-shuffle').onclick = function () { openBoosterModal('shuffle'); };
    $('btn-extra').onclick = openExtraModal;
    $('bm-ad').onclick = boosterByAd;
    $('bm-coins').onclick = boosterByCoins;
    $('bm-cancel').onclick = function () { hideOverlay('booster-modal'); };
    $('ex-slot').onclick = extraSlotAd;
    $('ex-clear').onclick = startClearPick;
    $('ex-cancel').onclick = function () { hideOverlay('extra-modal'); };

    $('btn-next-level').onclick = function () { goNextLevel(); };
    $('btn-double-reward').onclick = doubleRewardAd;
    $('btn-revive').onclick = reviveAd;
    $('btn-retry').onclick = function () {
      hideOverlay('game-over');
      if (G.mode === 'daily') { hideOverlay('game-over'); goHome(); if (social) social.open('daily'); }
      else if (G.mode === 'endless') startEndless(false); else startLevel(G.level, false);
    };
    $('btn-go-home').onclick = function () { hideOverlay('game-over'); save.run = null; goHome(); };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('lostpointercapture', onPointerCancel);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // Fold/unfold & rotation: drop any in-progress drag (its lift/hover were computed for the old geometry),
    // then recompute canvas backing store (incl. DPR), hex size, tray slots and hit-test geometry. Game state is untouched.
    function onViewportChange() {
      if (V && V.drag) { V.drag = null; V.hover = null; }
      computeLayout();
    }
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', function () { onViewportChange(); setTimeout(onViewportChange, 150); setTimeout(onViewportChange, 400); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);
    if (window.ResizeObserver) { try { new ResizeObserver(function () { computeLayout(); }).observe(canvas); } catch (e) {} }
    document.addEventListener('visibilitychange', function () { if (document.hidden) persist(); });
    window.addEventListener('pagehide', function () { persist(); });
    window.addEventListener('pointerdown', function () { audio.unlock(); }, { once: true });
  }

  // ------------------------------------------------------------ boot
  async function boot() {
    canvas = $('board');
    fxCanvas = $('fx-overlay');
    if (window.PrismRenderer3D) {
      r3d = new window.PrismRenderer3D(canvas);
    }
    if (r3d && r3d.is3D && fxCanvas) {
      ctx2d = fxCanvas.getContext('2d');
    } else {
      r3d = null;
      ctx2d = canvas.getContext('2d');
    }
    window.__PRISM3D__ = {
      is3D: !!(r3d && r3d.is3D),
      getCellScreenPos: function (k) {
        if (!G || !G.cells[k]) return null;
        var rect = canvas.getBoundingClientRect();
        var p = cellCenter(k);
        return { x: rect.left + p.x, y: rect.top + p.y };
      },
      getTrayScreenPos: function (i) {
        var rect = canvas.getBoundingClientRect();
        var p = (r3d && r3d.is3D) ? r3d.getTrayScreenPos(i) : layout.traySlots[i];
        return p ? { x: rect.left + p.x, y: rect.top + p.y } : null;
      },
      getState: function () {
        return {
          is3D: !!(r3d && r3d.is3D),
          screen: screen,
          level: G ? G.level : 0,
          mode: G ? G.mode : null,
          score: G ? G.score : 0,
          clears: G ? G.clears : 0,
          coins: save.coins,
          busy: V ? V.busy : false,
          openCells: G ? Object.keys(G.cells).filter(function (k) { return isOpen(G.cells[k]); }) : [],
          tray: G ? G.tray : []
        };
      }
    };
    audio.setEnabled(!!save.settings.sound);
    bindUI();
    newRun('levels', save.level || 1, false);
    screen = 'home';
    refreshHome();
    showOverlay('home-screen');
    requestAnimationFrame(loop);
    initSocial(); // before ads: browser consent prompt can hold ads.init until the player answers
    if (ads) {
      try { await ads.init(); } catch (e) {}
      try { await ads.showBanner(); } catch (e) {}
    }
    if (save.daily.last !== todayStr()) setTimeout(function () { if (screen === 'home' && !(social && social.state.incoming && !social.state.incoming.dismissed)) openDaily(); }, 500);
  }

  // ------------------------------------------------------------ social & competitive (shared engine)
  var social = null;
  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'prism-sort',
      gameName: 'Prism Sort',
      callsignPrefix: 'PRISM',
      adapter: 'local', // 'local' | 'pgs' | 'supabase' | 'lootlocker' (see docs/social-competitive-frameworks.md)
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league'],
      hooks: {
        startDaily: function (ch) { startDaily(ch); },
        grantReward: function (r) {
          if (r && r.coins) { save.coins += r.coins; persist(); refreshHome(); updateHud(); }
        },
        getShareScore: function () { return Math.max(save.endlessBest || 0, social ? social.state.daily.best || 0 : 0); },
        playSound: function (n) { audio.play(n === 'rankUp' ? 'levelUp' : 'tap'); }
      }
    });
    $('btn-go-share').onclick = function () { shareScore(G && G.score ? G.score : undefined); };
    $('btn-lc-share').onclick = function () { shareScore(G && G.score ? G.score : undefined); };
    $('btn-go-league').onclick = function () { hideOverlay('game-over'); goHome(); if (social) social.open('daily'); };
  }
  function shareScore(score) {
    if (!social) return;
    social.shareChallenge(score, G && G.mode === 'daily' ? G.dailyDate : undefined).then(function (r) {
      toast(r.method === 'copied' ? 'Challenge copied to clipboard!' : r.method === 'failed' ? 'Could not share' : 'Challenge shared!');
    });
  }
  function startDaily(ch) {
    hideAllOverlays();
    hideHint();
    screen = 'game';
    pendingDaily = ch;
    pendingSeed = ch.seed32;
    if (save.run && save.run.mode === 'daily') save.run = null;
    newRun('daily', 0, false);
    pendingSeed = null;
    toast('Daily ' + ch.date + ' · ' + ch.modifier, 2200);
  }
  function dailyComplete() {
    G.won = true;
    var bonus = 400 + Math.max(0, 60 - G.moves) * 5;
    G.score += bonus;
    save.run = null;
    var dres = null;
    if (social) { try { dres = social.completeDaily(G.score); } catch (e) {} }
    $('go-title').textContent = 'Daily Challenge Complete!';
    $('go-sub').textContent = G.clears + ' shattered in ' + G.moves + ' moves · +' + bonus + ' finish bonus' +
      (dres ? ' · ' + (dres.improved ? 'New best today!' : 'Best today ' + dres.best) + ' · League #' + dres.league.rankAfter : '');
    $('go-score').textContent = 'Score ' + G.score;
    $('btn-revive').classList.add('hidden');
    $('btn-go-share').classList.remove('hidden');
    $('btn-go-league').classList.remove('hidden');
    showOverlay('game-over');
    audio.play('levelUp'); haptic([30, 50, 30, 50, 60]);
    confetti();
    persist();
  }

  // Debug/testing hook
  window.PrismSort = {
    get state() { return G; },
    get visual() { return V; },
    get save() { return save; },
    get screen() { return screen; },
    get social() { return social; },
    startDaily: startDaily,
    levelConfig: levelConfig,
    startLevel: startLevel,
    startEndless: startEndless,
    layout: function () { return layout; },
    place: function (idx, k) { return placePiece({ kind: 'tray', index: idx }, k); },
    forceWin: function () { levelComplete(); },
    forceLose: function () { gameOver(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
