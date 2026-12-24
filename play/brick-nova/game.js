/* Brick Nova — Deep-Space Neon Swipe Brick Breaker.
 * Stages (120 curated formations, Mega Boss every 5th) + Endless Survival + UTC Daily Blitz.
 * Physics: physics.js (4 sub-steps, circle-vs-AABB/triangle/hex, anti-horizontal-stall).
 * Weekly Leagues (SocialCompetitive), policy-compliant AdMob hooks (AdManager). */
(function () {
  'use strict';
  var P = window.BrickPhysics;
  var ads = window.AdManager;
  var audio = window.BrickAudio;
  var $ = function (id) { return document.getElementById(id); };
  var SAVE_KEY = 'brickNovaSave_v1';
  var TOTAL_STAGES = 120;

  var SKINS = [
    { id: 'plasma', name: 'Plasma Core', cost: 0, core: '#ffffff', mid: '#9ff6ff', edge: '#00c8ff', trail: '120,235,255' },
    { id: 'solar', name: 'Solar Flare', cost: 250, core: '#fffbe6', mid: '#ffd35a', edge: '#ff7a1a', trail: '255,190,80' },
    { id: 'emerald', name: 'Emerald Pulse', cost: 600, core: '#f0fff6', mid: '#5dffb0', edge: '#00a85a', trail: '90,255,170' },
    { id: 'prism', name: 'Prism Star', cost: 1200, core: '#ffffff', mid: '#ff9bf0', edge: '#8a4bff', trail: '230,140,255' }
  ];

  function defaultSave() {
    return { coins: 0, stage: 1, bestStage: 1, bestScore: 0, bestWave: 0, skin: 'plasma', unlocked: ['plasma'],
      runs: 0, stagesCleared: 0, streak: 1, lastDay: '', settings: { sound: true, haptics: true }, stars: {} };
  }
  var save = defaultSave();
  try { var raw = localStorage.getItem(SAVE_KEY); if (raw) { var o = JSON.parse(raw); for (var k in save) if (o[k] !== undefined) save[k] = o[k]; save.settings = Object.assign(defaultSave().settings, o.settings || {}); } } catch (e) {}
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function utcDay(d) { d = d || new Date(); return d.toISOString().slice(0, 10); }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  function touchStreak() {
    var t = utcDay();
    if (!save.lastDay) { save.streak = 1; save.lastDay = t; }
    else if (save.lastDay !== t) {
      var dd = dayDiff(save.lastDay, t);
      save.streak = dd === 1 ? (save.streak % 7) + 1 : 1;
      if (dd === 1) save.coins += 10 * save.streak;
      save.lastDay = t;
    }
    persist();
  }

  // ---------------- State ----------------
  var G = null, world = null, social = null;
  var canvas = $('game-canvas'), ctx = canvas.getContext('2d');
  var view = { w: 0, h: 0, s: 1, ox: 0, oy: 0, dpr: 1 };
  var particles = [], beams = [], floats = [], rings = [];
  var aim = null; // {dx, dy}
  var aiming = false;
  var speedMul = 1;
  var paused = false;
  var shake = 0;
  var timeScale = 1;
  var lastT = 0;
  var descendAnim = 0;
  var stars = [];

  function haptic(ms) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }

  function newGame(mode, stage, dailySeed) {
    G = {
      mode: mode, stage: stage || 1, wave: 1, turn: 1, score: 0, balls: 3, bonusBalls: 0,
      state: 'aim', revived: false, extraUsed: false, sweepUsed: 0, coinsEarned: 0, doubled: false,
      dailyRetried: false, ended: false, boss: false, shattered: 0, plusGot: 0, cleared: false, pendingEnd: 0
    };
    var seed = mode === 'daily' ? (dailySeed || P.hashStr('daily|' + utcDay())) : (mode === 'endless' ? (Date.now() & 0xffffffff) : stage * 31 + 7);
    world = P.createWorld({ seed: seed });
    G.rng = P.mulberry32(seed ^ 0x9e3779b9);
    particles = []; beams = []; floats = []; rings = [];
    speedMul = 1; aim = null; descendAnim = 0;
    if (mode === 'stages') {
      var sd = P.stageData(G.stage);
      sd.bricks.forEach(function (b) { P.addBrick(world, b.c, b.r, b.hp, b.shape, b.tri, { boss: b.boss, shield: b.shield }); });
      sd.orbs.forEach(function (o) { world.orbs.push({ c: o.c, r: o.r, type: o.type, taken: false }); });
      G.balls = sd.balls; G.boss = sd.boss;
    } else {
      G.balls = 3;
      for (var i = 0; i < 3; i++) {
        if (i > 0) { world.bricks.forEach(function (b) { b.r += 1; }); world.orbs.forEach(function (o) { o.r += 1; }); G.wave++; }
        spawnWaveRow();
      }
    }
    hideAllOverlays();
    updateHud();
  }

  function spawnWaveRow(initial) {
    var row = P.waveRow(G.rng, G.wave, G.mode === 'daily' ? 1.05 : 1);
    row.bricks.forEach(function (b) { P.addBrick(world, b.c, b.r, b.hp, b.shape, b.tri, { boss: b.boss, shield: b.shield }); });
    row.orbs.forEach(function (o) { world.orbs.push({ c: o.c, r: o.r, type: o.type, taken: false }); });
  }

  function aliveBricks() { return world.bricks.filter(function (b) { return !b.dead; }); }
  function bottomRow(b) { return b.r + (b.shape === 'hex' ? 1 : 0); }

  // ---------------- Turn flow ----------------
  function fire(dx, dy) {
    if (!G || G.state !== 'aim' || paused) return;
    if (dy > -0.05) return; // must aim upward
    G.state = 'flight';
    P.launch(world, dx, dy, G.balls + G.bonusBalls, 0.045);
    audio.play('launch');
    updateHud();
  }

  function handleEvents() {
    var evs = world.events; if (!evs.length) return;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'hit') {
        audio.play('hit');
        G.score += 1;
        var c = P.brickCenter(e.brick);
        burst(c[0], c[1], hpColor(e.brick).glow, 3, 90);
      } else if (e.type === 'shatter') {
        audio.play('shatter'); G.score += 10; G.shattered++;
        var c2 = P.brickCenter(e.brick);
        burst(c2[0], c2[1], hpColor(e.brick).glow, 16, 230);
        rings.push({ x: c2[0], y: c2[1], r: 6, life: 0.35, max: 0.35, col: hpColor(e.brick).glow });
        haptic(8);
      } else if (e.type === 'bossBreak') {
        audio.play('boss'); G.score += 150; G.shattered++;
        var c3 = P.brickCenter(e.brick);
        burst(c3[0], c3[1], '#ff5fe0', 46, 380); burst(c3[0], c3[1], '#ffe27a', 26, 260);
        rings.push({ x: c3[0], y: c3[1], r: 10, life: 0.6, max: 0.6, col: '#ff7be8' });
        shake = 10; haptic(40);
        showToast('MEGA BOSS DESTROYED! +150', 1500);
      } else if (e.type === 'shield') {
        audio.play('shield');
        var c4 = P.brickCenter(e.brick); rings.push({ x: c4[0], y: c4[1], r: 40, life: 0.25, max: 0.25, col: '#9ff6ff' });
      } else if (e.type === 'shieldBreak') {
        audio.play('shatter'); showToast('BOSS SHIELD BROKEN!', 1100);
        var c5 = P.brickCenter(e.brick); burst(c5[0], c5[1], '#9ff6ff', 22, 260);
      } else if (e.type === 'plus') {
        G.balls += 1; G.plusGot++; audio.play('plus');
        floats.push({ x: P.CELL * e.orb.c + P.CELL / 2, y: P.GRID_TOP + P.CELL * e.orb.r + 20, text: '+1 BALL', life: 1, col: '#7dffb0' });
      } else if (e.type === 'laser') {
        audio.play('laser'); shake = Math.max(shake, 4);
        if (e.horiz) beams.push({ horiz: true, pos: P.GRID_TOP + e.orb.r * P.CELL + P.CELL / 2, life: 0.4, max: 0.4, col: '#ff5fe0' });
        else beams.push({ horiz: false, pos: e.orb.c * P.CELL + P.CELL / 2, life: 0.4, max: 0.4, col: '#5ff6ff' });
      } else if (e.type === 'split') {
        audio.play('split');
        var ox = e.orb.c * P.CELL + P.CELL / 2, oy = P.GRID_TOP + e.orb.r * P.CELL + P.CELL / 2;
        rings.push({ x: ox, y: oy, r: 8, life: 0.4, max: 0.4, col: '#ffe27a' });
      } else if (e.type === 'wall') { audio.play('wall'); }
    }
    world.events = [];
  }

  function burst(x, y, col, n, spd) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random() * 0.7);
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + Math.random() * 0.4, max: 0.75, col: col, sz: 2 + Math.random() * 3.5, rot: Math.random() * 6 });
    }
    if (particles.length > 420) particles.splice(0, particles.length - 420);
  }

  function endTurn() {
    // volley finished
    world.bricks = world.bricks.filter(function (b) { return !b.dead; });
    world.orbs = world.orbs.filter(function (o) { return !o.taken; });
    if (G.mode === 'stages' && aliveBricks().length === 0) { stageClear(); return; }
    // descend
    world.bricks.forEach(function (b) { b.r += 1; });
    world.orbs.forEach(function (o) { o.r += 1; });
    world.orbs = world.orbs.filter(function (o) { return o.r < P.ROWS; });
    descendAnim = 1;
    G.turn++;
    if (G.mode !== 'stages') { G.wave++; spawnWaveRow(); }
    var breach = aliveBricks().some(function (b) { return bottomRow(b) >= P.ROWS - 1; });
    if (breach) { gameOver(); return; }
    G.state = 'aim';
    updateHud();
  }

  function stageClear() {
    G.state = 'clear'; G.cleared = true;
    var coins = 15 + Math.round(G.stage * 1.5) + (G.boss ? 25 : 0);
    G.coinsEarned = coins; G.doubled = false;
    save.coins += coins;
    save.stagesCleared++;
    if (G.stage >= save.stage) save.stage = Math.min(TOTAL_STAGES, G.stage + 1);
    save.bestStage = Math.max(save.bestStage, G.stage);
    if (G.score > save.bestScore) save.bestScore = G.score;
    persist();
    audio.play('clear');
    if (social) { try { social.reportScore({ score: G.score + G.stage * 100, mode: 'classic', points: 20 + G.stage }); } catch (e) {} }
    $('clear-eyebrow').textContent = 'STAGE ' + G.stage + ' CLEARED' + (G.boss ? ' · BOSS DEFEATED' : '');
    $('clear-score').textContent = fmt(G.score);
    $('clear-coins').textContent = '+' + coins;
    $('btn-double-coins').classList.remove('hidden');
    $('btn-next-stage').textContent = G.stage >= TOTAL_STAGES ? 'Play Endless ▶' : 'Next Stage ▶';
    setTimeout(function () { if (G && G.state === 'clear') showOverlay('clear-overlay'); }, 650);
    updateHud();
  }

  function gameOver() {
    G.state = 'over'; G.ended = true;
    audio.play('over'); haptic(60);
    var coins = G.mode === 'stages' ? 3 : Math.max(5, Math.round(G.score / 40));
    G.coinsEarned = coins; G.doubled = false;
    save.coins += coins;
    if (G.mode !== 'stages') {
      save.runs++;
      if (G.wave > save.bestWave && G.mode === 'endless') save.bestWave = G.wave;
    } else save.runs++;
    if (G.score > save.bestScore) save.bestScore = G.score;
    persist();
    var note = '';
    if (social) {
      try {
        if (G.mode === 'daily') { var d = social.completeDaily(G.score); if (d && d.league) note = ' · League #' + d.league.rankAfter; }
        else { var l = social.reportScore({ score: G.score, mode: G.mode === 'stages' ? 'classic' : 'endless', points: Math.max(10, Math.round(G.score / 50)) }); if (l) note = ' · League #' + l.rankAfter; }
      } catch (e) {}
    }
    $('go-mode-label').textContent = G.mode === 'stages' ? 'STAGE ' + G.stage + ' · BREACH' : (G.mode === 'daily' ? 'DAILY BLITZ OVER' : 'ENDLESS RUN OVER · WAVE ' + G.wave);
    $('go-score').textContent = fmt(G.score);
    $('go-sub').textContent = 'Best: ' + fmt(save.bestScore) + (G.mode !== 'stages' ? ' · Wave ' + G.wave : ' · Turn ' + G.turn) + note;
    $('go-coins-earned').textContent = '+' + coins;
    $('btn-double-coins-go').classList.remove('hidden');
    $('btn-revive').classList.toggle('hidden', G.revived);
    $('btn-daily-retry').classList.toggle('hidden', !(G.mode === 'daily' && !G.dailyRetried));
    setTimeout(function () { if (G && G.state === 'over') showOverlay('game-over-overlay'); }, 600);
    updateHud();
  }

  function revive() {
    // clear bottom 3 rows
    var removed = 0;
    world.bricks.forEach(function (b) {
      if (!b.dead && bottomRow(b) >= P.ROWS - 4) { b.dead = true; removed++; var c = P.brickCenter(b); burst(c[0], c[1], '#ff7be8', 14, 220); }
    });
    world.bricks = world.bricks.filter(function (b) { return !b.dead; });
    G.revived = true; G.state = 'aim'; G.ended = false;
    beams.push({ horiz: true, pos: P.FLOOR - P.CELL * 1.5, life: 0.5, max: 0.5, col: '#ff5fe0' });
    audio.play('reward');
    showToast('REVIVED! Bottom rows cleared', 1500);
    if (G.mode === 'stages' && aliveBricks().length === 0) { stageClear(); return; }
    updateHud();
  }

  function laserSweep() {
    var alive = aliveBricks(); if (!alive.length) return;
    var low = -1;
    alive.forEach(function (b) { low = Math.max(low, bottomRow(b)); });
    alive.forEach(function (b) {
      var n = b.shape === 'hex' ? 2 : 1;
      if (low >= b.r && low < b.r + n) { var c = P.brickCenter(b); P.damage(world, b, 9999, 'sweep'); burst(c[0], c[1], '#ff5fe0', 12, 220); }
    });
    beams.push({ horiz: true, pos: P.GRID_TOP + low * P.CELL + P.CELL / 2, life: 0.55, max: 0.55, col: '#ff5fe0' });
    audio.play('laser'); shake = 6;
    handleEvents();
    world.bricks = world.bricks.filter(function (b) { return !b.dead; });
    G.sweepUsed++;
    showToast('LASER ROW SWEEP!', 1100);
    if (G.mode === 'stages' && aliveBricks().length === 0 && G.state === 'aim') stageClear();
    updateHud();
  }

  // ---------------- Rendering ----------------
  function hpColor(b) {
    if (b.boss) return { top: '#ff8bea', bot: '#8a0f78', edge: '#ffd6f7', glow: '#ff4fdd', text: '#fff' };
    var h = b.hp;
    if (h <= 2) return { top: '#7ff6ff', bot: '#0090c8', edge: '#d6fdff', glow: '#2fe3ff', text: '#03202c' };
    if (h <= 5) return { top: '#86ffbe', bot: '#00a05a', edge: '#dcffec', glow: '#39ff9a', text: '#042414' };
    if (h <= 10) return { top: '#ffe58a', bot: '#d99a10', edge: '#fff6d0', glow: '#ffd23f', text: '#2e2000' };
    if (h <= 18) return { top: '#ffab8c', bot: '#d9452a', edge: '#ffe0d4', glow: '#ff7a59', text: '#2e0c04' };
    return { top: '#ff8fe6', bot: '#b4159a', edge: '#ffd9f6', glow: '#ff3fd0', text: '#2c0326' };
  }

  function resize() {
    var r = canvas.parentElement.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    view.w = Math.max(1, r.width); view.h = Math.max(1, r.height); view.dpr = dpr;
    canvas.width = Math.round(view.w * dpr); canvas.height = Math.round(view.h * dpr);
    var s = Math.min(view.w / (P.W + 12), view.h / (P.H + 6));
    view.s = s;
    view.ox = (view.w - P.W * s) / 2;
    view.oy = (view.h - P.H * s) / 2;
  }
  function toWorld(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    return [(clientX - r.left - view.ox) / view.s, (clientY - r.top - view.oy) / view.s];
  }

  function polyPath(p) { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function drawBrick(b, offY) {
    var col = hpColor(b);
    var x = b.c * P.CELL, y = P.GRID_TOP + b.r * P.CELL + offY;
    ctx.save();
    ctx.translate(0, 0);
    var p = P.brickPoly(b).map(function (q) { return [q[0], q[1] + offY]; });
    var bb0 = p[0][1], bb1 = p[0][1];
    p.forEach(function (q) { bb0 = Math.min(bb0, q[1]); bb1 = Math.max(bb1, q[1]); });
    ctx.shadowColor = col.glow; ctx.shadowBlur = 12 + b.flash * 16;
    var g = ctx.createLinearGradient(0, bb0, 0, bb1);
    g.addColorStop(0, col.top); g.addColorStop(1, col.bot);
    if (b.shape === 'sq') {
      var s = P.CELL - 2 * P.GAP;
      roundRect(x + P.GAP, y + P.GAP, s, s, 8);
      ctx.fillStyle = g; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2; ctx.strokeStyle = col.edge; ctx.globalAlpha = 0.9; ctx.stroke(); ctx.globalAlpha = 1;
      // bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      roundRect(x + P.GAP + 5, y + P.GAP + 4, s - 10, s * 0.22, 4); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(x + P.GAP + 5, y + P.GAP + s - 7, s - 10, 3);
    } else {
      polyPath(p); ctx.fillStyle = g; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2; ctx.strokeStyle = col.edge; ctx.stroke();
      if (b.shape === 'hex') {
        // inner core
        var c = P.brickCenter(b);
        ctx.beginPath();
        for (var i = 0; i < 6; i++) { var a = Math.PI / 6 + i * Math.PI / 3; var px = c[0] + 26 * Math.cos(a), py = c[1] + offY + 26 * Math.sin(a); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.closePath();
        ctx.fillStyle = b.shield > 0 ? 'rgba(180,245,255,0.35)' : 'rgba(255,255,255,0.18)';
        ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
        if (b.shield > 0) {
          ctx.beginPath();
          for (var j = 0; j < 6; j++) { var a2 = Math.PI / 6 + j * Math.PI / 3; var qx = c[0] + 52 * Math.cos(a2), qy = c[1] + offY + 52 * Math.sin(a2); if (j) ctx.lineTo(qx, qy); else ctx.moveTo(qx, qy); }
          ctx.closePath();
          ctx.strokeStyle = 'rgba(160,245,255,' + (0.55 + 0.35 * Math.sin(performance.now() / 150)) + ')'; ctx.lineWidth = 3; ctx.shadowColor = '#9ff6ff'; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
        }
      }
    }
    if (b.flash > 0) { ctx.globalAlpha = b.flash * 0.6; if (b.shape === 'sq') { roundRect(x + P.GAP, y + P.GAP, P.CELL - 2 * P.GAP, P.CELL - 2 * P.GAP, 8); ctx.fillStyle = '#fff'; ctx.fill(); } else { polyPath(p); ctx.fillStyle = '#fff'; ctx.fill(); } ctx.globalAlpha = 1; }
    // HP label
    var c0 = P.brickCenter(b);
    var label = b.boss && b.shield > 0 ? String(b.hp) : String(b.hp);
    var fs = b.hp >= 100 ? 17 : b.hp >= 10 ? 21 : 24;
    if (b.shape === 'tri') fs -= 5;
    ctx.font = '900 ' + (b.boss ? 28 : fs) + 'px -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tx = c0[0], ty = c0[1] + offY;
    if (b.shape === 'tri') { tx = c0[0]; ty = c0[1] + offY; }
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.strokeText(label, tx, ty + 1);
    ctx.fillStyle = b.boss ? '#fff' : '#ffffff';
    ctx.fillText(label, tx, ty + 1);
    if (b.boss && b.shield > 0) {
      ctx.font = '900 11px -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = '#d8fbff'; ctx.fillText('SHIELD ' + b.shield, tx, ty + 24);
    }
    ctx.restore();
  }

  function drawOrb(o, offY, t) {
    if (o.taken) return;
    var x = o.c * P.CELL + P.CELL / 2, y = P.GRID_TOP + o.r * P.CELL + P.CELL / 2 + offY;
    var pulse = 1 + 0.08 * Math.sin(t * 5 + o.c);
    ctx.save();
    ctx.translate(x, y); ctx.scale(pulse, pulse);
    if (o.type === 'plus') {
      ctx.shadowColor = '#39ff9a'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2);
      var g = ctx.createRadialGradient(-4, -5, 2, 0, 0, 16); g.addColorStop(0, '#eafff2'); g.addColorStop(0.5, '#3dffa0'); g.addColorStop(1, '#07924a');
      ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineWidth = 2; ctx.strokeStyle = '#dffff0'; ctx.stroke();
      ctx.fillStyle = '#04301a'; ctx.font = '900 13px -apple-system, "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('+1', 0, 1);
    } else if (o.type === 'laserH' || o.type === 'laserV') {
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = o.type === 'laserH' ? '#ff2bd6' : '#00f0ff'; ctx.shadowBlur = 16;
      ctx.fillStyle = o.type === 'laserH' ? '#ff5fe0' : '#5ff6ff';
      ctx.fillRect(-12, -12, 24, 24);
      ctx.shadowBlur = 0; ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.strokeRect(-12, -12, 24, 24);
      ctx.rotate(-Math.PI / 4);
      ctx.strokeStyle = '#1a0520'; ctx.lineWidth = 3;
      ctx.beginPath();
      if (o.type === 'laserH') { ctx.moveTo(-9, 0); ctx.lineTo(9, 0); } else { ctx.moveTo(0, -9); ctx.lineTo(0, 9); }
      ctx.stroke();
    } else {
      ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2);
      var g2 = ctx.createRadialGradient(-4, -5, 2, 0, 0, 16); g2.addColorStop(0, '#fffbe0'); g2.addColorStop(0.5, '#ffd23f'); g2.addColorStop(1, '#c27a00');
      ctx.fillStyle = g2; ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff6d0'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#3a2400'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(0, -1); ctx.moveTo(0, -1); ctx.lineTo(-6, -7); ctx.moveTo(0, -1); ctx.lineTo(6, -7); ctx.stroke();
    }
    ctx.restore();
  }

  function skinDef() { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === save.skin) return SKINS[i]; return SKINS[0]; }

  function drawBall(x, y, r, sk, glow) {
    ctx.save();
    ctx.shadowColor = sk.mid; ctx.shadowBlur = glow == null ? 12 : glow;
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, sk.core); g.addColorStop(0.45, sk.mid); g.addColorStop(1, sk.edge);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function draw(t) {
    var dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    if (!world || !G) return;
    ctx.save();
    var sx = 0, sy = 0;
    if (shake > 0) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; }
    ctx.translate(view.ox + sx, view.oy + sy);
    ctx.scale(view.s, view.s);

    // arena panel
    roundRect(-6, -2, P.W + 12, P.H + 4, 14);
    ctx.fillStyle = 'rgba(4, 6, 20, 0.42)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)'; ctx.stroke();
    // faint grid
    ctx.strokeStyle = 'rgba(120, 170, 255, 0.07)'; ctx.lineWidth = 1;
    for (var c = 1; c < P.COLS; c++) { ctx.beginPath(); ctx.moveTo(c * P.CELL, P.GRID_TOP); ctx.lineTo(c * P.CELL, P.FLOOR); ctx.stroke(); }
    for (var r = 1; r < P.ROWS; r++) { ctx.beginPath(); ctx.moveTo(0, P.GRID_TOP + r * P.CELL); ctx.lineTo(P.W, P.GRID_TOP + r * P.CELL); ctx.stroke(); }

    // danger row highlight
    var dangerY = P.GRID_TOP + (P.ROWS - 1) * P.CELL;
    ctx.fillStyle = 'rgba(255, 50, 90, 0.07)'; ctx.fillRect(0, dangerY, P.W, P.CELL);
    // floor line
    ctx.strokeStyle = 'rgba(255, 80, 120, 0.75)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.moveTo(0, P.FLOOR); ctx.lineTo(P.W, P.FLOOR); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 90, 130, 0.8)'; ctx.font = '800 9px -apple-system, "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText('DANGER LINE', P.W - 6, P.FLOOR - 3);

    var offY = descendAnim > 0 ? -P.CELL * descendAnim : 0;
    world.orbs.forEach(function (o) { drawOrb(o, offY, t); });
    world.bricks.forEach(function (b) { if (!b.dead) drawBrick(b, offY); });

    // beams
    beams.forEach(function (bm) {
      var a = bm.life / bm.max;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.4);
      ctx.shadowColor = bm.col; ctx.shadowBlur = 22;
      ctx.fillStyle = bm.col;
      var wdt = 10 + 16 * (1 - a);
      if (bm.horiz) ctx.fillRect(0, bm.pos - wdt / 2, P.W, wdt); else ctx.fillRect(bm.pos - wdt / 2, 0, wdt, P.FLOOR);
      ctx.fillStyle = '#fff';
      if (bm.horiz) ctx.fillRect(0, bm.pos - 2.5, P.W, 5); else ctx.fillRect(bm.pos - 2.5, 0, 5, P.FLOOR);
      ctx.restore();
    });

    var sk = skinDef();
    // aim preview
    if (G.state === 'aim' && aim) {
      var tr = P.traceAim(world, aim.dx, aim.dy, 760);
      ctx.save();
      ctx.shadowColor = sk.mid; ctx.shadowBlur = 8;
      var dist = 0, prev = tr.pts[0];
      for (var i = 1; i < tr.pts.length; i++) {
        var p2 = tr.pts[i];
        var segLen = Math.hypot(p2[0] - prev[0], p2[1] - prev[1]);
        var n = Math.max(1, Math.floor(segLen / 15));
        for (var k = 0; k < n; k++) {
          var f = (k + 0.5) / n;
          var dxp = prev[0] + (p2[0] - prev[0]) * f, dyp = prev[1] + (p2[1] - prev[1]) * f;
          var fade = Math.max(0.25, 1 - dist / 900);
          ctx.globalAlpha = fade;
          ctx.fillStyle = i >= 2 ? '#ffe27a' : '#e8fdff';
          ctx.beginPath(); ctx.arc(dxp, dyp, i >= 2 ? 3 : 3.6, 0, Math.PI * 2); ctx.fill();
          dist += segLen / n;
        }
        prev = p2;
      }
      ctx.restore();
    }

    // balls + trails
    var flying = world.balls;
    for (var bi = 0; bi < flying.length; bi++) {
      var b = flying[bi];
      var tr2 = b.trail;
      for (var ti = 0; ti < tr2.length; ti++) {
        var f2 = (ti + 1) / tr2.length;
        ctx.globalAlpha = f2 * 0.45;
        ctx.fillStyle = 'rgb(' + sk.trail + ')';
        ctx.beginPath(); ctx.arc(tr2[ti][0], tr2[ti][1], P.BALL_R * (0.3 + 0.6 * f2), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawBall(b.x, b.y, P.BALL_R, sk);
    }
    // launcher
    var lx = world.launchX, ly = P.FLOOR + 22;
    if (G.state === 'aim' || world.toLaunch > 0) {
      var remaining = G.state === 'flight' ? world.toLaunch : (G.balls + G.bonusBalls);
      drawBall(lx, ly, 11, sk, 16);
      ctx.font = '900 15px -apple-system, "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8fdff'; ctx.shadowColor = sk.mid; ctx.shadowBlur = 8;
      ctx.fillText('×' + remaining, lx + 17, ly + 1);
      ctx.shadowBlur = 0;
      // next launch marker
    }
    if (G.state === 'aim' && !aim && G.turn <= 2) {
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 4);
      ctx.fillStyle = '#bfefff'; ctx.font = '800 13px -apple-system, "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('DRAG TO AIM · RELEASE TO FIRE', P.W / 2, P.FLOOR + 46);
      ctx.globalAlpha = 1;
    }
    if (world.nextLaunchX != null && G.state === 'flight') {
      ctx.strokeStyle = 'rgba(160,245,255,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(world.nextLaunchX, P.FLOOR + 22, 12, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }

    // particles
    particles.forEach(function (p) {
      var a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = Math.min(1, a * 1.3);
      ctx.fillStyle = p.col; ctx.shadowColor = p.col; ctx.shadowBlur = 8;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 0.8);
      ctx.restore();
    });
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    rings.forEach(function (rg) {
      ctx.globalAlpha = Math.max(0, rg.life / rg.max);
      ctx.strokeStyle = rg.col; ctx.lineWidth = 3; ctx.shadowColor = rg.col; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    floats.forEach(function (f) {
      ctx.globalAlpha = Math.min(1, f.life * 1.5);
      ctx.font = '900 16px -apple-system, "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ---------------- Loop ----------------
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    var dt = Math.min(0.05, (ts - lastT) / 1000); lastT = ts;
    var t = ts / 1000;
    if (world && G && !paused) {
      if (descendAnim > 0) descendAnim = Math.max(0, descendAnim - dt * 5);
      if (G.state === 'flight') {
        // record trails
        world.balls.forEach(function (b) { b.trail.push([b.x, b.y]); if (b.trail.length > 9) b.trail.shift(); });
        var done = P.step(world, dt * speedMul);
        handleEvents();
        if (done) endTurn();
        else if (world.time > 45) { P.recall(world); endTurn(); } // safety: never let a volley run forever
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 30);
    }
    for (var i = particles.length - 1; i >= 0; i--) { var p = particles[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.rot += dt * 6; if (p.life <= 0) particles.splice(i, 1); }
    for (var j = beams.length - 1; j >= 0; j--) { beams[j].life -= dt; if (beams[j].life <= 0) beams.splice(j, 1); }
    for (var q = rings.length - 1; q >= 0; q--) { var rg = rings[q]; rg.life -= dt; rg.r += dt * 120; if (rg.life <= 0) rings.splice(q, 1); }
    for (var m = floats.length - 1; m >= 0; m--) { floats[m].life -= dt; floats[m].y -= dt * 30; if (floats[m].life <= 0) floats.splice(m, 1); }
    draw(t);
    syncFlightControls();
  }

  var flightShown = false;
  function syncFlightControls() {
    var show = !!(G && G.state === 'flight');
    if (show !== flightShown) { flightShown = show; $('flight-controls').classList.toggle('hidden', !show); }
    if (show) { var lbl = '▶▶ ×' + speedMul; if ($('btn-speed').textContent !== lbl) $('btn-speed').textContent = lbl; }
    var sb = '×' + speedMul; if ($('speed-badge').textContent !== sb) $('speed-badge').textContent = sb;
  }

  // ---------------- HUD ----------------
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function updateHud() {
    if (!G) return;
    $('score-value').textContent = fmt(G.score);
    $('best-value').textContent = fmt(save.bestScore);
    $('coin-count').textContent = fmt(save.coins);
    var mp = $('mode-pill');
    mp.className = 'mode-pill' + (G.mode === 'daily' ? ' daily' : G.mode === 'endless' ? ' endless' : '');
    mp.textContent = G.mode === 'stages' ? 'STAGE ' + G.stage : G.mode === 'daily' ? 'DAILY BLITZ' : 'ENDLESS';
    $('turn-label').textContent = G.mode === 'stages' ? 'TURN ' + G.turn : 'WAVE ' + G.wave;
    $('balls-label').textContent = '● ×' + (G.balls + G.bonusBalls) + ' BALLS';
    $('boss-pill').classList.toggle('hidden', !aliveBricks().some(function (b) { return b.boss; }));
    $('streak-pill').textContent = 'STREAK ' + save.streak;
    $('side-score').textContent = fmt(G.score);
    $('side-best').textContent = fmt(save.bestScore);
    $('side-wave-lbl').textContent = G.mode === 'stages' ? 'STAGE' : 'WAVE';
    $('side-wave').textContent = G.mode === 'stages' ? G.stage : G.wave;
    $('side-turn').textContent = G.turn;
    $('side-balls').textContent = G.balls + G.bonusBalls;
    $('side-bricks').textContent = aliveBricks().length;
    var sk = skinDef(); $('skin-name-short').textContent = sk.name.split(' ')[0].toUpperCase();
    $('btn-extra-balls').classList.toggle('used', G.extraUsed);
    renderRail(); renderSkinRow();
  }
  function updateHome() {
    $('home-stage').textContent = save.stage;
    $('home-stage-btn').textContent = 'Stage ' + save.stage;
    $('home-wave').textContent = save.bestWave;
    $('home-streak').textContent = save.streak;
    var w = $('streak-week'); w.innerHTML = '';
    for (var i = 1; i <= 7; i++) { var s = document.createElement('span'); s.textContent = 'DAY ' + i; if (i <= save.streak) s.className = 'on'; w.appendChild(s); }
  }

  function renderRail() {
    var rail = $('rail-boosters');
    var key = (G ? G.extraUsed + '|' + G.sweepUsed : '');
    if (rail.dataset.key === key) return;
    rail.dataset.key = key;
    rail.innerHTML = '';
    [['+15 Balls', '▶ AD', 'extra'], ['Laser Sweep', '▶ AD', 'sweep']].forEach(function (d) {
      var b = document.createElement('button'); b.className = 'booster';
      b.innerHTML = '<span class="b-ico' + (d[2] === 'sweep' ? ' laser' : '') + '">' + (d[2] === 'sweep' ? '═' : '◉') + '</span><span class="b-meta"><span class="b-name">' + d[0] + '</span><span class="b-cost">' + d[1] + '</span></span>';
      b.onclick = function () { if (d[2] === 'extra') rewardedExtra(); else rewardedSweep(); };
      rail.appendChild(b);
    });
  }
  function skinGradient(sk) { return 'radial-gradient(circle at 35% 30%, ' + sk.core + ', ' + sk.mid + ' 50%, ' + sk.edge + ')'; }
  function renderSkinRow() {
    var row = $('skin-row');
    var key = save.skin + '|' + save.unlocked.join(',');
    if (row.dataset.key === key) return;
    row.dataset.key = key;
    row.innerHTML = '';
    SKINS.forEach(function (sk) {
      var b = document.createElement('button');
      var owned = save.unlocked.indexOf(sk.id) >= 0;
      b.className = (save.skin === sk.id ? 'sel ' : '') + (owned ? '' : 'locked');
      b.setAttribute('aria-label', sk.name);
      b.innerHTML = '<span class="skin-ball" style="background:' + skinGradient(sk) + ';box-shadow:0 0 10px ' + sk.mid + '"></span>';
      b.onclick = function () { skinAction(sk); };
      row.appendChild(b);
    });
  }
  function renderSkinsList() {
    var list = $('skins-list'); list.innerHTML = '';
    SKINS.forEach(function (sk) {
      var owned = save.unlocked.indexOf(sk.id) >= 0;
      var row = document.createElement('div'); row.className = 'skin-item' + (save.skin === sk.id ? ' sel' : '');
      var label = save.skin === sk.id ? 'Equipped' : owned ? 'Equip' : sk.cost + ' ◉';
      row.innerHTML = '<span class="skin-ball" style="background:' + skinGradient(sk) + ';box-shadow:0 0 12px ' + sk.mid + '"></span><div class="skin-info"><strong>' + sk.name + '</strong><span>' + (owned ? 'Unlocked' : 'Cost: ' + sk.cost + ' Nova Coins') + '</span></div><button class="btn btn-sm ' + (owned ? 'btn-neon' : 'btn-gold') + '">' + label + '</button>';
      row.querySelector('button').onclick = function () { skinAction(sk); renderSkinsList(); };
      list.appendChild(row);
    });
  }
  function skinAction(sk) {
    var owned = save.unlocked.indexOf(sk.id) >= 0;
    if (owned) { save.skin = sk.id; audio.play('tap'); }
    else if (save.coins >= sk.cost) { save.coins -= sk.cost; save.unlocked.push(sk.id); save.skin = sk.id; audio.play('unlock'); showToast(sk.name + ' unlocked!', 1400); }
    else { audio.play('tap'); showToast('Need ' + (sk.cost - save.coins) + ' more Nova Coins', 1400); }
    persist(); updateHud();
  }

  var stagePage = 0;
  function renderStages() {
    var grid = $('stages-grid'); grid.innerHTML = '';
    var start = stagePage * 25 + 1;
    for (var n = start; n < start + 25 && n <= TOTAL_STAGES; n++) {
      (function (n) {
        var b = document.createElement('button');
        var locked = n > save.stage;
        b.className = (n % 5 === 0 ? 'boss ' : '') + (locked ? 'locked ' : '') + (G && G.mode === 'stages' && G.stage === n ? 'cur' : '');
        b.innerHTML = n + (n % 5 === 0 ? '<small>BOSS</small>' : '');
        b.onclick = function () { if (locked) { showToast('Clear earlier stages to unlock', 1200); return; } audio.play('tap'); hideOverlay('stages-overlay'); newGame('stages', n); };
        grid.appendChild(b);
      })(n);
    }
  }

  // ---------------- Overlays / toast ----------------
  var OVERLAYS = ['home-overlay', 'stages-overlay', 'skins-overlay', 'clear-overlay', 'game-over-overlay', 'settings-overlay'];
  function showOverlay(id) { $(id).classList.remove('hidden'); paused = true; }
  function hideOverlay(id) { $(id).classList.add('hidden'); paused = anyOverlay(); }
  function hideAllOverlays() { OVERLAYS.forEach(function (id) { $(id).classList.add('hidden'); }); paused = false; }
  function anyOverlay() { return OVERLAYS.some(function (id) { return !$(id).classList.contains('hidden'); }) || !$('consent-modal').classList.contains('hidden') || !$('sim-ad').classList.contains('hidden'); }
  var toastTimer = 0;
  function showToast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 1400);
  }

  // ---------------- Input ----------------
  function wireInput() {
    var pid = null;
    function upd(e) {
      var w = toWorld(e.clientX, e.clientY);
      var dx = w[0] - world.launchX, dy = w[1] - (P.FLOOR + 22);
      if (dy > -12) dy = -12;
      aim = { dx: dx, dy: dy };
    }
    canvas.addEventListener('pointerdown', function (e) {
      audio.unlock();
      if (!G || G.state !== 'aim' || paused || anyOverlay()) return;
      pid = e.pointerId; aiming = true; upd(e);
      try { canvas.setPointerCapture(pid); } catch (x) {}
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) { if (aiming && e.pointerId === pid) { upd(e); e.preventDefault(); } });
    function end(e) {
      if (!aiming || e.pointerId !== pid) return;
      aiming = false; pid = null;
      if (e.type !== 'pointercancel' && aim && G && G.state === 'aim') fire(aim.dx, aim.dy);
      aim = null;
    }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', function (e) { if (e.pointerId === pid) { aiming = false; pid = null; aim = null; } });
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space' && G && G.state === 'flight') { e.preventDefault(); cycleSpeed(); }
    });
    $('btn-speed').onclick = function () { audio.play('tap'); cycleSpeed(); };
    $('btn-recall').onclick = function () { if (G && G.state === 'flight') { audio.play('tap'); P.recall(world); handleEvents(); endTurn(); } };
  }
  function cycleSpeed() { speedMul = speedMul === 1 ? 2 : speedMul === 2 ? 3 : 1; }

  // ---------------- Rewarded boosters ----------------
  async function rewardedExtra() {
    if (!G || !ads || G.state !== 'aim') { if (G && G.state !== 'aim') showToast('Available between volleys', 1200); return; }
    if (G.extraUsed) { showToast('+15 Balls already used this stage/run', 1400); return; }
    audio.play('tap'); paused = true;
    var r = await ads.showRewarded('extra_balls', '+15 Extra Balls');
    paused = anyOverlay();
    if (r && r.rewarded) { G.extraUsed = true; G.bonusBalls += 15; audio.play('reward'); showToast('+15 BALLS for this ' + (G.mode === 'stages' ? 'stage' : 'run') + '!', 1500); updateHud(); }
  }
  async function rewardedSweep() {
    if (!G || !ads || G.state !== 'aim') { if (G && G.state !== 'aim') showToast('Available between volleys', 1200); return; }
    audio.play('tap'); paused = true;
    var r = await ads.showRewarded('laser_sweep', 'Laser Row Sweep');
    paused = anyOverlay();
    if (r && r.rewarded) laserSweep();
  }

  async function interstitialThen(placement, ctx2, fn) {
    if (ads) { try { paused = true; await ads.maybeShowInterstitial(Object.assign({ placement: placement }, ctx2)); } catch (e) {} }
    paused = false;
    fn();
  }

  // ---------------- UI wiring ----------------
  function wireUI() {
    $('btn-home').onclick = function () { audio.play('tap'); updateHome(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () { audio.play('tap'); newGame('stages', save.stage); };
    $('btn-play-endless').onclick = function () { audio.play('tap'); newGame('endless'); };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); else startDaily(); };
    $('btn-home-skins').onclick = $('btn-skins').onclick = $('btn-skins-2').onclick = function () { audio.play('tap'); renderSkinsList(); showOverlay('skins-overlay'); };
    $('btn-skins-close').onclick = function () { audio.play('tap'); hideOverlay('skins-overlay'); if (!$('home-overlay').classList.contains('hidden')) paused = true; };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettings(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; audio.setEnabled(save.settings.sound); syncSettings(); persist(); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettings(); persist(); };
    $('btn-restart').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (G.mode === 'stages') newGame('stages', G.stage); else if (G.mode === 'daily') startDaily(); else newGame('endless'); };
    $('btn-stages').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); stagePage = Math.floor((save.stage - 1) / 25); renderStages(); showOverlay('stages-overlay'); };
    $('btn-stages-close').onclick = function () { audio.play('tap'); hideOverlay('stages-overlay'); };
    $('btn-stages-prev').onclick = function () { stagePage = Math.max(0, stagePage - 1); renderStages(); };
    $('btn-stages-next').onclick = function () { stagePage = Math.min(Math.ceil(TOTAL_STAGES / 25) - 1, stagePage + 1); renderStages(); };
    $('btn-privacy').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (ads) ads.showPrivacyOptions(); };
    $('btn-extra-balls').onclick = rewardedExtra;
    $('btn-laser-sweep').onclick = rewardedSweep;

    $('btn-next-stage').onclick = function () {
      audio.play('tap');
      var cur = G.stage;
      hideOverlay('clear-overlay');
      interstitialThen('next_level', { completedLevels: cur }, function () {
        if (cur >= TOTAL_STAGES) newGame('endless'); else newGame('stages', cur + 1);
      });
    };
    $('btn-clear-home').onclick = function () { audio.play('tap'); hideOverlay('clear-overlay'); updateHome(); showOverlay('home-overlay'); };
    $('btn-double-coins').onclick = function () { doubleCoins('clear-coins', 'btn-double-coins'); };
    $('btn-double-coins-go').onclick = function () { doubleCoins('go-coins-earned', 'btn-double-coins-go'); };

    $('btn-revive').onclick = async function () {
      if (!G || G.revived || !ads) return;
      var r = await ads.showRewarded('second_chance_revive', 'Second Chance Revive');
      if (r && r.rewarded) { hideOverlay('game-over-overlay'); revive(); }
    };
    $('btn-daily-retry').onclick = async function () {
      if (!G || !ads) return;
      var r = await ads.showRewarded('daily_retry', 'Daily Blitz Retry');
      if (r && r.rewarded) { hideOverlay('game-over-overlay'); startDaily(); G.dailyRetried = true; }
    };
    $('btn-play-again').onclick = function () {
      audio.play('tap');
      var mode = G.mode, st = G.stage;
      hideOverlay('game-over-overlay');
      interstitialThen('game_over', { completedRuns: save.runs }, function () {
        if (mode === 'stages') newGame('stages', st); else if (mode === 'daily') startDaily(); else newGame('endless');
      });
    };
    $('btn-go-home').onclick = function () { audio.play('tap'); hideOverlay('game-over-overlay'); updateHome(); showOverlay('home-overlay'); };
    $('btn-go-league').onclick = function () { if (social) social.open('league'); };
    $('btn-go-share').onclick = function () {
      if (!social) return;
      social.shareChallenge(G ? G.score : 0).then(function (r) { showToast(r && r.method === 'copied' ? 'Challenge link copied!' : 'Challenge shared!', 1500); }).catch(function () {});
    };
    $('btn-home-league').onclick = function () { if (social) { hideOverlay('home-overlay'); social.open('league'); } };
  }
  async function doubleCoins(labelId, btnId) {
    if (!G || G.doubled || !ads) return;
    var r = await ads.showRewarded('double_coins', '2× Stage Coins');
    if (r && r.rewarded) {
      G.doubled = true; save.coins += G.coinsEarned; persist();
      $(labelId).textContent = '+' + (G.coinsEarned * 2);
      $(btnId).classList.add('hidden');
      audio.play('reward'); updateHud(); updateHome();
    }
  }
  function syncSettings() {
    [['toggle-sound', save.settings.sound], ['toggle-haptics', save.settings.haptics]].forEach(function (p) {
      var el = $(p[0]); el.classList.toggle('on', !!p[1]); el.textContent = p[1] ? 'ON' : 'OFF'; el.setAttribute('aria-pressed', String(!!p[1]));
    });
  }
  function startDaily(ch) {
    var seed = ch && (ch.seed32 != null ? ch.seed32 : ch.seed);
    if (seed == null) seed = P.hashStr('brick-nova|daily|' + utcDay());
    newGame('daily', 1, seed >>> 0);
    showToast('Daily Blitz · ' + utcDay() + ' · same board for everyone', 2200);
  }

  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'brick-nova',
      gameName: 'Brick Nova',
      callsignPrefix: 'NOVA',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: [],
      dailyModifiers: ['Classic rows', 'Dense formations', 'Bonus +1 orbs', 'Laser-rich rows', 'Boss rush'],
      hooks: {
        startDaily: function (ch) { startDaily(ch); },
        grantReward: function (r) { if (r && r.coins) { save.coins += r.coins; persist(); updateHome(); if (G) updateHud(); } },
        getShareScore: function () { return Math.max(save.bestScore || 0, G ? G.score : 0); },
        playSound: function (n) { audio.play(n === 'rankUp' ? 'unlock' : 'tap'); }
      }
    });
  }

  // ---------------- Boot ----------------
  async function boot() {
    audio.setEnabled(save.settings.sound);
    touchStreak();
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    wireInput();
    wireUI();
    initSocial();
    newGame('stages', save.stage);
    updateHome();
    showOverlay('home-overlay');
    requestAnimationFrame(frame);
    if (ads) { try { await ads.init(); await ads.showBanner(); } catch (e) {} }
    paused = anyOverlay();
    setTimeout(resize, 50);
  }

  // Debug / QA hooks
  window.BrickNova = {
    state: function () { return G; },
    world: function () { return world; },
    view: function () { return view; },
    start: function (mode, n) { if (mode === 'daily') startDaily(); else newGame(mode, n); },
    aim: function (dx, dy) { aim = { dx: dx, dy: dy }; },
    fire: function (dx, dy) { aim = null; fire(dx, dy); },
    setSpeed: function (m) { speedMul = m; },
    sweep: laserSweep,
    particles: function () { return particles.length; },
    beams: function () { return beams.length; },
    toScreen: function (x, y) { var r = canvas.getBoundingClientRect(); return { x: r.left + view.ox + x * view.s, y: r.top + view.oy + y * view.s }; },
    save: function () { return save; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
