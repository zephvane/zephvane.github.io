/* Word Forge — Letter-Wheel Crossword (Golden-Hour Observatory & Starlit Library)
 * 100% offline: 150 verified crossword levels in 6 scenic chapters, deterministic UTC Daily Crossword,
 * Endless Master Shuffle, Bonus Word Chest, combo streaks, persistent save, compliant AdMob hooks,
 * Weekly Leagues / Daily Crossword / Challenge a Friend via SocialCompetitive.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var SAVE_KEY = 'wordForgeSave.v1';
  var MAX_LEVELS = 150;
  var FREE_REVEALS = 2;
  var CHEST_GOAL = 5;
  var SVGNS = 'http://www.w3.org/2000/svg';

  var LV = window.WordForgeLevels;
  var audio = window.ForgeAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var ads = window.AdManager;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hashStr(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function localDateStr(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }

  // ------------------------------------------------------------------ save
  var save = {
    level: 1, coins: 60, cleared: 0, bonusTotal: 0,
    streak: { count: 0, last: '' },
    settings: { sound: true, haptics: true },
    runs: {}
  };
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) { var p = JSON.parse(raw); Object.keys(p).forEach(function (k) { if (p[k] !== null && typeof p[k] === 'object' && !Array.isArray(p[k]) && save[k]) Object.assign(save[k], p[k]); else save[k] = p[k]; }); }
    } catch (e) {}
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function updateStreak() {
    var today = localDateStr();
    if (save.streak.last !== today) {
      var diff = save.streak.last ? dayDiff(save.streak.last, today) : 99;
      save.streak.count = diff === 1 ? Math.min(7, (save.streak.count || 0) + 1) : 1;
      if (diff === 1 && save.streak.count === 7) save.coins += 150;
      save.streak.last = today;
      persist();
    }
  }
  function haptic(p) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

  // ------------------------------------------------------------------ state
  var G = null;
  var social = null;
  var sessionFreeReveals = FREE_REVEALS;
  var activeDaily = null;
  var winCoins = 0, doubled = false, lastCompleted = 0;
  var toastTimer = null;

  function showToast(msg, ms, cls) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast' + (cls ? ' ' + cls : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 1800);
  }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function overlayOpen() {
    var ids = ['home-overlay', 'win-overlay', 'bonus-overlay', 'settings-overlay', 'consent-modal', 'sim-ad'];
    for (var i = 0; i < ids.length; i++) if (!$(ids[i]).classList.contains('hidden')) return true;
    var hub = document.querySelector('.sc-overlay, #sc-hub, .sc-hub');
    if (hub && !hub.classList.contains('hidden') && !hub.classList.contains('hidden')) return true;
    return false;
  }

  // ------------------------------------------------------------------ level setup
  function runKey(mode, n, date) { return mode === 'daily' ? 'daily|' + date : mode + '|' + n; }

  function startLevel(n) {
    n = Math.max(1, n | 0);
    var lv = LV.get(n);
    var mode = n > MAX_LEVELS ? 'endless' : 'classic';
    beginRun(lv, mode, n, runKey(mode, n));
  }
  function startDaily(ch) {
    activeDaily = ch;
    var lv = LV.dailyFor(ch.date);
    beginRun(lv, 'daily', 0, runKey('daily', 0, ch.date));
  }

  function beginRun(lv, mode, n, key) {
    var cells = {};
    lv.words.forEach(function (p) {
      for (var i = 0; i < p.w.length; i++) {
        var r = p.d === 'v' ? p.r + i : p.r, c = p.d === 'h' ? p.c + i : p.c;
        cells[r + ',' + c] = p.w[i];
      }
    });
    var rng = mulberry32(hashStr(key + '|' + lv.wheel));
    var order = lv.wheel.split('');
    for (var j = order.length - 1; j > 0; j--) { var q = Math.floor(rng() * (j + 1)); var t = order[j]; order[j] = order[q]; order[q] = t; }
    G = {
      lv: lv, mode: mode, level: n, key: key, cells: cells,
      solved: {}, hinted: {}, bonus: [], chest: 0, chestsOpened: 0, chestBoost: false,
      combo: 0, bestCombo: 0, score: 0, earned: 0, wheel: order,
      sel: [], input: 'none', done: false, pickMode: false
    };
    var saved = save.runs[key];
    if (saved) {
      (saved.solved || []).forEach(function (w) { G.solved[w] = 1; });
      (saved.hinted || []).forEach(function (k) { if (cells[k]) G.hinted[k] = 1; });
      G.bonus = (saved.bonus || []).slice();
      G.chest = saved.chest | 0; G.chestsOpened = saved.chestsOpened | 0; G.chestBoost = !!saved.chestBoost;
      G.score = saved.score | 0; G.earned = saved.earned | 0;
      if (saved.wheel && saved.wheel.length === order.length) G.wheel = saved.wheel.split('');
    }
    if (mode !== 'daily') { save.current = n; persist(); }
    hideOverlay('home-overlay'); hideOverlay('win-overlay');
    buildGrid();
    positionLetters(false);
    layout();
    updateHud();
    persistRun();
    if (isComplete()) setTimeout(function () { if (G && isComplete() && !G.done) completeLevel(); }, 300);
  }

  function persistRun() {
    if (!G || G.done) return;
    save.runs[G.key] = {
      solved: Object.keys(G.solved), hinted: Object.keys(G.hinted), bonus: G.bonus, chest: G.chest,
      chestsOpened: G.chestsOpened, chestBoost: G.chestBoost, score: G.score, earned: G.earned, wheel: G.wheel.join('')
    };
    // keep save small
    var keys = Object.keys(save.runs);
    if (keys.length > 6) keys.slice(0, keys.length - 6).forEach(function (k) { if (k !== G.key) delete save.runs[k]; });
    persist();
  }

  function isCellShown(k) {
    if (G.hinted[k]) return true;
    var lv = G.lv;
    for (var i = 0; i < lv.words.length; i++) {
      var p = lv.words[i];
      if (!G.solved[p.w]) continue;
      for (var j = 0; j < p.w.length; j++) {
        var r = p.d === 'v' ? p.r + j : p.r, c = p.d === 'h' ? p.c + j : p.c;
        if (r + ',' + c === k) return true;
      }
    }
    return false;
  }
  function wordCells(p) {
    var out = [];
    for (var j = 0; j < p.w.length; j++) out.push((p.d === 'v' ? p.r + j : p.r) + ',' + (p.d === 'h' ? p.c + j : p.c));
    return out;
  }
  function solvedCount() { return G.lv.words.filter(function (p) { return G.solved[p.w]; }).length; }
  function isComplete() { return G && solvedCount() === G.lv.words.length; }

  // ------------------------------------------------------------------ grid
  var gridEl = $('grid');
  function buildGrid() {
    gridEl.innerHTML = '';
    Object.keys(G.cells).forEach(function (k) {
      var el = document.createElement('div');
      el.className = 'cell';
      el.dataset.k = k;
      el.innerHTML = '<div class="tile"><div class="face front"><span class="hint-letter"></span></div><div class="face back"></div></div>';
      el.querySelector('.back').textContent = G.cells[k];
      gridEl.appendChild(el);
      el.addEventListener('click', function () { onCellTap(k); });
    });
    refreshGrid(true);
  }
  function refreshGrid(instant) {
    if (!G) return;
    gridEl.querySelectorAll('.cell').forEach(function (el) {
      var k = el.dataset.k;
      var shown = isCellShown(k);
      if (instant) el.style.transition = 'none';
      el.classList.toggle('solved', shown);
      var hintedOnly = G.hinted[k] && !shown;
      el.classList.toggle('hinted', !!hintedOnly);
      el.querySelector('.hint-letter').textContent = hintedOnly ? G.cells[k] : '';
      el.classList.toggle('pickable', G.pickMode && !shown);
    });
    $('pick-hint').classList.toggle('hidden', !G.pickMode);
  }

  function layout() {
    if (!G) return;
    var area = $('board-area');
    var aw = area.clientWidth - 16, ah = area.clientHeight - 10;
    if (aw <= 0 || ah <= 0) return;
    var rows = G.lv.rows, cols = G.lv.cols;
    var gap = 0.08;
    var size = Math.floor(Math.min(aw / (cols + gap * (cols - 1)), ah / (rows + gap * (rows - 1)), 64));
    size = Math.max(14, size);
    var g = Math.max(2, Math.round(size * gap));
    var step = size + g;
    gridEl.style.width = (cols * step - g) + 'px';
    gridEl.style.height = (rows * step - g) + 'px';
    gridEl.querySelectorAll('.cell').forEach(function (el) {
      var rc = el.dataset.k.split(',');
      el.style.width = size + 'px'; el.style.height = size + 'px';
      el.style.left = (+rc[1] * step) + 'px'; el.style.top = (+rc[0] * step) + 'px';
      el.querySelector('.back').style.fontSize = Math.round(size * 0.58) + 'px';
      el.querySelector('.hint-letter').style.fontSize = Math.round(size * 0.52) + 'px';
    });
    layoutWheel();
  }

  function cellEl(k) { return gridEl.querySelector('.cell[data-k="' + k + '"]'); }

  function sparks(k, n) {
    var el = cellEl(k); if (!el) return;
    var area = $('board-area');
    var a = el.getBoundingClientRect(), b = area.getBoundingClientRect();
    for (var i = 0; i < (n || 5); i++) {
      var s = document.createElement('span');
      s.className = 'spark';
      s.style.left = (a.left - b.left + a.width / 2) + 'px';
      s.style.top = (a.top - b.top + a.height / 2) + 'px';
      var ang = Math.random() * Math.PI * 2, dist = a.width * (0.6 + Math.random() * 0.9);
      s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      area.appendChild(s);
      (function (node) { setTimeout(function () { node.remove(); }, 800); })(s);
    }
  }

  function flipWord(p) {
    wordCells(p).forEach(function (k, i) {
      setTimeout(function () {
        var el = cellEl(k);
        if (!el) return;
        el.classList.add('solved');
        el.classList.remove('hinted', 'pickable');
        audio.play('flip');
        sparks(k, 5);
      }, i * 90);
    });
  }

  // ------------------------------------------------------------------ wheel
  var wheelEl = $('wheel'), svg = $('wheel-svg');
  var W = { size: 236, cx: 118, cy: 118, R: 112, orbit: 72, lr: 25, pos: [] };

  function layoutWheel() {
    var s = wheelEl.clientWidth || 236;
    W.size = s; W.cx = s / 2; W.cy = s / 2; W.R = s * 0.475; W.orbit = s * 0.305; W.lr = s * 0.108;
    svg.setAttribute('viewBox', '0 0 ' + s + ' ' + s);
    $('wheel-rim').setAttribute('cx', W.cx); $('wheel-rim').setAttribute('cy', W.cy); $('wheel-rim').setAttribute('r', W.R);
    $('wheel-inner-rim').setAttribute('cx', W.cx); $('wheel-inner-rim').setAttribute('cy', W.cy); $('wheel-inner-rim').setAttribute('r', W.R - s * 0.028);
    $('wheel-face').setAttribute('cx', W.cx); $('wheel-face').setAttribute('cy', W.cy); $('wheel-face').setAttribute('r', W.R - s * 0.04);
    var ticks = $('wheel-ticks');
    ticks.innerHTML = '';
    for (var i = 0; i < 24; i++) {
      var a = i / 24 * Math.PI * 2;
      var c = document.createElementNS(SVGNS, 'circle');
      c.setAttribute('cx', W.cx + Math.cos(a) * (W.R - s * 0.014)); c.setAttribute('cy', W.cy + Math.sin(a) * (W.R - s * 0.014));
      c.setAttribute('r', s * 0.006); c.setAttribute('fill', i % 2 ? '#fff1c0' : '#7a4e12');
      ticks.appendChild(c);
    }
    positionLetters(false);
  }

  function positionLetters(animate) {
    if (!G) return;
    var g = $('wheel-letters');
    var n = G.wheel.length;
    if (g.childNodes.length !== n) {
      g.innerHTML = '';
      for (var i = 0; i < n; i++) {
        var grp = document.createElementNS(SVGNS, 'g');
        grp.setAttribute('class', 'wheel-letter');
        grp.dataset.i = i;
        var hit = document.createElementNS(SVGNS, 'circle'); hit.setAttribute('class', 'base');
        var sel = document.createElementNS(SVGNS, 'circle'); sel.setAttribute('class', 'sel'); sel.style.display = 'none';
        var tx = document.createElementNS(SVGNS, 'text');
        grp.appendChild(hit); grp.appendChild(sel); grp.appendChild(tx);
        g.appendChild(grp);
      }
    }
    W.pos = [];
    for (var k = 0; k < n; k++) {
      var ang = -Math.PI / 2 + k / n * Math.PI * 2;
      var x = W.cx + Math.cos(ang) * (n <= 2 ? 0 : W.orbit), y = W.cy + Math.sin(ang) * (n <= 2 ? 0 : W.orbit);
      if (n === 2) { x = W.cx + (k === 0 ? -W.orbit * 0.6 : W.orbit * 0.6); y = W.cy; }
      W.pos.push({ x: x, y: y });
      var node = g.childNodes[k];
      node.style.transition = animate ? 'transform .3s ease' : 'none';
      node.setAttribute('transform', 'translate(' + x + ',' + y + ')');
      node.querySelector('.base').setAttribute('r', W.lr * 1.25);
      node.querySelector('.sel').setAttribute('r', W.lr);
      var t = node.querySelector('text');
      t.textContent = G.wheel[k];
      t.setAttribute('font-size', Math.round(W.lr * 1.25));
      t.setAttribute('y', W.lr * 0.06);
    }
    updateSelectionVisual();
  }

  function updateSelectionVisual() {
    var g = $('wheel-letters');
    for (var k = 0; k < g.childNodes.length; k++) {
      var on = G && G.sel.indexOf(k) >= 0;
      g.childNodes[k].querySelector('.sel').style.display = on ? '' : 'none';
      g.childNodes[k].classList.toggle('selected', on);
    }
    var pts = G ? G.sel.map(function (i) { return W.pos[i].x + ',' + W.pos[i].y; }).join(' ') : '';
    $('trail').setAttribute('points', pts);
    $('trail-glow').setAttribute('points', pts);
    var pill = $('preview-pill');
    var word = currentWord();
    if (word) { pill.textContent = word; pill.classList.add('show'); }
    else if (!pill.dataset.hold) { pill.classList.remove('show'); }
  }

  function currentWord() { return G ? G.sel.map(function (i) { return G.wheel[i]; }).join('') : ''; }

  function svgPoint(e) {
    var r = svg.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W.size / r.width), y: (e.clientY - r.top) * (W.size / r.height) };
  }
  function letterAt(pt, radius) {
    var best = -1, bd = radius * radius;
    for (var i = 0; i < W.pos.length; i++) {
      var dx = pt.x - W.pos[i].x, dy = pt.y - W.pos[i].y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function selectLetter(i) {
    if (!G || G.done || i < 0) return;
    var at = G.sel.indexOf(i);
    if (at >= 0) {
      if (at === G.sel.length - 2) { G.sel.pop(); audio.play('unletter', G.sel.length); haptic(8); updateSelectionVisual(); }
      return;
    }
    G.sel.push(i);
    audio.play('letter', G.sel.length - 1);
    haptic(10);
    updateSelectionVisual();
  }

  var drag = null;
  wheelEl.addEventListener('pointerdown', function (e) {
    if (!G || G.done || overlayOpen()) return;
    audio.unlock();
    var pt = svgPoint(e);
    var i = letterAt(pt, W.lr * 1.45);
    try { wheelEl.setPointerCapture(e.pointerId); } catch (err) {}
    if (G.input === 'tap' && G.sel.length) {
      // continuing a tapped word by touch
    } else {
      G.sel = [];
    }
    drag = { id: e.pointerId, start: i, moved: false, x0: pt.x, y0: pt.y, tapped: false };
    if (i >= 0 && G.input !== 'tap') { G.sel = []; selectLetter(i); G.input = 'drag'; }
    else if (i >= 0) { drag.tapped = true; }
    e.preventDefault();
  });
  wheelEl.addEventListener('pointermove', function (e) {
    if (!drag || !G) return;
    var pt = svgPoint(e);
    if (Math.hypot(pt.x - drag.x0, pt.y - drag.y0) > W.lr * 0.45) drag.moved = true;
    if (drag.moved) {
      if (G.input === 'tap' && drag.start >= 0 && G.sel.indexOf(drag.start) < 0 && !drag.started) { G.sel = []; drag.started = true; }
      G.input = 'drag';
      var i = letterAt(pt, W.lr * 1.05);
      if (i >= 0) selectLetter(i);
      var live = $('trail-live');
      if (G.sel.length) {
        var last = W.pos[G.sel[G.sel.length - 1]];
        live.style.display = '';
        live.setAttribute('x1', last.x); live.setAttribute('y1', last.y); live.setAttribute('x2', pt.x); live.setAttribute('y2', pt.y);
      }
    }
  });
  function endDrag(e) {
    if (!drag || !G) { drag = null; return; }
    $('trail-live').style.display = 'none';
    var d = drag; drag = null;
    if (!d.moved) {
      // tap
      if (d.start >= 0) {
        if (G.input !== 'tap' && !d.tapped) { /* already selected on down */ G.input = 'tap'; }
        else {
          if (G.input !== 'tap') { G.sel = []; G.input = 'tap'; }
          var at = G.sel.indexOf(d.start);
          if (at === G.sel.length - 1 && at >= 0) { G.sel.pop(); audio.play('unletter', G.sel.length); updateSelectionVisual(); }
          else selectLetter(d.start);
        }
      }
      return;
    }
    G.input = 'none';
    submit();
  }
  wheelEl.addEventListener('pointerup', endDrag);
  wheelEl.addEventListener('pointercancel', function () { drag = null; $('trail-live').style.display = 'none'; G.sel = []; updateSelectionVisual(); });

  function flashPreview(cls, text, ms) {
    var pill = $('preview-pill');
    pill.dataset.hold = '1';
    if (text) pill.textContent = text;
    pill.classList.add('show', cls);
    setTimeout(function () { pill.classList.remove(cls); delete pill.dataset.hold; if (!G || !G.sel.length) pill.classList.remove('show'); }, ms || 650);
  }

  function clearSel() { if (G) { G.sel = []; G.input = 'none'; } updateSelectionVisual(); }

  function submit() {
    if (!G || G.done) return;
    var word = currentWord();
    G.sel = []; G.input = 'none';
    updateSelectionVisual();
    if (word.length < 3) { if (word.length) flashPreview('bad', word, 400); return; }
    evaluate(word);
  }

  function evaluate(word) {
    var target = null;
    G.lv.words.forEach(function (p) { if (p.w === word) target = p; });
    if (target) {
      if (G.solved[word]) { flashPreview('dup', word); audio.play('dup'); showToast('Already found: ' + word, 1200); return 'dup'; }
      solveWord(target);
      return 'solved';
    }
    if (G.bonus.indexOf(word) >= 0) { flashPreview('dup', word); audio.play('dup'); showToast('Bonus already found: ' + word, 1300); return 'dup'; }
    if (G.lv.bonus.indexOf(word) >= 0) { addBonus(word); return 'bonus'; }
    // miss
    G.combo = 0;
    flashPreview('bad', word);
    audio.play('bad'); haptic([20, 30, 20]);
    updateHud();
    return 'miss';
  }

  function addCoins(n) { save.coins += n; G.earned += n; }

  function solveWord(p) {
    G.solved[p.w] = 1;
    G.combo++;
    G.bestCombo = Math.max(G.bestCombo, G.combo);
    var mult = clamp(G.combo, 1, 5);
    var coins = p.w.length * 2 * mult;
    addCoins(coins);
    G.score += p.w.length * 10 * mult;
    flashPreview('good', p.w, 600);
    audio.play('solve', mult - 1);
    if (mult >= 2) setTimeout(function () { audio.play('combo', mult); }, 260);
    haptic(25);
    flipWord(p);
    showToast(p.w + '  +' + coins + (mult > 1 ? '  (x' + mult + ' combo)' : ''), 1400);
    // hinted cells that complete words
    checkHintCompletions(p.w);
    persistRun();
    updateHud();
    if (isComplete()) setTimeout(completeLevel, 700 + p.w.length * 90);
  }

  function checkHintCompletions(except) {
    G.lv.words.forEach(function (p) {
      if (G.solved[p.w] || p.w === except) return;
      var full = wordCells(p).every(function (k) { return isCellShown(k); });
      if (full) {
        G.solved[p.w] = 1;
        var coins = p.w.length * 2;
        addCoins(coins); G.score += p.w.length * 10;
        flipWord(p);
      }
    });
  }

  function addBonus(word) {
    G.bonus.push(word);
    save.bonusTotal++;
    var coins = 3 * word.length / 3 | 0;
    coins = Math.max(3, word.length);
    addCoins(coins);
    G.score += word.length * 5;
    G.chest++;
    flashPreview('bonus', word, 700);
    audio.play('bonus'); haptic(15);
    var chest = $('btn-bonus');
    chest.classList.remove('bump'); void chest.offsetWidth; chest.classList.add('bump');
    showToast('Bonus! ' + word + '  +' + coins, 1400, 'bonus');
    if (G.chest >= CHEST_GOAL) {
      G.chest -= CHEST_GOAL;
      G.chestsOpened++;
      var reward = G.chestBoost ? 50 : 25;
      addCoins(reward);
      setTimeout(function () { audio.play('chest'); showToast('Bonus Chest opened! +' + reward + ' Forge Coins', 2200, 'bonus'); }, 500);
    }
    persistRun(); persist();
    updateHud();
  }

  function shuffleWheel() {
    if (!G || G.done) return;
    var w = G.wheel;
    for (var j = w.length - 1; j > 0; j--) { var q = Math.floor(Math.random() * (j + 1)); var t = w[j]; w[j] = w[q]; w[q] = t; }
    clearSel();
    positionLetters(true);
    audio.play('shuffle'); haptic(12);
    persistRun();
  }

  // ------------------------------------------------------------------ boosters
  function revealRandomLetter() {
    var hidden = Object.keys(G.cells).filter(function (k) { return !isCellShown(k); });
    if (!hidden.length) return false;
    // prefer a letter in an unsolved word with the fewest hidden cells
    var k = hidden[Math.floor(Math.random() * hidden.length)];
    revealCell(k);
    return true;
  }
  function revealCell(k) {
    G.hinted[k] = 1;
    audio.play('hint'); haptic(20);
    refreshGrid();
    sparks(k, 6);
    checkHintCompletions(null);
    persistRun(); updateHud();
    if (isComplete()) setTimeout(completeLevel, 800);
  }

  function useBooster(kind) {
    if (!G || G.done || overlayOpen()) return;
    audio.play('tap');
    if (kind === 'reveal') {
      var hidden = Object.keys(G.cells).some(function (k) { return !isCellShown(k); });
      if (!hidden) return;
      if (sessionFreeReveals > 0) { sessionFreeReveals--; revealRandomLetter(); updateHud(); return; }
      rewarded('reveal_letter', 'Reveal Letter', function () { revealRandomLetter(); });
    } else if (kind === 'pick') {
      if (G.pickMode) { G.pickMode = false; refreshGrid(); return; }
      rewarded('target_tile_pick', 'Target Tile Pick', function () { G.pickMode = true; refreshGrid(); });
    } else if (kind === 'chest') {
      if (G.chestBoost) { showToast('Chest Boost already active'); return; }
      rewarded('bonus_chest_boost', 'Bonus Chest Boost', function () {
        G.chestBoost = true;
        addCoins(15);
        G.chest++;
        if (G.chest >= CHEST_GOAL) { G.chest -= CHEST_GOAL; G.chestsOpened++; addCoins(50); audio.play('chest'); showToast('Bonus Chest opened! +50 Forge Coins', 2200, 'bonus'); }
        else { audio.play('bonus'); showToast('Chest Boost! +15 coins, 2x chest rewards, +1 progress', 2200, 'bonus'); }
        persistRun(); updateHud();
      });
    }
  }

  function onCellTap(k) {
    if (!G || !G.pickMode) return;
    if (isCellShown(k)) return;
    G.pickMode = false;
    revealCell(k);
  }

  function rewarded(placement, label, apply) {
    if (!ads) { apply(); return; }
    ads.showRewarded(placement, label).then(function (r) {
      if (r && r.rewarded) apply();
      else showToast('Ad not completed — no reward');
    }).catch(function () { showToast('Ad unavailable'); });
  }

  // ------------------------------------------------------------------ completion
  function completeLevel() {
    if (!G || G.done) return;
    G.done = true;
    G.pickMode = false;
    refreshGrid();
    var chapterEnd = G.mode === 'classic' && G.level % 25 === 0;
    audio.play(chapterEnd ? 'chapter' : 'win');
    haptic([30, 40, 30]);
    var bonus = 20 + G.lv.words.length * 3;
    if (G.mode === 'daily') bonus += 40;
    if (chapterEnd) bonus += 100;
    addCoins(bonus);
    winCoins = G.earned;
    doubled = false;
    lastCompleted = G.mode === 'classic' ? G.level : 0;
    var leagueNote = '';
    if (social) {
      try {
        if (G.mode === 'daily') { var d = social.completeDaily(G.score); if (d && d.league) leagueNote = ' · League #' + d.league.rankAfter; }
        else { var l = social.reportScore({ score: G.score, mode: 'level', levelCleared: true, level: G.level || MAX_LEVELS }); if (l) leagueNote = ' · League #' + l.rankAfter; }
      } catch (e) {}
    }
    if (G.mode === 'classic' || G.mode === 'endless') {
      if (G.level >= save.level) save.level = G.level + 1;
      save.cleared++;
      save.current = save.level;
    }
    delete save.runs[G.key];
    persist();
    updateHud();

    $('win-eyebrow').textContent = G.mode === 'daily' ? 'DAILY CROSSWORD SOLVED' : chapterEnd ? LV.CHAPTERS[G.lv.chapter].toUpperCase() + ' COMPLETE' : G.mode === 'endless' ? 'MASTER SHUFFLE CLEARED' : 'LEVEL COMPLETE';
    $('win-title').textContent = chapterEnd ? 'Chapter Cleared!' : ['Brilliant!', 'Magnificent!', 'Wordsmith!', 'Forged in Gold!'][G.level % 4];
    $('win-score').textContent = G.score;
    $('win-sub').textContent = G.lv.words.length + ' words · ' + G.bonus.length + ' bonus · Best combo x' + Math.max(1, Math.min(5, G.bestCombo)) + leagueNote;
    $('win-coins').textContent = '+' + winCoins;
    $('btn-double-coins').classList.remove('hidden');
    var stars = $('win-stars').children;
    var nStars = G.bestCombo >= 3 ? 3 : 2 + (G.bonus.length ? 1 : 0);
    for (var i = 0; i < 3; i++) stars[i].classList.toggle('off', i >= nStars);
    $('btn-next-level').textContent = G.mode === 'daily' ? 'Continue Journey' : 'Next Level';
    $('btn-daily-retry').classList.toggle('hidden', G.mode !== 'daily');
    setTimeout(function () { showOverlay('win-overlay'); }, 350);
  }

  async function goNextLevel() {
    audio.play('tap');
    hideOverlay('win-overlay');
    var completed = G ? G.level : 0;
    var wasDaily = G && G.mode === 'daily';
    if (!wasDaily && ads) {
      try { await ads.maybeShowInterstitial({ placement: 'next_level', completedLevels: completed }); } catch (e) {}
    }
    if (wasDaily) startLevel(save.level);
    else startLevel(Math.max(save.level, completed + 1));
  }

  // ------------------------------------------------------------------ HUD
  function updateHud() {
    $('coin-count').textContent = save.coins;
    $('home-coins').textContent = save.coins;
    $('home-level').textContent = save.level > MAX_LEVELS ? save.level + ' (Master)' : save.level;
    $('home-streak').textContent = save.streak.count || 1;
    var pl = save.current || save.level;
    $('btn-play').textContent = (pl > MAX_LEVELS ? 'Play Master ' : 'Play Level ') + pl;
    $('home-level').textContent = pl > MAX_LEVELS ? pl + ' (Master)' : pl;
    if (!G) return;
    $('level-label').textContent = G.mode === 'daily' ? 'DAILY' : G.mode === 'endless' ? 'MASTER ' + G.level : 'LEVEL ' + G.level;
    $('chapter-label').textContent = G.mode === 'daily' ? 'DAILY CROSSWORD · ' + G.lv.date : LV.CHAPTERS[G.lv.chapter].toUpperCase();
    var mp = $('mode-pill');
    mp.textContent = G.mode === 'daily' ? 'DAILY' : G.mode === 'endless' ? 'ENDLESS' : 'CH. ' + (G.lv.chapter + 1);
    mp.className = 'mode-pill' + (G.mode === 'daily' ? ' daily' : G.mode === 'endless' ? ' endless' : '');
    var sc = solvedCount(), total = G.lv.words.length;
    $('words-label').textContent = 'Words ' + sc + '/' + total + '  ·  ' + G.lv.wheel.length + ' letters';
    $('streak-pill').textContent = 'Day Streak ' + (save.streak.count || 1);
    $('level-progress-fill').style.width = (sc / total * 100) + '%';
    var mult = clamp(G.combo, 1, 5);
    var cb = $('combo-badge');
    cb.classList.toggle('hidden', G.combo < 2);
    cb.textContent = 'x' + mult;
    cb.classList.toggle('hot', mult >= 4);
    $('side-words').textContent = sc + '/' + total;
    $('side-bonus').textContent = G.bonus.length;
    $('side-combo').textContent = 'x' + mult;
    $('side-streak').textContent = save.streak.count || 1;
    $('bonus-count').textContent = G.bonus.length;
    var ring = $('chest-ring-fill');
    ring.style.strokeDashoffset = String(131.9 * (1 - G.chest / CHEST_GOAL));
    $('btn-bonus').classList.toggle('full', G.chest >= CHEST_GOAL - 1);
    $('reveal-cost').textContent = sessionFreeReveals > 0 ? 'Free ' + sessionFreeReveals : '\u25B6 Ad';
    $('chest-cost').innerHTML = G.chestBoost ? 'Active' : '&#9654; Ad';
    $('boost-chest').classList.toggle('used', G.chestBoost);
  }

  function openBonus() {
    if (!G) return;
    audio.play('tap');
    var list = $('bonus-list');
    list.innerHTML = '';
    if (!G.bonus.length) {
      var e = document.createElement('div');
      e.className = 'go-sub';
      e.textContent = 'No bonus words yet. Try other real words from the wheel!';
      list.appendChild(e);
    }
    G.bonus.slice().sort().forEach(function (w) {
      var c = document.createElement('span');
      c.className = 'bonus-chip'; c.textContent = w;
      list.appendChild(c);
    });
    var remaining = Math.max(0, G.lv.bonus.length - G.bonus.length);
    for (var i = 0; i < Math.min(remaining, 3); i++) {
      var l = document.createElement('span');
      l.className = 'bonus-chip locked'; l.textContent = '? ? ?';
      list.appendChild(l);
    }
    $('bonus-desc').textContent = 'Found ' + G.bonus.length + ' of ' + G.lv.bonus.length + ' hidden bonus words in this puzzle.';
    $('chest-progress-fill').style.width = (G.chest / CHEST_GOAL * 100) + '%';
    $('bonus-progress-label').textContent = G.chest + ' / ' + CHEST_GOAL + ' to open the chest · ' + G.chestsOpened + ' opened · rewards ' + (G.chestBoost ? 50 : 25) + ' coins';
    showOverlay('bonus-overlay');
  }

  // ------------------------------------------------------------------ keyboard
  document.addEventListener('keydown', function (e) {
    if (!G || G.done || overlayOpen()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key;
    if (/^[a-zA-Z]$/.test(k)) {
      var L = k.toUpperCase();
      if (G.input !== 'tap' && G.input !== 'key') G.sel = [];
      // choose an unused wheel index with that letter
      var idx = -1;
      for (var i = 0; i < G.wheel.length; i++) if (G.wheel[i] === L && G.sel.indexOf(i) < 0) { idx = i; break; }
      G.input = 'tap';
      if (idx >= 0) selectLetter(idx);
      else { flashPreview('bad', currentWord() + L, 400); audio.play('bad'); }
      e.preventDefault();
    } else if (k === 'Backspace') {
      if (G.sel.length) { G.sel.pop(); audio.play('unletter', G.sel.length); updateSelectionVisual(); }
      e.preventDefault();
    } else if (k === 'Enter') {
      submit(); e.preventDefault();
    } else if (k === 'Escape') {
      clearSel();
    }
  });

  // ------------------------------------------------------------------ social + wiring
  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'word-forge',
      gameName: 'Word Forge',
      callsignPrefix: 'FORGE',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league', '#btn-home-friends'],
      dailyModifiers: ['Golden-hour crossword', 'Bonus word hunt', 'Combo streak challenge', 'Starlit library puzzle', 'Citadel master grid'],
      hooks: {
        startDaily: function (ch) { startDaily(ch); showToast('Daily Crossword ' + ch.date, 2200); },
        grantReward: function (r) { if (r && r.coins) { save.coins += r.coins; updateHud(); persist(); } },
        getShareScore: function () { return G ? G.score : 0; },
        playSound: function (name) { audio.play(name === 'rankUp' ? 'win' : 'tap'); }
      }
    });
  }

  function shareCurrentScore() {
    if (!social) return;
    social.shareChallenge(G ? G.score : 0, G && G.mode === 'daily' ? G.lv.date : undefined).then(function (r) {
      showToast(r.method === 'copied' ? 'Challenge link copied!' : r.method === 'failed' ? 'Could not share' : 'Challenge shared!');
    });
  }

  function syncSettingsUI() {
    [['toggle-sound', save.settings.sound], ['toggle-haptics', save.settings.haptics]].forEach(function (p) {
      var b = $(p[0]); b.classList.toggle('on', p[1]); b.textContent = p[1] ? 'ON' : 'OFF'; b.setAttribute('aria-pressed', p[1] ? 'true' : 'false');
    });
  }

  function restartCurrent() {
    if (!G) return;
    delete save.runs[G.key]; persist();
    if (G.mode === 'daily' && activeDaily) { var ch = activeDaily; var lv = LV.dailyFor(ch.date); beginRun(lv, 'daily', 0, runKey('daily', 0, ch.date)); }
    else startLevel(G.level);
  }

  function wireEvents() {
    $('btn-home').onclick = function () { audio.play('tap'); persistRun(); updateHud(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () { audio.play('tap'); startLevel(save.current || save.level); };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettingsUI(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('btn-settings-menu').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); persistRun(); updateHud(); showOverlay('home-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; audio.setEnabled(save.settings.sound); syncSettingsUI(); persist(); if (save.settings.sound) audio.play('tap'); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettingsUI(); persist(); if (save.settings.haptics) haptic(15); };
    $('btn-restart-level').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); restartCurrent(); };
    $('btn-privacy').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (ads) ads.showPrivacyOptions(); };

    $('btn-shuffle').onclick = shuffleWheel;
    $('btn-bonus').onclick = openBonus;
    $('btn-bonus-close').onclick = function () { audio.play('tap'); hideOverlay('bonus-overlay'); };
    $('preview-pill').onclick = function () { if (G && G.sel.length && G.input === 'tap') submit(); };
    document.querySelectorAll('[data-boost]').forEach(function (b) { b.addEventListener('click', function () { useBooster(b.getAttribute('data-boost')); }); });

    $('btn-next-level').onclick = goNextLevel;
    $('btn-double-coins').onclick = function () {
      if (doubled) return;
      rewarded('double_level_coins', '2x Level Coins', function () { doubled = true; save.coins += winCoins; persist(); $('win-coins').textContent = '+' + (winCoins * 2); $('btn-double-coins').classList.add('hidden'); audio.play('coin'); updateHud(); });
    };
    $('btn-daily-retry').onclick = function () {
      rewarded('daily_retry', 'Daily Retry', function () {
        hideOverlay('win-overlay');
        if (activeDaily) { var ch = activeDaily; delete save.runs[runKey('daily', 0, ch.date)]; startDaily(ch); }
      });
    };
    $('btn-win-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };
    $('btn-win-league').onclick = function () { audio.play('tap'); if (social) social.open('league'); };

    window.addEventListener('resize', function () { layout(); });
    if (window.ResizeObserver) { try { new ResizeObserver(function () { layout(); }).observe($('board-area')); } catch (e) {} }
    document.addEventListener('visibilitychange', function () { if (document.hidden) persistRun(); });
    document.addEventListener('pointerdown', function () { audio.unlock(); }, { once: true });
  }

  // QA hooks
  window.WordForge = {
    game: function () { return G; },
    save: function () { return save; },
    startLevel: startLevel,
    startDaily: startDaily,
    evaluate: evaluate,
    submitWord: function (w) { if (G) evaluate(String(w).toUpperCase()); },
    wheelPositions: function () {
      var r = svg.getBoundingClientRect();
      return W.pos.map(function (p, i) { return { i: i, letter: G.wheel[i], x: r.left + p.x * r.width / W.size, y: r.top + p.y * r.height / W.size }; });
    },
    layout: layout,
    levels: LV
  };

  async function boot() {
    loadSave();
    updateStreak();
    audio.setEnabled(save.settings.sound);
    wireEvents();
    initSocial();
    // preview board behind menu
    var resume = save.current || save.level;
    var lv = LV.get(resume);
    var mode = resume > MAX_LEVELS ? "endless" : "classic";
    beginRun(lv, mode, resume, runKey(mode, resume));
    showOverlay('home-overlay');
    updateHud();
    if (ads) {
      try { await ads.init(); } catch (e) {}
      try { await ads.showBanner(); } catch (e) {}
    }
    layout();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
