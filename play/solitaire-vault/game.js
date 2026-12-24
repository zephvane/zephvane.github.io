/* Solitaire Vault — Klondike + TriPeaks Streak Rush (canvas renderer, offline) */
(function () {
  'use strict';
  var E = window.SolitaireEngine;
  var audio = window.VaultAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var ads = window.AdManager || null;
  var $ = function (id) { return document.getElementById(id); };
  var SAVE_KEY = 'solitaireVaultSave';
  var RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  // ------------------------------------------------------------------ save
  var defaultSave = {
    coins: 120, dealsPlayed: 0, dealsCompleted: 0, wins: 0, winStreak: 0, bestStreak: 0,
    best: { klondike: { time: 0, moves: 0, score: 0 }, tripeaks: { score: 0 } },
    themes: ['emerald'], theme: 'emerald', tpLevel: 0,
    settings: { sound: true, haptics: true, draw: 1, scoring: 'standard', winning: true, lefty: false },
    daily: { last: '', streak: 0, done: {} },
    run: null
  };
  var save = loadSave();
  function loadSave() {
    try { var raw = localStorage.getItem(SAVE_KEY); if (raw) { var s = JSON.parse(raw); return merge(defaultSave, s); } } catch (e) {}
    return JSON.parse(JSON.stringify(defaultSave));
  }
  function merge(a, b) {
    var o = JSON.parse(JSON.stringify(a));
    Object.keys(b || {}).forEach(function (k) {
      if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object') o[k] = merge(o[k], b[k]);
      else o[k] = b[k];
    });
    return o;
  }
  function persist() { save.run = snapshotRun(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

  // ------------------------------------------------------------------ state
  var G = null;           // current game
  var social = null;
  var anims = [];         // flying cards
  var particles = [];
  var hint = null;        // {from:{x,y}, to:{x,y}, until}
  var drag = null;
  var autoRunning = false;
  var layoutDirty = true;
  var L = {};             // layout metrics
  var lastTap = { t: 0, key: '' };
  var toastTimer = null;
  var canvas = $('game-canvas'), ctx = canvas.getContext('2d');
  var dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

  function snapshotRun() {
    if (!G || G.over) return null;
    return JSON.parse(JSON.stringify({ kind: G.kind, mode: G.mode, dailyDate: G.dailyDate, seed: G.seed, draw: G.draw, winning: G.winning, scoring: G.scoring,
      t: G.t, up: G.up, f: G.f, stock: G.stock, waste: G.waste, board: G.board, tpStock: G.tpStock, tpWaste: G.tpWaste,
      score: G.score, moves: G.moves, elapsed: G.elapsed, streak: G.streak, bestChain: G.bestChain, hintsUsed: G.hintsUsed,
      undoLeft: G.undoLeft, vegasBank: G.vegasBank, history: G.history.slice(-60), level: G.level, peaksCleared: G.peaksCleared, rescued: G.rescued }));
  }

  function showToast(msg, ms) { var t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 1800); }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function haptic(ms) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }
  function fmtTime(s) { s = Math.max(0, Math.floor(s)); var m = Math.floor(s / 60); var r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  function utcDate(d) { d = d || new Date(); return d.toISOString().slice(0, 10); }

  // ------------------------------------------------------------------ Klondike game
  function newKlondike(opts) {
    opts = opts || {};
    var draw = opts.draw || save.settings.draw;
    var seed = opts.seed || ('k|' + Date.now() + '|' + Math.random());
    var deck, winning = false;
    if (opts.deck) deck = opts.deck;
    else if (save.settings.winning || opts.mode === 'daily') {
      var gen = E.generateWinningDeal(seed, draw);
      if (gen) { deck = gen.deck; winning = true; }
    }
    if (!deck) deck = E.randomDeal(seed);
    var s = E.newKlondike(deck, draw);
    G = {
      kind: 'klondike', mode: opts.mode || 'klondike', dailyDate: opts.dailyDate || null, seed: seed, winning: winning,
      draw: draw, scoring: opts.mode === 'daily' ? 'standard' : save.settings.scoring,
      deck: deck, t: s.t, up: s.up, f: s.f, stock: s.stock, waste: s.waste,
      score: 0, moves: 0, elapsed: 0, history: [], hintsUsed: 0, undoLeft: Infinity, over: false, won: false,
      vegasBank: (opts.mode !== 'daily' && save.settings.scoring === 'vegas') ? -52 : 0, started: false, passes: 0
    };
    if (G.scoring === 'vegas') G.score = -52;
    save.dealsPlayed++;
    beginDeal();
  }

  function kState() { return { t: G.t, up: G.up, f: G.f, stock: G.stock, waste: G.waste, draw: G.draw }; }
  function pushHistory() {
    G.history.push(JSON.stringify({ t: G.t, up: G.up, f: G.f, stock: G.stock, waste: G.waste, score: G.score, moves: G.moves, passes: G.passes, streak: G.streak, tpStock: G.tpStock, tpWaste: G.tpWaste, board: G.board, peaksCleared: G.peaksCleared }));
    if (G.history.length > 200) G.history.shift();
  }

  function kScore(delta) {
    if (G.scoring === 'vegas') { G.score = Math.max(-52, G.score + delta); }
    else G.score = Math.max(0, G.score + delta);
  }

  function kMove(m, silent) {
    var before = G.t.map(function (p, i) { return p.length - G.up[i]; });
    var src = moveSourcePos(m), card = movingCard(m);
    pushHistory();
    var fromWaste = m.k === 'wf' || m.k === 'wt';
    E.kApply(kState(), m);
    if (m.k !== 'd') G.moves++;
    if (G.scoring === 'vegas') {
      if (m.k === 'wf' || m.k === 'tf') kScore(5);
      if (m.k === 'ft') kScore(-5);
    } else {
      if (m.k === 'wt') kScore(5);
      if (m.k === 'wf') kScore(10);
      if (m.k === 'tf') kScore(10);
      if (m.k === 'ft') kScore(-15);
      if (m.k === 'tt') {
        if (G.t[m.a].length > G.up[m.a] && G.up[m.a] === 1 && before[m.a] > 0) kScore(5);
      }
      if (m.k === 'tf' && G.up[m.c] === 1 && before[m.c] > 0) kScore(5);
      if (m.k === 'd' && m.recycled) kScore(G.draw === 1 ? -100 : -20);
    }
    if (!silent) {
      if (m.k === 'd') audio.play(m.recycled ? 'recycle' : 'draw');
      else if (m.k === 'wf' || m.k === 'tf') audio.play('foundation', { rank: E.rankOf(card) });
      else audio.play('flick');
      if ((m.k === 'tt' || m.k === 'tf') && G.up[m.c != null ? m.c : m.a] === 1 && before[m.c != null ? m.c : m.a] > 0) setTimeout(function () { audio.play('flip'); }, 90);
      haptic(8);
    }
    var dst = moveDestPos(m);
    if (src && dst && card != null && m.k !== 'd') fly(card, src, dst);
    layoutDirty = true;
    rememberPosition();
    checkKlondikeWin();
    updateHud(); persist();
  }

  function movingCard(m) {
    switch (m.k) {
      case 'wf': case 'wt': return G.waste[G.waste.length - 1];
      case 'tf': return G.t[m.c][G.t[m.c].length - 1];
      case 'ft': return ((G.f[m.s] - 2) << 2) | m.s;
      case 'tt': return G.t[m.a][G.t[m.a].length - m.n];
    }
    return null;
  }

  function checkKlondikeWin() {
    if (G.kind !== 'klondike' || G.won) return;
    if (E.kWon(kState())) { G.won = true; G.over = true; setTimeout(onWin, 500); return; }
    updateAutoButton();
  }
  function canAutoComplete() {
    if (!G || G.kind !== 'klondike' || G.won || autoRunning) return false;
    for (var i = 0; i < 7; i++) if (G.up[i] < G.t[i].length) return false;
    return true;
  }
  function updateAutoButton() {
    var b = $('btn-autocomplete');
    if (canAutoComplete() && G.stock.length + G.waste.length + G.t.reduce(function (a, p) { return a + p.length; }, 0) > 0) b.classList.remove('hidden');
    else b.classList.add('hidden');
  }

  function autoCompleteStep(step) {
    if (!G || G.kind !== 'klondike' || G.won) { autoRunning = false; updateAutoButton(); return; }
    var mv = null, wt = G.waste[G.waste.length - 1];
    if (wt != null && E.rankOf(wt) === G.f[E.suitOf(wt)]) mv = { k: 'wf', s: E.suitOf(wt) };
    if (!mv) for (var c = 0; c < 7; c++) { var p = G.t[c]; if (p.length && E.rankOf(p[p.length - 1]) === G.f[E.suitOf(p[p.length - 1])]) { mv = { k: 'tf', c: c, s: E.suitOf(p[p.length - 1]) }; break; } }
    if (!mv) {
      // draw until a playable waste card appears
      if (G.stock.length || G.waste.length) {
        var beforeTop = wt;
        var rec = !G.stock.length;
        kMove({ k: 'd', recycled: rec }, true);
        audio.play('cascade', { step: step });
        setTimeout(function () { autoCompleteStep(step + 1); }, 110);
        return;
      }
      autoRunning = false; updateAutoButton(); return;
    }
    kMove(mv, true);
    audio.play('cascade', { step: step });
    setTimeout(function () { autoCompleteStep(step + 1); }, 120);
  }
  function startAutoComplete() {
    if (!canAutoComplete()) return;
    autoRunning = true; $('btn-autocomplete').classList.add('hidden');
    autoCompleteStep(0);
  }

  // ------------------------------------------------------------------ TriPeaks
  function newTriPeaks(opts) {
    opts = opts || {};
    var level = opts.level != null ? opts.level : save.tpLevel;
    var seed = opts.seed || ('tp|' + Date.now() + '|' + Math.random());
    var d = E.tpDeal(seed, level);
    G = {
      kind: 'tripeaks', mode: opts.mode || 'tripeaks', dailyDate: opts.dailyDate || null, seed: seed, level: level, layout: d.layout,
      board: d.board, tpStock: d.stock, tpWaste: d.waste.map(function (c) { return { c: c, wild: false }; }),
      score: 0, moves: 0, elapsed: 0, history: [], hintsUsed: 0, streak: 0, bestChain: 0, over: false, won: false, peaksCleared: [false, false, false],
      started: false, rescued: false, undoLeft: Infinity
    };
    save.dealsPlayed++;
    beginDeal();
  }
  function tpTop() { return G.tpWaste[G.tpWaste.length - 1]; }
  function tpLeft() { return G.board.filter(function (b) { return !b.gone; }).length; }
  function tpPlayable(i) {
    if (!E.tpExposed(G.board, i)) return false;
    var top = tpTop();
    return top.wild || E.tpAdjacent(G.board[i].c, top.c);
  }
  function tpAnyMove() {
    for (var i = 0; i < 28; i++) if (tpPlayable(i)) return true;
    return false;
  }
  function tpPlay(i) {
    if (!tpPlayable(i)) { audio.play('invalid'); shake(i); return; }
    pushHistory();
    var card = G.board[i];
    var src = tpCardPos(i);
    card.gone = true;
    G.streak++; G.bestChain = Math.max(G.bestChain, G.streak); G.moves++;
    var mult = E.tpMultiplier(G.streak);
    var gained = 100 * mult;
    G.score += gained;
    var dst = tpWastePos();
    G.tpWaste.push({ c: card.c, wild: false });
    fly(card.c, src, dst);
    floatText('+' + gained + (mult > 1 ? '  ×' + mult : ''), dst.x + L.cw / 2, dst.y - 6, mult >= 3 ? '#ffe082' : '#fff4d0');
    audio.play('streak', { streak: G.streak }); haptic(8);
    if (i < 3 && !G.peaksCleared[i]) {
      G.peaksCleared[i] = true;
      G.score += 500;
      burst(src.x + L.cw / 2, src.y + L.ch / 2);
      floatText('PEAK CLEAR +500', src.x + L.cw / 2, src.y - 4, '#ffe082');
      audio.play('peak');
    }
    layoutDirty = true;
    checkTriPeaksEnd();
    updateHud(); persist();
  }
  function tpDraw() {
    if (!G.tpStock.length) { audio.play('invalid'); return; }
    pushHistory();
    var c = G.tpStock.pop();
    G.tpWaste.push({ c: c, wild: false });
    if (G.streak > 0) { G.streak = 0; }
    G.moves++;
    fly(c, tpStockPos(), tpWastePos());
    audio.play('draw');
    layoutDirty = true;
    checkTriPeaksEnd();
    updateHud(); persist();
  }
  function tpWild() {
    pushHistory();
    G.tpWaste.push({ c: tpTop().c, wild: true });
    audio.play('wild');
    layoutDirty = true; updateHud(); persist();
  }
  function checkTriPeaksEnd() {
    if (tpLeft() === 0) {
      G.won = true; G.over = true;
      var bonus = G.tpStock.length * 50;
      G.score += bonus + 1000;
      setTimeout(onWin, 600);
      return;
    }
    if (!tpAnyMove() && !G.tpStock.length && !tpTop().wild) {
      G.over = true;
      setTimeout(onTriPeaksStuck, 500);
    }
  }
  function onTriPeaksStuck() {
    if (!G || !G.over || G.won) return;
    audio.play('lose');
    $('lose-score').textContent = G.score;
    $('lose-sub').textContent = tpLeft() + ' cards left · best chain ' + G.bestChain;
    $('btn-rescue').classList.toggle('hidden', !!G.rescued);
    $('btn-daily-retry').classList.toggle('hidden', G.mode !== 'daily');
    showOverlay('lose-overlay');
  }

  function beginDeal() {
    anims = []; particles = []; hint = null; drag = null; autoRunning = false;
    $('btn-autocomplete').classList.add('hidden');
    hideOverlay('home-overlay'); hideOverlay('win-overlay'); hideOverlay('lose-overlay');
    layoutDirty = true;
    audio.play('deal');
    updateHud(); persist();
  }

  // ------------------------------------------------------------------ undo / hint
  function undo() {
    if (!G || autoRunning) return;
    if (!G.history.length) { showToast('Nothing to undo'); return; }
    if (G.undoLeft <= 0) {
      rewarded('undo_pack', 'Extra Undo Pack', function () { G.undoLeft = 10; showToast('+10 undos'); updateHud(); });
      return;
    }
    var h = JSON.parse(G.history.pop());
    if (G.undoLeft !== Infinity) G.undoLeft--;
    ['t', 'up', 'f', 'stock', 'waste', 'score', 'moves', 'passes', 'streak', 'tpStock', 'tpWaste', 'board', 'peaksCleared'].forEach(function (k) { if (h[k] !== undefined) G[k] = h[k]; });
    G.over = false; G.won = false;
    hideOverlay('lose-overlay');
    audio.play('undo');
    layoutDirty = true; updateAutoButtonSafe(); updateHud(); persist();
  }
  function updateAutoButtonSafe() { if (G && G.kind === 'klondike') updateAutoButton(); }

  function positionKey() { var s = kState(); return JSON.stringify([s.t, s.up, s.f, s.stock.length, s.waste]); }
  function findKlondikeHint() {
    var s = kState(), ms = E.kMoves(s).filter(function (m) { return m.k !== 'd' && m.k !== 'ft'; });
    var best = null, bestScore = -99;
    var recent = G.seenPositions || (G.seenPositions = {});
    ms.forEach(function (m) {
      var sc = 0;
      if (m.k === 'tf' || m.k === 'wf') sc = 7;
      else if (m.k === 'tt') {
        var reveals = m.n === G.up[m.a] && G.up[m.a] < G.t[m.a].length;
        var wholeFaceUp = m.n === G.t[m.a].length;
        if (reveals) sc = 9;
        else if (!G.t[m.b].length) sc = wholeFaceUp ? 3 : 1;
        else sc = 4;
      } else if (m.k === 'wt') sc = 6;
      var sim = E.cloneK(s); E.kApply(sim, m);
      var key = JSON.stringify([sim.t, sim.up, sim.f, sim.stock.length, sim.waste]);
      if (recent[key]) sc -= 6;
      if (sc > bestScore) { bestScore = sc; best = m; }
    });
    if (best && bestScore > 0) return { m: best };
    if (G.stock.length || G.waste.length) return { m: { k: 'd' } };
    if (best && bestScore > -3) return { m: best };
    return null;
  }
  function rememberPosition() { if (G && G.kind === 'klondike') { G.seenPositions = G.seenPositions || {}; G.seenPositions[positionKey()] = 1; } }

  function hintAction() {
    if (!G || G.over || autoRunning) return;
    if (G.hintsUsed >= 2) {
      rewarded('smart_hint', 'Smart Hint', function () { G.hintsUsed--; showHint(); });
      return;
    }
    G.hintsUsed++;
    showHint();
    updateHud();
  }
  function showHint() {
    audio.play('hint');
    if (G.kind === 'klondike') {
      var h = findKlondikeHint();
      if (!h) { showToast('No moves left — undo or start a new deal'); return; }
      if (h.m.k === 'd') { hint = { stock: true, until: performance.now() + 2200 }; showToast(G.stock.length ? 'Draw from the stock' : 'Recycle the waste pile'); return; }
      hint = { m: h.m, until: performance.now() + 2200 };
    } else {
      for (var i = 0; i < 28; i++) if (tpPlayable(i)) { hint = { tp: i, until: performance.now() + 2200 }; return; }
      if (G.tpStock.length) { hint = { stock: true, until: performance.now() + 2200 }; showToast('Draw from the stock'); }
    }
  }

  // ------------------------------------------------------------------ ads
  function rewarded(placement, label, onReward) {
    if (!ads) { onReward(); return; }
    ads.showRewarded(placement, label).then(function (r) {
      if (r && r.rewarded) { onReward(); persist(); }
      else showToast('Ad not completed — no reward');
    }).catch(function () { showToast('Ad unavailable'); });
  }
  function betweenDealsInterstitial(placement) {
    if (!ads) return Promise.resolve();
    return ads.maybeShowInterstitial({ placement: placement, completedDeals: save.dealsCompleted }).catch(function () {});
  }

  // ------------------------------------------------------------------ win flow
  function dailyStreakUpdate() {
    var today = G.dailyDate || utcDate();
    var d = save.daily;
    if (d.done[today]) return;
    var y = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
    d.streak = d.last === y ? d.streak + 1 : 1;
    d.last = today; d.done[today] = true;
    var keys = Object.keys(d.done); if (keys.length > 30) { keys.sort(); delete d.done[keys[0]]; }
  }
  function renderCrownCalendar() {
    var el = $('crown-calendar'); el.innerHTML = '';
    if (G.mode !== 'daily') return;
    var pos = ((save.daily.streak - 1) % 7 + 7) % 7;
    for (var i = 0; i < 7; i++) {
      var d = document.createElement('div');
      d.className = 'crown-day' + (i <= pos ? ' on' : '');
      d.innerHTML = '<span class="cr">♛</span><span>D' + (i + 1) + '</span>';
      el.appendChild(d);
    }
  }

  var winCoins = 0, doubled = false;
  function onWin() {
    if (!G || !G.won) return;
    save.dealsCompleted++; save.wins++; save.winStreak++; save.bestStreak = Math.max(save.bestStreak, save.winStreak);
    var t = Math.round(G.elapsed);
    if (G.kind === 'klondike') {
      var b = save.best.klondike;
      if (!b.time || t < b.time) b.time = t;
      if (!b.moves || G.moves < b.moves) b.moves = G.moves;
      b.score = Math.max(b.score, G.score);
      winCoins = 50 + Math.min(50, save.winStreak * 5);
    } else {
      save.best.tripeaks.score = Math.max(save.best.tripeaks.score, G.score);
      save.tpLevel = (save.tpLevel + 1) % 25;
      winCoins = 40 + Math.min(60, Math.floor(G.score / 100));
    }
    if (G.mode === 'daily') { dailyStreakUpdate(); winCoins += 50 + 10 * Math.min(7, save.daily.streak); }
    save.coins += winCoins; doubled = false;
    audio.play('win'); haptic(40);
    $('win-eyebrow').textContent = G.mode === 'daily' ? 'DAILY DEAL ' + G.dailyDate : (G.kind === 'klondike' ? 'VAULT OPENED' : 'ALL PEAKS CLEARED');
    $('win-title').textContent = G.kind === 'klondike' ? 'You Win!' : 'Streak Rush Complete!';
    $('win-score').textContent = G.score;
    $('win-sub').textContent = fmtTime(G.elapsed) + ' · ' + G.moves + ' moves' + (G.kind === 'tripeaks' ? ' · best chain ' + G.bestChain : '') + ' · win streak ' + save.winStreak;
    $('win-coins').textContent = '+' + winCoins;
    $('btn-double-coins').classList.remove('hidden');
    $('btn-next-deal').textContent = G.mode === 'daily' ? 'Back to Menu' : 'Next Deal';
    renderCrownCalendar();
    persist(); updateHud();
    showOverlay('win-overlay');
    if (social && social.reportScore) { try { social.reportScore(Math.max(0, G.score)); } catch (e) {} }
  }

  function nextDeal(placement) {
    return betweenDealsInterstitial(placement || 'next_deal').then(function () {
      if (G && G.mode === 'daily') { showOverlay('home-overlay'); updateHud(); return; }
      if (G && G.kind === 'tripeaks') newTriPeaks({});
      else newKlondike({});
    });
  }

  // ------------------------------------------------------------------ layout & rendering
  function resize() {
    var r = canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    L.w = w; L.h = h;
    layoutDirty = true;
  }

  function computeLayout() {
    layoutDirty = false;
    var w = L.w, h = L.h;
    if (!G) return;
    if (G.kind === 'klondike') {
      var gap = Math.max(3, Math.round(w * 0.012));
      var cw = Math.floor((w - gap * 8) / 7);
      var ch = Math.round(cw * 1.42);
      var maxCh = Math.floor(h * 0.2);
      if (ch > maxCh) { ch = maxCh; cw = Math.round(ch / 1.42); }
      L.cw = cw; L.ch = ch; L.gap = gap;
      var totalW = cw * 7 + gap * 6;
      L.x0 = Math.round((w - totalW) / 2);
      L.top = Math.round(gap * 1.2);
      L.fanUp = Math.round(ch * 0.27);
      L.fanDown = Math.round(ch * 0.13);
      L.tabTop = L.top + ch + Math.round(gap * 2.2);
    } else {
      var g2 = Math.max(2, Math.round(w * 0.008));
      var cw2 = Math.floor((w - g2 * 2) / 8.75);
      var ch2 = Math.round(cw2 * 1.42);
      var avail = h * 0.66;
      if (ch2 * 2.35 > avail) { ch2 = Math.floor(avail / 2.35); cw2 = Math.round(ch2 / 1.42); }
      L.cw = cw2; L.ch = ch2; L.gap = g2;
      L.tpStepX = cw2 * 0.86;
      L.tpRowH = ch2 * 0.45;
      var total = L.tpStepX * 9 + cw2;
      L.tpX0 = Math.round((w - total) / 2);
      L.tpBottomY = Math.round(h - ch2 - Math.max(8, h * 0.03));
      var pyrH = 3 * L.tpRowH + ch2;
      var freeTop = Math.round(h * 0.02), freeBot = L.tpBottomY - Math.max(40, ch2 * 0.75);
      L.tpTop = Math.round(freeTop + Math.max(0, (freeBot - freeTop - pyrH) / 2));
    }
  }

  function colX(i) {
    var idx = save.settings.lefty && G.kind === 'klondike' ? i : i;
    return L.x0 + idx * (L.cw + L.gap);
  }
  function stockCol() { return save.settings.lefty ? 6 : 0; }
  function wasteCol() { return save.settings.lefty ? 5 : 1; }
  function foundCol(s) { return save.settings.lefty ? 3 - s : 3 + s; }

  function tabCardY(col, idx) {
    var p = G.t[col], fd = p.length - G.up[col];
    var y = L.tabTop;
    var avail = L.h - L.tabTop - L.ch - 4;
    var ups = Math.max(0, G.up[col] - 1), downs = Math.min(fd, idx);
    var fanUp = L.fanUp, fanDown = L.fanDown;
    var need = downs * fanDown + Math.max(0, Math.min(idx, fd + ups) - downs) * fanUp;
    // compress if the longest column overflows
    var maxNeed = 0;
    for (var c = 0; c < 7; c++) { var q = G.t[c]; var f2 = q.length - G.up[c]; maxNeed = Math.max(maxNeed, f2 * fanDown + Math.max(0, G.up[c] - 1) * fanUp); }
    var scale = maxNeed > avail && maxNeed > 0 ? Math.max(0.35, avail / maxNeed) : 1;
    for (var k = 0; k < idx; k++) y += (k < fd ? fanDown : fanUp) * scale;
    return Math.round(y);
  }
  function tabTopPos(col) { var p = G.t[col]; return { x: colX(col), y: p.length ? tabCardY(col, p.length - 1) : L.tabTop }; }

  function moveSourcePos(m) {
    switch (m.k) {
      case 'wf': case 'wt': return wastePos();
      case 'tf': case 'tt': return tabTopPos(m.k === 'tt' ? m.a : m.c);
      case 'ft': return { x: colX(foundCol(m.s)), y: L.top };
      case 'd': return { x: colX(stockCol()), y: L.top };
    }
    return null;
  }
  function moveDestPos(m) {
    switch (m.k) {
      case 'wf': return { x: colX(foundCol(m.s)), y: L.top };
      case 'tf': return { x: colX(foundCol(m.s)), y: L.top };
      case 'wt': return tabTopPos(m.c);
      case 'ft': return tabTopPos(m.c);
      case 'tt': return tabTopPos(m.b);
      case 'd': return wastePos();
    }
    return null;
  }
  function wastePos() {
    var x = colX(wasteCol());
    if (G.draw === 3 && G.waste.length > 1) x += 0; // fanned to the right inside renderer
    return { x: x, y: L.top };
  }

  // TriPeaks positions
  function tpCardPos(i) {
    var r = E.tpRowOf(i);
    var start = [0, 3, 9, 18][r];
    var pos = i - start;
    var x;
    if (r === 0) x = L.tpX0 + (1.5 + pos * 3) * L.tpStepX;
    else if (r === 1) x = L.tpX0 + (1 + pos) * L.tpStepX;
    else if (r === 2) x = L.tpX0 + (0.5 + pos) * L.tpStepX;
    else x = L.tpX0 + pos * L.tpStepX;
    return { x: Math.round(x), y: Math.round(L.tpTop + r * L.tpRowH) };
  }
  function tpStockPos() { return { x: Math.round(L.w / 2 - L.cw * 1.25), y: L.tpBottomY }; }
  function tpWastePos() { return { x: Math.round(L.w / 2 + L.cw * 0.25), y: L.tpBottomY }; }

  // ---------- card art ----------
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function suitPath(c, s, x, y, sz) {
    // sz = height
    c.save(); c.translate(x, y);
    var u = sz / 2;
    c.beginPath();
    if (s === 0) { // heart
      c.moveTo(0, u * 0.95); c.bezierCurveTo(-u * 1.3, u * 0.05, -u * 0.9, -u * 1.05, 0, -u * 0.35); c.bezierCurveTo(u * 0.9, -u * 1.05, u * 1.3, u * 0.05, 0, u * 0.95);
    } else if (s === 1) { // diamond
      c.moveTo(0, -u); c.quadraticCurveTo(u * 0.35, -u * 0.3, u * 0.78, 0); c.quadraticCurveTo(u * 0.35, u * 0.3, 0, u); c.quadraticCurveTo(-u * 0.35, u * 0.3, -u * 0.78, 0); c.quadraticCurveTo(-u * 0.35, -u * 0.3, 0, -u);
    } else if (s === 2) { // club
      c.arc(0, -u * 0.42, u * 0.4, 0, Math.PI * 2); c.moveTo(u * 0.02 + u * 0.38, u * 0.12); c.arc(-u * 0.42, u * 0.12, u * 0.4, 0, Math.PI * 2); c.moveTo(u * 0.82, u * 0.12); c.arc(u * 0.42, u * 0.12, u * 0.4, 0, Math.PI * 2);
      c.moveTo(-u * 0.1, u * 0.1); c.quadraticCurveTo(-u * 0.12, u * 0.75, -u * 0.42, u * 0.98); c.lineTo(u * 0.42, u * 0.98); c.quadraticCurveTo(u * 0.12, u * 0.75, u * 0.1, u * 0.1);
    } else { // spade
      c.moveTo(0, -u); c.bezierCurveTo(u * 0.25, -u * 0.45, u * 1.0, -u * 0.05, u * 0.92, u * 0.38); c.bezierCurveTo(u * 0.86, u * 0.72, u * 0.35, u * 0.75, u * 0.1, u * 0.42);
      c.quadraticCurveTo(u * 0.14, u * 0.78, u * 0.42, u * 0.98); c.lineTo(-u * 0.42, u * 0.98); c.quadraticCurveTo(-u * 0.14, u * 0.78, -u * 0.1, u * 0.42);
      c.bezierCurveTo(-u * 0.35, u * 0.75, -u * 0.86, u * 0.72, -u * 0.92, u * 0.38); c.bezierCurveTo(-u * 1.0, -u * 0.05, -u * 0.25, -u * 0.45, 0, -u);
    }
    c.closePath(); c.restore();
  }
  function suitColor(s) { return s < 2 ? '#c8102e' : '#17171c'; }
  function drawSuit(c, s, x, y, sz, color) { suitPath(c, s, x, y, sz); c.fillStyle = color || suitColor(s); c.fill(); }

  function drawCrown(c, x, y, w, h, fill, stroke) {
    c.save(); c.beginPath();
    c.moveTo(x - w / 2, y + h / 2); c.lineTo(x - w / 2, y - h * 0.1); c.lineTo(x - w * 0.25, y + h * 0.12); c.lineTo(x, y - h / 2); c.lineTo(x + w * 0.25, y + h * 0.12); c.lineTo(x + w / 2, y - h * 0.1); c.lineTo(x + w / 2, y + h / 2); c.closePath();
    c.fillStyle = fill; c.fill(); c.lineWidth = Math.max(1, w * 0.05); c.strokeStyle = stroke; c.stroke();
    c.fillStyle = stroke; c.fillRect(x - w / 2, y + h * 0.28, w, h * 0.14);
    c.restore();
  }

  function drawRoyalFigure(c, card, x, y, w, h) {
    // Mirrored royal bust: robe, collar, face, hair and crown/tiara/cap, drawn in suit colour + gold.
    var s = E.suitOf(card), r = E.rankOf(card), col = suitColor(s);
    var u = w / 100; // local unit
    c.save(); c.translate(x, y);
    // robe / shoulders
    c.beginPath(); c.moveTo(-34 * u, 46 * u); c.quadraticCurveTo(-32 * u, 14 * u, -12 * u, 10 * u); c.lineTo(12 * u, 10 * u); c.quadraticCurveTo(32 * u, 14 * u, 34 * u, 46 * u); c.closePath();
    c.fillStyle = col; c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(232,194,90,0.85)'; c.lineWidth = 1.2 * u;
    for (var k = -30; k <= 30; k += 12) { c.beginPath(); c.moveTo(k * u, 14 * u); c.lineTo(k * u, 46 * u); c.stroke(); }
    c.restore();
    // collar
    c.beginPath(); c.moveTo(-14 * u, 8 * u); c.lineTo(0, 22 * u); c.lineTo(14 * u, 8 * u); c.closePath(); c.fillStyle = '#f6e7bd'; c.fill(); c.strokeStyle = '#b8902f'; c.lineWidth = u; c.stroke();
    // hair
    c.beginPath(); c.ellipse(0, -8 * u, 17 * u, 19 * u, 0, 0, Math.PI * 2); c.fillStyle = r === 12 ? '#7a4a1d' : '#3b2a1a'; c.fill();
    if (r === 12) { c.beginPath(); c.ellipse(-16 * u, 4 * u, 6 * u, 16 * u, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(16 * u, 4 * u, 6 * u, 16 * u, 0, 0, Math.PI * 2); c.fill(); }
    // face
    c.beginPath(); c.ellipse(0, -5 * u, 12 * u, 14 * u, 0, 0, Math.PI * 2); c.fillStyle = '#f7dcb8'; c.fill(); c.strokeStyle = 'rgba(120,80,40,0.5)'; c.lineWidth = 0.8 * u; c.stroke();
    c.fillStyle = '#2a2018';
    c.beginPath(); c.arc(-4.5 * u, -7 * u, 1.3 * u, 0, Math.PI * 2); c.arc(4.5 * u, -7 * u, 1.3 * u, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#a8503c'; c.lineWidth = 1 * u; c.beginPath(); c.moveTo(-3 * u, 3 * u); c.quadraticCurveTo(0, 5 * u, 3 * u, 3 * u); c.stroke();
    if (r === 13) { // beard
      c.beginPath(); c.moveTo(-11 * u, -2 * u); c.quadraticCurveTo(-8 * u, 16 * u, 0, 17 * u); c.quadraticCurveTo(8 * u, 16 * u, 11 * u, -2 * u); c.quadraticCurveTo(6 * u, 6 * u, 0, 5 * u); c.quadraticCurveTo(-6 * u, 6 * u, -11 * u, -2 * u); c.fillStyle = '#d9d3c5'; c.fill();
    }
    // headwear
    if (r === 11) {
      c.beginPath(); c.moveTo(-16 * u, -16 * u); c.quadraticCurveTo(-6 * u, -34 * u, 17 * u, -24 * u); c.quadraticCurveTo(8 * u, -22 * u, 15 * u, -15 * u); c.closePath();
      c.fillStyle = col; c.fill(); c.strokeStyle = '#b8902f'; c.lineWidth = 1.2 * u; c.stroke();
      c.fillStyle = '#e8c25a'; c.fillRect(-16 * u, -18 * u, 31 * u, 4 * u);
      c.beginPath(); c.ellipse(16 * u, -27 * u, 3 * u, 6 * u, 0.6, 0, Math.PI * 2); c.fillStyle = '#f6dfa0'; c.fill();
    } else if (r === 12) {
      c.beginPath(); c.moveTo(-15 * u, -17 * u); c.lineTo(-15 * u, -27 * u); c.lineTo(-7 * u, -21 * u); c.lineTo(0, -32 * u); c.lineTo(7 * u, -21 * u); c.lineTo(15 * u, -27 * u); c.lineTo(15 * u, -17 * u); c.closePath();
      c.fillStyle = '#e8c25a'; c.fill(); c.strokeStyle = '#8a6520'; c.lineWidth = 1 * u; c.stroke();
      c.fillStyle = col; c.beginPath(); c.arc(0, -27 * u, 2.2 * u, 0, Math.PI * 2); c.fill();
    } else {
      drawCrown(c, 0, -25 * u, 34 * u, 18 * u, '#e8c25a', '#8a6520');
      c.fillStyle = col; c.beginPath(); c.arc(0, -25 * u, 2.4 * u, 0, Math.PI * 2); c.fill();
    }
    // suit emblem on robe
    drawSuit(c, s, 0, 33 * u, 15 * u, '#f6e7bd');
    c.restore();
  }

  function drawCourt(c, card, x, y, w, h) {
    var s = E.suitOf(card), r = E.rankOf(card), col = suitColor(s);
    var ix = x + w * 0.19, iy = y + h * 0.2, iw = w * 0.62, ih = h * 0.6;
    var g = c.createLinearGradient(ix, iy, ix, iy + ih);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#f3e6c6');
    rr(c, ix, iy, iw, ih, w * 0.05); c.fillStyle = g; c.fill();
    c.lineWidth = Math.max(1, w * 0.022); c.strokeStyle = '#c9a24a'; c.stroke();
    c.save(); rr(c, ix, iy, iw, ih, w * 0.05); c.clip();
    c.save(); c.translate(x + w * 0.5, y + h * 0.5); drawRoyalFigure(c, card, 0, 0, w, h); c.restore();
    c.save(); c.translate(x + w, y + h); c.rotate(Math.PI);
    c.translate(w * 0.5, h * 0.5); drawRoyalFigure(c, card, 0, 0, w, h); c.restore();
    c.restore();
    c.beginPath(); c.moveTo(ix, y + h * 0.5); c.lineTo(ix + iw, y + h * 0.5); c.strokeStyle = 'rgba(201,162,74,0.8)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = col;
  }

  var PIPS = {
    2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
    7: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]],
    8: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]],
    9: [[-1, -1], [1, -1], [-1, -0.34], [1, -0.34], [0, 0], [-1, 0.34], [1, 0.34], [-1, 1], [1, 1]],
    10: [[-1, -1], [1, -1], [0, -0.66], [-1, -0.34], [1, -0.34], [-1, 0.34], [1, 0.34], [0, 0.66], [-1, 1], [1, 1]]
  };

  function countBadge(x, y, w, h, n) {
    var txt = String(n), fs = Math.max(9, Math.round(w * 0.24));
    ctx.font = '900 ' + fs + 'px Arial, sans-serif';
    var bw = Math.max(fs * 1.5, ctx.measureText(txt).width + fs * 0.7), bh = fs * 1.35;
    var bx = x + w - bw + w * 0.06, by = y + h - bh + w * 0.06;
    rr(ctx, bx, by, bw, bh, bh / 2); ctx.fillStyle = '#1a0a10'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#e8c25a'; ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bx + bw / 2, by + bh / 2 + 0.5);
  }

  function drawFace(c, card, x, y, w, h, glow) {
    var r0 = w * 0.1;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = w * 0.08; c.shadowOffsetY = w * 0.03;
    rr(c, x, y, w, h, r0); c.fillStyle = '#fbf6ea'; c.fill();
    c.restore();
    var lg = c.createLinearGradient(x, y, x + w, y + h);
    lg.addColorStop(0, 'rgba(255,255,255,0.55)'); lg.addColorStop(0.5, 'rgba(240,230,205,0.0)'); lg.addColorStop(1, 'rgba(200,180,140,0.18)');
    rr(c, x, y, w, h, r0); c.fillStyle = lg; c.fill();
    rr(c, x + 0.5, y + 0.5, w - 1, h - 1, r0); c.lineWidth = 1; c.strokeStyle = '#cdbf98'; c.stroke();
    if (glow) { rr(c, x - 1.5, y - 1.5, w + 3, h + 3, r0 + 1); c.lineWidth = 3; c.strokeStyle = glow; c.stroke(); }
    var s = E.suitOf(card), r = E.rankOf(card), col = suitColor(s);
    // corner indices
    var fs = Math.round(w * (r === 10 ? 0.27 : 0.32));
    c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 ' + fs + 'px "Arial Black", Arial, Helvetica, sans-serif';
    var cxL = x + w * 0.17;
    c.fillText(RANK_TXT[r], cxL, y + h * 0.13);
    drawSuit(c, s, cxL, y + h * 0.28, w * 0.2);
    // bottom-right index: small rank + suit side by side along the bottom edge (kept clear of the pips)
    var bfs = Math.round(w * (r === 10 ? 0.19 : 0.22));
    c.fillStyle = col; c.font = '900 ' + bfs + 'px "Arial Black", Arial, Helvetica, sans-serif';
    c.fillText(RANK_TXT[r], x + w * (r === 10 ? 0.80 : 0.85), y + h * 0.915);
    drawSuit(c, s, x + w * (r === 10 ? 0.60 : 0.68), y + h * 0.915, w * 0.15);
    if (r === 1) drawSuit(c, s, x + w * 0.52, y + h * 0.52, h * 0.42);
    else if (r >= 11) drawCourt(c, card, x, y, w, h);
    else {
      var pips = PIPS[r], ps = w * (r >= 9 ? 0.2 : 0.23);
      for (var i = 0; i < pips.length; i++) {
        var px = x + w * 0.56 + pips[i][0] * w * 0.19;
        var py = y + h * 0.5 + pips[i][1] * h * 0.31;
        c.save(); if (pips[i][1] > 0.01) { c.translate(px, py); c.rotate(Math.PI); c.translate(-px, -py); }
        drawSuit(c, s, px, py, ps); c.restore();
      }
    }
  }

  function drawBack(c, x, y, w, h) {
    var r0 = w * 0.1;
    c.save(); c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = w * 0.08; c.shadowOffsetY = w * 0.03;
    rr(c, x, y, w, h, r0); c.fillStyle = '#fbf6ea'; c.fill(); c.restore();
    rr(c, x + w * 0.06, y + w * 0.06, w * 0.88, h - w * 0.12, r0 * 0.7);
    var g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#7a0f25'); g.addColorStop(0.5, '#4d0817'); g.addColorStop(1, '#6b0c20');
    c.fillStyle = g; c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(232, 194, 90, 0.55)'; c.lineWidth = 1;
    var step = w * 0.16;
    for (var d = -h; d < w + h; d += step) {
      c.beginPath(); c.moveTo(x + d, y); c.lineTo(x + d + h, y + h); c.stroke();
      c.beginPath(); c.moveTo(x + d, y + h); c.lineTo(x + d + h, y); c.stroke();
    }
    c.restore();
    rr(c, x + w * 0.1, y + w * 0.1, w * 0.8, h - w * 0.2, r0 * 0.5); c.strokeStyle = '#e8c25a'; c.lineWidth = Math.max(1, w * 0.025); c.stroke();
    var cx = x + w / 2, cy = y + h / 2;
    c.beginPath(); c.arc(cx, cy, w * 0.24, 0, Math.PI * 2); c.fillStyle = '#4d0817'; c.fill(); c.strokeStyle = '#e8c25a'; c.lineWidth = Math.max(1, w * 0.03); c.stroke();
    drawCrown(c, cx, cy + h * 0.01, w * 0.3, h * 0.15, '#e8c25a', '#fff1c2');
    rr(c, x + 0.5, y + 0.5, w - 1, h - 1, r0); c.lineWidth = 1; c.strokeStyle = '#cdbf98'; c.stroke();
  }

  function drawWild(c, x, y, w, h) {
    drawFace(c, 0, x, y, w, h);
    rr(c, x + w * 0.06, y + w * 0.06, w * 0.88, h - w * 0.12, w * 0.07);
    var g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#2b1a55'); g.addColorStop(1, '#120a2a'); c.fillStyle = g; c.fill();
    c.strokeStyle = '#e8c25a'; c.lineWidth = 1.5; c.stroke();
    drawCrown(c, x + w / 2, y + h * 0.42, w * 0.5, h * 0.22, '#e8c25a', '#fff1c2');
    c.fillStyle = '#ffe9a8'; c.font = '900 ' + Math.round(w * 0.18) + 'px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('WILD', x + w / 2, y + h * 0.68);
  }

  function drawSlot(c, x, y, w, h, label) {
    rr(c, x, y, w, h, w * 0.1);
    c.fillStyle = 'rgba(0, 0, 0, 0.18)'; c.fill();
    c.setLineDash([w * 0.08, w * 0.06]); c.lineWidth = 1.5; c.strokeStyle = 'rgba(232, 200, 110, 0.55)'; c.stroke(); c.setLineDash([]);
    if (label) {
      c.fillStyle = 'rgba(246, 223, 160, 0.55)'; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (typeof label === 'number') drawSuit(c, label, x + w / 2, y + h / 2, h * 0.36, 'rgba(246, 223, 160, 0.5)');
      else { c.font = '900 ' + Math.round(w * 0.4) + 'px Arial, sans-serif'; c.fillText(label, x + w / 2, y + h / 2); }
    }
  }

  function fly(card, from, to) {
    if (!from || !to) return;
    anims.push({ card: card, x0: from.x, y0: from.y, x1: to.x, y1: to.y, t0: performance.now(), dur: 170 });
  }
  function burst(x, y) {
    for (var i = 0; i < 22; i++) { var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 160; particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.9, col: i % 2 ? '#ffe082' : '#fff6dc', t0: performance.now() }); }
  }
  var floats = [];
  function floatText(txt, x, y, col) { floats.push({ txt: txt, x: x, y: y, col: col, t0: performance.now() }); }
  var shakes = {};
  function shake(i) { shakes[i] = performance.now(); }

  var lastFrame = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
    if (G && !G.over && G.started !== false && !document.hidden && anyOverlayOpen() === false) G.elapsed += dt;
    if (layoutDirty) { resize(); computeLayout(); }
    render(now);
    tickHud(now);
  }
  function anyOverlayOpen() {
    var ids = ['home-overlay', 'win-overlay', 'lose-overlay', 'settings-overlay', 'themes-overlay', 'consent-modal', 'sim-ad'];
    for (var i = 0; i < ids.length; i++) if (!$(ids[i]).classList.contains('hidden')) return true;
    if (document.querySelector('.sc-overlay:not(.hidden), .sc-modal:not(.hidden)')) return true;
    return false;
  }

  function render(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, L.w, L.h);
    if (!G) return;
    if (G.kind === 'klondike') renderKlondike(now); else renderTriPeaks(now);
    // flying cards
    anims = anims.filter(function (a) { return now - a.t0 < a.dur; });
    anims.forEach(function (a) {
      var k = Math.min(1, (now - a.t0) / a.dur); k = 1 - Math.pow(1 - k, 3);
      var x = a.x0 + (a.x1 - a.x0) * k, y = a.y0 + (a.y1 - a.y0) * k - Math.sin(k * Math.PI) * L.ch * 0.12;
      drawFace(ctx, a.card, x, y, L.cw, L.ch);
    });
    particles = particles.filter(function (p) { return (now - p.t0) / 1000 < p.life; });
    particles.forEach(function (p) {
      var t = (now - p.t0) / 1000;
      ctx.globalAlpha = 1 - t / p.life; ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x + p.vx * t, p.y + p.vy * t + 120 * t * t, Math.max(2, L.cw * 0.06), 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    floats = floats.filter(function (f) { return now - f.t0 < 1100; });
    floats.forEach(function (f) {
      var t = (now - f.t0) / 1100;
      ctx.globalAlpha = 1 - t; ctx.fillStyle = f.col; ctx.font = '900 ' + Math.round(L.cw * 0.32) + 'px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(f.txt, f.x, f.y - t * 30); ctx.fillText(f.txt, f.x, f.y - t * 30);
    });
    ctx.globalAlpha = 1;
    if (hint && now > hint.until) hint = null;
  }

  function glowColor(now) { return 'rgba(255, 220, 110, ' + (0.55 + 0.45 * Math.sin(now / 120)) + ')'; }

  function renderKlondike(now) {
    var cw = L.cw, ch = L.ch, i;
    var glow = hint && hint.m ? glowColor(now) : null;
    // stock
    var sx = colX(stockCol());
    if (G.stock.length) { drawBack(ctx, sx, L.top, cw, ch); if (G.stock.length > 1) { countBadge(sx, L.top, cw, ch, G.stock.length); } }
    else drawSlot(ctx, sx, L.top, cw, ch, G.waste.length ? '↻' : '');
    if (hint && hint.stock) { rr(ctx, sx - 2, L.top - 2, cw + 4, ch + 4, cw * 0.1); ctx.lineWidth = 3; ctx.strokeStyle = glowColor(now); ctx.stroke(); }
    // waste
    var wx = colX(wasteCol());
    drawSlot(ctx, wx, L.top, cw, ch, '');
    var fan = G.draw === 3 ? Math.min(3, G.waste.length) : Math.min(1, G.waste.length);
    var off = Math.round(cw * 0.22);
    for (i = 0; i < fan; i++) {
      var card = G.waste[G.waste.length - fan + i];
      var isTop = i === fan - 1;
      var dragged = drag && drag.active && drag.src.pile === 'waste';
      if (isTop && dragged) continue;
      var g1 = null;
      if (glow && isTop && (hint.m.k === 'wf' || hint.m.k === 'wt')) g1 = glow;
      drawFace(ctx, card, wx + i * off, L.top, cw, ch, g1);
    }
    // foundations
    for (var s = 0; s < 4; s++) {
      var fx = colX(foundCol(s));
      if (G.f[s] > 1) {
        var fc = ((G.f[s] - 2) << 2) | s;
        var skip = drag && drag.active && drag.src.pile === 'f' && drag.src.s === s;
        if (!skip) drawFace(ctx, fc, fx, L.top, cw, ch, glow && hint.m.k === 'ft' && hint.m.s === s ? glow : null);
        else drawSlot(ctx, fx, L.top, cw, ch, s);
      } else drawSlot(ctx, fx, L.top, cw, ch, s);
      if (glow && ((hint.m.k === 'tf' && hint.m.s === s) || (hint.m.k === 'wf' && hint.m.s === s))) { rr(ctx, fx - 2, L.top - 2, cw + 4, ch + 4, cw * 0.1); ctx.lineWidth = 3; ctx.strokeStyle = glow; ctx.stroke(); }
    }
    // tableau
    for (i = 0; i < 7; i++) {
      var p = G.t[i], x = colX(i);
      if (!p.length) { drawSlot(ctx, x, L.tabTop, cw, ch, 'K'); continue; }
      var hideFrom = drag && drag.active && drag.src.pile === 't' && drag.src.col === i ? p.length - drag.cards.length : Infinity;
      for (var k = 0; k < p.length; k++) {
        if (k >= hideFrom) break;
        var y = tabCardY(i, k);
        if (k < p.length - G.up[i]) drawBack(ctx, x, y, cw, ch);
        else {
          var gl = null;
          if (glow) {
            if (hint.m.k === 'tt' && hint.m.a === i && k >= p.length - hint.m.n) gl = glow;
            if (hint.m.k === 'tf' && hint.m.c === i && k === p.length - 1) gl = glow;
          }
          drawFace(ctx, p[k], x, y, cw, ch, gl);
        }
      }
      if (glow && ((hint.m.k === 'tt' && hint.m.b === i) || (hint.m.k === 'wt' && hint.m.c === i) || (hint.m.k === 'ft' && hint.m.c === i))) {
        var tp = tabTopPos(i); rr(ctx, x - 2, tp.y - 2, cw + 4, ch + 4, cw * 0.1); ctx.lineWidth = 3; ctx.strokeStyle = glow; ctx.stroke();
      }
    }
    if (drag && drag.active) {
      drag.cards.forEach(function (c, idx) { drawFace(ctx, c, drag.x, drag.y + idx * L.fanUp, cw, ch, 'rgba(255, 230, 150, 0.9)'); });
    }
  }

  function renderTriPeaks(now) {
    var cw = L.cw, ch = L.ch;
    // draw rows bottom-up so upper rows overlap? Upper rows are drawn later (on top).
    for (var r = 3; r >= 0; r--) {
      for (var i = 0; i < 28; i++) {
        if (E.tpRowOf(i) !== r) continue;
        var b = G.board[i];
        if (b.gone) continue;
        var pos = tpCardPos(i);
        var dx = 0;
        if (shakes[i] && now - shakes[i] < 300) dx = Math.sin((now - shakes[i]) / 20) * cw * 0.08;
        var exposed = E.tpExposed(G.board, i);
        if (!exposed) drawBack(ctx, pos.x + dx, pos.y, cw, ch);
        else {
          var gl = null;
          if (tpPlayable(i)) gl = 'rgba(120, 240, 170, 0.85)';
          if (hint && hint.tp === i) gl = glowColor(now);
          drawFace(ctx, b.c, pos.x + dx, pos.y, cw, ch, gl);
        }
      }
    }
    // streak meter
    var mult = E.tpMultiplier(G.streak);
    var label = 'STREAK ' + G.streak + '   ×' + mult;
    ctx.font = '900 ' + Math.round(Math.max(11, cw * 0.34)) + 'px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var my = L.tpBottomY - Math.max(26, ch * 0.42);
    ctx.fillStyle = mult >= 4 ? '#ffe082' : '#fff1c2';
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 4;
    ctx.fillText(label, L.w / 2, my);
    ctx.shadowBlur = 0;
    var bw = Math.min(L.w * 0.5, 220), bx = L.w / 2 - bw / 2, by = my + Math.max(9, ch * 0.13);
    rr(ctx, bx, by, bw, 5, 2.5); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    var prog = Math.min(1, G.streak / 10);
    rr(ctx, bx, by, Math.max(4, bw * prog), 5, 2.5); ctx.fillStyle = '#f0c75a'; ctx.fill();
    // stock
    var sp = tpStockPos();
    if (G.tpStock.length) { drawBack(ctx, sp.x, sp.y, cw, ch); countBadge(sp.x, sp.y, cw, ch, G.tpStock.length); }
    else drawSlot(ctx, sp.x, sp.y, cw, ch, '');
    if (hint && hint.stock) { rr(ctx, sp.x - 2, sp.y - 2, cw + 4, ch + 4, cw * 0.1); ctx.lineWidth = 3; ctx.strokeStyle = glowColor(now); ctx.stroke(); }
    // waste
    var wp = tpWastePos();
    var top = tpTop();
    if (top.wild) drawWild(ctx, wp.x, wp.y, cw, ch); else drawFace(ctx, top.c, wp.x, wp.y, cw, ch);
    ctx.fillStyle = 'rgba(255,241,194,0.75)'; ctx.font = '800 ' + Math.round(cw * 0.22) + 'px Arial'; ctx.textAlign = 'center';
  }

  // ------------------------------------------------------------------ input
  function pt(ev) { var r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
  function inRect(p, x, y) { return p.x >= x && p.x <= x + L.cw && p.y >= y && p.y <= y + L.ch; }

  function hitKlondike(p) {
    // tableau from topmost card
    for (var i = 0; i < 7; i++) {
      var pp = G.t[i], x = colX(i);
      if (p.x < x || p.x > x + L.cw) continue;
      if (!pp.length) { if (p.y >= L.tabTop && p.y <= L.tabTop + L.ch) return { pile: 'empty', col: i }; continue; }
      for (var k = pp.length - 1; k >= 0; k--) {
        var y = tabCardY(i, k), yEnd = k === pp.length - 1 ? y + L.ch : tabCardY(i, k + 1);
        if (p.y >= y && p.y < yEnd + (k === pp.length - 1 ? 0 : 0)) return { pile: 't', col: i, idx: k, up: k >= pp.length - G.up[i] };
      }
    }
    if (p.y >= L.top && p.y <= L.top + L.ch) {
      if (inRect(p, colX(stockCol()), L.top)) return { pile: 'stock' };
      var wx = colX(wasteCol());
      var fan = G.draw === 3 ? Math.min(3, G.waste.length) : Math.min(1, G.waste.length);
      var off = Math.round(L.cw * 0.22);
      if (p.x >= wx && p.x <= wx + L.cw + Math.max(0, fan - 1) * off) return { pile: 'waste' };
      for (var s = 0; s < 4; s++) if (inRect(p, colX(foundCol(s)), L.top)) return { pile: 'f', s: s };
    }
    return null;
  }

  function kTap(h) {
    if (!h) return;
    if (h.pile === 'stock') {
      var rec = !G.stock.length;
      if (!G.stock.length && !G.waste.length) { audio.play('invalid'); return; }
      kMove({ k: 'd', recycled: rec });
      return;
    }
    var key = JSON.stringify(h), now = performance.now();
    var dbl = now - lastTap.t < 320 && lastTap.key === key;
    lastTap = { t: now, key: key };
    if (h.pile === 'waste') {
      if (!G.waste.length) return;
      var wc = G.waste[G.waste.length - 1];
      if (E.rankOf(wc) === G.f[E.suitOf(wc)]) { kMove({ k: 'wf', s: E.suitOf(wc) }); return; }
      if (dbl) { audio.play('invalid'); return; }
      var tgt = findTableauFor(wc, -1);
      if (tgt >= 0) { kMove({ k: 'wt', c: tgt }); return; }
      audio.play('invalid'); showToast('No place for this card');
      return;
    }
    if (h.pile === 't') {
      if (!h.up) { audio.play('invalid'); return; }
      var p = G.t[h.col], isTop = h.idx === p.length - 1, card = p[h.idx];
      if (isTop && (dbl || E.rankOf(card) === G.f[E.suitOf(card)]) && E.rankOf(card) === G.f[E.suitOf(card)]) { kMove({ k: 'tf', c: h.col, s: E.suitOf(card) }); return; }
      var n = p.length - h.idx;
      var t2 = findTableauFor(card, h.col, n);
      if (t2 >= 0) { kMove({ k: 'tt', a: h.col, b: t2, n: n }); return; }
      audio.play('invalid');
    }
  }

  function findTableauFor(card, fromCol, n) {
    n = n || 1;
    var empty = -1;
    for (var j = 0; j < 7; j++) {
      if (j === fromCol) continue;
      var q = G.t[j];
      if (q.length) { if (E.canStack(card, q[q.length - 1])) return j; }
      else if (E.rankOf(card) === 13) empty = j;
    }
    if (empty >= 0 && fromCol >= 0 && n === G.t[fromCol].length && G.up[fromCol] === G.t[fromCol].length) return -1; // pointless king move
    return empty;
  }

  function dropTarget(p) {
    // p is center of dragged card
    var cx = p.x + L.cw / 2, cy = p.y + L.ch / 3;
    for (var s = 0; s < 4; s++) { var fx = colX(foundCol(s)); if (cx >= fx - L.gap && cx <= fx + L.cw + L.gap && cy >= L.top - L.gap && cy <= L.top + L.ch + L.gap) return { pile: 'f', s: s }; }
    for (var j = 0; j < 7; j++) {
      var x = colX(j);
      if (cx >= x - L.gap / 2 && cx <= x + L.cw + L.gap / 2 && cy >= L.tabTop - L.ch * 0.3) {
        var tp = tabTopPos(j);
        if (cy <= tp.y + L.ch + L.gap) return { pile: 't', col: j };
      }
    }
    return null;
  }

  function onDown(ev) {
    if (!G || G.over || autoRunning || anyOverlayOpen()) return;
    audio.unlock();
    G.started = true;
    var p = pt(ev);
    drag = { start: p, x: p.x, y: p.y, active: false, src: null, cards: [], t0: performance.now() };
    if (G.kind === 'klondike') {
      var h = hitKlondike(p);
      if (h && h.pile === 't' && h.up) { drag.src = h; drag.cards = G.t[h.col].slice(h.idx); drag.ox = p.x - colX(h.col); drag.oy = p.y - tabCardY(h.col, h.idx); }
      else if (h && h.pile === 'waste' && G.waste.length) {
        var fan = G.draw === 3 ? Math.min(3, G.waste.length) : 1;
        var topX = colX(wasteCol()) + (fan - 1) * Math.round(L.cw * 0.22);
        if (p.x >= topX) { drag.src = { pile: 'waste' }; drag.cards = [G.waste[G.waste.length - 1]]; drag.ox = p.x - topX; drag.oy = p.y - L.top; }
        else drag.tap = h;
      }
      else if (h && h.pile === 'f' && G.f[h.s] > 1) { drag.src = h; drag.cards = [((G.f[h.s] - 2) << 2) | h.s]; drag.ox = p.x - colX(foundCol(h.s)); drag.oy = p.y - L.top; }
      if (!drag.tap) drag.tap = h;
    } else {
      drag.tap = hitTriPeaks(p);
    }
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  }
  function onMove(ev) {
    if (!drag) return;
    var p = pt(ev);
    if (!drag.active && drag.src && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 7) { drag.active = true; audio.play('flick'); }
    if (drag.active) { drag.x = p.x - drag.ox; drag.y = p.y - drag.oy; }
  }
  function onUp(ev) {
    if (!drag) return;
    var d = drag; drag = null;
    if (!G || G.over) return;
    if (d.active) {
      var tgt = dropTarget({ x: d.x, y: d.y });
      var card = d.cards[0], n = d.cards.length;
      if (tgt) {
        if (tgt.pile === 'f' && n === 1 && E.suitOf(card) === tgt.s && E.rankOf(card) === G.f[tgt.s]) {
          if (d.src.pile === 'waste') { kMove({ k: 'wf', s: tgt.s }); return; }
          if (d.src.pile === 't') { kMove({ k: 'tf', c: d.src.col, s: tgt.s }); return; }
        }
        if (tgt.pile === 't') {
          var q = G.t[tgt.col];
          var ok = q.length ? E.canStack(card, q[q.length - 1]) : E.rankOf(card) === 13;
          if (ok && d.src.pile === 't' && tgt.col !== d.src.col) { kMove({ k: 'tt', a: d.src.col, b: tgt.col, n: n }); return; }
          if (ok && d.src.pile === 'waste') { kMove({ k: 'wt', c: tgt.col }); return; }
          if (ok && d.src.pile === 'f') { kMove({ k: 'ft', s: d.src.s, c: tgt.col }); return; }
        }
      }
      audio.play('invalid'); layoutDirty = true;
      return;
    }
    if (G.kind === 'klondike') kTap(d.tap);
    else tpTap(d.tap);
  }

  function tpCovers(j, i) {
    // is card j drawn on top of card i (upper row, or same row to the right)?
    var rj = E.tpRowOf(j), ri = E.tpRowOf(i);
    return rj < ri || (rj === ri && j > i);
  }
  function tpVisibleAt(i, x, y) {
    for (var j = 0; j < 28; j++) {
      if (j === i || G.board[j].gone || !tpCovers(j, i)) continue;
      var q = tpCardPos(j);
      if (inRect({ x: x, y: y }, q.x, q.y)) return false;
    }
    return true;
  }
  function hitTriPeaks(p) {
    var sp = tpStockPos(); if (inRect(p, sp.x, sp.y)) return { pile: 'stock' };
    var best = null;
    for (var i = 0; i < 28; i++) {
      if (G.board[i].gone) continue;
      var pos = tpCardPos(i);
      if (!inRect(p, pos.x, pos.y)) continue;
      if (!tpVisibleAt(i, p.x, p.y)) continue;
      best = i; // later cards never cover earlier ones in draw order except as tested above
    }
    if (best == null) return null;
    // choose the covering-most candidate: smallest row, then rightmost
    var pick = null;
    for (var k = 0; k < 28; k++) {
      if (G.board[k].gone) continue;
      var pk = tpCardPos(k);
      if (!inRect(p, pk.x, pk.y) || !tpVisibleAt(k, p.x, p.y)) continue;
      if (pick == null || tpCovers(k, pick)) pick = k;
    }
    return { pile: 'tp', i: pick };
  }
  function tpTap(h) {
    if (!h) return;
    if (h.pile === 'stock') { tpDraw(); return; }
    if (h.pile === 'tp') {
      if (!E.tpExposed(G.board, h.i)) { audio.play('invalid'); return; }
      tpPlay(h.i);
    }
  }

  // ------------------------------------------------------------------ HUD
  var lastHud = 0;
  function tickHud(now) { if (now - lastHud > 250) { lastHud = now; if (G) { $('st-time').textContent = fmtTime(G.elapsed); $('side-time').textContent = fmtTime(G.elapsed); } } }
  function updateHud() {
    $('coin-count').textContent = save.coins;
    $('app').setAttribute('data-theme', save.theme);
    if (!G) return;
    var kl = G.kind === 'klondike';
    $('mode-label').textContent = G.mode === 'daily' ? 'DAILY DEAL' : (kl ? 'KLONDIKE' : 'TRIPEAKS');
    $('deal-label').textContent = G.mode === 'daily' ? G.dailyDate + ' · CROWN ' + Math.max(1, save.daily.streak + (save.daily.done[G.dailyDate] ? 0 : 1)) : (kl ? (G.winning ? 'WINNING DEAL' : 'CLASSIC RANDOM') + ' · DRAW ' + G.draw + ' · ' + G.scoring.toUpperCase() : 'LAYOUT ' + (G.layout + 1) + '/25 · STREAK RUSH');
    $('st-score').textContent = G.score; $('st-moves').textContent = G.moves;
    $('st-extra-lbl').textContent = kl ? 'WIN STREAK' : 'STREAK ×' + E.tpMultiplier(G.streak);
    $('st-extra').textContent = kl ? save.winStreak : G.streak;
    $('side-mode').textContent = kl ? 'Klondike' : 'TriPeaks';
    $('side-score').textContent = G.score; $('side-moves').textContent = G.moves; $('side-streak').textContent = save.winStreak;
    $('side-best').textContent = save.best.klondike.time ? fmtTime(save.best.klondike.time) : '—';
    var free = Math.max(0, 2 - G.hintsUsed);
    document.querySelectorAll('[data-cost="hint"]').forEach(function (e) { e.textContent = free > 0 ? free + ' free' : '▶ Ad'; e.classList.toggle('free', free > 0); });
    document.querySelectorAll('[data-cost="undo"]').forEach(function (e) { e.textContent = G.undoLeft === Infinity ? 'Unlimited' : (G.undoLeft > 0 ? G.undoLeft + ' left' : '▶ Ad +10'); });
    document.querySelectorAll('[data-boost="wild"], [data-act="wild"]').forEach(function (e) { e.classList.toggle('disabled', kl); });
    document.querySelectorAll('[data-cost="wild"]').forEach(function (e) { e.textContent = kl ? 'TriPeaks' : '▶ Ad'; });
    $('home-wins').textContent = save.wins; $('home-streak').textContent = save.winStreak;
    $('home-best').textContent = save.best.klondike.time ? fmtTime(save.best.klondike.time) : '—';
    $('btn-play').textContent = save.run && save.run.kind === 'klondike' ? 'Continue Klondike' : 'Play Klondike';
  }

  // ------------------------------------------------------------------ themes
  var THEMES = [
    { id: 'emerald', name: 'Royal Emerald', cost: 0, color: '#0b4a31' },
    { id: 'sapphire', name: 'Midnight Sapphire', cost: 400, color: '#0d2358' },
    { id: 'crimson', name: 'Velvet Crimson', cost: 800, color: '#5a0d1e' }
  ];
  function renderThemes() {
    var el = $('theme-list'); el.innerHTML = '';
    THEMES.forEach(function (t) {
      var owned = save.themes.indexOf(t.id) >= 0;
      var row = document.createElement('div'); row.className = 'theme-item';
      row.innerHTML = '<div class="theme-swatch" style="background:' + t.color + '"></div><div class="tn">' + t.name + '</div>';
      var b = document.createElement('button');
      b.className = 'btn ' + (save.theme === t.id ? 'btn-dark' : 'btn-gold');
      b.textContent = save.theme === t.id ? 'In Use' : owned ? 'Use' : t.cost + ' Coins';
      b.onclick = function () {
        audio.play('tap');
        if (owned) save.theme = t.id;
        else if (save.coins >= t.cost) { save.coins -= t.cost; save.themes.push(t.id); save.theme = t.id; audio.play('coin'); }
        else { showToast('Need ' + (t.cost - save.coins) + ' more Vault Coins'); return; }
        persist(); renderThemes(); updateHud();
      };
      row.appendChild(b); el.appendChild(row);
    });
  }

  // ------------------------------------------------------------------ settings UI
  function syncSettingsUI() {
    var st = save.settings;
    [['toggle-sound', st.sound], ['toggle-haptics', st.haptics], ['toggle-winning', st.winning], ['toggle-lefty', st.lefty]].forEach(function (p) {
      var b = $(p[0]); b.classList.toggle('on', !!p[1]); b.textContent = p[1] ? 'ON' : 'OFF'; b.setAttribute('aria-pressed', p[1] ? 'true' : 'false');
    });
    $('opt-draw1').classList.toggle('on', st.draw === 1); $('opt-draw3').classList.toggle('on', st.draw === 3);
    $('opt-standard').classList.toggle('on', st.scoring === 'standard'); $('opt-vegas').classList.toggle('on', st.scoring === 'vegas');
  }

  function restoreRun() {
    var r = save.run; if (!r) return false;
    try {
      G = JSON.parse(JSON.stringify(r));
      G.over = false; G.won = false; G.started = false;
      if (G.undoLeft == null) G.undoLeft = Infinity;
      G.history = G.history || [];
      hideOverlay('home-overlay'); layoutDirty = true; updateAutoButtonSafe(); updateHud();
      return true;
    } catch (e) { return false; }
  }

  function startDaily(ch) {
    var date = ch && ch.date ? ch.date : utcDate();
    newKlondike({ mode: 'daily', seed: 'daily|' + date, dailyDate: date, draw: 1 });
    showToast('Daily Deal ' + date + ' · same deal for everyone', 2400);
  }

  function buildRail() {
    var rail = $('booster-rail'); rail.innerHTML = '';
    document.querySelectorAll('#boosters .booster').forEach(function (b) { rail.appendChild(b.cloneNode(true)); });
    document.querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', function () { doAction(b.getAttribute('data-act')); }); });
  }

  function doAction(act) {
    audio.unlock();
    if (act === 'undo') { audio.play('tap'); undo(); }
    else if (act === 'hint') hintAction();
    else if (act === 'wild') {
      if (!G || G.kind !== 'tripeaks' || G.over) { showToast('Wild Cards are for TriPeaks'); return; }
      rewarded('magic_wild', 'Magic Wild Card', function () { G.over = false; tpWild(); showToast('Wild Card! Any exposed card plays'); });
    }
    else if (act === 'new') {
      audio.play('tap');
      betweenDealsInterstitial('new_game').then(function () {
        if (G && G.kind === 'tripeaks') newTriPeaks({}); else newKlondike({});
      });
    }
  }

  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'solitaire-vault',
      gameName: 'Solitaire Vault',
      callsignPrefix: 'VAULT',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league', '#btn-home-friends'],
      dailyModifiers: ['Classic Klondike Daily Deal', 'Royal Vault Deal', 'Crown Calendar Challenge'],
      hooks: {
        startDaily: function (ch) { startDaily(ch); },
        grantReward: function (r) { if (r && r.coins) { save.coins += r.coins; updateHud(); persist(); } },
        getShareScore: function () { return Math.max(save.best.klondike.score || 0, G ? G.score : 0); },
        playSound: function (name) { audio.play(name === 'rankUp' ? 'win' : 'tap'); }
      }
    });
  }

  function wire() {
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', function () { drag = null; });
    $('btn-autocomplete').onclick = function () { startAutoComplete(); };
    $('btn-home').onclick = function () { audio.play('tap'); persist(); updateHud(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () { audio.unlock(); audio.play('tap'); if (save.run && save.run.kind === 'klondike' && restoreRun()) showToast('Deal restored'); else if (G && G.kind === 'klondike' && !G.over && save.run) hideOverlay('home-overlay'); else newKlondike({}); };
    $('btn-play-tripeaks').onclick = function () { audio.unlock(); audio.play('tap'); if (save.run && save.run.kind === 'tripeaks' && restoreRun()) showToast('TriPeaks restored'); else newTriPeaks({}); };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); else startDaily(null); };
    $('btn-home-themes').onclick = function () { audio.play('tap'); renderThemes(); showOverlay('themes-overlay'); };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettingsUI(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; audio.setEnabled(save.settings.sound); syncSettingsUI(); persist(); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettingsUI(); persist(); };
    $('toggle-winning').onclick = function () { save.settings.winning = !save.settings.winning; syncSettingsUI(); persist(); showToast(save.settings.winning ? 'Winning Deals: guaranteed solvable' : 'Classic Random deals'); };
    $('toggle-lefty').onclick = function () { save.settings.lefty = !save.settings.lefty; syncSettingsUI(); persist(); layoutDirty = true; };
    $('opt-draw1').onclick = function () { save.settings.draw = 1; syncSettingsUI(); persist(); };
    $('opt-draw3').onclick = function () { save.settings.draw = 3; syncSettingsUI(); persist(); };
    $('opt-standard').onclick = function () { save.settings.scoring = 'standard'; syncSettingsUI(); persist(); };
    $('opt-vegas').onclick = function () { save.settings.scoring = 'vegas'; syncSettingsUI(); persist(); };
    $('btn-themes').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); renderThemes(); showOverlay('themes-overlay'); };
    $('btn-themes-close').onclick = function () { audio.play('tap'); hideOverlay('themes-overlay'); };
    $('btn-restart').onclick = function () {
      audio.play('tap'); hideOverlay('settings-overlay');
      if (!G) return;
      if (G.kind === 'klondike') newKlondike({ mode: G.mode, seed: G.seed, dailyDate: G.dailyDate, deck: G.deck, draw: G.draw });
      else newTriPeaks({ mode: G.mode, seed: G.seed, dailyDate: G.dailyDate, level: G.level });
    };
    $('btn-privacy').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (ads) ads.showPrivacyOptions(); };
    $('btn-next-deal').onclick = function () { audio.play('tap'); hideOverlay('win-overlay'); nextDeal('next_deal'); };
    $('btn-double-coins').onclick = function () {
      if (doubled) return;
      rewarded('double_coins', '2× Win Coins', function () { doubled = true; save.coins += winCoins; $('win-coins').textContent = '+' + winCoins * 2; $('btn-double-coins').classList.add('hidden'); audio.play('coin'); persist(); updateHud(); });
    };
    $('btn-win-league').onclick = function () { audio.play('tap'); if (social) social.open('league'); };
    $('btn-win-share').onclick = function () {
      audio.play('tap');
      if (!social) return;
      social.shareChallenge(Math.max(0, G ? G.score : 0), G && G.mode === 'daily' ? G.dailyDate : undefined).then(function (r) { showToast(r.method === 'copied' ? 'Challenge link copied!' : r.method === 'failed' ? 'Could not share' : 'Challenge shared!'); });
    };
    $('btn-rescue').onclick = function () {
      rewarded('deal_rescue', 'Deal Rescue +5 Cards', function () {
        hideOverlay('lose-overlay'); G.over = false; G.rescued = true;
        pushHistory();
        for (var i = 0; i < 5; i++) G.tpStock.push(Math.floor(Math.random() * 52));
        audio.play('wild'); showToast('+5 stock cards'); layoutDirty = true; updateHud(); persist();
      });
    };
    $('btn-daily-retry').onclick = function () {
      rewarded('daily_retry', 'Daily Deal Retry', function () { hideOverlay('lose-overlay'); startDaily({ date: G.dailyDate }); });
    };
    $('btn-lose-retry').onclick = function () {
      audio.play('tap'); hideOverlay('lose-overlay');
      betweenDealsInterstitial('new_game').then(function () { newTriPeaks({ seed: G.seed, level: G.level, mode: G.mode }); });
    };
    $('btn-lose-home').onclick = function () { audio.play('tap'); hideOverlay('lose-overlay'); save.winStreak = 0; save.run = null; persist(); G.over = true; showOverlay('home-overlay'); updateHud(); };
    window.addEventListener('resize', function () { layoutDirty = true; });
    if (window.ResizeObserver) { try { new ResizeObserver(function () { layoutDirty = true; }).observe(canvas); } catch (e) {} }
    document.addEventListener('visibilitychange', function () { if (document.hidden) persist(); });
    window.addEventListener('pagehide', persist);
  }

  function boot() {
    audio.setEnabled(save.settings.sound);
    buildRail(); wire(); initSocial();
    resize();
    if (ads) ads.init().then(function () { ads.showBanner(); }).catch(function () {});
    updateHud();
    requestAnimationFrame(frame);
  }

  // QA hooks
  window.SolitaireVault = {
    game: function () { return G; },
    save: function () { return save; },
    newKlondike: newKlondike,
    newTriPeaks: newTriPeaks,
    move: function (m) { kMove(m); },
    layout: function () { return JSON.parse(JSON.stringify(L)); },
    pos: function (what, a, b) {
      var r = canvas.getBoundingClientRect(), p;
      if (what === 'stock') p = G.kind === 'klondike' ? { x: colX(stockCol()), y: L.top } : tpStockPos();
      else if (what === 'waste') p = wastePos();
      else if (what === 'tab') { p = { x: colX(a), y: tabCardY(a, b == null ? G.t[a].length - 1 : b) }; }
      else if (what === 'tabtop') p = tabTopPos(a);
      else if (what === 'found') p = { x: colX(foundCol(a)), y: L.top };
      else if (what === 'tp') p = tpCardPos(a);
      if (!p) return null;
      var yy = p.y + L.ch * 0.5;
      if (what === 'tab' && G.kind === 'klondike') { var col = G.t[a]; var idx = b == null ? col.length - 1 : b; if (idx < col.length - 1) yy = (tabCardY(a, idx) + tabCardY(a, idx + 1)) / 2; }
      if (what === 'tp') {
        var bestPt = null;
        for (var gy = 0.06; gy < 1; gy += 0.06) for (var gx = 0.08; gx < 1; gx += 0.08) {
          var px = p.x + gx * L.cw, py = p.y + gy * L.ch;
          if (!tpVisibleAt(a, px, py)) continue;
          var d = Math.abs(gx - 0.5) + Math.abs(gy - 0.5);
          if (!bestPt || d < bestPt.d) bestPt = { x: px, y: py, d: d };
        }
        if (bestPt) return { x: r.left + bestPt.x, y: r.top + bestPt.y };
      }
      return { x: r.left + p.x + L.cw / 2, y: r.top + yy };
    },
    hintMove: function () { return G && G.kind === 'klondike' ? findKlondikeHint() : null; },
    autoComplete: startAutoComplete,
    canAutoComplete: canAutoComplete,
    tpPlayable: function () { var out = []; if (G && G.kind === 'tripeaks') for (var i = 0; i < 28; i++) if (tpPlayable(i)) out.push(i); return out; },
    animCount: function () { return anims.length; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
