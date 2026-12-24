/* Bolt Jam — Nuts & Bolts / Screw Jam puzzle (Tactile Precision Workshop)
 * Offline-first HTML5 canvas. Constructive-generated, solver-verified levels (120 + Endless Master Workshop),
 * deterministic UTC Daily Workshop, plate gravity/swing/tumble physics, persistent save + 7-day streak,
 * Weekly Leagues / Daily Workshop via SocialCompetitive, compliant AdMob hooks.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var L = window.BoltLevels;
  var SAVE_KEY = 'boltJamSave.v1';
  var MAX_LEVELS = L.MAX_LEVELS;
  var FREE_UNDOS = 2;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function utcDateStr(d) { return (d || new Date()).toISOString().slice(0, 10); }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }

  var audio = window.BoltAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var ads = window.AdManager;

  // bolt colours: Ruby, Amber, Emerald, Cyan, Violet, Cobalt
  var COLORS = [
    { name: 'Ruby', base: '#e23b3b', light: '#ff8a80', dark: '#7c1414' },
    { name: 'Amber', base: '#f5a623', light: '#ffd98a', dark: '#8a5206' },
    { name: 'Emerald', base: '#27b364', light: '#86ecb0', dark: '#0d5c30' },
    { name: 'Cyan', base: '#22b8d6', light: '#95ecfb', dark: '#0a5a6e' },
    { name: 'Violet', base: '#9a55e0', light: '#d2a6ff', dark: '#4d1f80' },
    { name: 'Cobalt', base: '#3466e6', light: '#92b0ff', dark: '#15307e' }
  ];
  // plate materials: frosted cyan, amber, ruby, emerald, violet, brushed titanium
  var MATS = [
    { name: 'Frosted Cyan', fill: 'rgba(120, 220, 240, 0.40)', edge: 'rgba(215, 250, 255, 0.85)', shade: 'rgba(20, 90, 110, 0.35)', metal: false },
    { name: 'Amber Acrylic', fill: 'rgba(255, 190, 80, 0.40)', edge: 'rgba(255, 232, 180, 0.85)', shade: 'rgba(120, 70, 10, 0.35)', metal: false },
    { name: 'Ruby Acrylic', fill: 'rgba(240, 90, 100, 0.40)', edge: 'rgba(255, 200, 205, 0.85)', shade: 'rgba(110, 20, 30, 0.35)', metal: false },
    { name: 'Emerald Acrylic', fill: 'rgba(80, 215, 140, 0.38)', edge: 'rgba(200, 255, 225, 0.85)', shade: 'rgba(10, 90, 50, 0.35)', metal: false },
    { name: 'Violet Acrylic', fill: 'rgba(180, 130, 245, 0.40)', edge: 'rgba(230, 210, 255, 0.85)', shade: 'rgba(70, 30, 120, 0.35)', metal: false },
    { name: 'Brushed Titanium', fill: 'rgba(175, 182, 192, 0.78)', edge: 'rgba(240, 244, 248, 0.95)', shade: 'rgba(40, 45, 52, 0.45)', metal: true }
  ];

  // ------------------------------------------------------------------ save
  var save = {
    level: 1, coins: 120, levelsCleared: 0,
    streak: { count: 0, last: '' },
    daily: { lastDone: '', done: 0 },
    settings: { sound: true, haptics: true },
    run: null
  };
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) { var p = JSON.parse(raw); Object.keys(p).forEach(function (k) { if (p[k] !== null && typeof p[k] === 'object' && !Array.isArray(p[k]) && save[k] && typeof save[k] === 'object' && !Array.isArray(save[k])) Object.assign(save[k], p[k]); else save[k] = p[k]; }); }
    } catch (e) {}
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function updateStreak() {
    var today = utcDateStr();
    if (save.streak.last !== today) {
      var diff = save.streak.last ? dayDiff(save.streak.last, today) : 99;
      save.streak.count = diff === 1 ? (save.streak.count || 0) + 1 : 1;
      if (diff === 1 && save.streak.count % 7 === 0) save.coins += 150;
      save.streak.last = today;
      persist();
    }
  }
  function streakDay() { return ((Math.max(1, save.streak.count || 1) - 1) % 7) + 1; }
  function haptic(p) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

  // ------------------------------------------------------------------ game state
  var G = null, social = null, canvas, ctx, bench = null, bctx = null;
  var view = { w: 0, h: 0, dpr: 1, wide: false, board: null, scale: 1, benchW: 0, benchH: 0 };
  var stats = { unscrewed: 0, plateDrops: 0, boxesFilled: 0, blockedTaps: 0, feeds: 0 };

  function isWide() { return window.innerWidth >= 620; }

  function newGame(mode, level, board, dailyDate, restored) {
    var rules = L.makeRules(board);
    G = {
      mode: mode, level: level, dailyDate: dailyDate || '',
      board: board, rules: rules, S: L.initialState(board),
      history: [], freeUndos: FREE_UNDOS, moves: 0, won: false, lost: false,
      extraHole: false, extraBox: false, revives: 0, boostersUsed: 0, hammerArmed: false,
      swings: {}, swingDir: {}, fx: [], falling: [], flying: [], busy: 0,
      boltsDone: 0, startedAt: Date.now()
    };
    if (!restored) { hideOverlay('win-overlay'); hideOverlay('lose-overlay'); hideOverlay('home-overlay'); saveRun(); }
    layout();
    updateHud();
  }
  function snapshot() { return { S: L.cloneState(G.S), moves: G.moves }; }
  function saveRun() {
    if (!G || G.mode === 'daily') return;
    if (G.won) { save.run = null; persist(); return; }
    var S = G.S;
    save.run = {
      level: G.level, removed: S.removed.slice(), fallen: S.fallen.slice(),
      boxes: S.boxes.map(function (b) { return b ? [b.color, b.fill] : null; }), queue: S.queue.slice(),
      tray: S.tray.slice(), shelf: S.shelf.slice(), cap: S.cap, slots: S.slots,
      freeUndos: G.freeUndos, moves: G.moves, extraHole: G.extraHole, extraBox: G.extraBox, revives: G.revives, lost: G.lost
    };
    persist();
  }
  function restoreRun() {
    var r = save.run;
    if (!r || !(r.level >= 1) || !Array.isArray(r.removed)) return false;
    var board = L.levelFor(r.level);
    if (!board || board.bolts.length !== r.removed.length) return false;
    newGame(r.level > MAX_LEVELS ? 'endless' : 'classic', r.level, board, '', true);
    var S = G.S;
    S.removed = r.removed.slice(); S.fallen = r.fallen.slice();
    S.boxes = r.boxes.map(function (b) { return b ? { color: b[0], fill: b[1] } : null; });
    S.queue = r.queue.slice(); S.tray = r.tray.slice(); S.shelf = r.shelf.slice();
    S.cap = r.cap || 5; S.slots = r.slots || 2;
    G.freeUndos = r.freeUndos == null ? FREE_UNDOS : r.freeUndos; G.moves = r.moves || 0;
    G.extraHole = !!r.extraHole; G.extraBox = !!r.extraBox; G.revives = r.revives || 0; G.lost = !!r.lost;
    G.boltsDone = S.removed.filter(Boolean).length;
    updateSwings(true);
    return true;
  }
  function startLevel(level) {
    level = Math.max(1, level | 0);
    save.run = null;
    newGame(level > MAX_LEVELS ? 'endless' : 'classic', level, L.levelFor(level));
  }
  function startDaily(ch) {
    var d = (ch && ch.date) || utcDateStr();
    newGame('daily', 0, L.dailyFor(d), d);
  }
  function restartLevel() {
    if (!G) return;
    if (G.mode === 'daily') newGame('daily', 0, L.dailyFor(G.dailyDate), G.dailyDate);
    else startLevel(G.level);
  }

  // ------------------------------------------------------------------ geometry helpers
  function boltPos(bid) {
    var b = G.board.bolts[bid], bd = view.board;
    return { x: bd.x + b.x * bd.s, y: bd.y + b.y * bd.s };
  }
  function plateBoltsLeft(pid) { return L.remainingOnPlate(G.board, G.S, pid); }
  function plateCenter(pid) {
    var p = G.board.plates[pid], bd = view.board;
    return { x: bd.x + p.x * bd.s, y: bd.y + p.y * bd.s };
  }
  function isTopPlate(pid) { // a present plate none of whose remaining bolts are blocked
    if (G.S.fallen[pid]) return false;
    var p = G.board.plates[pid];
    return p.bolts.some(function (b) { return !G.S.removed[b] && !L.isBlocked(G.board, G.rules, G.S, b); });
  }

  // ------------------------------------------------------------------ swing (1 bolt left)
  function updateSwings(instant) {
    var now = performance.now();
    G.board.plates.forEach(function (p) {
      if (G.S.fallen[p.id]) { delete G.swings[p.id]; return; }
      var left = plateBoltsLeft(p.id);
      if (left === 1 && G.swings[p.id] == null) {
        var pivot = null, cx = 0, cy = 0, n = 0;
        p.bolts.forEach(function (b) { if (!G.S.removed[b]) pivot = G.board.bolts[b]; });
        var target = 0;
        if (pivot) {
          // gravity pulls the plate's centre of mass down around the pivot
          var dx = p.x - pivot.x, dy = p.y - pivot.y;
          target = clamp(-dx * 2.2, -0.42, 0.42);
          if (Math.abs(target) < 0.12) target = (dx >= 0 ? -1 : 1) * 0.16 * (dy > 0.02 ? -1 : 1);
        }
        G.swings[p.id] = { target: target, start: instant ? now - 2000 : now, pivot: pivot ? pivot.id : -1 };
        if (!instant) audio.play('creak');
      } else if (left !== 1) delete G.swings[p.id];
    });
  }
  function swingAngle(pid, now) {
    var sw = G.swings[pid];
    if (!sw) return 0;
    var t = (now - sw.start) / 1000;
    var a = sw.target * (1 - Math.exp(-t * 5) * Math.cos(t * 9));
    return a;
  }

  // ------------------------------------------------------------------ actions
  function tapBolt(bid) {
    if (!G || G.won) return;
    if (G.lost) { showStuck(); return; }
    var S = G.S, b = G.board.bolts[bid];
    if (!b || S.removed[bid]) return;
    if (G.hammerArmed) { hammerPlate(b.plate); return; }
    if (L.isBlocked(G.board, G.rules, S, bid)) {
      stats.blockedTaps++;
      G.fx.push({ kind: 'shake', bolt: bid, start: performance.now(), life: 380 });
      audio.play('clink'); haptic(30);
      showToast('Pinned under a plate — drop the plate above first');
      return;
    }
    var color = b.color;
    if (L.boxFor(S, color) < 0 && S.tray.length >= S.cap) {
      G.fx.push({ kind: 'shake', bolt: bid, start: performance.now(), life: 380 });
      audio.play('clink');
      lose();
      return;
    }
    var from = boltPos(bid);
    G.history.push(snapshot());
    if (G.history.length > 60) G.history.shift();
    var r = L.unscrew(G.board, G.rules, S, bid);
    if (!r.ok) { G.history.pop(); return; }
    G.moves++; stats.unscrewed++;
    audio.play('ratchet'); haptic(12);
    var self = G;
    setTimeout(function () { if (G === self) audio.play('pop'); }, 240);
    processEvents(r.events, from, bid);
    afterAction();
  }

  function processEvents(events, from, srcBolt) {
    var now = performance.now();
    var delay = 260;
    events.forEach(function (e) {
      if (e.t === 'box') {
        fly(from, function () { return boxSlotPos(e.slot, G.S.boxes[e.slot] ? G.S.boxes[e.slot].fill - 1 : 0, e.bolt); }, e.color, delay, 'land', srcBolt);
      } else if (e.t === 'tray') {
        fly(from, function () { return trayPos(e.idx); }, e.color, delay, 'land', srcBolt);
      } else if (e.t === 'feed') {
        stats.feeds++;
        var start = e.from === 'tray' ? trayPos(e.idx) : shelfPos(e.idx);
        fly(start, function () { return boxSlotPos(e.slot, 1, e.bolt); }, e.color, delay + 380, 'land');
      } else if (e.t === 'close') {
        stats.boxesFilled++;
        var slot = e.slot, col = e.color;
        setTimeout(function () { if (!G) return; audio.play('snap'); haptic([20, 30, 20]); coinBurst(slot); save.coins += 3; persist(); updateHud(); }, delay + 520);
        G.fx.push({ kind: 'close', slot: slot, color: col, start: now + delay + 500, life: 420 });
      } else if (e.t === 'newbox') {
        setTimeout(function () { if (G) audio.play('slide'); }, delay + 900);
        G.fx.push({ kind: 'slide', slot: e.slot, start: now + delay + 880, life: 380 });
      } else if (e.t === 'fall') {
        stats.plateDrops++;
        dropPlate(e.plate, delay + 300, false);
      } else if (e.t === 'shelf') {
        G.fx.push({ kind: 'shelfin', start: now, life: 400 });
      }
    });
  }
  function fly(from, toFn, color, delay, snd, srcBolt) {
    G.flying.push({ from: from, toFn: toFn, color: color, start: performance.now() + delay, dur: 420, spin: -Math.PI * 3, snd: snd, bolt: srcBolt, tapAt: performance.now() });
  }
  function coinBurst(slot) {
    var p = boxCenter(slot), now = performance.now();
    for (var i = 0; i < 9; i++) G.fx.push({ kind: 'coin', x: p.x, y: p.y, a: -Math.PI / 2 + (i - 4) * 0.28, v: 70 + Math.random() * 60, start: now, life: 800, bench: p.bench });
    audio.play('coin');
  }
  function dropPlate(pid, delay, smashed) {
    var p = G.board.plates[pid], c = plateCenter(pid), now = performance.now();
    G.falling.push({ pid: pid, x: c.x, y: c.y, vx: (Math.random() - 0.5) * 120, vy: smashed ? -40 : 30, rot: swingAngle(pid, now), vr: (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 2.2), start: now + delay, smashed: smashed });
    delete G.swings[pid];
    setTimeout(function () { if (G) audio.play(smashed ? 'hammer' : 'clatter'); }, delay + 60);
  }

  function afterAction() {
    updateSwings(false);
    saveRun();
    updateHud();
    if (G.S.removed.every(Boolean)) { G.won = true; setTimeout(function () { if (G && G.won) levelComplete(); }, 1500); return; }
    if (L.canLose(G.board, G.rules, G.S)) { setTimeout(function () { if (G && !G.won && !G.lost && L.canLose(G.board, G.rules, G.S)) lose(); }, 900); }
  }
  function lose() {
    if (G.lost || G.won) return;
    G.lost = true; saveRun();
    showStuck();
  }

  function undoMove() {
    if (!G || !G.history.length) { showToast('Nothing to undo'); return false; }
    var h = G.history.pop();
    G.S = h.S; G.moves = h.moves; G.lost = false;
    G.falling = []; G.flying = [];
    G.swings = {}; updateSwings(true);
    hideOverlay('lose-overlay');
    audio.play('undo');
    saveRun(); updateHud();
    return true;
  }

  function hammerPlate(pid) {
    if (!G || G.won) return;
    if (!isTopPlate(pid)) { audio.play('clink'); showToast('Hammer only smashes an uncovered top plate'); return; }
    G.history.push(snapshot());
    G.hammerArmed = false;
    var S = G.S, p = G.board.plates[pid], ev = [];
    // smash: remaining bolts of the plate are knocked loose and drop away with it (their colour's toolbox
    // requirement is covered by pulling matching bolts from tray/shelf first, else the box is credited directly)
    var cols = [];
    p.bolts.forEach(function (b) { if (!S.removed[b]) { S.removed[b] = 1; cols.push(G.board.bolts[b].color); } });
    cols.forEach(function (c) { creditColor(S, c, ev); });
    S.fallen[pid] = 1;
    L.settlePlates(G.board, S, ev);
    stats.plateDrops++;
    dropPlate(pid, 0, true);
    ev = ev.filter(function (e) { return !(e.t === 'fall' && e.plate === pid); });
    processEvents(ev, plateCenter(pid), -1);
    G.boostersUsed++;
    haptic([30, 40, 30]);
    afterAction();
  }
  // credit one bolt of colour c: take a matching bolt from tray/shelf into its box if present, otherwise fill the box directly,
  // otherwise (colour's box not open) retire one queued box of that colour.
  function creditColor(S, c, ev) {
    var pools = ['tray', 'shelf'];
    for (var pi = 0; pi < pools.length; pi++) {
      var pool = S[pools[pi]];
      for (var k = 0; k < pool.length; k++) if (pool[k].color === c) {
        var bi0 = L.boxFor(S, c);
        if (bi0 >= 0) { pool.splice(k, 1); S.boxes[bi0].fill++; ev.push({ t: 'feed', from: pools[pi], idx: k, bolt: -1, color: c, slot: bi0 }); if (S.boxes[bi0].fill >= 3) { ev.push({ t: 'close', slot: bi0, color: c }); closeBox(S, bi0, ev); } L.autoFeed(S, ev); return; }
      }
    }
    var bi = L.boxFor(S, c);
    if (bi >= 0) { S.boxes[bi].fill++; if (S.boxes[bi].fill >= 3) { ev.push({ t: 'close', slot: bi, color: c }); closeBox(S, bi, ev); } L.autoFeed(S, ev); return; }
    var qi = S.queue.indexOf(c);
    if (qi >= 0) S.queue.splice(qi, 1);
  }
  function closeBox(S, i, ev) {
    if (S.queue.length) { S.boxes[i] = { color: S.queue.shift(), fill: 0 }; ev.push({ t: 'newbox', slot: i, color: S.boxes[i].color }); }
    else S.boxes[i] = null;
  }

  // ------------------------------------------------------------------ boosters
  function rewarded(placement, label, apply) {
    if (!ads) { apply(); return; }
    ads.showRewarded(placement, label).then(function (r) {
      if (r && r.rewarded) apply(); else showToast('Ad not completed — no reward');
    }).catch(function () { showToast('Ad unavailable'); });
  }
  function addHole() {
    if (!G || G.extraHole) return false;
    G.history.push(snapshot());
    L.addHole(G.S); G.extraHole = true; G.lost = false;
    hideOverlay('lose-overlay');
    audio.play('boost'); haptic(20);
    showToast('+1 Holding Hole added');
    saveRun(); updateHud();
    return true;
  }
  function addToolbox() {
    if (!G || G.extraBox) return false;
    var ev = [];
    G.history.push(snapshot());
    if (!L.addToolbox(G.S, ev)) { G.history.pop(); showToast('No more toolboxes in the queue'); return false; }
    G.extraBox = true; G.lost = false;
    hideOverlay('lose-overlay');
    processEvents(ev, null, -1);
    audio.play('boost');
    showToast('3rd Color Toolbox opened');
    afterAction();
    return true;
  }
  function revive() {
    if (!G) return false;
    var ev = [];
    G.history.push(snapshot());
    var n = L.revive(G.S, ev);
    if (!n) { G.history.pop(); return false; }
    G.revives++; G.lost = false;
    hideOverlay('lose-overlay');
    processEvents(ev, null, -1);
    audio.play('boost');
    showToast('Revived! ' + n + ' bolts moved to the magnetic shelf');
    afterAction();
    return true;
  }
  function boosterLabel(kind) {
    if (!G) return '▶ Ad';
    if (kind === 'undo') return G.freeUndos > 0 ? G.freeUndos + ' Free' : '▶ Ad';
    if (kind === 'hole') return G.extraHole ? 'Added' : '▶ Ad';
    if (kind === 'toolbox') return G.extraBox ? 'Added' : '▶ Ad';
    if (kind === 'hammer') return G.hammerArmed ? 'Tap plate' : '▶ Ad';
    return '▶ Ad';
  }
  function refreshBoosters() {
    document.querySelectorAll('[data-cost]').forEach(function (el) {
      var k = el.getAttribute('data-cost');
      el.textContent = boosterLabel(k);
      el.classList.toggle('free', k === 'undo' && G && G.freeUndos > 0);
    });
    document.querySelectorAll('[data-boost="hole"]').forEach(function (b) { b.classList.toggle('used', !!(G && G.extraHole)); });
    document.querySelectorAll('[data-boost="toolbox"]').forEach(function (b) { b.classList.toggle('used', !!(G && G.extraBox)); });
    document.querySelectorAll('[data-boost="hammer"]').forEach(function (b) { b.classList.toggle('armed', !!(G && G.hammerArmed)); });
  }
  function useBooster(kind) {
    if (!G || G.won) return;
    audio.play('tap');
    if (kind === 'undo') {
      if (!G.history.length) { showToast('Nothing to undo'); return; }
      if (G.freeUndos > 0) { G.freeUndos--; undoMove(); refreshBoosters(); }
      else rewarded('undo_bolt', 'Undo', function () { undoMove(); });
    } else if (kind === 'hole') {
      if (G.extraHole) { showToast('Extra hole already added this level'); return; }
      rewarded('extra_holding_hole', '+1 Extra Holding Hole', function () { G.boostersUsed++; addHole(); });
    } else if (kind === 'toolbox') {
      if (G.extraBox) { showToast('Extra toolbox already opened this level'); return; }
      if (G.S.slots >= 3 || !G.S.queue.length) { showToast('No more toolboxes in the queue'); return; }
      rewarded('extra_toolbox_slot', 'Extra Toolbox Slot', function () { G.boostersUsed++; addToolbox(); });
    } else if (kind === 'hammer') {
      if (G.hammerArmed) { G.hammerArmed = false; refreshBoosters(); return; }
      rewarded('hammer_smash', 'Hammer Smash', function () { G.hammerArmed = true; refreshBoosters(); showToast('Tap any uncovered top plate to smash it', 2600); });
    }
  }

  // ------------------------------------------------------------------ end states
  var winCoins = 0, doubled = false, lastCompletedLevel = 0;
  function starsFor() {
    var s = 3;
    if (G.boostersUsed >= 1 || G.revives) s = 2;
    if (G.boostersUsed >= 2 || (G.revives && G.boostersUsed >= 1)) s = 1;
    return s;
  }
  function levelComplete() {
    if (!G) return;
    var stars = starsFor();
    var daily = G.mode === 'daily';
    winCoins = 25 + Math.min(G.level || 20, 120) + stars * 10 + (daily ? 40 : 0);
    doubled = false;
    save.coins += winCoins;
    var leagueNote = '';
    var score = Math.max(100, 1000 + G.board.bolts.length * 30 + stars * 100 - G.moves * 5);
    if (daily) {
      save.daily.lastDone = G.dailyDate; save.daily.done = (save.daily.done || 0) + 1;
      if (social) { try { var d = social.completeDaily(score); if (d && d.league) leagueNote = ' · League #' + d.league.rankAfter; } catch (e) {} }
    } else {
      if (G.level >= save.level) save.level = G.level + 1;
      save.levelsCleared = (save.levelsCleared || 0) + 1;
      lastCompletedLevel = G.level;
      if (social) { try { var l = social.reportScore({ score: score, mode: 'classic', points: 20 + stars * 10 + Math.min(G.level, 60) }); if (l) leagueNote = ' · League #' + l.rankAfter; } catch (e) {} }
      save.run = null;
    }
    persist();
    audio.play('win'); haptic([30, 50, 30, 50, 60]);
    $('win-eyebrow').textContent = daily ? ('DAILY WORKSHOP · ' + G.dailyDate) : (G.level > MAX_LEVELS ? 'ENDLESS MASTER WORKSHOP' : 'WORKSHOP CLEARED');
    $('win-title').textContent = daily ? 'Daily Workshop Complete!' : 'Level ' + G.level + ' Complete!';
    var st = $('win-stars').children;
    for (var i = 0; i < 3; i++) st[i].classList.toggle('on', i < stars);
    $('win-score').textContent = G.board.plates.length + ' Plates';
    $('win-sub').textContent = G.board.bolts.length + ' bolts · ' + G.board.colors + ' colors · ' + G.moves + ' unscrewed' + leagueNote;
    $('win-coins').textContent = '+' + winCoins;
    $('btn-double-coins').classList.remove('hidden');
    $('btn-next-level').textContent = daily ? 'Continue Workshop' : 'Next Level';
    updateHud();
    showOverlay('win-overlay');
  }
  function showStuck() {
    if (!G || G.won) return;
    audio.play('lose'); haptic([40, 60, 40]);
    var daily = G.mode === 'daily';
    $('lose-eyebrow').textContent = daily ? ('DAILY WORKSHOP · ' + G.dailyDate) : 'HOLDING TRAY FULL';
    $('lose-sub').textContent = 'No free hole and no open toolbox matches an accessible bolt. Revive, add a hole, or undo.';
    $('btn-revive').classList.toggle('hidden', !(G.S.tray.length > 0) || G.revives >= 2);
    $('btn-stuck-hole').classList.toggle('hidden', G.extraHole);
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
  function ensureBench() {
    if (bench) return;
    bench = document.createElement('canvas');
    bench.id = 'bench-canvas';
    bench.setAttribute('aria-label', 'Color toolboxes and holding tray');
    $('side-bench').appendChild(bench);
    bctx = bench.getContext('2d');
  }
  function layout() {
    if (!canvas) return;
    ensureBench();
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    view.w = w; view.h = h; view.dpr = dpr; view.wide = isWide();
    if (view.wide) {
      var br = bench.getBoundingClientRect();
      view.benchW = Math.max(1, Math.round(br.width)); view.benchH = Math.max(1, Math.round(br.height));
      if (bench.width !== Math.round(view.benchW * dpr) || bench.height !== Math.round(view.benchH * dpr)) { bench.width = Math.round(view.benchW * dpr); bench.height = Math.round(view.benchH * dpr); }
    }
    if (!G) return;
    var top = 0;
    if (!view.wide) {
      var benchH = clamp(h * 0.27, 120, 210);
      view.topBench = { x: 0, y: 0, w: w, h: benchH };
      top = benchH;
    } else view.topBench = null;
    var availH = h - top - 6, availW = w - 8;
    var s = Math.min(availW / L.BW, availH / L.BH);
    var bw = L.BW * s, bh = L.BH * s;
    view.board = { x: (w - bw) / 2, y: top + (availH - bh) / 2, s: s, w: bw, h: bh };
    view.scale = s;
  }

  // bench geometry (toolboxes + tray). Returns positions in the coordinate space of the bench surface.
  function benchGeom() {
    var slots = G ? G.S.slots : 2, cap = G ? G.S.cap : 5;
    if (!view.wide) {
      var tb = view.topBench || { w: view.w, h: 150 };
      var W = tb.w, H = tb.h;
      var boxW = Math.min(W * 0.36, (W - 24) / slots - 8, H * 0.62), boxH = boxW * 0.62;
      var gap = Math.min(18, W * 0.04);
      var totalW = slots * boxW + (slots - 1) * gap;
      var x0 = (W - totalW) / 2;
      var boxes = [];
      for (var i = 0; i < slots; i++) boxes.push({ x: x0 + i * (boxW + gap), y: H * 0.06, w: boxW, h: boxH });
      var trayY = H * 0.06 + boxH + H * 0.08;
      var trayH = Math.min(H - trayY - 4, boxW * 0.42);
      var holeR = Math.min(trayH * 0.36, W * 0.055);
      var trayW = Math.min(W - 16, (holeR * 2.6) * cap + holeR);
      return { bench: false, boxes: boxes, tray: { x: (W - trayW) / 2, y: trayY, w: trayW, h: trayH }, holeR: holeR, cap: cap };
    }
    var W2 = view.benchW, H2 = view.benchH;
    var bw2 = Math.min(W2 * 0.62, H2 * 0.34), bh2 = bw2 * 0.62;
    var boxes2 = [];
    if (slots === 2) { boxes2.push({ x: W2 / 2 - bw2 - 5, y: 10, w: bw2, h: bh2 }, { x: W2 / 2 + 5, y: 10, w: bw2, h: bh2 }); }
    else { var b3 = bw2 * 0.78; for (var k = 0; k < 3; k++) boxes2.push({ x: 6 + k * (b3 + 5) + (W2 - 12 - 3 * b3 - 10) / 2, y: 10, w: b3, h: b3 * 0.62 }); }
    var tY = 10 + bh2 + 22;
    var hr = Math.min(W2 * 0.07, 15);
    return { bench: true, boxes: boxes2, tray: { x: 8, y: tY, w: W2 - 16, h: hr * 2.6 }, holeR: hr, cap: cap, shelfY: tY + hr * 2.6 + 14 };
  }
  function toScreen(p, onBench) { return { x: p.x, y: p.y, bench: !!onBench }; }
  function boxCenter(slot) {
    var g = benchGeom(), b = g.boxes[slot] || g.boxes[g.boxes.length - 1];
    return { x: b.x + b.w / 2, y: b.y + b.h / 2, bench: g.bench };
  }
  function boxSlotPos(slot, idx, bolt) {
    var g = benchGeom(), b = g.boxes[slot] || g.boxes[0];
    var i = clamp(idx, 0, 2);
    return { x: b.x + b.w * (0.22 + i * 0.28), y: b.y + b.h * 0.58, bench: g.bench };
  }
  function trayPos(idx) {
    var g = benchGeom(), t = g.tray, n = g.cap;
    var step = t.w / n;
    return { x: t.x + step * (idx + 0.5), y: t.y + t.h / 2, bench: g.bench };
  }
  function shelfPos(idx) {
    var g = benchGeom(), t = g.tray;
    if (g.bench) return { x: t.x + 16 + idx * g.holeR * 2.1, y: g.shelfY + g.holeR, bench: true };
    return { x: t.x + t.w - 14 - idx * g.holeR * 1.6, y: t.y - g.holeR * 0.2, bench: false };
  }

  // ------------------------------------------------------------------ drawing
  function hexPath(c, x, y, r, rot) {
    c.beginPath();
    for (var i = 0; i < 6; i++) { var a = rot + Math.PI / 6 + i * Math.PI / 3; var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
    c.closePath();
  }
  function drawBolt(c, x, y, r, color, rot, opts) {
    opts = opts || {};
    var col = COLORS[color] || COLORS[0];
    c.save();
    if (opts.dim) c.globalAlpha = 0.42;
    // drop shadow
    c.save(); c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = r * 0.5; c.shadowOffsetY = r * 0.28;
    hexPath(c, x, y, r, rot); c.fillStyle = col.dark; c.fill(); c.restore();
    // side wall
    hexPath(c, x, y + r * 0.12, r, rot); c.fillStyle = col.dark; c.fill();
    // face
    var g = c.createLinearGradient(x - r, y - r, x + r, y + r);
    g.addColorStop(0, col.light); g.addColorStop(0.45, col.base); g.addColorStop(1, col.dark);
    hexPath(c, x, y, r * 0.94, rot); c.fillStyle = g; c.fill();
    c.lineWidth = Math.max(1, r * 0.08); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.stroke();
    // inner ring + slot
    c.beginPath(); c.arc(x, y, r * 0.52, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fill();
    c.save(); c.translate(x, y); c.rotate(rot);
    c.fillStyle = 'rgba(20,20,24,0.55)';
    c.fillRect(-r * 0.46, -r * 0.1, r * 0.92, r * 0.2);
    c.restore();
    // specular highlight
    c.beginPath(); c.ellipse(x - r * 0.35, y - r * 0.42, r * 0.3, r * 0.14, -0.6, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
    if (opts.dim) { hexPath(c, x, y, r, rot); c.fillStyle = 'rgba(10,12,16,0.35)'; c.fill(); }
    c.restore();
  }
  function platePath(c, p, s) {
    var w = p.w * s, h = p.h * s;
    c.beginPath();
    if (p.shape === 'c') { c.arc(0, 0, w / 2, 0, Math.PI * 2); return; }
    var rr = Math.min(w, h) * 0.22;
    if (c.roundRect) c.roundRect(-w / 2, -h / 2, w, h, rr); else c.rect(-w / 2, -h / 2, w, h);
  }
  function drawPlate(c, p, s, ox, oy, angle, alpha, pivot) {
    var m = MATS[p.mat % MATS.length];
    c.save();
    c.globalAlpha = alpha == null ? 1 : alpha;
    c.translate(ox, oy);
    if (pivot) { c.translate(pivot.x, pivot.y); c.rotate(angle || 0); c.translate(-pivot.x, -pivot.y); }
    else c.rotate((p.rot || 0) + (angle || 0));
    if (pivot) c.rotate(p.rot || 0);
    var lift = 3 + p.layer * 2.5;
    c.save(); c.shadowColor = 'rgba(0,0,0,' + (0.35 + p.layer * 0.08) + ')'; c.shadowBlur = 8 + p.layer * 4; c.shadowOffsetY = lift;
    platePath(c, p, s); c.fillStyle = m.fill; c.fill(); c.restore();
    platePath(c, p, s);
    if (m.metal) {
      var w = p.w * s, g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
      g.addColorStop(0, 'rgba(140,146,156,0.9)'); g.addColorStop(0.3, 'rgba(215,220,228,0.92)'); g.addColorStop(0.55, 'rgba(160,166,176,0.9)'); g.addColorStop(0.8, 'rgba(225,229,235,0.9)'); g.addColorStop(1, 'rgba(135,141,151,0.9)');
      c.fillStyle = g; c.fill();
    }
    // chamfer edge
    c.lineWidth = Math.max(1.5, s * 0.012); c.strokeStyle = m.edge; c.stroke();
    c.save(); platePath(c, p, s * 0.94); c.lineWidth = 1; c.strokeStyle = m.shade; c.stroke(); c.restore();
    // gloss streak
    c.save(); platePath(c, p, s); c.clip();
    var hh = (p.shape === 'c' ? p.w : p.h) * s, ww = p.w * s;
    var gg = c.createLinearGradient(-ww / 2, -hh / 2, ww / 4, hh / 2);
    gg.addColorStop(0, 'rgba(255,255,255,0.38)'); gg.addColorStop(0.45, 'rgba(255,255,255,0.05)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gg; c.fillRect(-ww, -hh, ww * 2, hh * 2);
    c.restore();
    c.restore();
  }
  function drawHoleMark(c, x, y, r) {
    c.beginPath(); c.arc(x, y, r * 0.62, 0, Math.PI * 2); c.fillStyle = 'rgba(15,16,20,0.75)'; c.fill();
    c.lineWidth = 1.2; c.strokeStyle = 'rgba(255,255,255,0.25)'; c.stroke();
  }

  function drawBench(c, W, H, now) {
    if (!G) return;
    var g = benchGeom(), S = G.S;
    if (g.bench) c.clearRect(0, 0, W, H);
    // upcoming queue indicator
    // toolboxes
    g.boxes.forEach(function (b, i) {
      var box = S.boxes[i];
      var slide = 0;
      G.fx.forEach(function (e) { if (e.kind === 'slide' && e.slot === i) { var p = (now - e.start) / e.life; if (p >= 0 && p < 1) slide = (1 - easeOutCubic(p)) * b.w * 1.4; } });
      var closing = 0;
      G.fx.forEach(function (e) { if (e.kind === 'close' && e.slot === i) { var p = (now - e.start) / e.life; if (p >= 0 && p < 1) closing = Math.sin(p * Math.PI); } });
      c.save();
      c.translate(slide, 0);
      if (!box) {
        c.setLineDash([5, 5]); c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1.5;
        c.beginPath(); if (c.roundRect) c.roundRect(b.x, b.y, b.w, b.h, 8); else c.rect(b.x, b.y, b.w, b.h); c.stroke();
        c.restore(); return;
      }
      var col = COLORS[box.color];
      // handle
      c.lineWidth = Math.max(3, b.h * 0.08); c.strokeStyle = '#3a3f47';
      c.beginPath(); c.arc(b.x + b.w / 2, b.y + b.h * 0.08, b.w * 0.13, Math.PI, 0); c.stroke();
      // body
      c.save(); c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 10; c.shadowOffsetY = 5;
      var grad = c.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      grad.addColorStop(0, col.light); grad.addColorStop(0.35, col.base); grad.addColorStop(1, col.dark);
      c.beginPath(); if (c.roundRect) c.roundRect(b.x, b.y, b.w, b.h, b.h * 0.14); else c.rect(b.x, b.y, b.w, b.h);
      c.fillStyle = grad; c.fill(); c.restore();
      c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.5)'; c.stroke();
      // metal trim band
      c.fillStyle = 'rgba(230,235,240,0.55)'; c.fillRect(b.x + 2, b.y + b.h * 0.2, b.w - 4, Math.max(2, b.h * 0.05));
      // 3 sockets
      for (var k = 0; k < 3; k++) {
        var sx = b.x + b.w * (0.22 + k * 0.28), sy = b.y + b.h * 0.58, sr = Math.min(b.w * 0.12, b.h * 0.24);
        if (k < box.fill) drawBolt(c, sx, sy, sr, box.color, 0.3);
        else { c.beginPath(); c.arc(sx, sy, sr * 0.9, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,0.35)'; c.stroke(); }
      }
      if (closing > 0) { // lid snaps shut
        c.save();
        c.beginPath(); if (c.roundRect) c.roundRect(b.x, b.y, b.w, b.h * closing, b.h * 0.14); else c.rect(b.x, b.y, b.w, b.h * closing);
        c.fillStyle = 'rgba(210,216,224,0.92)'; c.fill();
        c.restore();
      }
      c.restore();
    });
    // queue count
    c.fillStyle = 'rgba(255,236,200,0.85)'; c.font = '700 10px system-ui, sans-serif'; c.textAlign = 'right';
    var last = g.boxes[g.boxes.length - 1];
    if (!g.bench) c.fillText('Next: ' + S.queue.length, W - 10, Math.max(12, g.boxes[0].y + 4));
    // holding tray
    var t = g.tray;
    c.save(); c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 8; c.shadowOffsetY = 4;
    c.beginPath(); if (c.roundRect) c.roundRect(t.x, t.y, t.w, t.h, t.h * 0.35); else c.rect(t.x, t.y, t.w, t.h);
    var tg = c.createLinearGradient(t.x, t.y, t.x, t.y + t.h);
    tg.addColorStop(0, 'rgba(70,76,86,0.95)'); tg.addColorStop(1, 'rgba(32,35,41,0.95)');
    c.fillStyle = tg; c.fill(); c.restore();
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(240,190,110,0.6)'; c.stroke();
    for (var h = 0; h < S.cap; h++) {
      var hp = trayPos(h);
      var extra = h >= 5;
      c.beginPath(); c.arc(hp.x, hp.y, g.holeR, 0, Math.PI * 2);
      c.fillStyle = 'rgba(8,9,11,0.85)'; c.fill();
      c.lineWidth = extra ? 2 : 1.2; c.strokeStyle = extra ? 'rgba(255, 200, 90, 0.95)' : 'rgba(255,255,255,0.22)'; c.stroke();
      if (h < S.tray.length) drawBolt(c, hp.x, hp.y, g.holeR * 0.92, S.tray[h].color, 0.2);
    }
    // magnetic shelf
    if (S.shelf.length) {
      S.shelf.forEach(function (it, i) { var sp = shelfPos(i); drawBolt(c, sp.x, sp.y, g.holeR * 0.75, it.color, 0.4); });
    }
    // fx coins on bench
    drawFx(c, now, g.bench);
  }

  function plateTransformPivot(pid, now) {
    var sw = G.swings[pid];
    if (!sw || sw.pivot < 0) return null;
    var pp = boltPos(sw.pivot), pc = plateCenter(pid);
    return { x: pp.x - pc.x, y: pp.y - pc.y };
  }

  function render(now) {
    if (!ctx) return;
    var dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    if (G && view.board) {
      var bd = view.board, s = bd.s, S = G.S;
      // pegboard frame subtle
      var order = G.board.plates.map(function (p, i) { return i; }).sort(function (a, b) { return G.board.plates[a].layer - G.board.plates[b].layer; });
      order.forEach(function (pid) {
        var p = G.board.plates[pid];
        if (S.fallen[pid]) return;
        var c = plateCenter(pid);
        var piv = plateTransformPivot(pid, now);
        drawPlate(ctx, p, s, c.x, c.y, piv ? swingAngle(pid, now) : 0, 1, piv);
      });
      // bolts (drawn with their plate's swing)
      var boltR = clamp(s * 0.052, 9, 24);
      G.board.bolts.forEach(function (b) {
        var pos = boltPos(b.id);
        if (S.removed[b.id]) {
          var pending = G.flying.filter(function (f) { return f.bolt === b.id && now < f.start; })[0];
          if (pending) {
            var hp0 = swingPoint(b.plate, pos, now);
            drawHoleMark(ctx, hp0.x, hp0.y, boltR);
            var up = clamp((now - pending.tapAt) / 260, 0, 1);
            drawBolt(ctx, hp0.x, hp0.y - up * boltR * 0.9, boltR * (1 + up * 0.15), b.color, -up * Math.PI * 3);
          } else if (!S.fallen[b.plate]) {
            // empty hole left on the plate
            var hp = swingPoint(b.plate, pos, now);
            drawHoleMark(ctx, hp.x, hp.y, boltR);
          }
          return;
        }
        var blocked = L.isBlocked(G.board, G.rules, S, b.id);
        var sp = swingPoint(b.plate, pos, now);
        var dx = 0;
        G.fx.forEach(function (e) { if (e.kind === 'shake' && e.bolt === b.id) { var q = (now - e.start) / e.life; if (q < 1) dx = Math.sin(q * Math.PI * 8) * boltR * 0.35 * (1 - q); } });
        var flyingAway = G.flying.some(function (f) { return f.bolt === b.id && now < f.start + f.dur; });
        if (flyingAway) { drawHoleMark(ctx, sp.x, sp.y, boltR); return; }
        var spin = 0;
        drawBolt(ctx, sp.x + dx, sp.y, boltR, b.color, spin, { dim: blocked });
        if (G.hammerArmed && isTopPlate(b.plate) && !blocked) { ctx.beginPath(); ctx.arc(sp.x, sp.y, boltR * 1.35, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,170,60,' + (0.5 + 0.4 * Math.sin(now / 150)) + ')'; ctx.lineWidth = 2.5; ctx.stroke(); }
      });
      // falling plates
      G.falling = G.falling.filter(function (f) { return f.y < view.h + 200; });
      G.falling.forEach(function (f) {
        if (now < f.start) { var c0 = plateCenter(f.pid); var piv0 = plateTransformPivot(f.pid, now); drawPlate(ctx, G.board.plates[f.pid], s, c0.x, c0.y, 0, 1, null); return; }
        var dt = Math.min(0.05, (now - (f.last || f.start)) / 1000); f.last = now;
        f.vy += 1900 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
        var alpha = clamp(1 - (f.y - view.h * 0.85) / (view.h * 0.3), 0, 1);
        drawPlate(ctx, G.board.plates[f.pid], s, f.x, f.y, f.rot, alpha, null);
        if (f.smashed) { ctx.save(); ctx.globalAlpha = alpha * 0.8; for (var k = 0; k < 5; k++) { ctx.fillStyle = 'rgba(230,240,255,0.6)'; ctx.fillRect(f.x + Math.cos(k * 1.3 + f.rot) * s * 0.12, f.y + Math.sin(k * 1.3 + f.rot) * s * 0.1, 4, 4); } ctx.restore(); }
      });
      if (!view.wide) drawBench(ctx, view.w, view.h, now);
      drawFlying(ctx, now);
      drawFx(ctx, now, false);
    }
    if (view.wide && bctx) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBench(bctx, view.benchW, view.benchH, now);
    }
  }
  function swingPoint(pid, pos, now) {
    var piv = plateTransformPivot(pid, now);
    if (!piv) return pos;
    var c = plateCenter(pid), a = swingAngle(pid, now);
    var px = c.x + piv.x, py = c.y + piv.y;
    var dx = pos.x - px, dy = pos.y - py;
    return { x: px + dx * Math.cos(a) - dy * Math.sin(a), y: py + dx * Math.sin(a) + dy * Math.cos(a) };
  }
  // map a point from bench-canvas space into stage-canvas space (foldable layout)
  function toStage(p) {
    if (!p.bench) return { x: p.x, y: p.y };
    var b = bench.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    return { x: p.x + b.left - c.left, y: p.y + b.top - c.top };
  }
  function drawFlying(c, now) {
    if (!G) return;
    var boltR = clamp(view.scale * 0.052, 9, 24);
    G.flying.forEach(function (f) {
      if (now < f.start) return;
      var p = clamp((now - f.start) / f.dur, 0, 1);
      if (p >= 1) { if (!f.landed) { f.landed = true; if (f.snd) audio.play(f.snd); } return; }
      var to = toStage(f.toFn());
      var from = f.from ? toStage(f.from) : to;
      var e = easeInOutCubic(p);
      var x = lerp(from.x, to.x, e), y = lerp(from.y, to.y, e) - Math.sin(p * Math.PI) * 46;
      var r = boltR * (1 + Math.sin(p * Math.PI) * 0.35);
      drawBolt(c, x, y, r, f.color, f.spin * e);
    });
    G.flying = G.flying.filter(function (f) { return !f.landed; });
  }
  function drawFx(c, now, onBench) {
    if (!G) return;
    G.fx = G.fx.filter(function (e) { return now - e.start < e.life; });
    G.fx.forEach(function (e) {
      if (e.kind !== 'coin' || !!e.bench !== !!onBench) return;
      var p = (now - e.start) / e.life, t = p * e.life / 1000;
      var x = e.x + Math.cos(e.a) * e.v * t * 1.6, y = e.y + Math.sin(e.a) * e.v * t + 260 * t * t;
      c.save(); c.globalAlpha = 1 - p;
      c.beginPath(); c.ellipse(x, y, 5 * Math.abs(Math.cos(p * 12)) + 1, 5, 0, 0, Math.PI * 2);
      c.fillStyle = '#f6c445'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#9a6c16'; c.stroke();
      c.restore();
    });
  }
  function loop(now) { render(now); requestAnimationFrame(loop); }

  // ------------------------------------------------------------------ input
  function boltAt(x, y) {
    if (!G || !view.board) return -1;
    var boltR = clamp(view.scale * 0.052, 9, 24), best = -1, bd = 1e9, now = performance.now();
    var order = G.board.bolts.slice().sort(function (a, b) { return b.layer - a.layer; });
    for (var i = 0; i < order.length; i++) {
      var b = order[i];
      if (G.S.removed[b.id] || G.S.fallen[b.plate]) continue;
      var sp = swingPoint(b.plate, boltPos(b.id), now);
      var d = Math.hypot(sp.x - x, sp.y - y);
      var blocked = L.isBlocked(G.board, G.rules, G.S, b.id);
      if (d < boltR * 1.45 + 4 && d < bd && !(blocked && best >= 0)) { bd = d; best = b.id; if (!blocked) break; }
    }
    return best;
  }
  function plateAt(x, y) {
    var bd = view.board, best = -1, bl = -1;
    G.board.plates.forEach(function (p) {
      if (G.S.fallen[p.id]) return;
      if (L.insidePlate(p, (x - bd.x) / bd.s, (y - bd.y) / bd.s, 0) && p.layer > bl) { bl = p.layer; best = p.id; }
    });
    return best;
  }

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
  function platesDown() { return G ? G.S.fallen.filter(Boolean).length : 0; }
  function updateHud() {
    $('coin-count').textContent = save.coins.toLocaleString();
    $('streak-pill').textContent = 'Day Streak ' + streakDay() + '/7';
    $('combo-fill').style.width = Math.round(streakDay() / 7 * 100) + '%';
    if (G) {
      var down = platesDown(), total = G.board.plates.length;
      $('star-count').textContent = down + '/' + total;
      $('level-label').textContent = G.mode === 'daily' ? 'DAILY WORKSHOP' : (G.level > MAX_LEVELS ? 'ENDLESS ' + (G.level - MAX_LEVELS) : 'LEVEL ' + G.level);
      $('pattern-label').textContent = G.board.colors + ' COLORS · ' + G.board.layers + ' LAYERS';
      var badge = $('combo-badge');
      badge.classList.toggle('hidden', G.mode !== 'daily');
      $('mode-pill').textContent = G.mode === 'daily' ? 'DAILY' : (G.level > MAX_LEVELS ? 'ENDLESS' : 'WORKSHOP');
      $('mode-pill').classList.toggle('daily', G.mode === 'daily');
      $('tiles-left-label').textContent = 'Plates ' + down + '/' + total + ' · Tray ' + G.S.tray.length + '/' + G.S.cap;
      $('level-progress-fill').style.width = Math.round(down / total * 100) + '%';
      $('side-level').textContent = G.mode === 'daily' ? 'Daily' : G.level;
      $('side-moves').textContent = G.moves;
      $('side-sealed').textContent = down + '/' + total;
      $('side-streak').textContent = streakDay() + '/7';
    }
    $('home-level').textContent = save.level > MAX_LEVELS ? 'E' + (save.level - MAX_LEVELS) : save.level;
    $('home-coins').textContent = save.coins.toLocaleString();
    $('home-streak').textContent = streakDay() + '/7';
    var resumeLvl = save.run && save.run.level >= 1 ? save.run.level : save.level;
    $('btn-play').textContent = (save.run && save.run.level >= 1 ? 'Continue Level ' : 'Play Level ') + resumeLvl;
    refreshBoosters();
  }

  // ------------------------------------------------------------------ social
  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'bolt-jam',
      gameName: 'Bolt Jam',
      callsignPrefix: 'BOLT',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league', '#btn-home-friends'],
      dailyModifiers: ['Classic workshop', 'Four layers', 'Six colors', 'Tight tray', 'Classic workshop'],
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
  function onStagePointer(e) {
    if (!G || anyOverlayOpen()) return;
    e.preventDefault();
    audio.unlock();
    var r = canvas.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    if (G.hammerArmed) {
      var pid = plateAt(x, y);
      if (pid >= 0) hammerPlate(pid); else { G.hammerArmed = false; refreshBoosters(); }
      return;
    }
    var bid = boltAt(x, y);
    if (bid >= 0) tapBolt(bid);
  }
  function wireEvents() {
    canvas.addEventListener('pointerdown', onStagePointer);
    $('btn-home').onclick = function () { audio.play('tap'); saveRun(); updateHud(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () {
      audio.unlock(); audio.play('tap');
      if (save.run && restoreRun()) { hideOverlay('home-overlay'); showToast('Welcome back — level restored'); if (G.lost) showStuck(); }
      else startLevel(save.level);
    };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); else startDaily({ date: utcDateStr() }); };
    $('btn-home-skins').onclick = function () { audio.play('tap'); showOverlay('skins-overlay'); };
    $('btn-skins-settings').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); showOverlay('skins-overlay'); };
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
    $('btn-revive').onclick = function () { audio.play('tap'); rewarded('second_chance_revive', 'Second Chance Revive', function () { revive(); }); };
    $('btn-stuck-hole').onclick = function () { audio.play('tap'); if (G.extraHole) return; rewarded('extra_holding_hole', '+1 Extra Holding Hole', function () { G.boostersUsed++; addHole(); }); };
    $('btn-stuck-undo').onclick = function () {
      audio.play('tap');
      if (G.freeUndos > 0) { G.freeUndos--; undoMove(); }
      else rewarded('undo_bolt', 'Undo', function () { undoMove(); });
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
  window.BoltJam = {
    game: function () { return G; },
    save: function () { return save; },
    stats: stats,
    startLevel: startLevel,
    startDaily: startDaily,
    tapBolt: tapBolt,
    useBooster: useBooster,
    undo: undoMove,
    addHole: addHole,
    addToolbox: addToolbox,
    revive: revive,
    hammerPlate: hammerPlate,
    view: function () { return view; },
    boltScreenPos: function (bid) {
      var p = swingPoint(bid >= 0 ? G.board.bolts[bid].plate : 0, boltPos(bid), performance.now());
      var r = canvas.getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    },
    solution: function () { return G ? G.board.solution : null; },
    free: function () { return G ? L.freeBolts(G.board, G.rules, G.S) : []; },
    blocked: function (bid) { return L.isBlocked(G.board, G.rules, G.S, bid); },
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
    var restored = save.run && restoreRun();
    if (!restored) {
      var lvl = save.level;
      newGame(lvl > MAX_LEVELS ? 'endless' : 'classic', lvl, L.levelFor(lvl), '', true);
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
