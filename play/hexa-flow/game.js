/* Hexa Flow — Isometric Hexa Sort stack-merging puzzle (Lush Prism Honeycomb)
 * 120 escalating stages + Endless Zen + deterministic UTC Daily Honeycomb, arc-flip neighbour cascades,
 * 10+ burst clears with COMBO x2..x5, ice sockets, persistent save + 7-day streak,
 * Weekly Leagues / Daily Honeycomb via SocialCompetitive, compliant AdMob hooks.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var L = window.HexaLevels;
  var SAVE_KEY = 'hexaFlowSave.v1';
  var MAX_LEVELS = L.MAX_LEVELS;
  var ISO = 0.86;           // vertical squash of the hex plane (isometric tilt)
  var FLIP_MS = 250, STAGGER = 55;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function utcDateStr(d) { return (d || new Date()).toISOString().slice(0, 10); }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }

  var audio = window.HexaAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var ads = window.AdManager;

  var COLORS = [
    { name: 'Coral', base: '#ff6f59', light: '#ffb3a3', dark: '#b83a28', side: '#d94c38' },
    { name: 'Turquoise', base: '#1fc8bd', light: '#8ff3ea', dark: '#0c756e', side: '#15a197' },
    { name: 'Gold', base: '#f6c12e', light: '#ffe79a', dark: '#a8750a', side: '#d39c14' },
    { name: 'Amethyst', base: '#9d5cf0', light: '#d2b0ff', dark: '#55239c', side: '#7d3fd0' },
    { name: 'Emerald', base: '#2fc46a', light: '#95efb4', dark: '#116b35', side: '#1f9d52' },
    { name: 'Cobalt', base: '#3b6df0', light: '#9fbaff', dark: '#1a358f', side: '#2b53c9' },
    { name: 'Rose', base: '#f45f9e', light: '#ffb3d3', dark: '#9c2358', side: '#d0417f' },
    { name: 'Obsidian-Cream', base: '#f1e4c8', light: '#fffaf0', dark: '#5a4a3a', side: '#cdbb99' }
  ];

  // ------------------------------------------------------------------ save
  var save = loadSave();
  function defaultSave() { return { level: 1, coins: 0, streak: 1, lastPlay: '', stagesCleared: 0, bestZen: 0, run: null, settings: { sound: true, haptics: true } }; }
  function loadSave() {
    try { var raw = localStorage.getItem(SAVE_KEY); if (raw) { var s = JSON.parse(raw); var d = defaultSave(); s.settings = Object.assign(d.settings, s.settings || {}); return Object.assign(d, s); } } catch (e) {}
    return defaultSave();
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function touchStreak() {
    var today = utcDateStr();
    if (!save.lastPlay) save.streak = 1;
    else { var dd = dayDiff(save.lastPlay, today); if (dd === 1) save.streak = (save.streak % 7) + 1; else if (dd > 1) save.streak = 1; }
    save.lastPlay = today;
  }
  function streakDay() { return clamp(save.streak || 1, 1, 7); }
  function haptic(ms) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }

  // ------------------------------------------------------------------ state
  var G = null;                 // engine game
  var disp = null;              // display stacks: array of arrays (mirrors engine after animation)
  var dispIce = [];
  var anim = null;              // current animation timeline
  var flights = [], particles = [], floaters = [], pulses = [];
  var canvas, ctx, bench = null, bctx = null;
  var view = { w: 1, h: 1, dpr: 1, wide: false, size: 30, th: 8, ox: 0, oy: 0, tray: null, benchTray: null };
  var selectedTray = -1;
  var drag = null;              // { tray, x, y, sx, sy, moved, bench }
  var mode = { hammer: false, swap: false, swapFirst: -1 };
  var hoverCell = -1;
  var social = null;
  var winCoins = 0, doubled = false, lastCompletedLevel = 0;
  var toastTimer = 0;
  var stats = { placements: 0, flows: 0, flips: 0, bursts: 0, maxCombo: 1, thaws: 0, revives: 0 };
  var showcase = false;

  function isWide() { return window.innerWidth >= 620; }
  function anyOverlayOpen() {
    var ids = ['home-overlay', 'win-overlay', 'lose-overlay', 'howto-overlay', 'settings-overlay', 'consent-modal', 'sim-ad'];
    for (var i = 0; i < ids.length; i++) if (!$(ids[i]).classList.contains('hidden')) return true;
    if (document.querySelector('.sc-overlay:not(.hidden), .sc-root:not(.hidden)')) return true;
    return false;
  }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function showToast(msg) { var t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 1900); }

  function syncDisp() { disp = G.cells.map(function (c) { return c.stack.slice(); }); dispIce = G.cells.map(function (c) { return c.ice; }); }

  // ------------------------------------------------------------------ game flow
  function startStage(n, opts) {
    opts = opts || {};
    n = Math.max(1, n | 0);
    var cfg;
    if (n > MAX_LEVELS) { cfg = L.stageConfig(MAX_LEVELS); cfg = Object.assign({}, cfg, { level: n, goal: 140 + (n - MAX_LEVELS) * 2, seed: L.hashStr('hexa-flow|master|' + n) }); }
    else cfg = L.stageConfig(n);
    beginGame(cfg);
  }
  function startZen() { var cfg = L.endlessConfig(1 + Math.floor(save.stagesCleared / 10)); beginGame(cfg); }
  function startDaily(ch) { var date = (ch && ch.date) || utcDateStr(); beginGame(L.dailyConfig(date)); }
  function beginGame(cfg) {
    G = L.createGame(cfg);
    syncDisp();
    anim = null; flights = []; particles = []; floaters = []; pulses = [];
    selectedTray = -1; drag = null; mode.hammer = false; mode.swap = false; mode.swapFirst = -1; showcase = false;
    doubled = false;
    ['home-overlay', 'win-overlay', 'lose-overlay'].forEach(hideOverlay);
    hideHint();
    layout(); updateHud(); saveRun();
    audio.play('deal');
  }
  function saveRun() {
    if (!G || showcase) return;
    if (G.won) { save.run = null; persist(); return; }
    save.run = { data: L.serialize(G), mode: G.cfg.mode };
    persist();
  }
  function restoreRun() {
    if (!save.run || !save.run.data) return false;
    try {
      G = L.deserialize(save.run.data);
      syncDisp(); anim = null; flights = []; particles = []; floaters = [];
      selectedTray = -1; mode.hammer = mode.swap = false; showcase = false;
      layout(); updateHud();
      return true;
    } catch (e) { return false; }
  }
  function restartStage() { if (!G) return startStage(save.level); if (G.cfg.mode === 'daily') beginGame(L.dailyConfig(G.cfg.date)); else if (G.cfg.mode === 'endless') startZen(); else startStage(G.cfg.level); }

  function stageLabel() {
    if (!G) return '';
    if (G.cfg.mode === 'daily') return 'DAILY';
    if (G.cfg.mode === 'endless') return 'ZEN';
    return 'STAGE ' + G.cfg.level;
  }

  // ------------------------------------------------------------------ placement + animation
  function busy() { return !!anim; }
  function tryPlace(trayIdx, cellId) {
    if (!G || busy() || G.won || G.over) return false;
    var cell = G.cells[cellId];
    if (!G.tray[trayIdx] || !L.placeable(cell)) { audio.play('reject'); return false; }
    var before = G.cells.map(function (c) { return c.stack.slice(); });
    var placedStack = G.tray[trayIdx].slice();
    var res = L.place(G, trayIdx, cellId);
    if (!res) return false;
    stats.placements++;
    disp = before; disp[cellId] = placedStack;
    audio.play('place'); haptic(12);
    selectedTray = -1;
    startTimeline(res.events, cellId);
    updateHud();
    return true;
  }
  function startTimeline(events, placedCell) {
    var t = performance.now() + 90;
    var items = [], flipStep = 0;
    if (placedCell !== undefined) pulses.push({ cell: placedCell, start: performance.now(), dur: 320 });
    events.forEach(function (ev) {
      if (ev.type === 'flow') {
        var f0 = t;
        for (var k = 0; k < ev.count; k++) items.push({ kind: 'flip', ev: ev, k: k, t: t + k * STAGGER, step: flipStep + k });
        flipStep += ev.count;
        t += (ev.count - 1) * STAGGER + FLIP_MS + 70;
      } else if (ev.type === 'burst') {
        items.push({ kind: 'burst', ev: ev, t: t });
        t += 430;
      }
    });
    anim = { items: items, i: 0, end: t + 60, events: events };
    if (!events.length) anim.end = performance.now() + 120;
  }
  function processAnim(now) {
    if (!anim) return;
    while (anim.i < anim.items.length && anim.items[anim.i].t <= now) {
      var it = anim.items[anim.i++];
      if (it.kind === 'flip') launchFlip(it, now);
      else doBurst(it, now);
    }
    if (anim.i >= anim.items.length && now >= anim.end && !flights.length) finishAnim();
  }
  function launchFlip(it, now) {
    var ev = it.ev;
    var src = disp[ev.from], dst = disp[ev.to];
    if (!src.length) return;
    var color = src.pop();
    var fromLvl = src.length + 1, toLvl = dst.length + 1;
    flights.push({ color: color, from: ev.from, to: ev.to, fromLvl: fromLvl, toLvl: toLvl, start: now, dur: FLIP_MS, dst: dst, spin: (ev.to > ev.from ? 1 : -1) });
    stats.flips++;
    audio.play('flip', { step: it.step });
  }
  function updateFlights(now) {
    for (var i = flights.length - 1; i >= 0; i--) {
      var f = flights[i];
      if (now - f.start >= f.dur) { f.dst.push(f.color); flights.splice(i, 1); pulses.push({ cell: f.to, start: now, dur: 180, soft: true }); }
    }
  }
  function doBurst(it, now) {
    var ev = it.ev, s = disp[ev.cell];
    var removed = 0;
    while (removed < ev.count && s.length && s[s.length - 1] === ev.color) { s.pop(); removed++; }
    stats.bursts++; stats.maxCombo = Math.max(stats.maxCombo, ev.combo);
    audio.play('burst', { combo: ev.combo }); haptic(ev.combo > 1 ? [20, 30, 30] : 25);
    var p = cellTopPos(ev.cell, s.length);
    spawnBurstFx(p.x, p.y, ev.color, ev.count);
    floaters.push({ x: p.x, y: p.y - 10, text: '+' + ev.points + (ev.combo > 1 ? '  COMBO ×' + ev.combo : ''), start: now, dur: 1100, combo: ev.combo });
    // ice cracks / thaws
    G.cells[ev.cell].nb.forEach(function (j) {
      if (dispIce[j] > 0) {
        var wasFrozen = dispIce[j];
        dispIce[j] = G.cells[j].ice <= dispIce[j] - 1 ? G.cells[j].ice : dispIce[j] - 1;
        if (ev.thawed.indexOf(j) >= 0) dispIce[j] = 0;
        var ip = cellTopPos(j, 0);
        spawnIceFx(ip.x, ip.y);
        if (wasFrozen && !dispIce[j]) { stats.thaws++; audio.play('thaw'); floaters.push({ x: ip.x, y: ip.y - 6, text: 'THAWED', start: now, dur: 1000, combo: 0 }); }
      }
    });
    showCombo(ev.combo);
  }
  function finishAnim() {
    anim = null;
    syncDisp();
    if (G.tray.every(function (t) { return !t; })) { L.dealTray && 0; }
    updateHud(); saveRun();
    if (showcase) return;
    if (G.won) setTimeout(showWin, 450);
    else if (G.over) setTimeout(showLose, 450);
  }
  var comboTimer = 0;
  function showCombo(c) {
    var b = $('combo-badge');
    if (c > 1) { b.textContent = 'COMBO ×' + c; b.classList.remove('hidden'); clearTimeout(comboTimer); comboTimer = setTimeout(function () { b.classList.add('hidden'); }, 1800); }
  }

  // ------------------------------------------------------------------ fx
  function spawnBurstFx(x, y, color, count) {
    var col = COLORS[color];
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 170;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0, max: 0.6 + Math.random() * 0.5, r: 2 + Math.random() * 3.5, color: i % 3 === 0 ? '#fff6d0' : (i % 3 === 1 ? col.light : col.base), kind: 'spark' });
    }
    for (var k = 0; k < Math.min(12, 4 + count / 2); k++) {
      var a2 = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      particles.push({ x: x, y: y, vx: Math.cos(a2) * (50 + Math.random() * 120), vy: Math.sin(a2) * (120 + Math.random() * 120), life: 0, max: 0.9 + Math.random() * 0.4, r: 4 + Math.random() * 2.5, kind: 'coin', rot: Math.random() * 6 });
    }
    particles.push({ x: x, y: y, life: 0, max: 0.45, r: view.size * 0.6, kind: 'ring', color: col.light });
  }
  function spawnIceFx(x, y) {
    for (var i = 0; i < 12; i++) {
      var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 100;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0, max: 0.6, r: 2 + Math.random() * 2.5, color: i % 2 ? '#e6f8ff' : '#9fdcf5', kind: 'spark' });
    }
  }
  var lastFrame = 0;
  function updateFx(now) {
    var dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016); lastFrame = now;
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i]; p.life += dt;
      if (p.life >= p.max) { particles.splice(i, 1); continue; }
      if (p.kind !== 'ring') { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; if (p.kind === 'coin') p.rot += dt * 9; }
    }
    for (var j = floaters.length - 1; j >= 0; j--) if (now - floaters[j].start > floaters[j].dur) floaters.splice(j, 1);
    for (var k = pulses.length - 1; k >= 0; k--) if (now - pulses[k].start > pulses[k].dur) pulses.splice(k, 1);
  }

  // ------------------------------------------------------------------ layout
  function ensureBench() {
    if (bench) return;
    bench = document.createElement('canvas');
    bench.id = 'tray-canvas';
    bench.setAttribute('aria-label', '3-stack tray');
    $('side-bench').appendChild(bench);
    bctx = bench.getContext('2d');
  }
  function cellUnit(c) { return { x: Math.sqrt(3) * (c.q + c.r / 2), y: 1.5 * c.r * ISO }; }
  function layout() {
    if (!canvas) return;
    ensureBench();
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    view.w = w; view.h = h; view.dpr = dpr; view.wide = isWide();
    var boardH = h, trayTop = h;
    if (!view.wide) {
      var trayH = clamp(h * 0.2, 104, 160);
      trayTop = h - trayH;
      boardH = trayTop;
      view.tray = { x: w * 0.06, y: trayTop + 6, w: w * 0.88, h: trayH - 12, bench: false };
    } else {
      var br = bench.getBoundingClientRect();
      view.benchW = Math.max(1, Math.round(br.width)); view.benchH = Math.max(1, Math.round(br.height));
      if (bench.width !== Math.round(view.benchW * dpr) || bench.height !== Math.round(view.benchH * dpr)) { bench.width = Math.round(view.benchW * dpr); bench.height = Math.round(view.benchH * dpr); }
      view.tray = { x: 8, y: 8, w: view.benchW - 16, h: view.benchH - 16, bench: true };
    }
    if (!G) return;
    // fit board
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    G.cells.forEach(function (c) { var u = cellUnit(c); minX = Math.min(minX, u.x - Math.sqrt(3) / 2); maxX = Math.max(maxX, u.x + Math.sqrt(3) / 2); minY = Math.min(minY, u.y - ISO); maxY = Math.max(maxY, u.y + ISO); });
    var maxStack = 12;
    var padX = 14;
    var sizeW = (w - padX * 2) / (maxX - minX);
    var headroom = 0.0;
    // vertical: board plane + stack extrusion + headroom for arcs
    var sizeH = (boardH - 24) / ((maxY - minY) + maxStack * 0.27 + 1.2);
    var size = Math.min(sizeW, sizeH, view.wide ? 62 : 46);
    view.size = size; view.th = Math.max(4, size * 0.27);
    var planeH = (maxY - minY) * size;
    var stackRoom = maxStack * view.th;
    var top = (boardH - planeH - stackRoom) / 2 + stackRoom;
    view.ox = w / 2 - (minX + maxX) / 2 * size;
    view.oy = top - minY * size;
    view.boardBottom = top + planeH;
  }
  function cellBase(id) { var u = cellUnit(G.cells[id]); return { x: view.ox + u.x * view.size, y: view.oy + u.y * view.size }; }
  function cellTopPos(id, level) { var b = cellBase(id); return { x: b.x, y: b.y - level * view.th - view.th }; }

  // ------------------------------------------------------------------ drawing helpers
  function hexPath(c, cx, cy, rx, ry) {
    c.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = Math.PI / 180 * (60 * i - 30);
      var x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = clamp(Math.round(r + amt), 0, 255); g = clamp(Math.round(g + amt), 0, 255); b = clamp(Math.round(b + amt), 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  // draws one extruded hex tile whose TOP face is centred at (cx, cy)
  function drawTile(c, cx, cy, size, th, colorIdx, alpha, scaleX) {
    var col = COLORS[colorIdx];
    var rx = size * 0.955 * (scaleX || 1), ry = size * ISO * 0.955;
    var a0 = Math.PI / 180 * 30, a1 = Math.PI / 180 * 90, a2 = Math.PI / 180 * 150;
    var pr = cx + rx * Math.cos(a0), prY = cy + ry * Math.sin(a0);
    var pb = cx, pbY = cy + ry;
    var pl = cx + rx * Math.cos(a2), plY = cy + ry * Math.sin(a2);
    c.save();
    if (alpha !== undefined) c.globalAlpha = alpha;
    // right side face
    c.beginPath(); c.moveTo(pr, prY); c.lineTo(pb, pbY); c.lineTo(pb, pbY + th); c.lineTo(pr, prY + th); c.closePath();
    c.fillStyle = shade(col.side, -38); c.fill();
    // left side face
    c.beginPath(); c.moveTo(pl, plY); c.lineTo(pb, pbY); c.lineTo(pb, pbY + th); c.lineTo(pl, plY + th); c.closePath();
    c.fillStyle = shade(col.side, -8); c.fill();
    // side bevel highlight near the top edge
    c.beginPath(); c.moveTo(pl, plY + th * 0.18); c.lineTo(pb, pbY + th * 0.18); c.lineTo(pr, prY + th * 0.18);
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = Math.max(1, th * 0.16); c.stroke();
    // seam at bottom
    c.beginPath(); c.moveTo(pl, plY + th); c.lineTo(pb, pbY + th); c.lineTo(pr, prY + th);
    c.strokeStyle = 'rgba(40,15,5,0.28)'; c.lineWidth = 1; c.stroke();
    // top face
    hexPath(c, cx, cy, rx, ry);
    var g = c.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    g.addColorStop(0, col.light); g.addColorStop(0.45, col.base); g.addColorStop(1, shade(col.base, -22));
    c.fillStyle = g; c.fill();
    c.lineWidth = Math.max(1, size * 0.045); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.stroke();
    // inner bevel ring
    hexPath(c, cx, cy, rx * 0.72, ry * 0.72);
    c.lineWidth = Math.max(1, size * 0.035); c.strokeStyle = 'rgba(255,255,255,0.32)'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.07)'; c.fill();
    // specular gloss
    c.beginPath();
    c.ellipse(cx - rx * 0.32, cy - ry * 0.38, rx * 0.3, ry * 0.16, -0.35, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
    if (colorIdx === 7) { hexPath(c, cx, cy, rx, ry); c.lineWidth = Math.max(1, size * 0.05); c.strokeStyle = 'rgba(70,55,40,0.55)'; c.stroke(); }
    c.restore();
  }
  function drawStack(c, cx, cyBase, stack, size, th, skipTopLevels, alpha) {
    // cyBase: centre of the socket plane; tiles rise upward
    for (var k = 0; k < stack.length; k++) {
      var cy = cyBase - (k + 1) * th;
      drawTile(c, cx, cy, size, th, stack[k], alpha);
    }
  }
  function drawSocket(c, cx, cy, size, cell, id, now) {
    var rx = size * 0.98, ry = size * ISO * 0.98;
    // socket base thickness
    var depth = size * 0.16;
    var a0 = Math.PI / 180 * 30, a2 = Math.PI / 180 * 150;
    c.beginPath();
    c.moveTo(cx + rx * Math.cos(a2), cy + ry * Math.sin(a2)); c.lineTo(cx, cy + ry); c.lineTo(cx + rx * Math.cos(a0), cy + ry * Math.sin(a0));
    c.lineTo(cx + rx * Math.cos(a0), cy + ry * Math.sin(a0) + depth); c.lineTo(cx, cy + ry + depth); c.lineTo(cx + rx * Math.cos(a2), cy + ry * Math.sin(a2) + depth);
    c.closePath(); c.fillStyle = '#7a4526'; c.fill();
    // bevelled rim
    hexPath(c, cx, cy, rx, ry);
    var rg = c.createLinearGradient(cx, cy - ry, cx, cy + ry);
    rg.addColorStop(0, '#f4c896'); rg.addColorStop(1, '#c47f4c');
    c.fillStyle = rg; c.fill();
    c.lineWidth = 1.2; c.strokeStyle = 'rgba(90, 45, 18, 0.55)'; c.stroke();
    // sunken inner socket
    hexPath(c, cx, cy + size * 0.02, rx * 0.8, ry * 0.8);
    var ig = c.createLinearGradient(cx, cy - ry * 0.8, cx, cy + ry * 0.8);
    ig.addColorStop(0, '#8a4f2c'); ig.addColorStop(1, '#b9743f');
    c.fillStyle = ig; c.fill();
    c.lineWidth = 1; c.strokeStyle = 'rgba(255, 225, 180, 0.35)'; c.stroke();
    if (cell.ice > 0 && dispIce[id] > 0) drawIce(c, cx, cy, size, dispIce[id]);
    // highlight for placement targets
    var highlight = false;
    if ((drag && drag.moved) || selectedTray >= 0) highlight = L.placeable(cell) && !disp[id].length;
    if (highlight) {
      hexPath(c, cx, cy, rx * 0.8, ry * 0.8);
      c.fillStyle = hoverCell === id ? 'rgba(255, 240, 170, 0.55)' : 'rgba(255, 240, 170, 0.18)';
      c.fill();
      if (hoverCell === id) { c.lineWidth = 2.5; c.strokeStyle = '#fff3b0'; c.stroke(); }
    }
    if (mode.swap && mode.swapFirst === id) { hexPath(c, cx, cy, rx, ry); c.lineWidth = 3; c.strokeStyle = '#fff3b0'; c.stroke(); }
  }
  function drawIce(c, cx, cy, size, hp) {
    var rx = size * 0.96, ry = size * ISO * 0.96;
    c.save();
    hexPath(c, cx, cy - size * 0.08, rx, ry);
    var g = c.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    g.addColorStop(0, 'rgba(235, 250, 255, 0.95)'); g.addColorStop(0.5, 'rgba(160, 220, 245, 0.9)'); g.addColorStop(1, 'rgba(110, 180, 220, 0.92)');
    c.fillStyle = g; c.fill();
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(cx - rx * 0.5, cy - ry * 0.2); c.lineTo(cx - rx * 0.1, cy + ry * 0.05); c.lineTo(cx + rx * 0.15, cy - ry * 0.25); c.lineTo(cx + rx * 0.55, cy + ry * 0.1); c.stroke();
    c.fillStyle = '#1d5e83'; c.font = '900 ' + Math.round(size * 0.42) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(hp > 1 ? '❄' + hp : '❄', cx, cy + ry * 0.35);
    c.restore();
  }

  function drawBoard(c, now) {
    if (!G) return;
    var order = G.cells.map(function (cell, id) { return id; }).sort(function (a, b) { return cellBase(a).y - cellBase(b).y || cellBase(a).x - cellBase(b).x; });
    // soft ground shadow under the honeycomb
    order.forEach(function (id) {
      var b = cellBase(id);
      drawSocket(c, b.x, b.y, view.size, G.cells[id], id, now);
      var s = disp[id];
      if (s && s.length) {
        var lift = 0;
        for (var p = 0; p < pulses.length; p++) if (pulses[p].cell === id) { var t = (now - pulses[p].start) / pulses[p].dur; lift = Math.sin(t * Math.PI) * view.th * (pulses[p].soft ? 0.12 : 0.35); }
        drawStack(c, b.x, b.y - lift, s, view.size, view.th);
        // top-group count pip when close to bursting
        var g = L.topGroup(s);
        if (g.count >= 7) {
          var tp = { x: b.x, y: b.y - lift - s.length * view.th };
          c.save();
          c.font = '900 ' + Math.round(view.size * 0.36) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.lineWidth = 3; c.strokeStyle = 'rgba(60, 25, 10, 0.75)'; c.strokeText(String(g.count), tp.x, tp.y - view.th * 0.05);
          c.fillStyle = g.count >= 9 ? '#fff1a0' : '#fff'; c.fillText(String(g.count), tp.x, tp.y - view.th * 0.05);
          c.restore();
        }
      }
    });
  }
  function drawFlights(c, now) {
    flights.forEach(function (f) {
      var t = clamp((now - f.start) / f.dur, 0, 1);
      var a = cellTopPos(f.from, f.fromLvl - 1), b = cellTopPos(f.to, f.toLvl - 1);
      var e = easeInOut(t);
      var x = lerp(a.x, b.x, e);
      var arc = Math.max(view.size * 1.1, Math.abs(a.x - b.x) * 0.45 + view.size * 0.6);
      var y = lerp(a.y, b.y, e) - Math.sin(t * Math.PI) * arc;
      // 3D-like flip: horizontal squash through the tumble
      var sx = 0.5 + 0.5 * Math.abs(Math.cos(t * Math.PI));
      c.save();
      c.globalAlpha = 0.22; c.fillStyle = '#3a1c0c';
      c.beginPath(); c.ellipse(x, lerp(a.y, b.y, e) + view.th * 1.4, view.size * 0.7, view.size * 0.22, 0, 0, Math.PI * 2); c.fill();
      c.restore();
      drawTile(c, x, y, view.size, view.th, f.color, 1, sx);
    });
  }
  function drawFx(c, now) {
    particles.forEach(function (p) {
      var t = p.life / p.max;
      c.save();
      c.globalAlpha = 1 - t;
      if (p.kind === 'ring') { c.beginPath(); c.ellipse(p.x, p.y, p.r * (1 + t * 2.2), p.r * (1 + t * 2.2) * ISO, 0, 0, Math.PI * 2); c.lineWidth = 4 * (1 - t) + 1; c.strokeStyle = '#fff4c0'; c.stroke(); }
      else if (p.kind === 'coin') {
        var w = Math.abs(Math.cos(p.rot)) * p.r + 0.8;
        c.beginPath(); c.ellipse(p.x, p.y, w, p.r, 0, 0, Math.PI * 2); c.fillStyle = '#f7c83c'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#9a6c16'; c.stroke();
      } else { c.beginPath(); c.arc(p.x, p.y, p.r * (1 - t * 0.5), 0, Math.PI * 2); c.fillStyle = p.color; c.fill(); }
      c.restore();
    });
    floaters.forEach(function (f) {
      var t = (now - f.start) / f.dur;
      c.save();
      c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      c.font = '900 ' + Math.round((f.combo > 1 ? 19 : 16) + view.size * 0.08) + 'px sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 4; c.strokeStyle = 'rgba(80, 35, 10, 0.85)';
      c.strokeText(f.text, f.x, f.y - t * 46);
      c.fillStyle = f.combo > 1 ? '#ffe27a' : '#fff8e0';
      c.fillText(f.text, f.x, f.y - t * 46);
      c.restore();
    });
  }

  // tray drawing (works on stage canvas or side bench canvas)
  function traySlotPos(i) { var T = view.tray; var sw = T.w / 3; return { x: T.x + sw * (i + 0.5), y: T.y + T.h * 0.66 }; }
  function traySize() { var T = view.tray; return Math.min(T.w / 3 * 0.36, T.h * 0.2, 34); }
  function drawTray(c, now) {
    if (!G || !view.tray) return;
    var T = view.tray;
    c.save();
    var rr = 18;
    c.beginPath(); c.roundRect ? c.roundRect(T.x, T.y, T.w, T.h, rr) : c.rect(T.x, T.y, T.w, T.h);
    var g = c.createLinearGradient(0, T.y, 0, T.y + T.h);
    g.addColorStop(0, 'rgba(255, 244, 222, 0.80)'); g.addColorStop(1, 'rgba(240, 206, 160, 0.82)');
    c.fillStyle = g; c.fill();
    c.lineWidth = 1.6; c.strokeStyle = 'rgba(170, 110, 50, 0.7)'; c.stroke();
    c.fillStyle = 'rgba(120, 64, 24, 0.85)'; c.font = '900 10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top';
    c.fillText('3-STACK TRAY', T.x + T.w / 2, T.y + 5);
    var size = traySize(), th = Math.max(3.5, size * 0.3);
    for (var i = 0; i < 3; i++) {
      var p = traySlotPos(i);
      // slot pad
      hexPath(c, p.x, p.y, size * 1.25, size * 1.25 * ISO);
      c.fillStyle = 'rgba(150, 90, 40, 0.22)'; c.fill();
      var st = G.tray[i];
      if (!st) continue;
      if (drag && drag.tray === i && drag.moved) { drawStack(c, p.x, p.y, st, size, th, 0, 0.25); continue; }
      var sel = selectedTray === i;
      if (sel) { hexPath(c, p.x, p.y, size * 1.3, size * 1.3 * ISO); c.lineWidth = 3; c.strokeStyle = '#e8962a'; c.stroke(); }
      var bob = sel ? Math.sin(now / 180) * 2 - 4 : 0;
      drawStack(c, p.x, p.y + bob, st, size, th);
    }
    c.restore();
  }
  function drawDragGhost(c) {
    if (!drag || !drag.moved || !G) return;
    var st = G.tray[drag.tray]; if (!st) return;
    var size = view.size, th = view.th;
    var x = drag.x, y = drag.y - size * 0.9;
    if (hoverCell >= 0) { var b = cellBase(hoverCell); x = b.x; y = b.y - size * 0.6; }
    c.save();
    c.globalAlpha = 0.2; c.fillStyle = '#3a1c0c';
    hexPath(c, x, y + st.length * th + size * 0.4, size, size * ISO); c.fill();
    c.restore();
    drawStack(c, x, y, st, size, th, 0, 0.92);
  }

  var frozenAt = 0; // QA-only: hold the animation timeline for deterministic mid-cascade screenshots
  function render(now) {
    if (!ctx) return;
    if (frozenAt) now = frozenAt;
    processAnim(now);
    updateFlights(now);
    updateFx(now);
    var dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    drawBoard(ctx, now);
    if (!view.wide) drawTray(ctx, now);
    drawFlights(ctx, now);
    drawFx(ctx, now);
    drawDragGhost(ctx);
    if (view.wide && bctx) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, view.benchW, view.benchH);
      drawTray(bctx, now);
    }
    requestAnimationFrame(render);
  }

  // ------------------------------------------------------------------ input
  function stagePoint(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function trayPoint(e, onBench) {
    if (!onBench) return stagePoint(e);
    var b = bench.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }
  function trayHit(p) {
    if (!G || !view.tray) return -1;
    var size = traySize();
    for (var i = 0; i < 3; i++) {
      var s = traySlotPos(i);
      if (Math.abs(p.x - s.x) <= size * 1.6 && p.y >= view.tray.y && p.y <= view.tray.y + view.tray.h) return G.tray[i] ? i : -1;
    }
    return -1;
  }
  function cellAt(x, y) {
    if (!G) return -1;
    var best = -1, bd = 1e9;
    for (var id = 0; id < G.cells.length; id++) {
      var b = cellBase(id);
      var top = b.y - (disp[id] ? disp[id].length : 0) * view.th;
      // check against the top face and the column
      var dx = Math.abs(x - b.x) / view.size;
      if (dx > 0.9) continue;
      if (y < top - view.size * ISO * 1.0 || y > b.y + view.size * ISO * 1.0) continue;
      var d = dx + Math.abs(y - (top + b.y) / 2) / (view.size * 3);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  function onDown(e, onBench) {
    if (!G || anyOverlayOpen()) return;
    e.preventDefault(); audio.unlock();
    var sp = stagePoint(e);
    if (onBench) { var bp0 = trayPoint(e, true); sp = benchToStage(bp0); }
    if (mode.hammer || mode.swap) { if (!onBench) handleBoosterTap(sp); return; }
    var tp = trayPoint(e, onBench);
    var ti = trayHit(tp);
    if (ti >= 0) {
      drag = { tray: ti, x: sp.x, y: sp.y, sx: sp.x, sy: sp.y, moved: false };
      try { (onBench ? bench : canvas).setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (onBench) return;
    if (selectedTray >= 0) {
      var cid = cellAt(sp.x, sp.y);
      if (cid >= 0 && L.placeable(G.cells[cid])) { tryPlace(selectedTray, cid); return; }
      selectedTray = -1;
    }
  }
  function benchToStage(p) { var b = bench.getBoundingClientRect(), c = canvas.getBoundingClientRect(); return { x: p.x + b.left - c.left, y: p.y + b.top - c.top }; }
  function onMove(e, onBench) {
    if (!drag) return;
    e.preventDefault();
    var sp = stagePoint(e); if (onBench) sp = benchToStage(trayPoint(e, true));
    drag.x = sp.x; drag.y = sp.y;
    if (Math.hypot(sp.x - drag.sx, sp.y - drag.sy) > 7) { if (!drag.moved) audio.play('pick'); drag.moved = true; }
    if (drag.moved) {
      var cid = cellAt(sp.x, sp.y + view.size * 0.6);
      hoverCell = cid >= 0 && L.placeable(G.cells[cid]) ? cid : -1;
    }
  }
  function onUp(e, onBench) {
    if (!drag) return;
    var d = drag; drag = null; hoverCell = -1;
    if (!d.moved) { selectedTray = selectedTray === d.tray ? -1 : d.tray; audio.play('pick'); return; }
    var cid = cellAt(d.x, d.y + view.size * 0.6);
    if (cid < 0) cid = cellAt(d.x, d.y);
    if (cid >= 0 && L.placeable(G.cells[cid])) tryPlace(d.tray, cid);
    else { audio.play('reject'); selectedTray = -1; }
  }
  function handleBoosterTap(sp) {
    var cid = cellAt(sp.x, sp.y);
    if (cid < 0) return;
    if (mode.hammer) {
      if (!G.cells[cid].stack.length) { showToast('Pick a socket with a stack'); return; }
      L.hammer(G, cid); syncDisp(); audio.play('hammer'); haptic(30);
      var p = cellTopPos(cid, 0); spawnBurstFx(p.x, p.y, 2, 6);
      mode.hammer = false; hideHint(); refreshBoosters(); updateHud(); saveRun();
      showToast('Stack smashed!');
      return;
    }
    if (mode.swap) {
      if (mode.swapFirst < 0) {
        if (!G.cells[cid].stack.length) { showToast('Pick a stack first'); return; }
        mode.swapFirst = cid; $('hint-text').textContent = 'Now tap the stack or empty socket to swap with'; return;
      }
      if (cid === mode.swapFirst) { mode.swapFirst = -1; return; }
      if (G.cells[cid].ice) { showToast('Frozen sockets cannot swap'); return; }
      var before = G.cells.map(function (c) { return c.stack.slice(); });
      var res = L.swap(G, mode.swapFirst, cid);
      var firstId = mode.swapFirst;
      mode.swap = false; mode.swapFirst = -1; hideHint(); refreshBoosters();
      if (!res) { syncDisp(); return; }
      var A = firstId;
      disp = before; var t = disp[A]; disp[A] = disp[cid]; disp[cid] = t;
      audio.play('swap');
      startTimeline(res.events);
      updateHud();
    }
  }
  function showHint(text) { $('hint-text').textContent = text; $('hint-banner').classList.remove('hidden'); }
  function hideHint() { $('hint-banner').classList.add('hidden'); }

  // ------------------------------------------------------------------ boosters / rewarded
  function rewarded(placement, label, onReward) {
    if (!ads) { onReward(); return; }
    ads.showRewarded(placement, label).then(function (r) { if (r && r.rewarded) onReward(); else showToast('Ad not completed — no reward'); }).catch(function () {});
  }
  function useBooster(kind) {
    if (!G || busy() || G.won) return;
    audio.play('tap');
    if (mode.hammer || mode.swap) { mode.hammer = mode.swap = false; mode.swapFirst = -1; hideHint(); refreshBoosters(); return; }
    if (kind === 'hammer') {
      if (!G.cells.some(function (c) { return c.stack.length; })) { showToast('No stacks to smash'); return; }
      rewarded('hammer_clear', 'Hammer Clear', function () { mode.hammer = true; selectedTray = -1; showHint('🔨 Tap any stack to smash it off the board'); refreshBoosters(); audio.play('boost'); });
    } else if (kind === 'swap') {
      rewarded('swap_two_stacks', 'Swap Two Stacks', function () { mode.swap = true; mode.swapFirst = -1; selectedTray = -1; showHint('⇄ Tap a stack, then another socket to swap'); refreshBoosters(); audio.play('boost'); });
    } else if (kind === 'refresh') {
      rewarded('refresh_tray', 'Refresh Tray', function () { L.refreshTray(G); G.over = false; audio.play('deal'); hideOverlay('lose-overlay'); updateHud(); saveRun(); showToast('Fresh stacks dealt!'); });
    }
  }
  function refreshBoosters() {
    document.querySelectorAll('[data-boost]').forEach(function (b) {
      var k = b.getAttribute('data-boost');
      b.classList.toggle('armed', (k === 'hammer' && mode.hammer) || (k === 'swap' && mode.swap));
    });
  }

  // ------------------------------------------------------------------ win / lose
  function showWin() {
    if (!G || !G.won) return;
    var stars = G.moves <= G.goal / 4 + 6 ? 3 : G.moves <= G.goal / 3 + 10 ? 2 : 1;
    winCoins = 20 + Math.round(G.coinsEarned / 2) + stars * 10;
    doubled = false;
    save.coins += winCoins;
    var title = 'Stage Complete!', eyebrow = 'HONEYCOMB CLEARED', nextLabel = 'Next Stage';
    if (G.cfg.mode === 'stage') {
      lastCompletedLevel = G.cfg.level;
      save.stagesCleared++;
      if (G.cfg.level >= save.level) save.level = G.cfg.level + 1;
    } else if (G.cfg.mode === 'daily') { eyebrow = 'DAILY HONEYCOMB · ' + G.cfg.date; title = 'Daily Complete!'; nextLabel = 'Back to Stages'; lastCompletedLevel = 0; }
    save.run = null; persist();
    $('win-eyebrow').textContent = eyebrow; $('win-title').textContent = title;
    $('win-score').textContent = G.score.toLocaleString();
    $('win-sub').textContent = G.moves + ' moves · ' + G.cleared + ' tiles cleared · Max combo ×' + G.maxCombo;
    $('win-coins').textContent = '+' + winCoins;
    $('btn-double-coins').classList.remove('hidden');
    $('btn-next-level').textContent = nextLabel;
    var st = $('win-stars').children; for (var i = 0; i < 3; i++) st[i].classList.toggle('on', i < stars);
    audio.play('win');
    var leagueNote = '';
    if (social) {
      try {
        if (G.cfg.mode === 'daily') { var d = social.completeDaily(G.score); if (d && d.league) leagueNote = ' · League #' + d.league.rankAfter; }
        else { var l = social.reportScore({ score: G.score, mode: 'classic', points: 20 + stars * 10 }); if (l) leagueNote = ' · League #' + l.rankAfter; }
      } catch (e) {}
    }
    if (leagueNote) $('win-sub').textContent += leagueNote;
    showOverlay('win-overlay'); updateHud();
  }
  function showLose() {
    if (!G || !G.over || G.won) return;
    audio.play('lose');
    var daily = G.cfg.mode === 'daily';
    $('lose-eyebrow').textContent = G.cfg.mode === 'endless' ? 'ZEN GARDEN FULL' : 'HONEYCOMB FULL';
    $('lose-title').textContent = G.cfg.mode === 'endless' ? 'Zen Run Ended' : 'No Empty Sockets Left';
    $('lose-sub').textContent = G.cfg.mode === 'endless' ? ('You cleared ' + G.cleared + ' tiles · Score ' + G.score.toLocaleString()) : 'Every socket is filled and no cascades remain.';
    if (G.cfg.mode === 'endless' && G.score > save.bestZen) { save.bestZen = G.score; persist(); }
    $('btn-revive').classList.toggle('hidden', G.revived);
    $('btn-daily-retry').classList.toggle('hidden', !daily);
    $('btn-retry').textContent = G.cfg.mode === 'endless' ? 'New Zen Run' : daily ? 'Back to Stages' : 'Restart Stage';
    showOverlay('lose-overlay'); saveRun();
  }
  async function goNextLevel() {
    audio.play('tap');
    hideOverlay('win-overlay');
    if (G && G.cfg.mode === 'stage') {
      if (ads) { try { await ads.maybeShowInterstitial({ placement: 'next_level', completedLevels: lastCompletedLevel }); } catch (e) {} }
      startStage(G.cfg.level + 1);
    } else startStage(save.level);
  }

  // ------------------------------------------------------------------ HUD
  function updateHud() {
    if (!G) return;
    var goal = G.goal, cleared = Math.min(G.cleared, goal || G.cleared);
    var pct = goal ? clamp(G.cleared / goal, 0, 1) : 0;
    $('level-label').textContent = stageLabel();
    $('shape-label').textContent = (G.cfg.shapeName || '').toUpperCase() + ' · ' + G.colors + ' COLORS';
    $('coin-count').textContent = save.coins.toLocaleString();
    $('score-count').textContent = G.score.toLocaleString();
    var mp = $('mode-pill');
    mp.textContent = G.cfg.mode === 'daily' ? 'DAILY' : G.cfg.mode === 'endless' ? 'ZEN' : 'STAGE';
    mp.classList.toggle('daily', G.cfg.mode === 'daily');
    $('goal-label').textContent = goal ? ('Cleared ' + cleared + ' / ' + goal + ' hex tiles') : ('Zen · ' + G.cleared + ' tiles cleared · Best ' + save.bestZen);
    $('goal-fill').style.width = (goal ? pct * 100 : (G.cleared % 100)) + '%';
    $('streak-pill').textContent = 'Day Streak ' + streakDay() + '/7';
    $('streak-fill').style.width = (streakDay() / 7 * 100) + '%';
    $('side-level').textContent = G.cfg.mode === 'stage' ? G.cfg.level : stageLabel();
    $('side-cleared').textContent = goal ? (cleared + '/' + goal) : String(G.cleared);
    $('side-score').textContent = G.score.toLocaleString();
    $('side-combo').textContent = '×' + G.maxCombo;
    $('side-goal-pct').textContent = goal ? Math.round(pct * 100) + '%' : '∞';
    $('side-goal-fill').style.width = (goal ? pct * 100 : (G.cleared % 100)) + '%';
    var hl = save.run && save.run.data && !save.run.data.won ? save.run.data.cfg : null;
    $('home-level').textContent = save.level > MAX_LEVELS ? 'M' + (save.level - MAX_LEVELS) : save.level;
    $('home-coins').textContent = save.coins.toLocaleString();
    $('home-streak').textContent = streakDay() + '/7';
    $('btn-play').textContent = hl && hl.mode === 'stage' ? 'Continue Stage ' + hl.level : 'Play Stage ' + save.level;
    refreshBoosters();
  }

  // ------------------------------------------------------------------ social
  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'hexa-flow',
      gameName: 'Hexa Flow',
      callsignPrefix: 'HEXA',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league', '#btn-home-friends'],
      dailyModifiers: ['Classic honeycomb', 'Frozen sockets', 'Extra colours', 'Twin islands', 'Star crown'],
      hooks: {
        startDaily: function (ch) { startDaily(ch); },
        grantReward: function (r) { if (r && r.coins) { save.coins += r.coins; updateHud(); persist(); } },
        getShareScore: function () { return Math.max(100, G ? G.score : save.stagesCleared * 100); },
        playSound: function (name) { audio.play(name === 'rankUp' ? 'win' : 'tap'); }
      }
    });
  }
  function shareCurrentScore() {
    if (!social) return;
    social.shareChallenge(Math.max(100, G ? G.score : 100), G && G.cfg.mode === 'daily' ? G.cfg.date : undefined).then(function (r) {
      showToast(r.method === 'copied' ? 'Challenge link copied!' : r.method === 'failed' ? 'Could not share' : 'Challenge shared!');
    });
  }
  function buildRail() {
    var rail = $('rail-boosters');
    rail.innerHTML = '';
    document.querySelectorAll('#boosters .booster').forEach(function (b) { rail.appendChild(b.cloneNode(true)); });
    document.querySelectorAll('[data-boost]').forEach(function (b) { b.addEventListener('click', function () { useBooster(b.getAttribute('data-boost')); }); });
  }
  function syncSettingsUI() {
    [['toggle-sound', save.settings.sound], ['toggle-haptics', save.settings.haptics]].forEach(function (p) {
      var b = $(p[0]); b.classList.toggle('on', p[1]); b.textContent = p[1] ? 'ON' : 'OFF'; b.setAttribute('aria-pressed', p[1] ? 'true' : 'false');
    });
  }

  function wireEvents() {
    canvas.addEventListener('pointerdown', function (e) { onDown(e, false); });
    canvas.addEventListener('pointermove', function (e) { onMove(e, false); });
    canvas.addEventListener('pointerup', function (e) { onUp(e, false); });
    canvas.addEventListener('pointercancel', function () { drag = null; hoverCell = -1; });
    ensureBench();
    bench.addEventListener('pointerdown', function (e) { onDown(e, true); });
    bench.addEventListener('pointermove', function (e) { onMove(e, true); });
    bench.addEventListener('pointerup', function (e) { onUp(e, true); });
    bench.addEventListener('pointercancel', function () { drag = null; hoverCell = -1; });

    $('btn-home').onclick = function () { audio.play('tap'); saveRun(); updateHud(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () {
      audio.unlock(); audio.play('tap');
      if (save.run && save.run.data && !save.run.data.won && restoreRun()) { hideOverlay('home-overlay'); showToast('Welcome back — honeycomb restored'); if (G.won) showWin(); else if (G.over) showLose(); }
      else startStage(save.level);
    };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); else startDaily({ date: utcDateStr() }); };
    $('btn-home-zen').onclick = function () { audio.unlock(); audio.play('tap'); startZen(); };
    $('btn-home-howto').onclick = function () { audio.play('tap'); showOverlay('howto-overlay'); };
    $('btn-howto-settings').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); showOverlay('howto-overlay'); };
    $('btn-howto-close').onclick = function () { audio.play('tap'); hideOverlay('howto-overlay'); };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettingsUI(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; audio.setEnabled(save.settings.sound); syncSettingsUI(); persist(); if (save.settings.sound) audio.play('tap'); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettingsUI(); persist(); if (save.settings.haptics) haptic(15); };
    $('btn-restart-level').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); restartStage(); };
    $('btn-privacy').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (ads) ads.showPrivacyOptions(); };
    $('btn-cancel-hint').onclick = function () { mode.hammer = mode.swap = false; mode.swapFirst = -1; hideHint(); refreshBoosters(); };

    $('btn-next-level').onclick = goNextLevel;
    $('btn-double-coins').onclick = function () {
      if (doubled) return;
      rewarded('double_stage_coins', '2× Stage Coins', function () { doubled = true; save.coins += winCoins; persist(); $('win-coins').textContent = '+' + (winCoins * 2); $('btn-double-coins').classList.add('hidden'); audio.play('coin'); updateHud(); });
    };
    $('btn-win-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };
    $('btn-win-league').onclick = function () { audio.play('tap'); if (social) social.open('league'); };
    $('btn-revive').onclick = function () {
      if (!G || G.revived) return;
      rewarded('second_chance_revive', 'Second Chance Revive', function () {
        var ids = L.reviveClear(G); syncDisp(); stats.revives++;
        ids.forEach(function (id) { var p = cellTopPos(id, 0); spawnBurstFx(p.x, p.y, 3, 6); });
        audio.play('hammer'); hideOverlay('lose-overlay'); updateHud(); saveRun(); showToast('4 crowded stacks cleared!');
      });
    };
    $('btn-daily-retry').onclick = function () {
      rewarded('daily_retry', 'Daily Retry', function () { hideOverlay('lose-overlay'); if (G) beginGame(L.dailyConfig(G.cfg.date)); });
    };
    $('btn-retry').onclick = function () { audio.play('tap'); hideOverlay('lose-overlay'); if (G && G.cfg.mode === 'daily') { save.run = null; persist(); startStage(save.level); } else restartStage(); };
    $('btn-lose-home').onclick = function () { audio.play('tap'); hideOverlay('lose-overlay'); saveRun(); updateHud(); showOverlay('home-overlay'); };
    $('btn-lose-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };
    window.addEventListener('resize', function () { layout(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveRun(); });
  }

  // ------------------------------------------------------------------ showcase (QA / store screenshots)
  // Builds a board with tall colourful stacks, places tray stacks that trigger arc-flip cascades and a 10+ burst.
  function findCell(q, r) { for (var i = 0; i < G.cells.length; i++) if (G.cells[i].q === q && G.cells[i].r === r) return i; return -1; }
  function setupShowcase(stage) {
    startStage(stage || 26);
    showcase = true;
    G.cells.forEach(function (c) { c.stack = []; c.ice = 0; });
    function set(q, r, s) { var i = findCell(q, r); if (i >= 0) G.cells[i].stack = s.slice(); return i; }
    // cascade rig: a line of three sockets a - b - c
    var rig = null;
    for (var i = 0; i < G.cells.length && !rig; i++) {
      var c = G.cells[i];
      for (var n = 0; n < c.nb.length && !rig; n++) {
        var bb = G.cells[c.nb[n]];
        var dq = bb.q - c.q, dr = bb.r - c.r;
        var opp = findCell(bb.q + dq, bb.r + dr);
        if (opp >= 0) rig = { a: i, b: c.nb[n], c: opp };
      }
    }
    var rigIds = rig ? [rig.a, rig.b, rig.c] : [];
    if (rig) {
      G.cells[rig.a].stack = [3, 3, 1, 1, 1, 0, 0, 0, 0, 0, 0];   // Coral x6 on top
      G.cells[rig.b].stack = [];                                  // target socket for the tray stack
      G.cells[rig.c].stack = [6, 6, 2, 2, 0, 0, 0];                // Coral x3 on top
    }
    // tall decorative stacks; chosen so no two neighbours (and no rig neighbour) share a top colour
    var deco = [
      [4, 4, 4, 1, 1, 1, 1, 6, 6], [2, 2, 5, 5, 5, 5, 0, 0, 0, 0], [7, 7, 3, 3, 3, 6, 6, 6, 6], [1, 1, 1, 2, 2, 2, 2, 5, 5, 5],
      [6, 6, 0, 0, 0, 3, 3], [5, 5, 5, 7, 7, 7, 7, 1, 1], [3, 3, 2, 2, 2, 4, 4, 4, 4, 4], [0, 0, 6, 6, 1, 1, 1],
      [2, 2, 2, 7, 7, 4, 4], [4, 4, 5, 5, 5, 6], [1, 1, 3, 3, 3, 3, 0, 0], [6, 6, 6, 2, 2, 7, 7, 7], [0, 0, 0, 5, 5, 3, 3]
    ];
    var order = G.cells.map(function (c, id) { return id; }).filter(function (id) { return rigIds.indexOf(id) < 0; });
    // spread picks
    var step = Math.max(1, Math.floor(order.length / 11)), k = 0;
    for (var oi = 0; oi < order.length; oi += step) {
      var id = order[oi], cell = G.cells[id];
      if (cell.stack.length) continue;
      var forbidden = {};
      cell.nb.forEach(function (j) {
        var s = G.cells[j].stack; if (s.length) forbidden[s[s.length - 1]] = 1;
        // also avoid matching the rig stacks' tops through the empty target
        G.cells[j].nb.forEach(function (m) { if (m === rigIds[1]) { rigIds.forEach(function (rid) { var rs = G.cells[rid].stack; if (rs.length) forbidden[rs[rs.length - 1]] = 1; }); } });
      });
      for (var d = 0; d < deco.length; d++) {
        var cand = deco[(k + d) % deco.length];
        if (!forbidden[cand[cand.length - 1]]) { cell.stack = cand.slice(); k++; break; }
      }
    }
    // ice sockets for visual variety on later shapes (kept away from rig)
    if (stage >= 9) { var iceSpot = order.filter(function (id) { return !G.cells[id].stack.length; }); if (iceSpot.length) G.cells[iceSpot[iceSpot.length - 1]].ice = 1; }
    G.tray = [[4, 4, 0, 0, 0, 0], [2, 2, 2, 5, 5, 5], [7, 7, 1, 1, 6]];
    syncDisp();
    layout(); updateHud();
    return rig;
  }
  function showcasePlay() {
    // place tray stack 0 on rig target -> cascade
    var target = -1;
    for (var i = 0; i < G.cells.length; i++) if (!G.cells[i].stack.length && !G.cells[i].ice) {
      var match = G.cells[i].nb.some(function (j) { var s = G.cells[j].stack; return s.length && s[s.length - 1] === 0; });
      if (match) { target = i; break; }
    }
    if (target < 0) return null;
    G.tray[0] = [4, 4, 0, 0, 0, 0];
    showcase = true;
    var ok = tryPlace(0, target);
    return { ok: ok, target: target };
  }

  // ------------------------------------------------------------------ boot
  function boot() {
    canvas = $('game-canvas'); ctx = canvas.getContext('2d');
    audio.setEnabled(save.settings.sound);
    touchStreak(); persist();
    buildRail(); wireEvents(); initSocial();
    layout();
    // keep a saved in-progress run intact for Continue; only deal a fresh stage when nothing is saved
    if (!(save.run && save.run.data && !save.run.data.won && restoreRun())) startStage(save.level);
    showOverlay('home-overlay');
    updateHud();
    if (ads) { ads.init().then(function () { ads.showBanner(); }).catch(function () {}); }
    requestAnimationFrame(render);
    window.HexaFlow = {
      game: function () { return G; },
      save: function () { return save; },
      stats: stats,
      startStage: startStage, startZen: startZen, startDaily: startDaily,
      place: tryPlace,
      busy: busy,
      flights: function () { return flights.length; },
      display: function () { return disp; },
      traySlotScreen: function (i) {
        var p = traySlotPos(i);
        if (view.tray && view.tray.bench) { var b = bench.getBoundingClientRect(); return { x: p.x + b.left, y: p.y + b.top }; }
        var r = canvas.getBoundingClientRect(); return { x: p.x + r.left, y: p.y + r.top };
      },
      cellScreen: function (id) { var b = cellBase(id); var r = canvas.getBoundingClientRect(); return { x: b.x + r.left, y: b.y + r.top - (disp[id] ? disp[id].length : 0) * view.th * 0.5 }; },
      setupShowcase: setupShowcase, showcasePlay: showcasePlay,
      freeze: function (on) { frozenAt = on ? (frozenAt || performance.now()) : 0; if (!on) requestAnimationFrame(render); },
      view: function () { return view; },
      lose: function () { G.over = true; showLose(); },
      win: function () { G.won = true; showWin(); }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
