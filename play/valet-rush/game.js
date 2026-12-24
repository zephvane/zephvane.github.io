/* Valet Rush — Parking Jam / Traffic Escape puzzle (Sunlit Coastal Resort Valet)
 * Offline-first HTML5 canvas. Reverse-exit generated, solver-verified lots (120 + Endless Valet Master),
 * Rush Hour Boss levels (every 5th), concrete pillars, one-way exit gates, Daily Gridlock (UTC),
 * lot themes, persistent save, Weekly Leagues / Daily Gridlock via SocialCompetitive, compliant AdMob hooks.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var L = window.ValetLevels;
  var SAVE_KEY = 'valetRushSave.v1';
  var MAX_LEVELS = 120;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInCubic(t) { return t * t * t; }
  function utcDateStr(d) { return (d || new Date()).toISOString().slice(0, 10); }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }

  var audio = window.ValetAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var ads = window.AdManager;
  var DIRS = L.DIRS;
  var ROT = { N: 0, E: Math.PI / 2, S: Math.PI, W: -Math.PI / 2 };

  // Vehicle liveries
  var TYPES = {
    coupe: { name: 'Sports Coupe', base: '#e23b32', light: '#ff7a66', dark: '#8e1712', roof: '#c92c25' },
    hatch: { name: 'Compact Hatchback', base: '#2f86e0', light: '#79b8ff', dark: '#15467f', roof: '#2674c8' },
    taxi:  { name: 'City Taxi', base: '#f6c21c', light: '#ffe27a', dark: '#9c7406', roof: '#e5b010' },
    van:   { name: 'Delivery Van', base: '#e9eef2', light: '#ffffff', dark: '#8b98a3', roof: '#d6dee4' },
    bus:   { name: 'Tour Bus', base: '#23a37a', light: '#6fd9b4', dark: '#0f5b42', roof: '#1d8f6a' },
    limo:  { name: 'Stretch Limo', base: '#2b2f3a', light: '#5b6275', dark: '#11131a', roof: '#232733' },
    vip:   { name: 'Gold VIP Limo', base: '#e2b13c', light: '#fff0b0', dark: '#8a6210', roof: '#d29f2c' }
  };
  var PALETTE = ['coupe', 'hatch', 'taxi', 'van', 'bus', 'limo'];
  var COLOR_VARIANTS = {
    coupe: [['#e23b32', '#ff7a66', '#8e1712'], ['#f0642a', '#ffa070', '#8c3410'], ['#c8324f', '#f2708a', '#70142a']],
    hatch: [['#2f86e0', '#79b8ff', '#15467f'], ['#6a55d8', '#a597ff', '#33277d'], ['#1fa7c9', '#74dcf2', '#0d5a70']],
    taxi:  [['#f6c21c', '#ffe27a', '#9c7406']],
    van:   [['#e9eef2', '#ffffff', '#8b98a3'], ['#c9d6df', '#f2f7fa', '#6f7f8b']],
    bus:   [['#23a37a', '#6fd9b4', '#0f5b42'], ['#e2703a', '#ffab7c', '#82330f']],
    limo:  [['#2b2f3a', '#5b6275', '#11131a'], ['#3d3550', '#6e6488', '#1a1626']],
    vip:   [['#e2b13c', '#fff0b0', '#8a6210']]
  };

  var THEMES = [
    { id: 'coastal', name: 'Coastal Resort', cost: 0, asphalt: '#4a5158', lot: '#565e66', line: 'rgba(255,255,255,0.78)', road: '#3d434a', curb: '#d9cdb2', accent: '#1fb6c9', tint: null, barrier: '#f2f2f2' },
    { id: 'neon', name: 'Neon Downtown', cost: 350, asphalt: '#23243a', lot: '#2b2c48', line: 'rgba(120,240,255,0.8)', road: '#1a1b2c', curb: '#6f5bd6', accent: '#ff4fd8', tint: 'rgba(40, 20, 90, 0.42)', barrier: '#b9a6ff' },
    { id: 'autumn', name: 'Autumn Plaza', cost: 800, asphalt: '#5a4a40', lot: '#66544a', line: 'rgba(255,236,200,0.82)', road: '#4a3c33', curb: '#c8702f', accent: '#f0a030', tint: 'rgba(150, 70, 10, 0.30)', barrier: '#f6e2c0' }
  ];

  // ------------------------------------------------------------------ save
  var save = {
    level: 1, coins: 120, levelsCleared: 0, bestStars: {},
    streak: { count: 0, last: '' },
    themes: ['coastal'], theme: 'coastal',
    daily: { lastDone: '', done: 0 },
    settings: { sound: true, haptics: true },
    run: null
  };
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) { var p = JSON.parse(raw); Object.keys(p).forEach(function (k) { if (p[k] !== null && typeof p[k] === 'object' && !Array.isArray(p[k]) && save[k] && typeof save[k] === 'object' && !Array.isArray(save[k])) Object.assign(save[k], p[k]); else save[k] = p[k]; }); }
    } catch (e) {}
    if (!Array.isArray(save.themes) || save.themes.indexOf('coastal') < 0) save.themes = ['coastal'];
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function updateStreak() {
    var today = utcDateStr();
    if (save.streak.last !== today) {
      var diff = save.streak.last ? dayDiff(save.streak.last, today) : 99;
      save.streak.count = diff === 1 ? (save.streak.count || 0) + 1 : 1;
      if (diff === 1 && save.streak.count % 7 === 0) save.coins += 150; // 7-day streak bonus
      save.streak.last = today;
      persist();
    }
  }
  function streakDay() { return ((Math.max(1, save.streak.count || 1) - 1) % 7) + 1; }
  function haptic(p) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }
  function themeDef() { for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === save.theme) return THEMES[i]; return THEMES[0]; }

  // ------------------------------------------------------------------ game state
  var G = null;
  var social = null;
  var canvas, ctx;
  var view = { w: 0, h: 0, dpr: 1, cell: 40, ox: 0, oy: 0, road: 26, n: 6 };
  var bgImg = new Image(); var bgReady = false;
  bgImg.onload = function () { bgReady = true; };
  bgImg.src = 'assets/bg-lot.webp';

  function cloneBoard(b) {
    return { n: b.n, pillars: (b.pillars || []).map(function (p) { return p.slice(); }), gates: b.gates ? JSON.parse(JSON.stringify(b.gates)) : null, cars: b.cars.map(function (c) { return { x: c.x, y: c.y, d: c.d, len: c.len, t: c.t }; }) };
  }

  function newGame(mode, level, board, dailyDate, restored) {
    var b = cloneBoard(board);
    G = {
      mode: mode, level: level, dailyDate: dailyDate || '',
      board: b, n: b.n, boss: !!board.boss,
      present: b.cars.map(function () { return true; }),
      gone: b.cars.map(function () { return ''; }), // 'exit' | 'heli'
      total: b.cars.length, cleared: 0,
      budget: board.par, used: 0, bumps: 0,
      shields: board.shields || 0, shieldsMax: board.shields || 0,
      combo: 0, bestCombo: 0, score: 0, earned: 0,
      won: false, lost: false, skipped: false, heliMode: false, hint: -1, hintStart: 0,
      anims: [], fx: [], history: [], vipCleared: false, startedAt: Date.now(), endAt: 0
    };
    b.cars.forEach(function (c, i) { c.color = pickColor(c, i, level); });
    hideOverlay('win-overlay'); hideOverlay('lose-overlay'); hideOverlay('home-overlay');
    layout();
    updateHud();
    if (!restored) saveRun();
  }
  function pickColor(c, i, level) {
    var vars = COLOR_VARIANTS[c.t] || COLOR_VARIANTS.coupe;
    return vars[(i * 7 + level * 3 + c.x) % vars.length];
  }

  function presentArr() { return G.present; }
  function remaining() { var n = 0; G.present.forEach(function (p) { if (p) n++; }); return n; }
  function movesLeft() { return Math.max(0, G.budget - G.used); }

  function saveRun() {
    if (!G || G.mode === 'daily') return;
    if (G.won) { save.run = null; persist(); return; }
    save.run = {
      level: G.level, present: G.present.slice(), gone: G.gone.slice(), used: G.used, budget: G.budget,
      shields: G.shields, combo: G.combo, bestCombo: G.bestCombo, score: G.score, earned: G.earned, bumps: G.bumps, cleared: G.cleared, vipCleared: G.vipCleared
    };
    persist();
  }
  function restoreRun() {
    var r = save.run;
    if (!r || !(r.level >= 1) || !Array.isArray(r.present)) return false;
    var board = L.levelFor(r.level);
    if (r.present.length !== board.cars.length) return false;
    newGame(r.level > MAX_LEVELS ? 'endless' : 'classic', r.level, board, '', true);
    G.present = r.present.slice(); G.gone = (r.gone || []).slice();
    while (G.gone.length < G.present.length) G.gone.push('');
    G.used = r.used || 0; G.budget = r.budget || board.par; G.shields = r.shields == null ? G.shields : r.shields;
    G.combo = r.combo || 0; G.bestCombo = r.bestCombo || 0; G.score = r.score || 0; G.earned = r.earned || 0; G.bumps = r.bumps || 0;
    G.cleared = G.present.filter(function (p) { return !p; }).length; G.vipCleared = !!r.vipCleared;
    if (remaining() === 0) { save.run = null; persist(); startLevel(save.level); return true; }
    updateHud();
    return true;
  }

  function startLevel(level) {
    level = Math.max(1, level | 0);
    newGame(level > MAX_LEVELS ? 'endless' : 'classic', level, L.levelFor(level));
    if (level === 1) showToast('Tap a car with a clear path to drive it out!', 2600);
    else if (level % 5 === 0) showToast('Rush Hour Boss! Bumps cost Bumper Shields 🛡', 2600);
  }
  function startDaily(ch) {
    var date = (ch && ch.date) || utcDateStr();
    newGame('daily', 0, L.dailyFor(date), date);
    showToast('Daily Gridlock · ' + date + ' (UTC)', 2200);
  }
  function restartLevel() {
    if (G && G.mode === 'daily') { var d = G.dailyDate; newGame('daily', 0, L.dailyFor(d), d); }
    else startLevel(G ? G.level : save.level);
  }

  // ------------------------------------------------------------------ geometry helpers
  function cellCenter(x, y) { return { x: view.ox + (x + 0.5) * view.cell, y: view.oy + (y + 0.5) * view.cell }; }
  function carCenter(v) {
    var d = DIRS[v.d];
    var cx = v.x + d[0] * (v.len - 1) / 2, cy = v.y + d[1] * (v.len - 1) / 2;
    return { x: view.ox + (cx + 0.5) * view.cell, y: view.oy + (cy + 0.5) * view.cell };
  }
  function carAt(px, py) {
    if (!G) return -1;
    var gx = (px - view.ox) / view.cell - 0.5, gy = (py - view.oy) / view.cell - 0.5;
    var best = -1, bestD = 1e9;
    for (var i = 0; i < G.board.cars.length; i++) {
      if (!G.present[i]) continue;
      var cs = L.cellsOf(G.board.cars[i]);
      for (var k = 0; k < cs.length; k++) {
        var dx = gx - cs[k][0], dy = gy - cs[k][1];
        var dd = dx * dx + dy * dy;
        if (Math.abs(dx) <= 0.62 && Math.abs(dy) <= 0.62 && dd < bestD) { bestD = dd; best = i; }
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ interaction
  function comboMult() { return G.combo >= 8 ? 5 : G.combo >= 6 ? 4 : G.combo >= 4 ? 3 : G.combo >= 2 ? 2 : 1; }

  function tapCar(i, swipeDir) {
    if (!G || G.won || G.lost || anyOverlayOpen()) return;
    audio.unlock();
    if (i < 0 || !G.present[i]) return;
    var v = G.board.cars[i];
    if (swipeDir && swipeDir !== v.d) {
      // swiping against the facing direction: nudge feedback only
      G.fx.push({ kind: 'shake', i: i, start: performance.now(), life: 260 });
      audio.play('invalid');
      return;
    }
    if (G.heliMode) { heliLift(i); return; }
    var occ = L.occupancy(G.board, G.present);
    var chk = L.checkExit(G.board, i, occ);
    if (chk.clear) exitCar(i, 'exit');
    else bumpCar(i, chk);
  }

  function exitCar(i, how) {
    var v = G.board.cars[i];
    var now = performance.now();
    G.history.push({ i: i, how: how, used: G.used, shields: G.shields, combo: G.combo, score: G.score, earned: G.earned });
    G.present[i] = false; G.gone[i] = how; G.cleared++;
    G.hint = -1;
    if (how === 'exit') {
      G.used++;
      G.combo++;
      G.bestCombo = Math.max(G.bestCombo, G.combo);
      var mult = comboMult();
      var base = v.t === 'vip' ? 15 : (v.len === 3 ? 4 : 3);
      var gain = base * mult;
      G.score += 100 * mult; G.earned += gain;
      if (v.t === 'vip') G.vipCleared = true;
      var c = carCenter(v);
      G.fx.push({ kind: 'coin', x: c.x, y: c.y, text: '+' + gain + (mult > 1 ? ' ×' + mult : ''), start: now, life: 950 });
      if (mult > 1 && G.combo % 2 === 0) { audio.play('combo', { mult: mult }); G.fx.push({ kind: 'combo', x: c.x, y: c.y - view.cell * 0.6, text: 'COMBO ×' + mult, start: now, life: 900 }); }
      audio.play('zoom'); haptic(14);
      G.anims.push({ kind: 'exit', i: i, start: now, life: 720 + L.pathAhead(G.board, v).length * 60 });
    } else {
      audio.play('heli'); haptic([20, 40, 20]);
      G.anims.push({ kind: 'heli', i: i, start: now, life: 1300 });
      G.score += 50;
    }
    updateHud();
    if (remaining() === 0) {
      G.won = true;
      G.endAt = now;
      setTimeout(levelComplete, how === 'heli' ? 1400 : 900);
    } else checkOutOfResources();
    saveRun();
  }

  function bumpCar(i, chk) {
    var v = G.board.cars[i];
    var now = performance.now();
    G.combo = 0; G.bumps++;
    if (G.boss) G.shields = Math.max(0, G.shields - 1); else G.used++;
    var travel = Math.max(0.18, (chk.dist || 0) + 0.05);
    G.anims.push({ kind: 'bump', i: i, start: now, life: 520, travel: travel });
    audio.play('bump');
    setTimeout(function () { audio.play('horn'); }, 90);
    haptic([30, 30, 30]);
    if (typeof chk.blocker === 'number') G.fx.push({ kind: 'shake', i: chk.blocker, start: now + 120, life: 320 });
    var c = carCenter(v);
    var label = chk.blocker === 'G' ? 'Exit gate closed!' : chk.blocker === 'P' ? 'Pillar!' : 'Blocked!';
    G.fx.push({ kind: 'label', x: c.x, y: c.y, text: label + (G.boss ? ' −1 🛡' : ' −1 move'), start: now, life: 900 });
    updateHud();
    checkOutOfResources();
    saveRun();
  }

  function checkOutOfResources() {
    if (!G || G.won || remaining() === 0) return;
    if (movesLeft() <= 0 || (G.boss && G.shields <= 0)) {
      G.lost = true;
      setTimeout(showLose, 620);
    }
  }

  function heliLift(i) {
    G.heliMode = false;
    refreshBoosters();
    exitCar(i, 'heli');
    showToast('Helicopter lifted the ' + (TYPES[G.board.cars[i].t] || TYPES.coupe).name + '!', 1800);
  }

  // ------------------------------------------------------------------ boosters
  function rewarded(placement, label, apply) {
    if (!ads) { apply(); return; }
    ads.showRewarded(placement, label).then(function (r) {
      if (r && r.rewarded) apply(); else showToast('Ad not completed — no reward');
    }).catch(function () { showToast('Ad unavailable'); });
  }
  function refreshBoosters() {
    document.querySelectorAll('[data-boost="heli"]').forEach(function (b) { b.classList.toggle('armed', !!(G && G.heliMode)); });
    document.querySelectorAll('[data-cost="heli"]').forEach(function (el) { el.textContent = G && G.heliMode ? 'Tap a car' : '▶ Ad'; });
  }
  function armHeli() {
    if (!G || G.won) return;
    if (remaining() === 0) return;
    G.heliMode = !G.heliMode; G.hint = -1;
    refreshBoosters();
    showToast(G.heliMode ? 'Helicopter ready — tap ANY vehicle to airlift it' : 'Helicopter cancelled', 2200);
  }
  function useBooster(kind) {
    if (!G || G.won || (ads && ads.isBusy())) return;
    audio.play('tap'); audio.unlock();
    if (kind === 'heli') {
      if (G.heliMode) { armHeli(); return; }
      rewarded('helicopter_lift', 'Helicopter Lift', function () { G.heliMode = false; armHeli(); });
    } else if (kind === 'hint') {
      rewarded('smart_hint', 'Smart Hint', function () { showHint(); });
    } else if (kind === 'moves') {
      rewarded('extra_moves', '+5 Extra Moves', function () { addMoves(5); });
    } else if (kind === 'skip') {
      if (G.mode === 'daily') { showToast('Skip is not available in Daily Gridlock'); return; }
      rewarded('skip_level', 'Skip Level', function () { G.skipped = true; G.won = true; levelComplete(); });
    }
  }
  function addMoves(n) {
    if (!G) return;
    G.budget += n;
    if (G.boss && G.shields <= 0) G.shields = 2;
    G.lost = false;
    hideOverlay('lose-overlay');
    audio.play('coin');
    showToast('+' + n + ' Extra Moves!');
    updateHud(); saveRun();
  }
  function showHint() {
    if (!G) return;
    var cl = L.clearList(G.board, G.present);
    if (!cl.length) { showToast('No car can exit — try the Helicopter Lift'); return; }
    // prefer a clear car that unblocks the most other cars
    var best = cl[0], bestScore = -1;
    cl.forEach(function (i) {
      var pres = G.present.slice(); pres[i] = false;
      var s = L.clearList(G.board, pres).length - (cl.length - 1);
      if (G.board.cars[i].t === 'vip') s += 0.5;
      if (s > bestScore) { bestScore = s; best = i; }
    });
    G.hint = best; G.hintStart = performance.now();
    audio.play('hint');
    showToast('Hint: the pulsing car has a clear path out', 2400);
  }

  // ------------------------------------------------------------------ end states
  var winCoins = 0, lastCompletedLevel = 0;
  function starsFor() {
    if (G.skipped) return 1;
    var spare = movesLeft() + (G.boss ? G.shields : 0);
    var allowance = G.budget - G.total;
    if (G.bumps === 0) return 3;
    if (spare >= Math.ceil(allowance / 2)) return 2;
    return 1;
  }
  function levelComplete() {
    if (!G || !G.won) return;
    var stars = starsFor();
    var daily = G.mode === 'daily';
    var vipBonus = G.vipCleared ? 40 : 0;
    winCoins = (G.skipped ? 5 : (15 + G.level + stars * 5 + Math.max(0, G.bestCombo - 1) * 2 + vipBonus + (daily ? 25 : 0) + (G.boss ? 20 : 0))) + (G.skipped ? 0 : G.earned);
    if (G.mode !== 'daily' && !G.skipped) {
      save.bestStars[G.level] = Math.max(save.bestStars[G.level] || 0, stars);
    }
    save.coins += winCoins;
      if (G.mode !== 'daily') {
        lastCompletedLevel = G.level;
        if (G.level >= save.level) save.level = G.level + 1;
        save.levelsCleared++;
      } else {
        save.daily.done++; save.daily.lastDone = G.dailyDate;
      }
    save.run = null;
    persist();
    audio.play('win'); haptic([20, 40, 60]);
    var leagueNote = '';
    if (social) {
      try {
        var pts = G.score + stars * 50 + (daily ? 200 : 0);
        social.reportScore({ score: pts, mode: daily ? 'daily' : 'classic', points: pts });
        if (daily) social.completeDaily(G.score);
      } catch (e) {}
    }
    $('win-eyebrow').textContent = daily ? ('DAILY GRIDLOCK · ' + G.dailyDate) : (G.boss ? 'RUSH HOUR BOSS CLEARED' : (G.skipped ? 'LEVEL SKIPPED' : 'LOT CLEARED'));
    $('win-title').textContent = daily ? 'Daily Gridlock Complete!' : 'Level ' + G.level + ' Complete!';
    var st = $('win-stars').children;
    for (var i = 0; i < 3; i++) st[i].classList.toggle('on', i < stars);
    $('win-score').textContent = G.score.toLocaleString();
    $('win-sub').textContent = G.total + ' vehicles · ' + G.bumps + ' bump' + (G.bumps === 1 ? '' : 's') + ' · best combo ' + G.bestCombo + (vipBonus ? ' · VIP Limo +' + vipBonus : '') + leagueNote;
    $('win-coins').textContent = '+' + winCoins;
    $('btn-double-coins').classList.remove('hidden');
    $('btn-next-level').textContent = daily ? 'Continue' : 'Next Level';
    updateHud();
    showOverlay('win-overlay');
  }

  function showLose() {
    if (!G || !G.lost || G.won) return;
    audio.play('lose'); haptic([40, 60, 40]);
    var daily = G.mode === 'daily';
    var shieldOut = G.boss && G.shields <= 0;
    $('lose-eyebrow').textContent = daily ? ('DAILY GRIDLOCK · ' + G.dailyDate) : (shieldOut ? 'BUMPER SHIELDS GONE' : 'OUT OF MOVES');
    $('lose-title').textContent = shieldOut ? 'Rush Hour Gridlock!' : 'Gridlock!';
    $('lose-sub').textContent = remaining() + ' vehicle' + (remaining() === 1 ? '' : 's') + ' still parked. Revive to keep going, or restart the lot.';
    $('btn-revive').classList.toggle('hidden', daily);
    $('btn-stuck-heli').classList.toggle('hidden', daily);
    $('btn-retry').classList.toggle('hidden', daily);
    $('btn-daily-retry').classList.toggle('hidden', !daily);
    showOverlay('lose-overlay');
  }

  async function goNextLevel() {
    audio.play('tap');
    hideOverlay('win-overlay');
    // Interstitial: natural next_level transition only; Levels 1–2 protected; >=150s cooldown (enforced in AdManager)
    if (ads && G && G.mode !== 'daily') {
      try { await ads.maybeShowInterstitial({ placement: 'next_level', completedLevels: lastCompletedLevel }); } catch (e) {}
    }
    if (G && G.mode === 'daily') startLevel(save.level);
    else startLevel(G ? G.level + 1 : save.level);
  }

  // ------------------------------------------------------------------ layout
  function layout() {
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    view.w = w; view.h = h; view.dpr = dpr;
    if (!G) return;
    var n = G.n;
    view.n = n;
    var cell = Math.min((w - 8) / (n + 1.7), (h - 8) / (n + 1.7));
    cell = Math.max(18, cell);
    view.cell = cell;
    view.road = cell * 0.78;
    var total = n * cell;
    view.ox = (w - total) / 2;
    view.oy = (h - total) / 2;
  }

  // ------------------------------------------------------------------ rendering
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }

  function drawBackdrop() {
    var T = themeDef();
    ctx.fillStyle = '#0e2a33';
    ctx.fillRect(0, 0, view.w, view.h);
    if (bgReady) {
      var iw = bgImg.width, ih = bgImg.height;
      var s = Math.max(view.w / iw, view.h / ih);
      var dw = iw * s, dh = ih * s;
      ctx.drawImage(bgImg, (view.w - dw) / 2, (view.h - dh) / 2, dw, dh);
    }
    if (T.tint) { ctx.fillStyle = T.tint; ctx.fillRect(0, 0, view.w, view.h); }
  }

  function drawLot(now) {
    var T = themeDef();
    var n = G.n, cell = view.cell, road = view.road;
    var lx = view.ox, ly = view.oy, ls = n * cell;
    var rx = lx - road, ry = ly - road, rs = ls + road * 2;
    // perimeter exit road
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    rr(ctx, rx - 5, ry - 5, rs + 10, rs + 10, road * 0.55);
    ctx.fillStyle = T.curb; ctx.fill();
    ctx.restore();
    rr(ctx, rx, ry, rs, rs, road * 0.45);
    ctx.fillStyle = T.road; ctx.fill();
    // road lane dashes around perimeter
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(1.2, cell * 0.035); ctx.setLineDash([cell * 0.28, cell * 0.24]);
    var m = road * 0.5;
    rr(ctx, rx + m, ry + m, rs - m * 2, rs - m * 2, road * 0.3);
    ctx.stroke();
    ctx.restore();
    // crosswalks at the middle of each side road
    drawCrosswalk(lx + ls / 2 - cell * 0.45, ry + road * 0.12, cell * 0.9, road * 0.76, true);
    drawCrosswalk(lx + ls / 2 - cell * 0.45, ly + ls + road * 0.12, cell * 0.9, road * 0.76, true);
    drawCrosswalk(rx + road * 0.12, ly + ls / 2 - cell * 0.45, road * 0.76, cell * 0.9, false);
    drawCrosswalk(lx + ls + road * 0.12, ly + ls / 2 - cell * 0.45, road * 0.76, cell * 0.9, false);
    // lot asphalt
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 8;
    rr(ctx, lx - 3, ly - 3, ls + 6, ls + 6, 6);
    ctx.fillStyle = T.curb; ctx.fill();
    ctx.restore();
    ctx.fillStyle = T.lot; ctx.fillRect(lx, ly, ls, ls);
    // subtle asphalt texture
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (var t = 0; t < n * n; t++) { var gx = t % n, gy = Math.floor(t / n); if ((gx * 3 + gy * 5) % 4 === 0) ctx.fillRect(lx + gx * cell + cell * 0.2, ly + gy * cell + cell * 0.3, cell * 0.25, cell * 0.12); }
    // painted parking lines
    ctx.strokeStyle = T.line; ctx.lineWidth = Math.max(1, cell * 0.03);
    for (var k = 1; k < n; k++) {
      ctx.beginPath(); ctx.moveTo(lx + k * cell, ly + cell * 0.08); ctx.lineTo(lx + k * cell, ly + cell * 0.34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx + k * cell, ly + ls - cell * 0.34); ctx.lineTo(lx + k * cell, ly + ls - cell * 0.08); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx + cell * 0.08, ly + k * cell); ctx.lineTo(lx + cell * 0.34, ly + k * cell); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx + ls - cell * 0.34, ly + k * cell); ctx.lineTo(lx + ls - cell * 0.08, ly + k * cell); ctx.stroke();
    }
    ctx.strokeStyle = T.accent; ctx.lineWidth = Math.max(1.5, cell * 0.05);
    ctx.strokeRect(lx + 1, ly + 1, ls - 2, ls - 2);
    drawGates();
    (G.board.pillars || []).forEach(function (p) { drawPillar(p[0], p[1]); });
  }

  function drawCrosswalk(x, y, w, h, verticalStripes) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    var count = 5;
    for (var i = 0; i < count; i++) {
      if (verticalStripes) ctx.fillRect(x + (i + 0.15) * w / count, y, w / count * 0.6, h);
      else ctx.fillRect(x, y + (i + 0.15) * h / count, w, h / count * 0.6);
    }
    ctx.restore();
  }

  // one-way exit gates: restricted sides show barriers on closed lanes and green arrows on open lanes
  function drawGates() {
    var g = G.board.gates; if (!g) return;
    var n = G.n, cell = view.cell, road = view.road, T = themeDef();
    ['N', 'S', 'E', 'W'].forEach(function (side) {
      if (!g[side]) return;
      for (var lane = 0; lane < n; lane++) {
        var open = g[side].indexOf(lane) >= 0;
        var cx, cy, horiz = (side === 'N' || side === 'S');
        if (side === 'N') { cx = view.ox + (lane + 0.5) * cell; cy = view.oy - road * 0.18; }
        if (side === 'S') { cx = view.ox + (lane + 0.5) * cell; cy = view.oy + n * cell + road * 0.18; }
        if (side === 'W') { cx = view.ox - road * 0.18; cy = view.oy + (lane + 0.5) * cell; }
        if (side === 'E') { cx = view.ox + n * cell + road * 0.18; cy = view.oy + (lane + 0.5) * cell; }
        if (open) {
          ctx.save();
          ctx.translate(cx, cy); ctx.rotate(ROT[side]);
          ctx.fillStyle = 'rgba(80, 230, 140, 0.9)';
          ctx.beginPath(); ctx.moveTo(0, -cell * 0.16); ctx.lineTo(cell * 0.15, cell * 0.1); ctx.lineTo(-cell * 0.15, cell * 0.1); ctx.closePath(); ctx.fill();
          ctx.restore();
        } else {
          ctx.save();
          ctx.translate(cx, cy);
          var bw = horiz ? cell * 0.8 : cell * 0.16, bh = horiz ? cell * 0.16 : cell * 0.8;
          rr(ctx, -bw / 2, -bh / 2, bw, bh, cell * 0.05);
          ctx.fillStyle = T.barrier; ctx.fill();
          ctx.save(); rr(ctx, -bw / 2, -bh / 2, bw, bh, cell * 0.05); ctx.clip();
          ctx.fillStyle = '#e2452f';
          for (var s = -2; s < 4; s++) {
            ctx.beginPath();
            if (horiz) { ctx.moveTo(-bw / 2 + s * bw / 3, bh / 2); ctx.lineTo(-bw / 2 + s * bw / 3 + bw / 6, bh / 2); ctx.lineTo(-bw / 2 + s * bw / 3 + bw / 3, -bh / 2); ctx.lineTo(-bw / 2 + s * bw / 3 + bw / 6, -bh / 2); }
            else { ctx.moveTo(bw / 2, -bh / 2 + s * bh / 3); ctx.lineTo(bw / 2, -bh / 2 + s * bh / 3 + bh / 6); ctx.lineTo(-bw / 2, -bh / 2 + s * bh / 3 + bh / 3); ctx.lineTo(-bw / 2, -bh / 2 + s * bh / 3 + bh / 6); }
            ctx.closePath(); ctx.fill();
          }
          ctx.restore();
          ctx.restore();
        }
      }
    });
  }

  function drawPillar(x, y) {
    var cell = view.cell, c = cellCenter(x, y);
    var s = cell * 0.66;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    rr(ctx, c.x - s / 2 + cell * 0.06, c.y - s / 2 + cell * 0.08, s, s, cell * 0.1); ctx.fill();
    var g = ctx.createLinearGradient(c.x - s / 2, c.y - s / 2, c.x + s / 2, c.y + s / 2);
    g.addColorStop(0, '#d5d8dc'); g.addColorStop(0.5, '#a7adb4'); g.addColorStop(1, '#6f767e');
    rr(ctx, c.x - s / 2, c.y - s / 2, s, s, cell * 0.1); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 190, 40, 0.9)'; ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.beginPath(); ctx.moveTo(c.x - s / 2 + 3, c.y + s / 2 - 4); ctx.lineTo(c.x + s / 2 - 3, c.y - s / 2 + 4); ctx.stroke();
    ctx.restore();
  }

  // Draw a vehicle in local space: nose points up (-y). 2.5D: extruded side wall, raised glossy cabin.
  function drawVehicle(v, i, cx, cy, rot, opt, now) {
    opt = opt || {};
    var cell = view.cell;
    var w = cell * (v.len === 3 ? 0.74 : 0.76);
    var len = cell * (v.len - 0.2);
    if (v.t === 'limo' || v.t === 'vip') w = cell * 0.72;
    if (v.t === 'bus') w = cell * 0.8;
    var col = v.color || COLOR_VARIANTS.coupe[0];
    var sx = opt.sx || 1, sy = opt.sy || 1;
    var dz = cell * 0.075;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    var lift = opt.lift || 0;
    ctx.save();
    ctx.globalAlpha = 0.4 * (1 - lift * 0.45);
    ctx.fillStyle = '#000';
    var shOff = cell * (0.08 + lift * 0.3);
    rr(ctx, -w / 2 + shOff, -len / 2 + shOff * 1.2, w, len, w * 0.3); ctx.fill();
    ctx.restore();
    if (lift) { var sc = 1 + lift * 0.18; ctx.scale(sc, sc); }
    ctx.scale(sx, sy);
    ctx.fillStyle = '#101216';
    var ww = cell * 0.1, wl = cell * 0.26;
    [-1, 1].forEach(function (side) {
      rr(ctx, side * (w / 2) - ww / 2 + dz * 0.3, -len / 2 + cell * 0.2 + dz, ww, wl, ww / 2); ctx.fill();
      rr(ctx, side * (w / 2) - ww / 2 + dz * 0.3, len / 2 - cell * 0.2 - wl + dz, ww, wl, ww / 2); ctx.fill();
    });
    var rad = v.t === 'bus' || v.t === 'van' ? w * 0.2 : w * 0.36;
    rr(ctx, -w / 2 + dz * 0.4, -len / 2 + dz * 0.9, w, len, rad); ctx.fillStyle = col[2]; ctx.fill();
    var g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, col[2]); g.addColorStop(0.25, col[0]); g.addColorStop(0.5, col[1]); g.addColorStop(0.78, col[0]); g.addColorStop(1, col[2]);
    rr(ctx, -w / 2, -len / 2, w, len, rad); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1, cell * 0.022); ctx.strokeStyle = 'rgba(0,0,0,0.38)'; ctx.stroke();
    var hoodY = -len / 2 + cell * (v.t === 'bus' ? 0.2 : 0.34);
    var trunkY = len / 2 - cell * (v.t === 'bus' ? 0.18 : v.t === 'hatch' ? 0.16 : 0.28);
    ctx.fillStyle = opt.flash ? '#ffffff' : '#a9dcf6';
    ctx.beginPath();
    ctx.moveTo(-w * 0.33, hoodY + cell * 0.2); ctx.lineTo(-w * 0.4, hoodY - cell * 0.02); ctx.lineTo(w * 0.4, hoodY - cell * 0.02); ctx.lineTo(w * 0.33, hoodY + cell * 0.2); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    var roofTop = hoodY + cell * 0.2, roofBot = trunkY - cell * 0.17;
    var rg = ctx.createLinearGradient(-w * 0.36, roofTop, w * 0.36, roofBot);
    rg.addColorStop(0, col[1]); rg.addColorStop(0.45, col[0]); rg.addColorStop(1, col[2]);
    rr(ctx, -w * 0.36, roofTop, w * 0.72, Math.max(4, roofBot - roofTop), w * 0.14);
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1; ctx.stroke();
    if (v.t !== 'bus' && roofBot - roofTop > cell * 0.3) {
      ctx.fillStyle = 'rgba(150, 205, 235, 0.9)';
      ctx.fillRect(-w * 0.41, roofTop + cell * 0.04, cell * 0.045, Math.max(2, roofBot - roofTop - cell * 0.08));
      ctx.fillRect(w * 0.41 - cell * 0.045, roofTop + cell * 0.04, cell * 0.045, Math.max(2, roofBot - roofTop - cell * 0.08));
    }
    ctx.fillStyle = '#86bddb';
    ctx.beginPath();
    ctx.moveTo(-w * 0.33, roofBot); ctx.lineTo(-w * 0.39, trunkY); ctx.lineTo(w * 0.39, trunkY); ctx.lineTo(w * 0.33, roofBot); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.moveTo(-w * 0.28, hoodY + cell * 0.17); ctx.lineTo(-w * 0.12, hoodY); ctx.lineTo(w * 0.0, hoodY); ctx.lineTo(-w * 0.16, hoodY + cell * 0.17); ctx.closePath(); ctx.fill();
    if (v.t !== 'bus') {
      ctx.fillStyle = col[2];
      rr(ctx, -w / 2 - cell * 0.05, hoodY + cell * 0.14, cell * 0.07, cell * 0.05, 2); ctx.fill();
      rr(ctx, w / 2 - cell * 0.02, hoodY + cell * 0.14, cell * 0.07, cell * 0.05, 2); ctx.fill();
    }
    if (v.t === 'bus') {
      ctx.fillStyle = 'rgba(190,230,250,0.9)';
      for (var k = 0; k < 4; k++) {
        var yy = roofTop + cell * 0.1 + k * cell * 0.42;
        if (yy + cell * 0.26 > roofBot - cell * 0.05) break;
        ctx.fillRect(-w * 0.47, yy, cell * 0.07, cell * 0.26);
        ctx.fillRect(w * 0.47 - cell * 0.07, yy, cell * 0.07, cell * 0.26);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(-w * 0.47, len / 2 - cell * 0.2, w * 0.94, cell * 0.05);
    }
    if (v.t === 'taxi') {
      var cs = cell * 0.075;
      for (var q = 0; q < 6; q++) { ctx.fillStyle = q % 2 ? '#1b1b1b' : '#ffffff'; ctx.fillRect(-w * 0.44 + q * (w * 0.88 / 6), len / 2 - cell * 0.2, w * 0.88 / 6, cs); }
      rr(ctx, -w * 0.17, (roofTop + roofBot) / 2 - cs * 0.6 - cell * 0.02, w * 0.34, cs * 1.2, 2); ctx.fillStyle = '#fff7d0'; ctx.fill();
      ctx.strokeStyle = '#6b4e16'; ctx.lineWidth = 1; ctx.stroke();
    }
    if (v.t === 'van') {
      ctx.strokeStyle = 'rgba(60,80,100,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-w * 0.3, (roofTop + roofBot) / 2 + cell * 0.1); ctx.lineTo(w * 0.3, (roofTop + roofBot) / 2 + cell * 0.1); ctx.stroke();
      ctx.fillStyle = '#2f86e0'; ctx.fillRect(-w * 0.3, len / 2 - cell * 0.2, w * 0.6, cell * 0.06);
    }
    if ((v.t === 'limo' || v.t === 'vip') && roofBot - roofTop > cell * 0.6) {
      ctx.fillStyle = v.t === 'vip' ? 'rgba(80, 50, 0, 0.55)' : 'rgba(120, 150, 180, 0.55)';
      ctx.fillRect(-w * 0.33, roofTop + cell * 0.06, w * 0.66, cell * 0.05);
    }
    var hl = opt.flash ? '#ffffff' : '#fff4bf';
    ctx.save();
    if (opt.flash) { ctx.shadowColor = '#fff7c0'; ctx.shadowBlur = cell * 0.35; }
    ctx.fillStyle = hl;
    rr(ctx, -w * 0.42, -len / 2 + cell * 0.025, w * 0.22, cell * 0.085, cell * 0.04); ctx.fill();
    rr(ctx, w * 0.2, -len / 2 + cell * 0.025, w * 0.22, cell * 0.085, cell * 0.04); ctx.fill();
    ctx.restore();
    if (opt.flash) {
      ctx.save(); ctx.globalAlpha = 0.35;
      var bg = ctx.createLinearGradient(0, -len / 2, 0, -len / 2 - cell * 1.2);
      bg.addColorStop(0, 'rgba(255,250,200,0.9)'); bg.addColorStop(1, 'rgba(255,250,200,0)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.moveTo(-w * 0.4, -len / 2); ctx.lineTo(-w * 0.75, -len / 2 - cell * 1.2); ctx.lineTo(w * 0.75, -len / 2 - cell * 1.2); ctx.lineTo(w * 0.4, -len / 2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.save();
    if (opt.brake) { ctx.shadowColor = '#ff3020'; ctx.shadowBlur = cell * 0.32; }
    ctx.fillStyle = opt.brake ? '#ff2a1a' : '#a8201a';
    rr(ctx, -w * 0.42, len / 2 - cell * 0.1 + dz * 0.5, w * 0.2, cell * 0.075, cell * 0.03); ctx.fill();
    rr(ctx, w * 0.22, len / 2 - cell * 0.1 + dz * 0.5, w * 0.2, cell * 0.075, cell * 0.03); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    rr(ctx, -w * 0.3, roofTop + cell * 0.05, w * 0.12, Math.max(2, roofBot - roofTop - cell * 0.12), w * 0.06); ctx.fill();
    var ay = (roofTop + roofBot) / 2 + (v.t === 'taxi' ? cell * 0.13 : 0);
    ctx.save();
    ctx.fillStyle = v.t === 'vip' ? 'rgba(80,45,0,0.9)' : 'rgba(255,255,255,0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 2; ctx.shadowOffsetY = 1;
    var as = cell * 0.17;
    ctx.beginPath(); ctx.moveTo(0, ay - as * 1.1); ctx.lineTo(as * 0.8, ay + as * 0.2); ctx.lineTo(as * 0.32, ay + as * 0.2); ctx.lineTo(as * 0.32, ay + as * 0.95); ctx.lineTo(-as * 0.32, ay + as * 0.95); ctx.lineTo(-as * 0.32, ay + as * 0.2); ctx.lineTo(-as * 0.8, ay + as * 0.2); ctx.closePath(); ctx.fill();
    ctx.restore();
    if (v.t === 'vip') {
      ctx.strokeStyle = '#fff3b8'; ctx.lineWidth = Math.max(1.2, cell * 0.035);
      rr(ctx, -w / 2 + 2, -len / 2 + 2, w - 4, len - 4, rad * 0.9); ctx.stroke();
    }
    if (opt.pulse) {
      ctx.save();
      ctx.strokeStyle = opt.pulseColor || 'rgba(255, 230, 120, 0.95)';
      ctx.lineWidth = Math.max(2.5, cell * 0.07);
      ctx.shadowColor = opt.pulseColor || '#ffe070'; ctx.shadowBlur = cell * 0.3 * opt.pulse;
      ctx.globalAlpha = 0.55 + 0.45 * opt.pulse;
      rr(ctx, -w / 2 - cell * 0.08, -len / 2 - cell * 0.08, w + cell * 0.16, len + cell * 0.16, rad); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawHelicopter(x, y, now, scale) {
    var cell = view.cell * scale;
    ctx.save();
    ctx.translate(x, y);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(cell * 0.3, cell * 0.45, cell * 0.55, cell * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    // tail
    ctx.fillStyle = '#d8402f';
    ctx.fillRect(-cell * 0.95, -cell * 0.05, cell * 0.6, cell * 0.1);
    ctx.fillRect(-cell * 0.98, -cell * 0.2, cell * 0.08, cell * 0.25);
    // body
    var g = ctx.createLinearGradient(0, -cell * 0.25, 0, cell * 0.25);
    g.addColorStop(0, '#ff7a5c'); g.addColorStop(1, '#b5271c');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(-cell * 0.05, 0, cell * 0.5, cell * 0.24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#bfe8ff';
    ctx.beginPath(); ctx.ellipse(cell * 0.22, -cell * 0.03, cell * 0.2, cell * 0.15, 0, 0, Math.PI * 2); ctx.fill();
    // skids
    ctx.strokeStyle = '#333'; ctx.lineWidth = Math.max(1.5, cell * 0.04);
    ctx.beginPath(); ctx.moveTo(-cell * 0.35, cell * 0.3); ctx.lineTo(cell * 0.35, cell * 0.3); ctx.stroke();
    // rotor
    var a = now / 28;
    ctx.save(); ctx.translate(-cell * 0.05, -cell * 0.02); ctx.rotate(a);
    ctx.fillStyle = 'rgba(30,30,30,0.55)';
    ctx.fillRect(-cell * 0.95, -cell * 0.035, cell * 1.9, cell * 0.07);
    ctx.rotate(Math.PI / 2);
    ctx.fillRect(-cell * 0.95, -cell * 0.035, cell * 1.9, cell * 0.07);
    ctx.restore();
    ctx.restore();
  }

  // exit animation path: straight forward to the perimeter road, then a curve turning right along the road
  function exitPose(v, p, anim) {
    var cell = view.cell, road = view.road, n = G.n;
    var d = DIRS[v.d];
    var c0 = carCenter(v);
    var nose = L.noseOf(v);
    var distToEdge = (v.d === 'E') ? (n - 1 - nose[0]) : (v.d === 'W') ? nose[0] : (v.d === 'S') ? (n - 1 - nose[1]) : nose[1];
    var straight = (distToEdge + 0.5) * cell + road * 0.5 + (v.len - 1) * cell * 0.0;
    var curveR = road * 0.5 + cell * 0.55;
    var arc = Math.PI / 2 * curveR;
    var tail = cell * 3.2;
    var total = straight + arc + tail;
    var dist = p * total;
    var rot0 = ROT[v.d];
    if (dist <= straight) {
      var e = dist; // accelerate feel handled by p easing
      return { x: c0.x + d[0] * e, y: c0.y + d[1] * e, rot: rot0, alpha: 1 };
    }
    // curve: turn to the right of travel direction
    var px = c0.x + d[0] * straight, py = c0.y + d[1] * straight;
    var right = [-d[1], d[0]];
    var ccx = px + right[0] * curveR, ccy = py + right[1] * curveR;
    var a0 = Math.atan2(py - ccy, px - ccx);
    if (dist <= straight + arc) {
      var t = (dist - straight) / arc;
      var a = a0 + t * Math.PI / 2;
      return { x: ccx + Math.cos(a) * curveR, y: ccy + Math.sin(a) * curveR, rot: rot0 + t * Math.PI / 2, alpha: 1 };
    }
    var a1 = a0 + Math.PI / 2;
    var ex = ccx + Math.cos(a1) * curveR, ey = ccy + Math.sin(a1) * curveR;
    var t2 = (dist - straight - arc) / tail;
    return { x: ex + right[0] * cell * 3.2 * t2, y: ey + right[1] * cell * 3.2 * t2, rot: rot0 + Math.PI / 2, alpha: 1 - Math.max(0, t2 - 0.55) / 0.45 };
  }

  function render(now) {
    if (!canvas) return;
    var dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackdrop();
    if (!G) return;
    drawLot(now);
    var animByCar = {};
    G.anims = G.anims.filter(function (a) { return now - a.start < a.life + 50; });
    G.anims.forEach(function (a) { animByCar[a.i] = a; });

    // parked cars
    for (var i = 0; i < G.board.cars.length; i++) {
      if (!G.present[i]) continue;
      var v = G.board.cars[i];
      var c = carCenter(v);
      var opt = {};
      var dx = 0, dy = 0;
      var a = animByCar[i];
      if (a && a.kind === 'bump') {
        var p = clamp((now - a.start) / a.life, 0, 1);
        var d = DIRS[v.d];
        var lunge;
        if (p < 0.3) lunge = easeOutCubic(p / 0.3);
        else lunge = 1 - easeOutCubic((p - 0.3) / 0.7);
        var amt = lunge * a.travel * view.cell * 0.8;
        dx = d[0] * amt; dy = d[1] * amt;
        if (p > 0.25 && p < 0.75) { var sq = Math.sin((p - 0.25) / 0.5 * Math.PI) * 0.12; opt.sx = 1 + (d[0] ? -sq : sq); opt.sy = 1 + (d[1] ? -sq : sq); }
        opt.brake = p < 0.85;
      }
      G.fx.forEach(function (e) { if (e.kind === 'shake' && e.i === i) { var q = (now - e.start) / e.life; if (q >= 0 && q < 1) { dx += Math.sin(q * Math.PI * 6) * view.cell * 0.06 * (1 - q); } } });
      if (G.hint === i) opt.pulse = 0.5 + 0.5 * Math.sin((now - G.hintStart) / 140);
      if (G.heliMode) { opt.pulse = 0.5 + 0.5 * Math.sin(now / 160 + i); opt.pulseColor = 'rgba(90, 210, 255, 0.95)'; }
      drawVehicle(v, i, c.x + dx, c.y + dy, ROT[v.d], opt, now);
    }
    // animating departures
    G.anims.forEach(function (a) {
      var v = G.board.cars[a.i];
      var p = clamp((now - a.start) / a.life, 0, 1);
      if (a.kind === 'exit') {
        var pose = exitPose(v, easeInCubic(p) * 0.35 + p * 0.65, a);
        ctx.save(); ctx.globalAlpha = clamp(pose.alpha, 0, 1);
        drawVehicle(v, a.i, pose.x, pose.y, pose.rot, { flash: p < 0.35 }, now);
        ctx.restore();
      } else if (a.kind === 'heli') {
        var c = carCenter(v);
        var lift = p < 0.25 ? 0 : easeOutCubic((p - 0.25) / 0.75);
        var hy = c.y - lift * (view.oy + G.n * view.cell + view.road * 2);
        var hx = c.x + lift * view.cell * 1.2;
        // cable
        var heliY = hy - view.cell * (0.9 - Math.min(0.5, p * 2));
        if (p > 0.12) {
          ctx.save(); ctx.strokeStyle = 'rgba(30,30,30,0.8)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(hx, heliY + view.cell * 0.2); ctx.lineTo(hx, hy); ctx.stroke(); ctx.restore();
        }
        ctx.save(); ctx.globalAlpha = 1 - Math.max(0, lift - 0.8) / 0.2;
        var sway = Math.sin(now / 180) * 0.06 * lift;
        drawVehicle(v, a.i, hx, hy, ROT[v.d] + sway, { lift: Math.min(1, p * 3) }, now);
        drawHelicopter(hx, heliY, now, 1.05);
        ctx.restore();
      }
    });
    drawFx(now);
  }

  function drawFx(now) {
    G.fx = G.fx.filter(function (e) { return now - e.start < e.life; });
    G.fx.forEach(function (e) {
      var p = (now - e.start) / e.life;
      if (p < 0) return;
      if (e.kind === 'coin' || e.kind === 'combo' || e.kind === 'label') {
        ctx.save();
        ctx.globalAlpha = 1 - easeInCubic(p);
        var y = e.y - p * view.cell * 0.9;
        var size = Math.max(11, view.cell * (e.kind === 'combo' ? 0.36 : 0.3)) * (p < 0.15 ? 0.7 + p * 2 : 1);
        ctx.font = '900 ' + size.toFixed(1) + 'px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(40, 20, 0, 0.75)';
        ctx.fillStyle = e.kind === 'label' ? '#ff6b5a' : e.kind === 'combo' ? '#ffb347' : '#ffe27a';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20, 8, 0, 0.9)';
        var tx = clamp(e.x, view.cell, view.w - view.cell);
        ctx.strokeText(e.text, tx, y); ctx.fillText(e.text, tx, y);
        if (e.kind === 'coin') {
          ctx.beginPath(); ctx.arc(tx - ctx.measureText(e.text).width / 2 - size * 0.5, y, size * 0.36, 0, Math.PI * 2);
          ctx.fillStyle = '#f6c21c'; ctx.fill(); ctx.strokeStyle = '#9c7406'; ctx.lineWidth = 1.5; ctx.stroke();
        }
        ctx.restore();
      }
    });
  }

  function loop(now) { render(now); requestAnimationFrame(loop); }

  // ------------------------------------------------------------------ UI
  var toastTimer = null;
  function showToast(msg, ms) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 1800);
  }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function anyOverlayOpen() {
    return ['home-overlay', 'win-overlay', 'lose-overlay', 'settings-overlay', 'skins-overlay', 'consent-modal', 'sim-ad'].some(function (id) { return !$(id).classList.contains('hidden'); }) || !!document.querySelector('.sc-overlay:not(.hidden), .sc-root.open');
  }
  function setText(id, s) { var el = $(id); if (el) el.textContent = s; }

  function updateHud() {
    var sd = streakDay();
    if (!G) return;
    var daily = G.mode === 'daily';
    setText('level-label', daily ? 'DAILY' : (G.level > MAX_LEVELS ? 'MASTER ' + G.level : 'LEVEL ' + G.level));
    setText('pattern-label', G.n + '×' + G.n + ' LOT · ' + G.total + ' CARS');
    var mult = comboMult();
    var cb = $('combo-badge');
    cb.classList.toggle('hidden', mult < 2);
    cb.textContent = 'COMBO ×' + mult;
    cb.classList.toggle('hot', mult >= 4);
    setText('star-count', G.cleared + '/' + G.total);
    setText('coin-count', String(save.coins + (G.won ? 0 : G.earned)));
    var mp = $('mode-pill');
    mp.textContent = daily ? 'DAILY GRIDLOCK' : G.boss ? 'RUSH HOUR BOSS' : G.level > MAX_LEVELS ? 'VALET MASTER' : 'VALET LOT';
    mp.classList.toggle('boss', G.boss && !daily);
    mp.classList.toggle('daily', daily);
    var ml = movesLeft();
    setText('tiles-left-label', 'Moves: ' + ml + '/' + G.budget + (G.boss ? ' · Shields ' + G.shields + '/' + G.shieldsMax : ''));
    $('tiles-left-label').classList.toggle('low', ml <= 2);
    setText('streak-pill', 'Day Streak ' + sd + '/7');
    $('level-progress-fill').style.width = (G.total ? (G.cleared / G.total) * 100 : 0) + '%';
    $('combo-fill').style.width = Math.min(100, (G.combo / 8) * 100) + '%';
    setText('side-level', daily ? 'Daily' : String(G.level));
    setText('side-moves', String(ml));
    setText('side-cleared', G.cleared + '/' + G.total);
    setText('side-streak', sd + '/7');
    setText('home-level', String(save.level));
    setText('home-coins', String(save.coins));
    setText('home-streak', sd + '/7');
    setText('btn-play', 'Play Level ' + save.level);
    refreshBoosters();
  }

  function renderThemes() {
    var list = $('skins-list');
    list.innerHTML = '';
    THEMES.forEach(function (t) {
      var owned = save.themes.indexOf(t.id) >= 0;
      var active = save.theme === t.id;
      var row = document.createElement('div');
      row.className = 'skin-row' + (active ? ' active' : '');
      var cv = document.createElement('canvas');
      cv.className = 'skin-preview'; cv.width = 128; cv.height = 96;
      drawThemePreview(cv, t);
      var info = document.createElement('div');
      info.className = 'skin-info';
      info.innerHTML = '<strong></strong><span></span>';
      info.children[0].textContent = t.name;
      info.children[1].textContent = owned ? (active ? 'Equipped' : 'Unlocked') : t.cost + ' Valet Coins';
      var btn = document.createElement('button');
      btn.className = 'btn btn-sm ' + (active ? 'btn-dark' : owned ? 'btn-jade' : 'btn-gold');
      btn.textContent = active ? 'In Use' : owned ? 'Equip' : 'Unlock';
      btn.onclick = function () {
        audio.play('tap');
        if (active) return;
        if (owned) { save.theme = t.id; }
        else if (save.coins >= t.cost) { save.coins -= t.cost; save.themes.push(t.id); save.theme = t.id; audio.play('unlock'); }
        else { showToast('Need ' + (t.cost - save.coins) + ' more Valet Coins'); return; }
        persist(); renderThemes(); updateHud();
      };
      row.appendChild(cv); row.appendChild(info); row.appendChild(btn);
      list.appendChild(row);
    });
  }
  function drawThemePreview(cv, t) {
    var c = cv.getContext('2d');
    c.fillStyle = t.road; c.fillRect(0, 0, 128, 96);
    c.fillStyle = t.curb; c.fillRect(16, 12, 96, 72);
    c.fillStyle = t.lot; c.fillRect(20, 16, 88, 64);
    c.strokeStyle = t.line; c.lineWidth = 2;
    for (var k = 1; k < 4; k++) { c.beginPath(); c.moveTo(20 + k * 22, 16); c.lineTo(20 + k * 22, 26); c.stroke(); c.beginPath(); c.moveTo(20 + k * 22, 70); c.lineTo(20 + k * 22, 80); c.stroke(); }
    c.strokeStyle = t.accent; c.lineWidth = 2; c.strokeRect(21, 17, 86, 62);
    c.fillStyle = '#e23b32'; rr(c, 50, 28, 16, 38, 6); c.fill();
    c.fillStyle = '#bfe6fb'; c.fillRect(53, 36, 10, 6);
  }
  function openThemes() { renderThemes(); showOverlay('skins-overlay'); }

  // ------------------------------------------------------------------ social
  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'valet-rush',
      gameName: 'Valet Rush',
      callsignPrefix: 'VALET',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league', '#btn-home-friends'],
      dailyModifiers: ['Coastal gridlock', 'Rush hour', 'Pillar lot', 'One-way gates', 'VIP convoy'],
      hooks: {
        startDaily: function (ch) { startDaily(ch); },
        grantReward: function (r) { if (r && r.coins) { save.coins += r.coins; updateHud(); persist(); } },
        getShareScore: function () { return Math.max(100, save.levelsCleared * 120); },
        playSound: function (name) { audio.play(name === 'rankUp' ? 'bell' : 'tap'); }
      }
    });
  }
  function shareCurrentScore() {
    if (!social) return;
    social.shareChallenge(Math.max(100, save.levelsCleared * 120), G && G.mode === 'daily' ? G.dailyDate : undefined).then(function (r) {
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
      var el = $(p[0]); el.classList.toggle('on', p[1]); el.textContent = p[1] ? 'ON' : 'OFF'; el.setAttribute('aria-pressed', String(p[1]));
    });
  }

  function wireEvents() {
    var down = null;
    canvas.addEventListener('pointerdown', function (e) {
      var r = canvas.getBoundingClientRect();
      down = { x: e.clientX - r.left, y: e.clientY - r.top, t: Date.now() };
      audio.unlock();
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!down) return;
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var dx = x - down.x, dy = y - down.y;
      var i = carAt(down.x, down.y);
      down = null;
      if (i < 0) { if (G && G.heliMode) { G.heliMode = false; refreshBoosters(); } return; }
      var swipe = null;
      if (Math.hypot(dx, dy) > 18) swipe = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
      tapCar(i, swipe);
    });
    canvas.addEventListener('pointercancel', function () { down = null; });

    $('btn-home').onclick = function () { audio.play('tap'); saveRun(); updateHud(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () {
      audio.play('tap'); audio.unlock();
      hideOverlay('home-overlay');
      if (!(G && !G.won && !G.lost && G.mode !== 'daily')) startLevel(save.level);
    };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); else startDaily({ date: utcDateStr() }); };
    $('btn-home-skins').onclick = function () { audio.play('tap'); openThemes(); };
    $('btn-skins-settings').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); openThemes(); };
    $('btn-skins-close').onclick = function () { audio.play('tap'); hideOverlay('skins-overlay'); };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettingsUI(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; audio.setEnabled(save.settings.sound); syncSettingsUI(); persist(); if (save.settings.sound) audio.play('tap'); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettingsUI(); persist(); if (save.settings.haptics) haptic(15); };
    $('btn-restart-level').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); restartLevel(); };
    $('btn-privacy').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (ads) ads.showPrivacyOptions(); };
    $('btn-next-level').onclick = goNextLevel;
    $('btn-double-coins').onclick = function () {
      audio.play('tap');
      rewarded('double_coins', '2× Level Coins', function () { save.coins += winCoins; persist(); $('win-coins').textContent = '+' + (winCoins * 2); $('btn-double-coins').classList.add('hidden'); audio.play('coin'); setText('coin-count', String(save.coins)); setText('home-coins', String(save.coins)); });
    };
    $('btn-win-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };
    $('btn-win-league').onclick = function () { audio.play('tap'); if (social) social.open('league'); };
    $('btn-revive').onclick = function () { audio.play('tap'); rewarded('revive_moves', '+5 Extra Moves / Revive', function () { addMoves(5); }); };
    $('btn-stuck-heli').onclick = function () {
      audio.play('tap');
      rewarded('helicopter_lift', 'Helicopter Lift', function () {
        hideOverlay('lose-overlay');
        G.lost = false;
        if (movesLeft() <= 0) G.budget += 1;
        if (G.boss && G.shields <= 0) G.shields = 1;
        G.heliMode = false; armHeli();
        updateHud();
      });
    };
    $('btn-retry').onclick = function () { audio.play('tap'); hideOverlay('lose-overlay'); restartLevel(); };
    $('btn-daily-retry').onclick = function () {
      audio.play('tap');
      rewarded('daily_retry', 'Daily Retry', function () { hideOverlay('lose-overlay'); var d = G.dailyDate || utcDateStr(); newGame('daily', 0, L.dailyFor(d), d); });
    };
    $('btn-lose-home').onclick = function () { audio.play('tap'); hideOverlay('lose-overlay'); updateHud(); showOverlay('home-overlay'); };
    $('btn-lose-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };

    window.addEventListener('resize', function () { layout(); });
    if (window.ResizeObserver) { try { new ResizeObserver(function () { layout(); }).observe(canvas); } catch (e) {} }
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveRun(); });
  }

  // QA hooks
  window.ValetRush = {
    game: function () { return G; },
    save: function () { return save; },
    startLevel: startLevel,
    startDaily: startDaily,
    tapCar: tapCar,
    useBooster: useBooster,
    view: function () { return view; },
    carScreenPos: function (i) {
      var c = carCenter(G.board.cars[i]); var r = canvas.getBoundingClientRect();
      return { x: r.left + c.x, y: r.top + c.y };
    },
    clearCars: function () { return G ? L.clearList(G.board, G.present) : []; },
    blockedCars: function () {
      if (!G) return [];
      var cl = L.clearList(G.board, G.present), out = [];
      for (var i = 0; i < G.present.length; i++) if (G.present[i] && cl.indexOf(i) < 0) out.push(i);
      return out;
    },
    solution: function () { return G ? L.solve({ n: G.n, pillars: G.board.pillars, gates: G.board.gates, cars: G.board.cars }).order : []; },
    layout: layout
  };

  async function boot() {
    canvas = $('game-canvas');
    ctx = canvas.getContext('2d');
    loadSave();
    updateStreak();
    audio.setEnabled(save.settings.sound);
    buildRail();
    wireEvents();
    initSocial();
    if (!(save.run && restoreRun())) {
      var lvl = save.level;
      newGame(lvl > MAX_LEVELS ? 'endless' : 'classic', lvl, L.levelFor(lvl));
    }
    showOverlay('home-overlay');
    updateHud();
    requestAnimationFrame(loop);
    if (ads) {
      try { await ads.init(); } catch (e) {}
      try { await ads.showBanner(); } catch (e) {}
    }
    layout();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
