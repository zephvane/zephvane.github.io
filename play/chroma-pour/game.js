/* Chroma Pour — Alchemy Liquid-Sort puzzle (Luminous Candlelit Apothecary)
 * Offline-first HTML5 canvas. Reverse-pour generated, solver-verified levels (150 + Endless),
 * Mystery Elixir & Tall Master Flask challenges, Daily Alchemy (UTC), flask skins, persistent save,
 * Weekly Leagues / Daily Alchemy via SocialCompetitive, compliant AdMob hooks.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var L = window.ChromaLevels;
  var SAVE_KEY = 'chromaPourSave.v1';
  var MAX_LEVELS = 150;
  var FREE_UNDOS = 3;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function utcDateStr(d) { return (d || new Date()).toISOString().slice(0, 10); }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }

  var audio = window.ChromaAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var ads = window.AdManager;

  // 10 jewel-toned elixirs: Ruby, Sapphire, Emerald, Amber, Amethyst, Turquoise, Rose Quartz, Obsidian Gold, Coral, Mint
  var ELIXIRS = [
    { name: 'Ruby', base: '#e0115f', light: '#ff6b9a', dark: '#7a0630', glow: 'rgba(255,60,120,0.55)' },
    { name: 'Sapphire', base: '#1f5fe0', light: '#6f9bff', dark: '#0d2c80', glow: 'rgba(70,120,255,0.55)' },
    { name: 'Emerald', base: '#13a857', light: '#5fe39a', dark: '#075c2d', glow: 'rgba(40,220,120,0.5)' },
    { name: 'Amber', base: '#f5a313', light: '#ffd46b', dark: '#9a5c00', glow: 'rgba(255,180,40,0.55)' },
    { name: 'Amethyst', base: '#9b3fd6', light: '#cf8dff', dark: '#54197e', glow: 'rgba(180,90,255,0.55)' },
    { name: 'Turquoise', base: '#16c3c9', light: '#7df0f2', dark: '#076a70', glow: 'rgba(50,230,235,0.5)' },
    { name: 'Rose Quartz', base: '#f4a0bd', light: '#ffd6e4', dark: '#b45f80', glow: 'rgba(255,170,200,0.5)' },
    { name: 'Obsidian Gold', base: '#b8860b', light: '#f3d27a', dark: '#4a3405', glow: 'rgba(230,190,80,0.5)' },
    { name: 'Coral', base: '#ff6f4f', light: '#ffab90', dark: '#a5341c', glow: 'rgba(255,120,90,0.5)' },
    { name: 'Mint', base: '#8fe3b0', light: '#d2fbe2', dark: '#3f9a6a', glow: 'rgba(150,240,190,0.5)' }
  ];
  var SMOKE = { base: '#5a4a6a', light: '#8a7a9c', dark: '#2c2238' };

  var SKINS = [
    { id: 'classic', name: 'Classic Vial', cost: 0, glass: 'rgba(255,244,220,0.55)', tint: 'rgba(255,230,190,0.06)', trim: '#e8c27a' },
    { id: 'crystal', name: 'Crystal Potion', cost: 250, glass: 'rgba(190,235,255,0.7)', tint: 'rgba(120,200,255,0.10)', trim: '#9fdcff' },
    { id: 'chalice', name: 'Royal Chalice', cost: 600, glass: 'rgba(255,226,150,0.75)', tint: 'rgba(255,200,90,0.10)', trim: '#ffd36a' },
    { id: 'astral', name: 'Astral Orb', cost: 1200, glass: 'rgba(215,190,255,0.72)', tint: 'rgba(160,120,255,0.12)', trim: '#c9a8ff' }
  ];

  // ------------------------------------------------------------------ save
  var save = {
    level: 1, coins: 120, levelsCleared: 0, bestMoves: {},
    streak: { count: 0, last: '' },
    skins: ['classic'], skin: 'classic',
    daily: { lastDone: '', done: 0 },
    settings: { sound: true, haptics: true },
    run: null
  };
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) { var p = JSON.parse(raw); Object.keys(p).forEach(function (k) { if (p[k] !== null && typeof p[k] === 'object' && !Array.isArray(p[k]) && save[k] && typeof save[k] === 'object' && !Array.isArray(save[k])) Object.assign(save[k], p[k]); else save[k] = p[k]; }); }
    } catch (e) {}
    if (!Array.isArray(save.skins) || save.skins.indexOf('classic') < 0) save.skins = ['classic'];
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
  function skinDef() { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === save.skin) return SKINS[i]; return SKINS[0]; }

  // ------------------------------------------------------------------ game state
  var G = null;
  var social = null;
  var activeDaily = null;
  var canvas, ctx;
  var view = { w: 0, h: 0, dpr: 1, slots: [], fw: 40, fh: 150, unit: 30 };

  function makeFlasks(board) {
    return board.flasks.map(function (f) {
      var rev = f.map(function (c, i) { return !board.mystery || i === f.length - 1; });
      return f.slice();
    });
  }
  function initReveal(flasks, mystery) {
    return flasks.map(function (f) { return f.map(function (c, i) { return !mystery || i === f.length - 1; }); });
  }
  function revealTops() {
    if (!G) return;
    G.flasks.forEach(function (f, i) { if (f.length) { if (!G.revealed[i][f.length - 1]) { G.revealed[i][f.length - 1] = true; audio.play('reveal'); } } });
  }

  function newGame(mode, level, board, dailyDate) {
    var flasks = makeFlasks(board);
    G = {
      mode: mode, level: level, dailyDate: dailyDate || '',
      cap: board.cap, colors: board.colors, mystery: !!board.mystery, tall: !!board.tall,
      initial: L.clone(board.flasks),
      flasks: flasks, revealed: initReveal(flasks, board.mystery),
      extraFlask: false, freeUndos: FREE_UNDOS, history: [],
      selected: -1, moves: 0, won: false, stuck: false, boostersUsed: 0, undosUsed: 0,
      anim: null, hint: null, sealed: {}, fx: [], startedAt: Date.now()
    };
    markInitialSealed();
    hideOverlay('win-overlay'); hideOverlay('lose-overlay'); hideOverlay('home-overlay');
    layout();
    updateHud();
    saveRun();
  }
  function markInitialSealed() {
    G.flasks.forEach(function (f, i) { G.sealed[i] = L.isComplete(f, G.cap); });
  }

  function saveRun() {
    if (!G || G.mode === 'daily') { return; }
    if (G.won) { save.run = null; persist(); return; }
    save.run = {
      level: G.level, flasks: L.clone(G.flasks), revealed: G.revealed.map(function (r) { return r.slice(); }),
      extraFlask: G.extraFlask, freeUndos: G.freeUndos, history: G.history.slice(-80), moves: G.moves,
      boostersUsed: G.boostersUsed, undosUsed: G.undosUsed
    };
    persist();
  }
  function restoreRun() {
    var r = save.run;
    if (!r || !(r.level >= 1) || !Array.isArray(r.flasks)) return false;
    var board = L.levelFor(r.level);
    newGame(r.level > MAX_LEVELS ? 'endless' : 'classic', r.level, board);
    G.flasks = L.clone(r.flasks);
    G.revealed = r.revealed && r.revealed.length === r.flasks.length ? r.revealed.map(function (x) { return x.slice(); }) : initReveal(G.flasks, G.mystery);
    G.extraFlask = !!r.extraFlask; G.freeUndos = r.freeUndos == null ? FREE_UNDOS : r.freeUndos;
    G.history = Array.isArray(r.history) ? r.history : [];
    G.moves = r.moves || 0; G.boostersUsed = r.boostersUsed || 0; G.undosUsed = r.undosUsed || 0;
    markInitialSealed();
    updateHud();
    saveRun();
    return true;
  }

  function startLevel(level) {
    activeDaily = null;
    level = Math.max(1, level | 0);
    newGame(level > MAX_LEVELS ? 'endless' : 'classic', level, L.levelFor(level));
  }
  function startDaily(ch) {
    activeDaily = ch;
    var date = (ch && ch.date) || utcDateStr();
    newGame('daily', 0, L.dailyFor(date), date);
    showToast('Daily Alchemy · ' + date + ' (UTC)', 2200);
  }
  function restartLevel() {
    if (G && G.mode === 'daily') { var d = G.dailyDate; newGame('daily', 0, L.dailyFor(d), d); }
    else startLevel(G ? G.level : save.level);
  }

  function sealedCount() { var n = 0; G.flasks.forEach(function (f) { if (L.isComplete(f, G.cap)) n++; }); return n; }
  function hasMoves() { return L.legalMoves(G.flasks, G.cap).some(function (m) { return !L.isComplete(G.flasks[m[0]], G.cap); }); }

  // ------------------------------------------------------------------ interaction
  function tapFlask(i) {
    if (!G || G.won || G.anim || anyOverlayOpen()) return;
    audio.unlock();
    var f = G.flasks[i];
    if (G.selected < 0) {
      if (!f.length) { shake(i); audio.play('invalid'); return; }
      G.selected = i; audio.play('clink'); haptic(8);
      return;
    }
    if (G.selected === i) { G.selected = -1; audio.play('deselect'); return; }
    var a = G.selected, b = i;
    var n = L.pourAmount(G.flasks, a, b, G.cap);
    if (n <= 0) {
      // switch selection to another filled flask
      if (f.length) { G.selected = i; audio.play('clink'); shake(i, true); }
      else { shake(i); audio.play('invalid'); }
      return;
    }
    G.selected = -1;
    startPour(a, b, n);
  }
  function shake(i, soft) { G.fx.push({ kind: 'shake', i: i, start: performance.now(), life: soft ? 180 : 300 }); }

  function startPour(a, b, n) {
    var color = G.flasks[a][G.flasks[a].length - 1];
    G.hint = null;
    G.anim = { a: a, b: b, n: n, color: color, start: performance.now(), from: G.flasks[b].length, poured: 0 };
    var dur = pourDuration(n);
    audio.play('pour', { units: n, fill: G.flasks[b].length });
    haptic(12);
  }
  function pourDuration(n) { return 300 + 230 + 150 * n + 170 + 260; }

  // animation timeline: glide 300 | tilt 230 | pour 150*n | untilt 170 | return 260
  function animPhase(an, now) {
    var t = now - an.start;
    var t1 = 300, t2 = t1 + 230, t3 = t2 + 150 * an.n, t4 = t3 + 170, t5 = t4 + 260;
    if (t < t1) return { ph: 'glide', p: t / t1 };
    if (t < t2) return { ph: 'tilt', p: (t - t1) / 230 };
    if (t < t3) return { ph: 'pour', p: (t - t2) / (150 * an.n) };
    if (t < t4) return { ph: 'untilt', p: (t - t3) / 170 };
    if (t < t5) return { ph: 'return', p: (t - t4) / 260 };
    return { ph: 'done', p: 1 };
  }

  function finishPour(an) {
    var before = L.clone(G.flasks);
    var revBefore = G.revealed.map(function (r) { return r.slice(); });
    L.applyPour(G.flasks, an.a, an.b, an.n);
    for (var k = 0; k < an.n; k++) G.revealed[an.b].push(true);
    G.revealed[an.a].length = G.flasks[an.a].length;
    G.history.push({ a: an.a, b: an.b, n: an.n, rev: revBefore });
    G.moves++;
    G.anim = null;
    revealTops();
    // splashes on destination surface
    var sp = view.slots[an.b];
    if (sp) G.fx.push({ kind: 'ripple', i: an.b, start: performance.now(), life: 650, color: an.color });
    afterMove();
  }

  function afterMove() {
    var newly = [];
    G.flasks.forEach(function (f, i) {
      var done = L.isComplete(f, G.cap);
      if (done && !G.sealed[i]) newly.push(i);
      G.sealed[i] = done;
    });
    newly.forEach(function (i, k) {
      setTimeout(function () {
        if (!G) return;
        G.revealed[i] = G.flasks[i].map(function () { return true; });
        audio.play('cork'); haptic([15, 25, 30]);
        G.fx.push({ kind: 'cork', i: i, start: performance.now(), life: 900 });
        burstAt(i, G.flasks[i][0]);
      }, 60 + k * 160);
    });
    updateHud();
    if (L.isSolved(G.flasks, G.cap)) {
      G.won = true;
      setTimeout(levelComplete, 750 + newly.length * 160);
    } else if (!hasMoves()) {
      G.stuck = true;
      setTimeout(showStuck, 500);
    } else G.stuck = false;
    saveRun();
  }

  function undoMove(silent) {
    if (!G || G.anim || !G.history.length) { if (!silent) showToast('Nothing to undo'); return false; }
    var h = G.history.pop();
    // reverse: move n units from b back to a
    for (var k = 0; k < h.n; k++) G.flasks[h.a].push(G.flasks[h.b].pop());
    G.revealed = h.rev.map(function (r) { return r.slice(); });
    while (G.revealed.length < G.flasks.length) G.revealed.push([]);
    G.undosUsed++;
    G.stuck = false;
    G.selected = -1; G.hint = null;
    markInitialSealed();
    audio.play('undo');
    hideOverlay('lose-overlay');
    updateHud(); saveRun();
    return true;
  }

  function addExtraFlask() {
    if (!G || G.extraFlask) return;
    G.extraFlask = true;
    G.flasks.push([]); G.revealed.push([]);
    G.stuck = false;
    hideOverlay('lose-overlay');
    audio.play('flask'); haptic([12, 20, 12]);
    showToast('+1 Extra Empty Flask added!');
    layout(); updateHud(); saveRun();
  }

  // ------------------------------------------------------------------ boosters
  function rewarded(placement, label, apply) {
    if (!ads) { apply(); return; }
    ads.showRewarded(placement, label).then(function (r) {
      if (r && r.rewarded) apply(); else showToast('Ad not completed — no reward');
    }).catch(function () { showToast('Ad unavailable'); });
  }
  function boosterLabel(kind) {
    if (!G) return '';
    if (kind === 'undo') return G.freeUndos > 0 ? G.freeUndos + ' Free' : '▶ Ad';
    if (kind === 'flask') return G.extraFlask ? 'Added' : '▶ Ad';
    if (kind === 'hint') return (save.coins >= 60 && false) ? '' : '▶ Ad';
    return '▶ Ad';
  }
  function refreshBoosters() {
    document.querySelectorAll('[data-cost]').forEach(function (el) {
      var k = el.getAttribute('data-cost');
      el.textContent = boosterLabel(k);
      el.classList.toggle('free', k === 'undo' && G && G.freeUndos > 0);
    });
    document.querySelectorAll('[data-boost="flask"]').forEach(function (b) { b.classList.toggle('used', !!(G && G.extraFlask)); });
  }

  function useBooster(kind) {
    if (!G || G.won || G.anim) return;
    audio.play('tap');
    if (kind === 'undo') {
      if (!G.history.length) { showToast('Nothing to undo'); return; }
      if (G.freeUndos > 0) { G.freeUndos--; undoMove(); refreshBoosters(); }
      else rewarded('undo_move', 'Undo Move', function () { undoMove(); });
    } else if (kind === 'flask') {
      if (G.extraFlask) { showToast('Extra flask already added this level'); return; }
      rewarded('extra_flask', '+1 Extra Empty Flask', function () { G.boostersUsed++; addExtraFlask(); });
    } else if (kind === 'hint') {
      if (G.stuck) { showToast('No pours left — undo or add a flask'); return; }
      rewarded('smart_hint', 'Smart Solver Hint', function () { showHint(); });
    } else if (kind === 'skip') {
      if (G.mode === 'daily') { showToast('Skip is not available in Daily Alchemy'); return; }
      rewarded('skip_level', 'Skip Level', function () {
        G.boostersUsed += 3; G.skipped = true;
        G.won = true; levelComplete();
      });
    }
  }

  function showHint() {
    var h = L.hint(G.flasks, G.cap);
    if (!h) { showToast('No solution from here — try Undo'); return; }
    G.hint = { a: h.move[0], b: h.move[1], start: performance.now() };
    G.selected = -1;
    audio.play('hint');
    showToast('Hint: pour the glowing flask into the marked one', 2400);
  }

  // ------------------------------------------------------------------ end states
  var winCoins = 0, doubled = false, lastCompletedLevel = 0;
  function starsFor() {
    if (G.skipped) return 1;
    var s = 3;
    if (G.boostersUsed >= 1 || G.undosUsed >= 2) s = 2;
    if (G.boostersUsed >= 2 || G.extraFlask && G.boostersUsed >= 2) s = 1;
    return s;
  }
  function levelComplete() {
    if (!G) return;
    var stars = starsFor();
    var daily = G.mode === 'daily';
    winCoins = G.skipped ? 10 : 25 + Math.min(G.level || 20, 150) + stars * 10 + (G.mystery || G.tall ? 15 : 0) + (daily ? 40 : 0);
    doubled = false;
    save.coins += winCoins;
    var leagueNote = '';
    var score = Math.max(100, 2000 - G.moves * 20 + stars * 100);
    if (daily) {
      save.daily.lastDone = G.dailyDate; save.daily.done = (save.daily.done || 0) + 1;
      if (social) { try { var d = social.completeDaily(score); if (d && d.league) leagueNote = ' · League #' + d.league.rankAfter; } catch (e) {} }
    } else {
      save.bestMoves[G.level] = Math.min(save.bestMoves[G.level] || 1e9, G.moves || 1);
      if (!G.skipped || G.level >= save.level) { if (G.level >= save.level) save.level = G.level + 1; }
      save.levelsCleared = (save.levelsCleared || 0) + 1;
      lastCompletedLevel = G.level;
      if (social) { try { var l = social.reportScore({ score: score, mode: 'classic', points: 20 + stars * 10 + Math.min(G.level, 60) }); if (l) leagueNote = ' · League #' + l.rankAfter; } catch (e) {} }
      save.run = null;
    }
    persist();
    if (!G.skipped) audio.play('win');
    haptic([30, 50, 30, 50, 60]);
    $('win-eyebrow').textContent = daily ? ('DAILY ALCHEMY · ' + G.dailyDate) : (G.skipped ? 'LEVEL SKIPPED' : (G.level > MAX_LEVELS ? 'ENDLESS MASTER ALCHEMY' : (G.mystery ? 'MYSTERY ELIXIR SOLVED' : G.tall ? 'MASTER FLASKS SOLVED' : 'ELIXIRS SORTED')));
    $('win-title').textContent = daily ? 'Daily Alchemy Complete!' : 'Level ' + G.level + ' Complete!';
    var st = $('win-stars').children;
    for (var i = 0; i < 3; i++) st[i].classList.toggle('on', i < stars);
    $('win-score').textContent = G.moves + (G.moves === 1 ? ' Move' : ' Moves');
    $('win-sub').textContent = G.colors + ' elixirs · ' + (G.tall ? '5' : '4') + '-layer flasks' + (G.undosUsed ? ' · ' + G.undosUsed + ' undos' : '') + leagueNote;
    $('win-coins').textContent = '+' + winCoins;
    $('btn-double-coins').classList.remove('hidden');
    $('btn-next-level').textContent = daily ? 'Continue Alchemy' : 'Next Level';
    updateHud();
    showOverlay('win-overlay');
  }

  function showStuck() {
    if (!G || !G.stuck || G.won) return;
    audio.play('lose'); haptic([40, 60, 40]);
    var daily = G.mode === 'daily';
    $('lose-eyebrow').textContent = daily ? ('DAILY ALCHEMY · ' + G.dailyDate) : 'NO POURS LEFT';
    $('lose-sub').textContent = 'No legal pour remains after ' + G.moves + ' moves. Add a flask, undo, or restart.';
    $('btn-stuck-flask').classList.toggle('hidden', G.extraFlask);
    $('btn-stuck-undo').classList.toggle('hidden', !G.history.length);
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
    var n = G.flasks.length;
    var rows = n <= 5 ? 1 : (n <= 12 ? 2 : 3);
    var perRow = Math.ceil(n / rows);
    // balance rows
    var counts = [];
    var base = Math.floor(n / rows), extra = n % rows;
    for (var r = 0; r < rows; r++) counts.push(base + (r < extra ? 1 : 0));
    var padX = w < 360 ? 10 : 18;
    var gapX = w < 360 ? 8 : 14;
    var maxFw = (w - padX * 2 - gapX * (perRow - 1)) / perRow * 0.92;
    var headroom = 1.55; // room for lifted / pouring flask above
    var rowGapFactor = 0.62;
    var tallF = G.cap === 5 ? 1.18 : 1;
    var fwByH = (h - 20) / (rows * (2.75 * tallF + rowGapFactor) + 0.9);
    var fw = Math.max(18, Math.min(maxFw, fwByH, w > 600 ? 92 : 78));
    var fh = fw * 2.75 * tallF;
    var rowGap = fw * rowGapFactor + 18;
    var totalH = rows * fh + (rows - 1) * rowGap;
    var top = (h - totalH) / 2 + fw * 0.45;
    if (top < fw * 1.2) top = fw * 1.2;
    view.fw = fw; view.fh = fh; view.unit = (fh - fw * 0.62) / G.cap;
    view.slots = [];
    var idx = 0;
    for (var rr = 0; rr < rows; rr++) {
      var c = counts[rr];
      var rowW = c * fw + (c - 1) * gapX * 1.6;
      var x0 = (w - rowW) / 2;
      for (var k = 0; k < c; k++) {
        view.slots.push({ x: x0 + k * (fw + gapX * 1.6), y: top + rr * (fh + rowGap), row: rr, extra: false });
        idx++;
      }
    }
  }


  // Pouring pose for the source flask above destination b: hovers over the destination mouth,
  // offset to the side with more free space, clamped so the tilted flask stays inside the canvas.
function pourPose(b) {
    var dst = view.slots[b];
    var w = view.fw, h = view.fh;
    var dcx = dst.x + w / 2;
    var tiltAbs = 1.3;
    var sn = Math.sin(tiltAbs), cs = Math.cos(tiltAbs);
    var pivDy = w * 0.1;
    // bounding box of the tilted flask relative to its mouth-centre pivot
    function extent(side) {
      var rot = side * tiltAbs, minX = 1e9, maxX = -1e9, minY = 1e9;
      [[-w / 2, -pivDy], [w / 2, -pivDy], [-w / 2, h - pivDy], [w / 2, h - pivDy]].forEach(function (p) {
        var rx = p[0] * Math.cos(rot) - p[1] * Math.sin(rot);
        var ry = p[0] * Math.sin(rot) + p[1] * Math.cos(rot);
        minX = Math.min(minX, rx); maxX = Math.max(maxX, rx); minY = Math.min(minY, ry);
      });
      return { minX: minX, maxX: maxX, minY: minY };
    }
    var side = dcx < view.w / 2 ? 1 : -1;
    var e = extent(side);
    var pivX = dcx + side * w * 0.3;
    var pad = 4;
    if (pivX + e.maxX > view.w - pad || pivX + e.minX < pad) {
      var e2 = extent(-side);
      var pivX2 = dcx - side * w * 0.3;
      if (pivX2 + e2.maxX <= view.w - pad && pivX2 + e2.minX >= pad) { side = -side; e = e2; pivX = pivX2; }
    }
    if (pivX + e.maxX > view.w - pad) pivX = view.w - pad - e.maxX;
    if (pivX + e.minX < pad) pivX = pad - e.minX;
    var pivotY = dst.y - w * 0.55;
    if (pivotY + e.minY < pad) pivotY = pad - e.minY;
    return { px: pivX - w / 2, py: pivotY - pivDy, side: side, tilt: side * tiltAbs };
  }

    function flaskAt(px, py) {
    if (!G) return -1;
    for (var i = 0; i < view.slots.length; i++) {
      var s = view.slots[i];
      var m = view.fw * 0.28;
      if (px >= s.x - m && px <= s.x + view.fw + m && py >= s.y - view.fw * 1.0 && py <= s.y + view.fh + m) return i;
    }
    return -1;
  }

  // ------------------------------------------------------------------ drawing
  function skinPath(c, x, y, w, h, skin) {
    // x,y = top-left of flask bounding box (mouth top). Path is the inner glass body.
    var cx = x + w / 2;
    c.beginPath();
    if (skin === 'crystal') { // crystal potion bottle: faceted gem body with slim neck
      var neckW = w * 0.36, neckH = h * 0.17, sh = h * 0.34, cut = w * 0.2;
      c.moveTo(cx - neckW / 2, y);
      c.lineTo(cx - neckW / 2, y + neckH);
      c.lineTo(x, y + sh);
      c.lineTo(x, y + h - cut);
      c.lineTo(x + cut, y + h);
      c.lineTo(x + w - cut, y + h);
      c.lineTo(x + w, y + h - cut);
      c.lineTo(x + w, y + sh);
      c.lineTo(cx + neckW / 2, y + neckH);
      c.lineTo(cx + neckW / 2, y);
      c.closePath();
    } else if (skin === 'chalice') { // royal chalice: flared lip, goblet bowl, stem
      var lipW = w * 0.98;
      c.moveTo(cx - lipW / 2, y);
      c.quadraticCurveTo(x - w * 0.02, y + h * 0.45, cx - w * 0.12, y + h * 0.72);
      c.lineTo(cx - w * 0.1, y + h * 0.8);
      c.lineTo(cx - w * 0.1, y + h * 0.9);
      c.lineTo(cx - w * 0.4, y + h * 0.96);
      c.quadraticCurveTo(cx - w * 0.42, y + h, cx - w * 0.34, y + h);
      c.lineTo(cx + w * 0.34, y + h);
      c.quadraticCurveTo(cx + w * 0.42, y + h, cx + w * 0.4, y + h * 0.96);
      c.lineTo(cx + w * 0.1, y + h * 0.9);
      c.lineTo(cx + w * 0.1, y + h * 0.8);
      c.lineTo(cx + w * 0.12, y + h * 0.72);
      c.quadraticCurveTo(x + w * 1.02, y + h * 0.45, cx + lipW / 2, y);
      c.closePath();
    } else if (skin === 'astral') { // astral orb: short neck over sphere
      var nW = w * 0.36, nH = h * 0.14, R = w * 0.5;
      var cyb = y + h - R;
      c.moveTo(cx - nW / 2, y);
      c.lineTo(cx - nW / 2, y + nH);
      var a0 = -Math.PI / 2 - Math.asin(Math.min(1, (nW / 2) / R)) ;
      c.arc(cx, cyb, R, -Math.PI / 2 - Math.acos(clamp((nW / 2) / R, 0, 1)) + Math.PI * 0 , -Math.PI / 2 + Math.acos(clamp((nW / 2) / R, 0, 1)), true);
      // simpler: draw sphere arc from left neck junction to right
      c.lineTo(cx + nW / 2, y);
      c.closePath();
    } else { // classic vial: straight tube, rounded bottom, slight lip
      var rad = w * 0.42;
      c.moveTo(x, y);
      c.lineTo(x, y + h - rad);
      c.quadraticCurveTo(x, y + h, x + rad, y + h);
      c.lineTo(x + w - rad, y + h);
      c.quadraticCurveTo(x + w, y + h, x + w, y + h - rad);
      c.lineTo(x + w, y);
      c.closePath();
    }
  }
  function orbPath(c, x, y, w, h) { // astral orb: neck over a large crystal sphere (ellipse)
    var cx = x + w / 2, nW = w * 0.34, rx = w * 0.5, ry = Math.min(w * 1.0, h * 0.4), cyb = y + h - ry;
    var neckEnd = y + (cyb - ry - y) * 0.82;
    c.beginPath();
    c.moveTo(cx - nW / 2, y);
    c.lineTo(cx - nW / 2, neckEnd);
    if (c.ellipse) c.ellipse(cx, cyb, rx, ry, 0, Math.PI * 1.28, Math.PI * 1.72, true);
    c.lineTo(cx + nW / 2, neckEnd);
    c.lineTo(cx + nW / 2, y);
    c.closePath();
    c.__orbTop = cyb - ry;
  }
  function bodyPath(c, x, y, w, h, skin) { if (skin === 'astral') orbPath(c, x, y, w, h); else skinPath(c, x, y, w, h, skin); }
  function liquidBounds(skin, h, w) {
    // vertical region where liquid units live
    if (skin === 'chalice') return { top: h * 0.08, bottom: h * 0.72 };
    if (skin === 'crystal') return { top: h * 0.2, bottom: h - w * 0.06 };
    if (skin === 'astral') { var ry = Math.min(w * 1.0, h * 0.4); return { top: h - ry * 1.72, bottom: h - w * 0.04 }; }
    return { top: h * 0.07, bottom: h - w * 0.06 };
  }

  function drawFlask(i, now, pose) {
    var s = view.slots[i]; if (!s) return;
    var skin = skinDef();
    var w = view.fw, h = view.fh;
    var f = G.flasks[i];
    var rev = G.revealed[i] || [];
    var an = G.anim;
    var isSrc = an && an.a === i;
    var x = s.x, y = s.y, rot = 0, side = 1;

    // selection lift
    var lift = 0;
    if (G.selected === i && !an) lift = w * 0.32;

    // shake
    var dx = 0;
    G.fx.forEach(function (e) { if (e.kind === 'shake' && e.i === i) { var p = (now - e.start) / e.life; if (p < 1) dx += Math.sin(p * Math.PI * 6) * w * 0.08 * (1 - p); } });

    var disp = null;
    if (isSrc) {
      var ph = animPhase(an, now);
      var dst = view.slots[an.b];
      var pose = pourPose(an.b);
      side = pose.side;
      // pouring pose: mouth hovering over the destination mouth, offset to side
      var px = pose.px, py = pose.py;
      var tilt = pose.tilt;
      if (ph.ph === 'glide') { var e1 = easeInOutCubic(ph.p); x = lerp(s.x, px, e1); y = lerp(s.y - w * 0.32, py, e1); lift = 0; rot = tilt * 0.25 * e1; }
      else if (ph.ph === 'tilt') { x = px; y = py; rot = lerp(tilt * 0.25, tilt, easeInOutCubic(ph.p)); }
      else if (ph.ph === 'pour') { x = px; y = py; rot = tilt; }
      else if (ph.ph === 'untilt') { x = px; y = py; rot = lerp(tilt, tilt * 0.25, easeInOutCubic(ph.p)); }
      else { var e2 = easeInOutCubic(ph.p); x = lerp(px, s.x, e2); y = lerp(py, s.y, e2); rot = tilt * 0.25 * (1 - e2); }
      disp = ph;
    }
    x += dx;
    y -= lift;

    // liquid display amounts (fractional during animation)
    var srcOut = 0, dstIn = 0;
    if (an) {
      var phs = animPhase(an, now);
      var prog = phs.ph === 'pour' ? phs.p * an.n : (phs.ph === 'glide' || phs.ph === 'tilt') ? 0 : an.n;
      if (an.a === i) srcOut = prog;
      if (an.b === i) dstIn = prog;
    }

    ctx.save();
    // rotate around the mouth center for pouring
    var pivotX = x + w / 2, pivotY = y + w * 0.1;
    ctx.translate(pivotX, pivotY);
    ctx.rotate(rot);
    ctx.translate(-pivotX, -pivotY);

    // selection halo
    if ((G.selected === i && !an) || (G.hint && (G.hint.a === i || G.hint.b === i))) {
      var pulse = 0.6 + 0.4 * Math.sin(now / 220);
      var isHintDst = G.hint && G.hint.b === i;
      ctx.save();
      ctx.shadowColor = isHintDst ? 'rgba(120,240,255,0.95)' : 'rgba(255,210,90,0.95)';
      ctx.shadowBlur = 18 + 10 * pulse;
      ctx.strokeStyle = isHintDst ? 'rgba(140,245,255,' + (0.6 + 0.4 * pulse) + ')' : 'rgba(255,215,110,' + (0.6 + 0.4 * pulse) + ')';
      ctx.lineWidth = 3;
      bodyPath(ctx, x - 4, y - 4, w + 8, h + 8, skin.id);
      ctx.stroke();
      ctx.restore();
    }

    // glass body background
    bodyPath(ctx, x, y, w, h, skin.id);
    ctx.fillStyle = 'rgba(20, 10, 28, 0.38)';
    ctx.fill();
    ctx.fillStyle = skin.tint;
    ctx.fill();

    // liquid (clipped to glass)
    ctx.save();
    bodyPath(ctx, x, y, w, h, skin.id);
    ctx.clip();
    var lb = liquidBounds(skin.id, h, w);
    var bottom = y + lb.bottom;
    var unit = (lb.bottom - lb.top) / G.cap;
    var level = f.length - srcOut + dstIn;
    var t = now / 1000;
    var topY = bottom - level * unit;
    // draw each unit
    for (var u = 0; u < f.length; u++) {
      var amt = 1;
      if (srcOut > 0) { var rem = f.length - srcOut; if (u >= rem) amt = 0; }
      if (amt <= 0) continue;
      var col = rev[u] === false ? SMOKE : ELIXIRS[f[u]];
      var y0 = bottom - (u + 1) * unit, y1 = bottom - u * unit;
      var g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, col.dark); g.addColorStop(0.35, col.base); g.addColorStop(0.7, col.light); g.addColorStop(1, col.dark);
      ctx.fillStyle = g;
      ctx.fillRect(x - w, Math.min(y0, y1) - 0.5, w * 3, unit + 1);
      // shimmer band
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x + w * 0.55, y0, w * 0.12, unit);
      if (rev[u] === false) drawMysteryMark(x + w / 2, (y0 + y1) / 2, unit, now, u);
      if (u > 0 && rev[u] !== false && rev[u - 1] !== false && f[u] !== f[u - 1]) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - w, y1 - 1, w * 3, 1.5); }
    }
    // incoming liquid (destination) — animate new top colour
    if (dstIn > 0 && an) {
      var col2 = ELIXIRS[an.color];
      var yTop = bottom - (f.length + dstIn) * unit;
      var yBot = bottom - f.length * unit;
      var g2 = ctx.createLinearGradient(x, 0, x + w, 0);
      g2.addColorStop(0, col2.dark); g2.addColorStop(0.35, col2.base); g2.addColorStop(0.7, col2.light); g2.addColorStop(1, col2.dark);
      ctx.fillStyle = g2;
      ctx.fillRect(x - w, yTop, w * 3, yBot - yTop + 0.5);
    }
    if (level > 0.01) {
      // glowing meniscus with surface wave ripples
      var topCol = dstIn > 0 && an ? ELIXIRS[an.color] : (rev[f.length - 1] === false ? SMOKE : ELIXIRS[f[Math.max(0, f.length - 1)]]);
      var ripple = 0;
      G.fx.forEach(function (e) { if ((e.kind === 'ripple' && e.i === i)) { var p = (now - e.start) / e.life; if (p < 1) ripple = (1 - p) * unit * 0.18; } });
      var waveAmp = unit * 0.05 + ripple + (dstIn > 0 ? unit * 0.08 : 0) + (srcOut > 0 ? unit * 0.04 : 0);
      ctx.beginPath();
      for (var xx = x - w; xx <= x + w * 2; xx += 3) {
        var yy = topY + Math.sin(xx / (w * 0.22) + t * 4.2 + i) * waveAmp;
        if (xx === x - w) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.lineTo(x + w * 2, topY + unit * 0.28);
      ctx.lineTo(x - w, topY + unit * 0.28);
      ctx.closePath();
      ctx.fillStyle = topCol.light;
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.shadowColor = topCol.glow; ctx.shadowBlur = 8;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var x2 = x - w; x2 <= x + w * 2; x2 += 3) { var y2 = topY + Math.sin(x2 / (w * 0.22) + t * 4.2 + i) * waveAmp; if (x2 === x - w) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2); }
      ctx.stroke();
      ctx.restore();

      // rising micro-bubbles
      var bubCount = Math.min(4, Math.ceil(level));
      for (var bIdx = 0; bIdx < bubCount; bIdx++) {
        var seed = (i * 7 + bIdx * 3) % 11;
        var bp = ((t * (0.25 + seed * 0.03) + seed * 0.37) % 1);
        var bx = x + w * (0.25 + ((seed * 0.29) % 0.5)) + Math.sin(t * 2 + bIdx) * w * 0.04;
        var byy = bottom - bp * (level * unit - unit * 0.2);
        var br = Math.max(0.8, w * 0.035 * (0.6 + ((seed % 3) / 3)));
        ctx.beginPath(); ctx.arc(bx, byy, br, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 * (1 - bp * 0.5)) + ')';
        ctx.fill();
      }
    }
    ctx.restore();

    // glass outline + specular highlights
    ctx.save();
    ctx.shadowColor = 'rgba(255, 220, 160, 0.25)'; ctx.shadowBlur = 6;
    bodyPath(ctx, x, y, w, h, skin.id);
    ctx.strokeStyle = skin.glass; ctx.lineWidth = Math.max(1.5, w * 0.055);
    ctx.stroke();
    ctx.restore();
    // rim
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y, w * (skin.id === 'chalice' ? 0.49 : skin.id === 'classic' ? 0.5 : 0.2), w * 0.07, 0, 0, Math.PI * 2);
    ctx.strokeStyle = skin.trim; ctx.lineWidth = Math.max(1.4, w * 0.05); ctx.stroke();
    ctx.fillStyle = 'rgba(10,6,16,0.55)'; ctx.fill();
    // specular highlight streaks
    ctx.save();
    bodyPath(ctx, x, y, w, h, skin.id); ctx.clip();
    var hg = ctx.createLinearGradient(x, 0, x + w * 0.3, 0);
    hg.addColorStop(0, 'rgba(255,255,255,0)'); hg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.12, y + h * 0.12); ctx.quadraticCurveTo(x + w * 0.08, y + h * 0.5, x + w * 0.14, y + h * 0.86);
    ctx.lineWidth = w * 0.07; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.84, y + h * 0.2); ctx.lineTo(x + w * 0.86, y + h * 0.55);
    ctx.lineWidth = w * 0.035; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.stroke();
    ctx.restore();

    // cork when sealed
    var sealed = L.isComplete(f, G.cap) && !(an && (an.b === i || an.a === i) && animPhase(an, now).ph !== 'done');
    var corkP = 1;
    G.fx.forEach(function (e) { if (e.kind === 'cork' && e.i === i) { var p = (now - e.start) / e.life; if (p < 1) corkP = p; } });
    if (sealed) drawCork(x, y, w, skin, corkP, now);
    ctx.restore();

    // hint arrow
    if (G.hint && G.hint.b === i && !an) {
      var bob = Math.sin(now / 180) * 4;
      ctx.save();
      ctx.fillStyle = '#8cf5ff'; ctx.shadowColor = '#8cf5ff'; ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(s.x + w / 2 - w * 0.18, s.y - w * 0.62 + bob); ctx.lineTo(s.x + w / 2 + w * 0.18, s.y - w * 0.62 + bob); ctx.lineTo(s.x + w / 2, s.y - w * 0.36 + bob);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // extra flask marker
    if (G.extraFlask && i === G.flasks.length - 1) {
      ctx.save();
      ctx.font = '800 ' + Math.max(8, w * 0.22) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255, 220, 140, 0.85)';
      ctx.fillText('BONUS', s.x + w / 2, s.y + h + w * 0.32);
      ctx.restore();
    }
    return { x: x, y: y, rot: rot, side: side, disp: disp };
  }

  function drawMysteryMark(cx, cy, unit, now, u) {
    ctx.save();
    // drifting smoke wisps
    for (var k = 0; k < 3; k++) {
      var a = now / 900 + k * 2.1 + u;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * unit * 0.18, cy + Math.sin(a * 0.8) * unit * 0.1, unit * 0.42, unit * 0.26, a * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(210,200,230,' + (0.08 + 0.04 * k) + ')';
      ctx.fill();
    }
    ctx.font = '900 ' + Math.round(unit * 0.62) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 240, 210, 0.9)';
    ctx.shadowColor = 'rgba(200,170,255,0.8)'; ctx.shadowBlur = 6;
    ctx.fillText('?', cx, cy + 1);
    ctx.restore();
  }

  function drawCork(x, y, w, skin, p, now) {
    var cw = w * (skin.id === 'classic' ? 0.62 : 0.44);
    var ch = w * 0.34;
    var pop = p < 1 ? Math.sin(Math.min(1, p * 1.6) * Math.PI) * w * 0.9 : 0; // cork pops up then settles
    var cy = y - ch * 0.75 - pop;
    ctx.save();
    if (p < 1) ctx.globalAlpha = clamp(p * 3, 0, 1);
    var g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#7a4a22'); g.addColorStop(0.4, '#c98b4a'); g.addColorStop(0.7, '#e0aa6a'); g.addColorStop(1, '#6a3e1a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - cw / 2, cy);
    ctx.lineTo(x + w / 2 + cw / 2, cy);
    ctx.lineTo(x + w / 2 + cw * 0.42, cy + ch);
    ctx.lineTo(x + w / 2 - cw * 0.42, cy + ch);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,10,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,230,180,0.35)';
    ctx.fillRect(x + w / 2 - cw * 0.25, cy + 2, cw * 0.12, ch - 4);
    ctx.restore();
  }

  function drawStream(now) {
    var an = G.anim; if (!an) return;
    var ph = animPhase(an, now);
    if (ph.ph !== 'pour' && ph.ph !== 'tilt' && ph.ph !== 'untilt') return;
    var alpha = ph.ph === 'tilt' ? ph.p : ph.ph === 'untilt' ? 1 - ph.p : 1;
    var src = view.slots[an.a], dst = view.slots[an.b];
    var w = view.fw, h = view.fh;
    var pose = pourPose(an.b);
    var side = pose.side;
    var px = pose.px, py = pose.py;
    // mouth position of the tilted source flask (pivot at mouth)
    var pivotX = px + w / 2, pivotY = py + w * 0.1;
    var rot = pose.tilt;
    var mx = pivotX + (px + w / 2 - pivotX) * Math.cos(rot) - (py - pivotY) * Math.sin(rot);
    var my = pivotY + (px + w / 2 - pivotX) * Math.sin(rot) + (py - pivotY) * Math.cos(rot);
    // destination surface
    var skin = skinDef();
    var lb = liquidBounds(skin.id, h, w);
    var prog = ph.ph === 'pour' ? ph.p * an.n : ph.ph === 'untilt' ? an.n : 0;
    var level = an.from + prog;
    var surfY = dst.y + lb.bottom - level * ((lb.bottom - lb.top) / G.cap);
    var tx = dst.x + w / 2;
    var col = ELIXIRS[an.color];
    var sw = Math.max(3, w * 0.13);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = col.glow; ctx.shadowBlur = 10;
    var grd = ctx.createLinearGradient(mx, my, tx, surfY);
    grd.addColorStop(0, col.light); grd.addColorStop(0.5, col.base); grd.addColorStop(1, col.light);
    ctx.fillStyle = grd;
    // arched stream: quadratic curve from mouth to a point above dest, then falling straight
    var ctrlX = (mx + tx) / 2 + side * w * 0.05, ctrlY = Math.min(my, dst.y) - w * 0.25;
    var fallTop = dst.y + w * 0.05;
    ctx.beginPath();
    ctx.moveTo(mx - sw / 2 * 0.6, my);
    ctx.quadraticCurveTo(ctrlX - sw / 2, ctrlY, tx - sw / 2, fallTop);
    ctx.lineTo(tx - sw / 2, surfY);
    ctx.lineTo(tx + sw / 2, surfY);
    ctx.lineTo(tx + sw / 2, fallTop);
    ctx.quadraticCurveTo(ctrlX + sw / 2, ctrlY, mx + sw / 2 * 0.6, my);
    ctx.closePath();
    ctx.fill();
    // flowing highlights
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
    var flow = (now / 90) % 10;
    for (var k = 0; k < 4; k++) {
      var yy = fallTop + ((flow + k * 10) % Math.max(10, surfY - fallTop));
      if (yy < surfY) { ctx.beginPath(); ctx.moveTo(tx - sw * 0.15, yy); ctx.lineTo(tx - sw * 0.15, Math.min(surfY, yy + 4)); ctx.stroke(); }
    }
    // splash droplets
    for (var d = 0; d < 3; d++) {
      var dp = ((now / 260) + d / 3) % 1;
      ctx.beginPath();
      ctx.arc(tx + (d - 1) * w * 0.16 * dp * 2, surfY - Math.sin(dp * Math.PI) * w * 0.18, Math.max(1, w * 0.035), 0, Math.PI * 2);
      ctx.fillStyle = col.light; ctx.fill();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ particles
  function burstAt(i, color) {
    var s = view.slots[i]; if (!s) return;
    var col = ELIXIRS[color] || ELIXIRS[3];
    var cx = s.x + view.fw / 2, cy = s.y;
    for (var k = 0; k < 26; k++) {
      var a = Math.random() * Math.PI * 2, sp = view.fw * (0.02 + Math.random() * 0.05);
      G.fx.push({ kind: 'spark', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - view.fw * 0.03, start: performance.now(), life: 700 + Math.random() * 500, size: 1.5 + Math.random() * 3, color: k % 3 === 0 ? '#fff4c8' : k % 3 === 1 ? col.light : '#ffd36a', star: k % 2 === 0 });
    }
    G.fx.push({ kind: 'ring', x: cx, y: cy, start: performance.now(), life: 650, color: col.light });
  }
  function confetti() {
    for (var k = 0; k < 70; k++) {
      G.fx.push({ kind: 'confetti', x: Math.random() * view.w, y: -20 - Math.random() * view.h * 0.3, vx: (Math.random() - 0.5) * 1.2, vy: 1.5 + Math.random() * 2.5, start: performance.now(), life: 2600, size: 3 + Math.random() * 4, color: ELIXIRS[k % 10].light, rot: Math.random() * 6 });
    }
  }

  function drawFx(now) {
    G.fx = G.fx.filter(function (e) { return now - e.start < e.life; });
    G.fx.forEach(function (e) {
      var p = (now - e.start) / e.life;
      if (e.kind === 'spark') {
        var dt = (now - e.start) / 16.7;
        var x = e.x + e.vx * dt, y = e.y + e.vy * dt + 0.02 * dt * dt;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = e.color; ctx.shadowColor = e.color; ctx.shadowBlur = 8;
        if (e.star) { ctx.translate(x, y); ctx.rotate(dt * 0.1); ctx.beginPath(); for (var q = 0; q < 8; q++) { var rr = q % 2 ? e.size * 0.4 : e.size * 1.3; var aa = q * Math.PI / 4; ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr); } ctx.closePath(); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(x, y, e.size * (1 - p * 0.5), 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      } else if (e.kind === 'ring') {
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.8;
        ctx.strokeStyle = e.color; ctx.lineWidth = 2.5 * (1 - p) + 0.5;
        ctx.beginPath(); ctx.arc(e.x, e.y, view.fw * (0.2 + p * 1.1), 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'confetti') {
        var dt2 = (now - e.start) / 16.7;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.translate(e.x + e.vx * dt2 + Math.sin(dt2 * 0.05 + e.rot) * 6, e.y + e.vy * dt2);
        ctx.rotate(e.rot + dt2 * 0.08);
        ctx.fillStyle = e.color; ctx.fillRect(-e.size / 2, -e.size / 3, e.size, e.size * 0.66);
        ctx.restore();
      }
    });
  }

  // ambient floating dust motes in candlelight
  var motes = [];
  function drawMotes(now) {
    if (motes.length < 22) { for (var k = motes.length; k < 22; k++) motes.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.6, v: 0.00003 + Math.random() * 0.00006, ph: Math.random() * 6 }); }
    ctx.save();
    motes.forEach(function (m) {
      var y = (m.y - now * m.v) % 1; if (y < 0) y += 1;
      var x = m.x + Math.sin(now / 3000 + m.ph) * 0.02;
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(now / 700 + m.ph);
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(x * view.w, y * view.h, m.s, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  function drawShelf(now) {
    // subtle wooden shelf line under each row
    var rows = {};
    view.slots.forEach(function (s) { rows[s.row] = s; });
    ctx.save();
    Object.keys(rows).forEach(function (r) {
      var y = rows[r].y + view.fh + 2;
      var g = ctx.createLinearGradient(0, y, 0, y + 9);
      g.addColorStop(0, 'rgba(120, 78, 40, 0.75)'); g.addColorStop(1, 'rgba(40, 22, 12, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(view.w * 0.04, y, view.w * 0.92, 9);
      ctx.fillStyle = 'rgba(255, 210, 140, 0.25)';
      ctx.fillRect(view.w * 0.04, y, view.w * 0.92, 1.2);
    });
    ctx.restore();
  }

  function render(now) {
    if (!ctx) return;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    // soft vignette so flasks read over the backdrop
    var vg = ctx.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.1, view.w / 2, view.h / 2, view.h * 0.7);
    vg.addColorStop(0, 'rgba(12, 6, 18, 0.42)'); vg.addColorStop(1, 'rgba(8, 4, 12, 0.12)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, view.w, view.h);
    drawMotes(now);
    if (!G) return;
    drawShelf(now);
    var srcIdx = G.anim ? G.anim.a : -1;
    for (var i = 0; i < G.flasks.length; i++) if (i !== srcIdx) drawFlask(i, now);
    drawStream(now);
    if (srcIdx >= 0) drawFlask(srcIdx, now);
    drawFx(now);
    if (G.anim && animPhase(G.anim, now).ph === 'done') finishPour(G.anim);
  }
  function loop(now) { render(now); requestAnimationFrame(loop); }

  // ------------------------------------------------------------------ HUD / UI
  var toastTimer = null;
  function showToast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 1800);
  }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function anyOverlayOpen() {
    return ['home-overlay', 'win-overlay', 'lose-overlay', 'settings-overlay', 'skins-overlay', 'consent-modal', 'sim-ad'].some(function (id) { return !$(id).classList.contains('hidden'); }) || !!document.querySelector('.sc-overlay:not(.hidden), .sc-root.open');
  }

  function updateHud() {
    $('coin-count').textContent = save.coins.toLocaleString();
    $('streak-pill').textContent = 'Day Streak ' + streakDay() + '/7';
    $('combo-fill').style.width = Math.round(streakDay() / 7 * 100) + '%';
    if (G) {
      var sealed = sealedCount();
      $('star-count').textContent = sealed + '/' + G.colors;
      $('level-label').textContent = G.mode === 'daily' ? 'DAILY ALCHEMY' : (G.level > MAX_LEVELS ? 'ENDLESS ' + (G.level - MAX_LEVELS) : 'LEVEL ' + G.level);
      $('pattern-label').textContent = G.colors + ' ELIXIRS · ' + G.cap + ' LAYERS';
      var badge = $('combo-badge');
      if (G.mystery || G.tall) { badge.textContent = G.mystery ? 'MYSTERY' : 'MASTER'; badge.classList.remove('hidden'); }
      else badge.classList.add('hidden');
      $('mode-pill').textContent = G.mode === 'daily' ? 'DAILY' : (G.level > MAX_LEVELS ? 'ENDLESS' : 'APOTHECARY');
      $('mode-pill').classList.toggle('daily', G.mode === 'daily');
      $('tiles-left-label').textContent = 'Moves: ' + G.moves + ' · Flasks sealed ' + sealed + '/' + G.colors;
      $('level-progress-fill').style.width = Math.round(sealed / G.colors * 100) + '%';
      $('side-level').textContent = G.mode === 'daily' ? 'Daily' : G.level;
      $('side-moves').textContent = G.moves;
      $('side-sealed').textContent = sealed + '/' + G.colors;
      $('side-streak').textContent = streakDay() + '/7';
    }
    $('home-level').textContent = save.level > MAX_LEVELS ? 'E' + (save.level - MAX_LEVELS) : save.level;
    $('home-coins').textContent = save.coins.toLocaleString();
    $('home-streak').textContent = streakDay() + '/7';
    var resumeLvl = save.run && save.run.level >= 1 ? save.run.level : save.level;
    $('btn-play').textContent = (save.run && save.run.level >= 1 ? 'Continue Level ' : 'Play Level ') + resumeLvl;
    refreshBoosters();
  }

  // ------------------------------------------------------------------ skins
  function renderSkins() {
    var list = $('skins-list');
    list.innerHTML = '';
    SKINS.forEach(function (s) {
      var owned = save.skins.indexOf(s.id) >= 0;
      var row = document.createElement('div');
      row.className = 'skin-row' + (save.skin === s.id ? ' active' : '');
      var cv = document.createElement('canvas'); cv.width = 96; cv.height = 150; cv.className = 'skin-preview';
      row.appendChild(cv);
      var info = document.createElement('div'); info.className = 'skin-info';
      info.innerHTML = '<strong></strong><span></span>';
      info.querySelector('strong').textContent = s.name;
      info.querySelector('span').textContent = owned ? (save.skin === s.id ? 'Equipped' : 'Owned') : s.cost + ' Coins';
      row.appendChild(info);
      var btn = document.createElement('button');
      btn.className = 'btn btn-sm ' + (save.skin === s.id ? 'btn-dark' : owned ? 'btn-jade' : 'btn-gold');
      btn.textContent = save.skin === s.id ? 'In Use' : owned ? 'Equip' : 'Unlock';
      btn.disabled = save.skin === s.id;
      btn.onclick = function () {
        if (owned) { save.skin = s.id; audio.play('clink'); }
        else if (save.coins >= s.cost) { save.coins -= s.cost; save.skins.push(s.id); save.skin = s.id; audio.play('unlock'); showToast(s.name + ' unlocked!'); }
        else { audio.play('invalid'); showToast('Need ' + (s.cost - save.coins) + ' more coins'); return; }
        persist(); updateHud(); renderSkins();
      };
      row.appendChild(btn);
      list.appendChild(row);
      drawSkinPreview(cv, s);
    });
  }
  function drawSkinPreview(cv, s) {
    var c = cv.getContext('2d');
    var w = 44, h = 118, x = (96 - w) / 2, y = 16;
    c.clearRect(0, 0, 96, 150);
    var path = function () { if (s.id === 'astral') orbPath(c, x, y, w, h); else skinPath(c, x, y, w, h, s.id); };
    path(); c.fillStyle = 'rgba(20,10,28,0.5)'; c.fill(); c.fillStyle = s.tint; c.fill();
    c.save(); path(); c.clip();
    var lb = liquidBounds(s.id, h, w), bottom = y + lb.bottom, unit = (lb.bottom - lb.top) / 4;
    [1, 4, 2, 5].forEach(function (ci, u) {
      var col = ELIXIRS[ci];
      var g = c.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, col.dark); g.addColorStop(0.4, col.base); g.addColorStop(0.7, col.light); g.addColorStop(1, col.dark);
      c.fillStyle = g; c.fillRect(x - w, bottom - (u + 1) * unit, w * 3, unit + 0.5);
    });
    c.restore();
    path(); c.strokeStyle = s.glass; c.lineWidth = 2.5; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x + w * 0.16, y + h * 0.3); c.lineTo(x + w * 0.16, y + h * 0.7); c.stroke();
  }
  function openSkins() { renderSkins(); showOverlay('skins-overlay'); }

  // ------------------------------------------------------------------ social
  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'chroma-pour',
      gameName: 'Chroma Pour',
      callsignPrefix: 'CHROMA',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league', '#btn-home-friends'],
      dailyModifiers: ['Classic brew', 'Mystery Elixir', 'Tall Master Flasks', 'Nine elixirs', 'Classic brew'],
      hooks: {
        startDaily: function (ch) { startDaily(ch); },
        grantReward: function (r) { if (r && r.coins) { save.coins += r.coins; updateHud(); persist(); } },
        getShareScore: function () { return Math.max(100, save.levelsCleared * 100); },
        playSound: function (name) { audio.play(name === 'rankUp' ? 'win' : 'tap'); }
      }
    });
  }
  function shareCurrentScore() {
    if (!social) return;
    social.shareChallenge(Math.max(100, save.levelsCleared * 100), G && G.mode === 'daily' ? G.dailyDate : undefined).then(function (r) {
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
    canvas.addEventListener('pointerdown', function (e) {
      if (!G || anyOverlayOpen()) return;
      e.preventDefault();
      audio.unlock();
      var r = canvas.getBoundingClientRect();
      var i = flaskAt(e.clientX - r.left, e.clientY - r.top);
      if (i >= 0) tapFlask(i);
      else if (G.selected >= 0) { G.selected = -1; }
    });
    $('btn-home').onclick = function () { audio.play('tap'); saveRun(); updateHud(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () {
      audio.unlock(); audio.play('tap');
      if (save.run && restoreRun()) { showToast('Welcome back — level restored'); }
      else startLevel(save.level);
    };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); else startDaily({ date: utcDateStr() }); };
    $('btn-home-skins').onclick = function () { audio.play('tap'); openSkins(); };
    $('btn-skins-settings').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); openSkins(); };
    $('btn-skins-close').onclick = function () { audio.play('tap'); hideOverlay('skins-overlay'); };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettingsUI(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; audio.setEnabled(save.settings.sound); syncSettingsUI(); persist(); if (save.settings.sound) audio.play('tap'); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettingsUI(); persist(); if (save.settings.haptics) haptic(15); };
    $('btn-restart-level').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); restartLevel(); };
    $('btn-privacy').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (ads) ads.showPrivacyOptions(); };

    $('btn-next-level').onclick = goNextLevel;
    $('btn-double-coins').onclick = function () {
      if (doubled) return;
      rewarded('double_coins', '2× Level Coins', function () { doubled = true; save.coins += winCoins; persist(); $('win-coins').textContent = '+' + (winCoins * 2); $('btn-double-coins').classList.add('hidden'); audio.play('coin'); updateHud(); });
    };
    $('btn-win-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };
    $('btn-win-league').onclick = function () { audio.play('tap'); if (social) social.open('league'); };
    $('btn-stuck-flask').onclick = function () { audio.play('tap'); rewarded('extra_flask', '+1 Extra Empty Flask', function () { G.boostersUsed++; addExtraFlask(); }); };
    $('btn-stuck-undo').onclick = function () {
      audio.play('tap');
      if (G.freeUndos > 0) { G.freeUndos--; undoMove(); }
      else rewarded('undo_move', 'Undo Move', function () { undoMove(); });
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
  window.ChromaPour = {
    game: function () { return G; },
    save: function () { return save; },
    startLevel: startLevel,
    startDaily: startDaily,
    tapFlask: tapFlask,
    useBooster: useBooster,
    undo: undoMove,
    addExtraFlask: addExtraFlask,
    view: function () { return view; },
    flaskScreenPos: function (i) {
      var s = view.slots[i]; var r = canvas.getBoundingClientRect();
      return { x: r.left + s.x + view.fw / 2, y: r.top + s.y + view.fh / 2 };
    },
    hintNow: function () { return G ? L.hint(G.flasks, G.cap) : null; },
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
      var board = L.levelFor(lvl);
      newGame(lvl > MAX_LEVELS ? 'endless' : 'classic', lvl, board);
      showOverlay('home-overlay');
    } else showOverlay('home-overlay');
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
