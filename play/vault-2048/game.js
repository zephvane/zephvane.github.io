/* Vault 2048 — Dual-Mode Chain Merge (Drop-Column 5x7 + Classic 4x4 swipe)
 * Rendering, input, progression, compliant AdMob hooks, SocialCompetitive.
 */
(function () {
  'use strict';
  var E = window.VaultEngine, COLS = E.COLS, ROWS = E.ROWS;
  var SAVE_KEY = 'vault2048Save_v1';
  var $ = function (id) { return document.getElementById(id); };
  var audio = window.VaultAudio;
  var canvas = $('game-canvas'), ctx = canvas.getContext('2d');

  // ------------------------------------------------------------ save
  function defaultSave() {
    return { coins: 0, runsCompleted: 0, mode: 'drop', drop: null, classic: null, daily: null,
      best: { drop: 0, classic: 0, daily: 0 }, top: { drop: 0, classic: 0, daily: 0 },
      streak: { last: '', count: 0 }, settings: { sound: true, haptics: true } };
  }
  var save = defaultSave();
  try { var raw = localStorage.getItem(SAVE_KEY); if (raw) { var p = JSON.parse(raw); save = Object.assign(defaultSave(), p); save.best = Object.assign(defaultSave().best, p.best); save.top = Object.assign(defaultSave().top, p.top); save.settings = Object.assign(defaultSave().settings, p.settings); save.streak = Object.assign(defaultSave().streak, p.streak); } } catch (e) {}
  function persist() {
    try {
      save.mode = mode === 'daily' ? save.mode : mode;
      save.drop = dropRuns.drop ? dropRuns.drop.meta() : save.drop;
      save.classic = classicRun ? classicRun.meta() : save.classic;
      save.daily = dropRuns.daily ? dropRuns.daily.meta() : save.daily;
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) {}
  }
  function updateStreak() {
    var today = E.utcDateStr();
    if (save.streak.last === today) return;
    var yest = E.utcDateStr(new Date(Date.parse(today + 'T00:00:00Z') - 86400000));
    save.streak.count = save.streak.last === yest ? Math.min(7, (save.streak.count || 0) + 1) : 1;
    if (save.streak.count > 7) save.streak.count = 1;
    save.streak.last = today;
  }

  // ------------------------------------------------------------ runs
  var mode = 'drop';           // 'drop' | 'classic' | 'daily'
  var dropRuns = { drop: null, daily: null };
  var classicRun = null;
  var social = null;

  function makeDropRun(kind, saved) {
    var daily = kind === 'daily';
    var seedDate = daily ? E.utcDateStr() : null;
    var rngState = null;
    var rng = daily ? E.mulberry32(E.dailySeed(seedDate)) : Math.random;
    var eng = new E.DropEngine({ rng: rng });
    var run = { kind: kind, eng: eng, undoLeft: 2, revived: false, doubled: false, history: [], runCoins: 0, over: false, dailyDate: seedDate };
    if (saved && saved.state && (!daily || saved.dailyDate === seedDate)) {
      eng.restore(saved.state);
      run.undoLeft = saved.undoLeft == null ? 2 : saved.undoLeft;
      run.revived = !!saved.revived; run.doubled = !!saved.doubled; run.runCoins = saved.runCoins || 0; run.over = !!eng.over;
    }
    run.meta = function () { return { state: eng.serialize(), undoLeft: run.undoLeft, revived: run.revived, doubled: run.doubled, runCoins: run.runCoins, dailyDate: seedDate }; };
    return run;
  }
  function makeClassicRun(saved) {
    var eng = new E.ClassicEngine({});
    var run = { kind: 'classic', eng: eng, undoLeft: 2, revived: false, doubled: false, history: [], runCoins: 0, over: false };
    if (saved && saved.state) {
      eng.restore(saved.state);
      run.undoLeft = saved.undoLeft == null ? 2 : saved.undoLeft;
      run.revived = !!saved.revived; run.doubled = !!saved.doubled; run.runCoins = saved.runCoins || 0; run.over = !!eng.over;
    }
    run.meta = function () { return { state: eng.serialize(), undoLeft: run.undoLeft, revived: run.revived, doubled: run.doubled, runCoins: run.runCoins }; };
    return run;
  }
  function cur() { return mode === 'classic' ? classicRun : dropRuns[mode]; }
  function isDrop() { return mode !== 'classic'; }
  function bestKey() { return mode; }

  // ------------------------------------------------------------ layout
  var V = { w: 0, h: 0, dpr: 1, cell: 0, gap: 0, bx: 0, by: 0, cols: COLS, rows: ROWS, launchY: 0, launchH: 0 };
  function resize() {
    var r = canvas.getBoundingClientRect();
    V.dpr = Math.min(3, window.devicePixelRatio || 1);
    V.w = r.width; V.h = r.height;
    canvas.width = Math.max(1, Math.round(r.width * V.dpr)); canvas.height = Math.max(1, Math.round(r.height * V.dpr));
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    layoutBoard();
  }
  function layoutBoard() {
    var pad = 8;
    if (isDrop()) {
      V.cols = COLS; V.rows = ROWS;
      var launchH = Math.max(46, Math.min(70, V.h * 0.1));
      var availH = V.h - launchH - pad * 2, availW = V.w - pad * 2;
      var cell = Math.min(availW / COLS, availH / ROWS);
      V.cell = cell; V.gap = cell * 0.08;
      var bw = cell * COLS, bh = cell * ROWS;
      V.bx = (V.w - bw) / 2; V.by = pad + Math.max(0, (availH - bh) / 2);
      V.launchH = launchH; V.launchY = V.by + bh + launchH / 2 + 2;
    } else {
      V.cols = 4; V.rows = 4;
      var side = Math.min(V.w - pad * 2, V.h - pad * 2);
      V.cell = side / 4; V.gap = V.cell * 0.06;
      V.bx = (V.w - side) / 2; V.by = (V.h - side) / 2;
    }
  }
  function cellRect(r, c) {
    var s = V.cell;
    return { x: V.bx + c * s, y: V.by + r * s, s: s };
  }
  function cellCenter(r, c) { var q = cellRect(r, c); return { x: q.x + q.s / 2, y: q.y + q.s / 2 }; }

  // ------------------------------------------------------------ cube rendering
  // tier palette: [top, mid, bottom, rim, text]
  var PAL = {
    2: ['#fbf6ea', '#e9dcc0', '#c9b48c', '#fff4d6', '#4a3a22'],
    4: ['#fff0b8', '#f3cf6a', '#c99a2e', '#fff6cc', '#4a3000'],
    8: ['#ffd08a', '#ff9a3c', '#d1601a', '#ffe0b0', '#ffffff'],
    16: ['#ff9d7a', '#f25a3c', '#b52a1c', '#ffc4ae', '#ffffff'],
    32: ['#ff8aa8', '#e83a68', '#9e1440', '#ffc0d0', '#ffffff'],
    64: ['#d79bff', '#9a48e0', '#5c1c9c', '#eccfff', '#ffffff'],
    128: ['#9fb4ff', '#5468e8', '#2a349c', '#cfd8ff', '#ffffff'],
    256: ['#8fd8ff', '#2f9be0', '#125a99', '#c8eeff', '#ffffff'],
    512: ['#8ff5e0', '#22bda6', '#0c7568', '#c8fff4', '#ffffff'],
    1024: ['#b8f58a', '#5cc437', '#2c7a18', '#e0ffc8', '#ffffff'],
    2048: ['#fff7c2', '#ffd23c', '#e08a08', '#ffffff', '#4a2a00'],
    4096: ['#ffffff', '#f1e6ff', '#b9a4e8', '#ffffff', '#2e1d55'],
    8192: ['#ffb3f0', '#d43cc0', '#7a1470', '#ffd8f8', '#ffffff']
  };
  function pal(v) { if (PAL[v]) return PAL[v]; return v > 8192 ? ['#ffe0a0', '#ff7a18', '#8a1a00', '#fff0c0', '#ffffff'] : PAL[2]; }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function drawCube(c, x, y, s, v, o) {
    o = o || {};
    if (!v) return;
    var p = pal(v), sc = o.scale == null ? 1 : o.scale;
    var inset = s * 0.06, w = s - inset * 2;
    c.save();
    c.translate(x + s / 2, y + s / 2); c.scale(sc, sc); c.translate(-s / 2, -s / 2);
    if (o.alpha != null) c.globalAlpha = o.alpha;
    var rad = w * 0.18;
    // drop shadow / glow rim
    c.save();
    c.shadowColor = p[3]; c.shadowBlur = s * (v >= 512 ? 0.32 : 0.16);
    c.fillStyle = p[2]; rr(c, inset, inset + s * 0.03, w, w, rad); c.fill();
    c.restore();
    // body gradient
    var g = c.createLinearGradient(0, inset, 0, inset + w);
    g.addColorStop(0, p[0]); g.addColorStop(0.5, p[1]); g.addColorStop(1, p[2]);
    rr(c, inset, inset, w, w, rad); c.fillStyle = g; c.fill();
    // bevel: inner lighter top edge, darker bottom edge
    c.save(); rr(c, inset, inset, w, w, rad); c.clip();
    var facet = c.createLinearGradient(inset, inset, inset + w, inset + w);
    facet.addColorStop(0, 'rgba(255,255,255,0.22)'); facet.addColorStop(0.5, 'rgba(255,255,255,0)'); facet.addColorStop(1, 'rgba(0,0,0,0.18)');
    c.fillStyle = facet; c.fillRect(inset, inset, w, w);
    // gem facet lines
    c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = Math.max(1, s * 0.018);
    c.beginPath(); c.moveTo(inset + w * 0.18, inset); c.lineTo(inset, inset + w * 0.18); c.moveTo(inset + w * 0.82, inset + w); c.lineTo(inset + w, inset + w * 0.82); c.stroke();
    // glossy highlight
    var gl = c.createLinearGradient(0, inset, 0, inset + w * 0.45);
    gl.addColorStop(0, 'rgba(255,255,255,0.62)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gl; c.beginPath(); c.ellipse(inset + w * 0.5, inset + w * 0.2, w * 0.4, w * 0.17, 0, 0, Math.PI * 2); c.fill();
    c.restore();
    // rim
    rr(c, inset + 1, inset + 1, w - 2, w - 2, rad); c.lineWidth = Math.max(1.2, s * 0.035); c.strokeStyle = p[3]; c.globalAlpha *= 0.85; c.stroke();
    c.globalAlpha = o.alpha != null ? o.alpha : 1;
    rr(c, inset + s * 0.035, inset + s * 0.035, w - s * 0.07, w - s * 0.07, rad * 0.85); c.lineWidth = Math.max(0.8, s * 0.012); c.strokeStyle = 'rgba(0,0,0,0.28)'; c.stroke();
    // number
    var txt = String(v), fs = w * (txt.length <= 2 ? 0.46 : txt.length === 3 ? 0.38 : txt.length === 4 ? 0.3 : 0.24);
    c.font = '900 ' + fs.toFixed(1) + 'px -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillText(txt, s / 2, s / 2 + s * 0.035);
    c.fillStyle = p[4]; c.fillText(txt, s / 2, s / 2 + s * 0.01);
    if (o.mark) { c.strokeStyle = o.mark; c.lineWidth = s * 0.06; rr(c, inset, inset, w, w, rad); c.stroke(); }
    c.restore();
  }

  // ------------------------------------------------------------ animation state
  var anim = { busy: false, fly: null, movers: [], hide: {}, pops: [], shocks: [], coins: [], shake: 0, slides: [], spawn: null, t: 0 };
  var guide = { active: false, col: -1 };
  var tool = null; // {kind:'hammer'} | {kind:'swap', first:null}
  var fx = { flash: 0 };
  function key(r, c) { return r + ',' + c; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }

  function tween(dur, step, done) {
    var start = performance.now();
    function frame(now) {
      var t = Math.min(1, (now - start) / dur);
      step(t);
      if (t < 1) requestAnimationFrame(frame); else if (done) done();
    }
    requestAnimationFrame(frame);
  }
  function wait(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  function haptic(ms) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }

  function shock(r, c, v, big) {
    var p = cellCenter(r, c);
    anim.shocks.push({ x: p.x, y: p.y, r0: V.cell * 0.3, r1: V.cell * (big ? 2.2 : 1.3), t: 0, color: pal(v)[3], life: big ? 520 : 360 });
  }
  function popup(r, c, text, color) {
    var p = cellCenter(r, c);
    anim.pops.push({ x: p.x, y: p.y, text: text, t: 0, color: color || '#ffe6a0' });
  }
  function coinShower() {
    for (var i = 0; i < 26; i++) anim.coins.push({ x: V.w * (0.2 + Math.random() * 0.6), y: V.h * 0.35, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 320 - 80, t: 0, rot: Math.random() * 6 });
  }

  // ------------------------------------------------------------ drop mode play
  async function playDropEvents(events, instant) {
    var grid = cur().eng.grid;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'merge') {
        var chain = ev.chain;
        if (!instant) {
          audio.play('merge', { chain: chain, tier: E.log2(ev.from), count: ev.count });
          haptic(chain > 1 ? 25 : 15);
          var tgt = cellCenter(ev.r, ev.c);
          anim.movers = ev.sources.map(function (s) { return { v: s.v, fr: s.r, fc: s.c, x1: tgt.x, y1: tgt.y, t: 0 }; });
          ev.sources.forEach(function (s) { anim.hide[key(s.r, s.c)] = 1; });
          await new Promise(function (res) { tween(120, function (t) { anim.movers.forEach(function (m) { m.t = t; }); }, res); });
          anim.movers = [];
          ev.sources.forEach(function (s) { delete anim.hide[key(s.r, s.c)]; });
          anim.hide[key(ev.r, ev.c)] = { pop: 0, v: ev.value };
          shock(ev.r, ev.c, ev.value, ev.count >= 3);
          popup(ev.r, ev.c, '+' + ev.gained + (chain >= 2 ? '  CHAIN ×' + Math.min(chain, 6) + '!' : ev.count >= 3 ? '  ' + ev.count + '-WAY!' : ''), chain >= 2 ? '#ffd36b' : '#fff4d6');
          if (chain >= 2) showCombo(chain);
          anim.shake = Math.min(10, 3 + chain * 1.5 + (ev.count >= 3 ? 2 : 0));
          await new Promise(function (res) { tween(170, function (t) { var h = anim.hide[key(ev.r, ev.c)]; if (h && h.pop !== undefined) h.pop = t; }, res); });
          delete anim.hide[key(ev.r, ev.c)];
        }
      } else if (ev.type === 'fall') {
        if (!instant) {
          ev.moves.forEach(function (m) { anim.hide[key(m.to, m.c)] = 1; });
          anim.movers = ev.moves.map(function (m) { var a = cellCenter(m.from, m.c), b = cellCenter(m.to, m.c); return { v: m.v, ax: a.x, ay: a.y, bx: b.x, by: b.y, fall: true, t: 0 }; });
          await new Promise(function (res) { tween(150, function (t) { anim.movers.forEach(function (m) { m.t = t; }); }, res); });
          anim.movers = [];
          ev.moves.forEach(function (m) { delete anim.hide[key(m.to, m.c)]; });
          audio.play('clack');
        }
      } else if (ev.type === 'milestone') {
        save.coins += ev.coins;
        if (!instant) {
          audio.play('gong'); audio.play('coins'); haptic([30, 40, 30]);
          ev.removed.forEach(function (p) { shock(p.r, p.c, p.v, false); });
          coinShower(); fx.flash = 1;
          showToast('VAULT UNLOCKED ' + ev.at + '! All ' + ev.removedTier + 's cleared · +' + ev.coins + ' coins');
          await wait(650);
        }
      } else if (ev.type === 'smash') {
        if (!instant) { audio.play('smash'); shock(ev.r, ev.c, ev.v, true); haptic(30); await wait(160); }
      } else if (ev.type === 'revive') {
        if (!instant) { ev.removed.forEach(function (p) { shock(p.r, p.c, p.v, false); }); audio.play('smash'); await wait(220); }
      }
    }
  }

  async function dropInto(col) {
    var run = cur();
    if (!isDrop() || anim.busy || run.over || tool) return;
    if (run.eng.isColumnFull(col)) { audio.play('invalid'); showToast('Column full!'); return; }
    anim.busy = true;
    var snapshot = run.eng.serialize();
    var v = run.eng.current;
    var row = run.eng.landingRow(col);
    audio.play('shoot');
    // shoot from launcher upward into the column
    var start = { x: V.bx + col * V.cell + V.cell / 2, y: V.launchY };
    var end = cellCenter(row, col);
    anim.fly = { v: v, x: start.x, y: start.y, t: 0 };
    anim.hideLauncher = true;
    await new Promise(function (res) {
      tween(Math.max(140, 90 + (ROWS - row) * 22), function (t) { var e = easeOut(t); anim.fly.x = start.x; anim.fly.y = start.y + (end.y - start.y) * e; }, res);
    });
    anim.fly = null; anim.hideLauncher = false;
    audio.play('clack'); haptic(10);
    var res = run.eng.drop(col);
    run.history.push(snapshot); if (run.history.length > 5) run.history.shift();
    updateHud();
    await playDropEvents(res.events);
    anim.busy = false;
    afterMove(run, res.chain);
  }

  function afterMove(run, chain) {
    var k = bestKey();
    if (run.eng.score > save.best[k]) save.best[k] = run.eng.score;
    if (run.eng.highest > save.top[k]) save.top[k] = run.eng.highest;
    updateHud(); persist();
    if (run.eng.over) endRun(run);
  }

  // ------------------------------------------------------------ classic play
  async function classicMove(dir) {
    var run = classicRun;
    if (mode !== 'classic' || anim.busy || run.over || tool) return;
    var snapshot = run.eng.serialize();
    var res = run.eng.move(dir);
    if (!res.moved) { audio.play('invalid'); return; }
    anim.busy = true;
    run.history.push(snapshot); if (run.history.length > 5) run.history.shift();
    audio.play('clack', { slide: true }); haptic(8);
    anim.slides = res.moves; anim.slideT = 0;
    anim.pendingSpawn = res.spawned;
    await new Promise(function (done) { tween(110, function (t) { anim.slideT = t; }, done); });
    anim.slides = [];
    if (res.merges.length) {
      audio.play('merge', { chain: Math.min(4, res.merges.length), tier: E.log2(res.merges[0].value) });
      res.merges.forEach(function (m) {
        shock(m.r, m.c, m.value, m.value >= 512);
        if (m.value >= 128) popup(m.r, m.c, '+' + m.value, '#fff4d6');
        anim.hide[key(m.r, m.c)] = { pop: 0, v: m.value };
      });
      if (res.merges.length >= 2) showCombo(res.merges.length + 1);
      var big = res.merges.some(function (m) { return m.value >= 512 && m.value <= 4096 && [512, 1024, 2048, 4096].indexOf(m.value) >= 0; });
      if (big) { audio.play('gong'); coinShower(); fx.flash = 1; }
      anim.spawnT = 0;
      await new Promise(function (done) { tween(150, function (t) { res.merges.forEach(function (m) { var h = anim.hide[key(m.r, m.c)]; if (h) h.pop = t; }); anim.spawnT = t; }, done); });
      res.merges.forEach(function (m) { delete anim.hide[key(m.r, m.c)]; });
    } else {
      anim.spawnT = 0;
      await new Promise(function (done) { tween(90, function (t) { anim.spawnT = t; }, done); });
    }
    anim.pendingSpawn = null;
    anim.busy = false;
    updateHud();
    afterMove(run, 0);
  }

  // ------------------------------------------------------------ run end / ads
  var ads = window.AdManager;
  function runCoinsFor(run) { return Math.max(5, Math.floor(run.eng.score / 150)); }
  async function endRun(run) {
    if (run.over) return;
    run.over = true;
    save.runsCompleted++;
    run.runCoins = runCoinsFor(run);
    save.coins += run.runCoins;
    audio.play('gameover');
    if (social) {
      try { social.reportScore({ score: run.eng.score, mode: mode, points: Math.round(run.eng.score / 10) }); if (mode === 'daily') social.completeDaily(run.eng.score); } catch (e) {}
    }
    persist(); updateHud();
    var isDaily = mode === 'daily';
    $('go-mode-label').textContent = isDaily ? 'DAILY VAULT ' + run.dailyDate : mode === 'classic' ? 'CLASSIC RUN ENDED' : 'DROP RUN ENDED';
    $('go-title').textContent = mode === 'classic' ? 'No Moves Left' : 'The Vault Is Full';
    $('go-score').textContent = run.eng.score;
    $('go-sub').textContent = 'Best: ' + save.best[bestKey()] + ' · Top Cube ' + run.eng.highest + ' · ' + run.eng.moves + ' moves';
    $('go-coins-earned').textContent = '+' + run.runCoins;
    $('btn-double-coins').disabled = false; $('btn-double-coins').textContent = '▶ 2× Coins (Ad)';
    $('revive-sub').textContent = mode === 'classic' ? 'Removes the lowest cubes' : 'Clears the top 2 rows';
    $('btn-revive').classList.toggle('hidden', run.revived);
    $('btn-daily-retry').classList.toggle('hidden', !isDaily);
    showOverlay('game-over-overlay');
    run.interstitialPending = true;
  }
  async function maybeInterstitial(run) {
    if (!run || !run.interstitialPending) return;
    run.interstitialPending = false;
    try { await ads.maybeShowInterstitial({ placement: 'game_over', completedRuns: save.runsCompleted }); } catch (e) {}
  }
  async function rewarded(placement, label) {
    try { var r = await ads.showRewarded(placement, label); return !!(r && r.rewarded); } catch (e) { return false; }
  }

  function restartRun(kind) {
    if (kind === 'classic') { classicRun = makeClassicRun(null); }
    else dropRuns[kind] = makeDropRun(kind, null);
    if (cur()) cur().over = false;
    tool = null; setToolBanner();
    hideOverlay('game-over-overlay');
    layoutBoard(); updateHud(); persist();
  }

  // ------------------------------------------------------------ boosters
  function setToolBanner() {
    var b = $('tool-banner');
    b.classList.toggle('hidden', !tool);
    if (tool) $('tool-banner-text').textContent = tool.kind === 'hammer' ? 'Hammer: tap a cube to smash' : tool.first ? 'Swap: tap the second cube' : 'Swap: tap the first cube';
    document.querySelectorAll('[data-boost]').forEach(function (el) { el.classList.toggle('armed', !!tool && el.getAttribute('data-boost') === tool.kind); });
  }
  async function useBooster(kind) {
    var run = cur();
    if (anim.busy) return;
    audio.unlock(); audio.play('tap');
    if (tool && tool.kind === kind) { tool = null; setToolBanner(); return; }
    if (run.over) { showToast('Start a new run first'); return; }
    if (kind === 'undo') return undo(run);
    if (kind === 'hammer' || kind === 'swap') {
      var ok = await rewarded(kind, kind === 'hammer' ? 'Hammer Smash' : 'Swap Two Cubes');
      if (!ok) { showToast('Ad not completed — no booster used'); return; }
      tool = { kind: kind, first: null };
      setToolBanner();
    }
  }
  async function undo(run) {
    if (!run.history.length) { showToast('Nothing to undo yet'); return; }
    if (run.undoLeft <= 0) {
      var ok = await rewarded('undo', 'Undo Move');
      if (!ok) { showToast('Ad not completed'); return; }
    } else run.undoLeft--;
    run.eng.restore(run.history.pop());
    run.over = false;
    audio.play('undo');
    updateHud(); persist();
  }
  function cellFromPoint(x, y) {
    var c = Math.floor((x - V.bx) / V.cell), r = Math.floor((y - V.by) / V.cell);
    if (c < 0 || r < 0 || c >= V.cols || r >= V.rows) return null;
    return { r: r, c: c };
  }
  async function applyTool(cell) {
    var run = cur(), g = run.eng.grid;
    if (!g[cell.r][cell.c]) { audio.play('invalid'); return; }
    if (tool.kind === 'hammer') {
      anim.busy = true;
      var snapshot = run.eng.serialize();
      var res = run.eng.hammer(cell.r, cell.c);
      run.history.push(snapshot);
      tool = null; setToolBanner();
      await playDropEvents(res.events && isDrop() ? res.events : [{ type: 'smash', r: cell.r, c: cell.c, v: snapshot.grid[cell.r][cell.c] }]);
      if (!isDrop()) { audio.play('smash'); shock(cell.r, cell.c, 8, true); }
      anim.busy = false;
      updateHud(); persist();
    } else if (tool.kind === 'swap') {
      if (!tool.first) { tool.first = cell; audio.play('tap'); setToolBanner(); return; }
      if (tool.first.r === cell.r && tool.first.c === cell.c) { tool.first = null; setToolBanner(); return; }
      var a = tool.first, b = cell;
      if (g[a.r][a.c] === g[b.r][b.c]) { showToast('Pick two different cubes'); audio.play('invalid'); return; }
      anim.busy = true;
      var snap = run.eng.serialize();
      var r2 = run.eng.swap(a, b);
      run.history.push(snap);
      tool = null; setToolBanner();
      audio.play('swap');
      if (isDrop()) await playDropEvents(r2.events.filter(function (e) { return e.type !== 'swap'; }));
      anim.busy = false;
      updateHud(); persist();
    }
  }

  async function revive() {
    var run = cur();
    if (!run.over || run.revived) return;
    var ok = await rewarded('revive', 'Second Chance Revive');
    if (!ok) { showToast('Ad not completed'); return; }
    run.revived = true;
    var res = run.eng.revive();
    run.over = false; run.interstitialPending = false;
    hideOverlay('game-over-overlay');
    anim.busy = true;
    if (isDrop()) await playDropEvents(res.events); else { (res.removed || []).forEach(function (p) { shock(p.r, p.c, p.v, false); }); audio.play('smash'); await wait(200); }
    anim.busy = false;
    audio.play('fanfare');
    updateHud(); persist();
    if (run.eng.over) endRun(run);
  }
  async function doubleCoins() {
    var run = cur();
    if (run.doubled) return;
    var ok = await rewarded('double_coins', '2× Run Coins');
    if (!ok) { showToast('Ad not completed'); return; }
    run.doubled = true; save.coins += run.runCoins;
    $('btn-double-coins').disabled = true; $('btn-double-coins').textContent = 'Doubled ✓';
    audio.play('coins'); updateHud(); persist();
  }
  async function dailyRetry() {
    var run = dropRuns.daily;
    var ok = await rewarded('daily_retry', 'Daily Retry');
    if (!ok) { showToast('Ad not completed'); return; }
    await maybeInterstitial(run);
    restartRun('daily');
  }

  // ------------------------------------------------------------ HUD
  var toastTimer = null;
  function showToast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 1900);
  }
  var comboTimer = null;
  function showCombo(n) {
    var b = $('combo-badge'); b.textContent = 'CHAIN ×' + Math.min(n, 6); b.classList.remove('hidden');
    clearTimeout(comboTimer); comboTimer = setTimeout(function () { b.classList.add('hidden'); }, 1600);
  }
  function nextMilestone(eng) {
    var list = [512, 1024, 2048, 4096, 8192];
    for (var i = 0; i < list.length; i++) if (eng.highest < list[i]) return { prev: i ? list[i - 1] : 0, next: list[i] };
    return { prev: 8192, next: 16384 };
  }
  function updateHud() {
    var run = cur(), eng = run.eng;
    $('score-value').textContent = eng.score;
    $('best-value').textContent = save.best[bestKey()];
    $('coin-count').textContent = save.coins;
    $('streak-pill').textContent = 'Day Streak ' + (save.streak.count || 1) + '/7';
    var pill = $('mode-pill');
    pill.textContent = mode === 'daily' ? 'DAILY SEED' : mode === 'classic' ? 'CLASSIC · 4×4' : 'DROP · 5×7';
    pill.classList.toggle('daily', mode === 'daily');
    var nm = nextMilestone(eng);
    if (isDrop()) {
      $('milestone-label').textContent = nm.next <= 4096 ? 'Next Vault: ' + nm.next : 'Top Cube: ' + eng.highest;
      var prog = Math.max(0, Math.min(1, (E.log2(Math.max(2, eng.highest)) - E.log2(Math.max(2, nm.prev))) / (E.log2(nm.next) - E.log2(Math.max(2, nm.prev)))));
      if (!eng.highest) prog = 0;
      $('milestone-fill').style.width = (prog * 100).toFixed(1) + '%';
    } else {
      $('milestone-label').textContent = 'Top Cube: ' + (eng.highest || 0) + ' · Goal 2048';
      $('milestone-fill').style.width = (Math.min(1, E.log2(Math.max(2, eng.highest || 2)) / 11) * 100).toFixed(1) + '%';
    }
    document.querySelectorAll('.mode-tab').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-mode') === (mode === 'daily' ? 'drop' : mode)); });
    $('side-score').textContent = eng.score; $('side-best').textContent = save.best[bestKey()];
    $('side-top').textContent = eng.highest || 0; $('side-coins').textContent = save.coins;
    $('side-next-box').classList.toggle('classic-mode', !isDrop());
    drawSidePreviews();
    document.querySelectorAll('[data-cost="undo"]').forEach(function (el) { el.textContent = run.undoLeft > 0 ? run.undoLeft + ' Free' : '▶ Ad'; });
    $('home-best-drop').textContent = save.best.drop; $('home-best-classic').textContent = save.best.classic; $('home-coins').textContent = save.coins;
    $('settings-milestones').textContent = dropRuns.drop && dropRuns.drop.eng.milestones.length ? dropRuns.drop.eng.milestones.join(', ') : 'None yet';
  }
  function drawSidePreviews() {
    [['side-now', 0], ['side-next', 1]].forEach(function (p) {
      var cv = $(p[0]); if (!cv) return;
      var c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
      if (!isDrop()) { drawCube(c, 0, 0, cv.width, cur().eng.highest || 2, {}); return; }
      var eng = cur().eng;
      drawCube(c, 0, 0, cv.width, p[1] ? eng.next : eng.current, {});
    });
  }

  // ------------------------------------------------------------ render loop
  var lastT = performance.now();
  function render(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    ctx.clearRect(0, 0, V.w, V.h);
    ctx.save();
    if (anim.shake > 0.2) { ctx.translate((Math.random() - 0.5) * anim.shake, (Math.random() - 0.5) * anim.shake); anim.shake *= 0.86; } else anim.shake = 0;
    if (isDrop()) drawDrop(); else drawClassic();
    drawEffects(dt);
    ctx.restore();
    if (fx.flash > 0) { ctx.fillStyle = 'rgba(255, 226, 140,' + (fx.flash * 0.22).toFixed(3) + ')'; ctx.fillRect(0, 0, V.w, V.h); fx.flash = Math.max(0, fx.flash - dt * 1.8); }
    requestAnimationFrame(render);
  }
  function drawBoardFrame(cols, rows) {
    var bw = cols * V.cell, bh = rows * V.cell, pad = V.cell * 0.07;
    ctx.save();
    ctx.shadowColor = 'rgba(245, 196, 81, 0.35)'; ctx.shadowBlur = 18;
    rr(ctx, V.bx - pad, V.by - pad, bw + pad * 2, bh + pad * 2, V.cell * 0.18);
    var g = ctx.createLinearGradient(0, V.by, 0, V.by + bh);
    g.addColorStop(0, 'rgba(26, 20, 34, 0.88)'); g.addColorStop(1, 'rgba(10, 8, 14, 0.92)');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(245, 196, 81, 0.55)'; ctx.stroke();
    ctx.restore();
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var q = cellRect(r, c), ins = V.cell * 0.06;
      rr(ctx, q.x + ins, q.y + ins, q.s - ins * 2, q.s - ins * 2, (q.s - ins * 2) * 0.18);
      ctx.fillStyle = 'rgba(255, 226, 160, 0.045)'; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(245, 196, 81, 0.10)'; ctx.stroke();
    }
  }
  function drawHiddenAware(grid, rows, cols) {
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var v = grid[r][c]; if (!v) continue;
      var h = anim.hide[key(r, c)];
      var q = cellRect(r, c);
      if (h === 1) continue;
      if (h && h.pop !== undefined) { drawCube(ctx, q.x, q.y, q.s, h.v, { scale: 1 + 0.22 * Math.sin(Math.PI * Math.min(1, h.pop)) * (1 - h.pop * 0.3) }); continue; }
      drawCube(ctx, q.x, q.y, q.s, v, {});
    }
  }
  function drawMovers() {
    anim.movers.forEach(function (m) {
      var x, y;
      if (m.fall) { var t = m.t * m.t; x = m.ax + (m.bx - m.ax) * t; y = m.ay + (m.by - m.ay) * t; }
      else { var e = easeOut(m.t); var a = cellCenter(m.fr, m.fc); x = a.x + (m.x1 - a.x) * e; y = a.y + (m.y1 - a.y) * e; }
      drawCube(ctx, x - V.cell / 2, y - V.cell / 2, V.cell, m.v, { scale: m.fall ? 1 : 1 - 0.25 * m.t });
    });
  }
  function drawDrop() {
    var run = cur(), eng = run.eng;
    // danger line under top row
    drawBoardFrame(COLS, ROWS);
    // guide
    if (guide.active && guide.col >= 0 && !anim.busy && !run.over) {
      var x = V.bx + guide.col * V.cell;
      var lr = eng.landingRow(guide.col);
      var grd = ctx.createLinearGradient(0, V.by, 0, V.by + ROWS * V.cell);
      grd.addColorStop(0, 'rgba(127, 227, 255, 0.05)'); grd.addColorStop(1, lr < 0 ? 'rgba(255, 90, 70, 0.35)' : 'rgba(127, 227, 255, 0.32)');
      ctx.fillStyle = grd; rr(ctx, x + 2, V.by + 2, V.cell - 4, ROWS * V.cell - 4, V.cell * 0.15); ctx.fill();
      ctx.strokeStyle = lr < 0 ? 'rgba(255, 110, 90, 0.8)' : 'rgba(150, 235, 255, 0.85)'; ctx.lineWidth = 2; ctx.stroke();
      if (lr >= 0) { var q = cellRect(lr, guide.col); drawCube(ctx, q.x, q.y, q.s, eng.current, { alpha: 0.38 }); }
    }
    drawHiddenAware(eng.grid, ROWS, COLS);
    drawMovers();
    if (anim.fly) {
      // trail
      ctx.save(); ctx.globalAlpha = 0.35;
      for (var i = 1; i <= 4; i++) drawCube(ctx, anim.fly.x - V.cell / 2, anim.fly.y - V.cell / 2 + i * V.cell * 0.22, V.cell, anim.fly.v, { alpha: 0.3 / i });
      ctx.restore();
      drawCube(ctx, anim.fly.x - V.cell / 2, anim.fly.y - V.cell / 2, V.cell, anim.fly.v, {});
    }
    // launcher at bottom: current + next
    var ly = V.launchY, cs = Math.min(V.cell * 0.86, V.launchH * 0.95);
    var cx = V.w / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 12, 0.55)';
    rr(ctx, cx - cs * 1.7, ly - cs * 0.62, cs * 3.4, cs * 1.24, cs * 0.3); ctx.fill();
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
    if (!anim.hideLauncher) {
      // glow ring under current
      ctx.save(); ctx.shadowColor = 'rgba(255, 220, 130, 0.8)'; ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255, 226, 150, 0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx - cs * 0.55, ly + cs * 0.5, cs * 0.5, cs * 0.12, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      drawCube(ctx, cx - cs * 0.55 - cs / 2, ly - cs / 2, cs, eng.current, {});
    }
    var ns = cs * 0.66;
    drawCube(ctx, cx + cs * 0.75 - ns / 2, ly - ns / 2 + cs * 0.08, ns, eng.next, { alpha: 0.9 });
    ctx.fillStyle = 'rgba(255, 230, 160, 0.8)'; ctx.font = '800 ' + Math.max(8, ns * 0.2).toFixed(0) + 'px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NEXT', cx + cs * 0.75, ly + cs * 0.62);
  }
  function drawClassic() {
    var eng = classicRun.eng;
    drawBoardFrame(4, 4);
    if (anim.slides.length) {
      var t = easeOut(anim.slideT || 0);
      anim.slides.forEach(function (m) {
        var a = cellRect(m.fr, m.fc), b = cellRect(m.tr, m.tc);
        drawCube(ctx, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.s, m.v, {});
      });
    } else {
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
        var v = eng.grid[r][c]; if (!v) continue;
        var q = cellRect(r, c), h = anim.hide[key(r, c)];
        var sp = anim.pendingSpawn;
        if (sp && sp.r === r && sp.c === c) { drawCube(ctx, q.x, q.y, q.s, v, { scale: 0.2 + 0.8 * easeOutBack(anim.spawnT || 0) }); continue; }
        if (h && h.pop !== undefined) { drawCube(ctx, q.x, q.y, q.s, h.v, { scale: 1 + 0.18 * Math.sin(Math.PI * Math.min(1, h.pop)) }); continue; }
        drawCube(ctx, q.x, q.y, q.s, v, {});
      }
    }
    // swap selection marker
    if (tool && tool.first) { var s = cellRect(tool.first.r, tool.first.c); drawCube(ctx, s.x, s.y, s.s, eng.grid[tool.first.r][tool.first.c], { mark: '#7fe3ff' }); }
  }
  function drawEffects(dt) {
    anim.shocks = anim.shocks.filter(function (s) {
      s.t += dt * 1000 / s.life;
      if (s.t >= 1) return false;
      var r = s.r0 + (s.r1 - s.r0) * easeOut(s.t);
      ctx.save(); ctx.globalAlpha = 1 - s.t; ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(1.5, V.cell * 0.08 * (1 - s.t));
      ctx.shadowColor = s.color; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = (1 - s.t) * 0.5; ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.7, 0, Math.PI * 2); ctx.stroke();
      // spark rays
      for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4 + s.t; ctx.beginPath(); ctx.moveTo(s.x + Math.cos(a) * r * 0.85, s.y + Math.sin(a) * r * 0.85); ctx.lineTo(s.x + Math.cos(a) * r * 1.1, s.y + Math.sin(a) * r * 1.1); ctx.stroke(); }
      ctx.restore();
      return true;
    });
    anim.pops = anim.pops.filter(function (p) {
      p.t += dt / 0.95;
      if (p.t >= 1) return false;
      ctx.save(); ctx.globalAlpha = p.t < 0.7 ? 1 : 1 - (p.t - 0.7) / 0.3;
      var fs = Math.max(13, V.cell * 0.3);
      ctx.font = '900 ' + fs.toFixed(0) + 'px -apple-system, "Segoe UI", Roboto, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var y = p.y - V.cell * (0.2 + p.t * 0.9);
      var half = ctx.measureText(p.text).width / 2 + 4;
      var px = Math.max(half, Math.min(V.w - half, p.x));
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.strokeText(p.text, px, y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, px, y);
      ctx.restore();
      return true;
    });
    anim.coins = anim.coins.filter(function (c) {
      c.t += dt; if (c.t > 1.6) return false;
      c.vy += 520 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += dt * 8;
      var s = Math.max(5, V.cell * 0.16);
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(Math.abs(Math.cos(c.rot)) * 0.8 + 0.2, 1);
      ctx.globalAlpha = Math.min(1, (1.6 - c.t) * 2);
      var g = ctx.createRadialGradient(-s * 0.3, -s * 0.3, s * 0.1, 0, 0, s);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(0.6, '#f5c451'); g.addColorStop(1, '#a86a10');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7a4a06'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
      return true;
    });
  }

  // ------------------------------------------------------------ input
  function localPoint(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function colFromX(x) { return Math.max(0, Math.min(COLS - 1, Math.floor((x - V.bx) / V.cell))); }
  var ptr = null;
  canvas.addEventListener('pointerdown', function (e) {
    audio.unlock();
    var p = localPoint(e);
    ptr = { x: p.x, y: p.y, t: Date.now(), id: e.pointerId };
    if (tool) return;
    if (isDrop()) { guide.active = true; guide.col = colFromX(p.x); }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!ptr || tool || !isDrop()) return;
    var p = localPoint(e);
    guide.col = colFromX(p.x);
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!ptr) return;
    var p = localPoint(e), dx = p.x - ptr.x, dy = p.y - ptr.y;
    var start = ptr; ptr = null;
    if (tool) {
      var cell = cellFromPoint(p.x, p.y);
      if (cell) applyTool(cell);
      return;
    }
    if (isDrop()) {
      guide.active = false;
      if (Math.abs(dx) < 40 && Math.abs(dy) < 40 || Math.abs(dx) >= Math.abs(dy) || true) dropInto(colFromX(p.x));
      return;
    }
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) < 24) return;
    classicMove(ax > ay ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  canvas.addEventListener('pointercancel', function () { ptr = null; guide.active = false; });
  window.addEventListener('keydown', function (e) {
    var map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
    if (!$('home-overlay').classList.contains('hidden')) return;
    if (isDrop()) {
      if (/^[1-5]$/.test(e.key)) { dropInto(parseInt(e.key, 10) - 1); e.preventDefault(); }
      return;
    }
    if (map[e.key]) { classicMove(map[e.key]); e.preventDefault(); }
  });

  // ------------------------------------------------------------ overlays / modes
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function setMode(m) {
    if (anim.busy) return;
    mode = m; tool = null; setToolBanner();
    layoutBoard();
    var run = cur();
    updateHud(); persist();
    if (run.over || run.eng.over) { run.over = false; endRun(run); } else hideOverlay('game-over-overlay');
  }
  function buildRail() {
    var rail = $('rail-boosters'); rail.innerHTML = '';
    document.querySelectorAll('#boosters .booster').forEach(function (b) { rail.appendChild(b.cloneNode(true)); });
    document.querySelectorAll('[data-boost]').forEach(function (b) { b.addEventListener('click', function () { useBooster(b.getAttribute('data-boost')); }); });
  }
  function syncSettingsUI() {
    [['toggle-sound', save.settings.sound], ['toggle-haptics', save.settings.haptics]].forEach(function (p) {
      var el = $(p[0]); el.classList.toggle('on', p[1]); el.textContent = p[1] ? 'ON' : 'OFF'; el.setAttribute('aria-pressed', String(p[1]));
    });
    audio.setEnabled(save.settings.sound);
  }
  function startDaily() {
    hideOverlay('home-overlay');
    if (!dropRuns.daily || dropRuns.daily.dailyDate !== E.utcDateStr()) dropRuns.daily = makeDropRun('daily', save.daily);
    setMode('daily');
  }

  function wireUI() {
    $('btn-home').onclick = function () { audio.play('tap'); updateHud(); showOverlay('home-overlay'); };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettingsUI(); updateHud(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; syncSettingsUI(); persist(); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettingsUI(); persist(); };
    $('btn-privacy').onclick = function () { ads.showPrivacyOptions(); };
    $('btn-new-run').onclick = function () { hideOverlay('settings-overlay'); restartRun(mode); };
    $('btn-play-drop').onclick = async function () { audio.unlock(); hideOverlay('home-overlay'); setMode('drop'); };
    $('btn-play-classic').onclick = function () { audio.unlock(); hideOverlay('home-overlay'); setMode('classic'); };
    $('btn-home-daily').onclick = function () { audio.unlock(); startDaily(); };
    document.querySelectorAll('.mode-tab').forEach(function (b) {
      b.addEventListener('click', function () { audio.play('tap'); var m = b.getAttribute('data-mode'); if (mode === 'daily' && m === 'drop') return; setMode(m); });
    });
    $('btn-cancel-tool').onclick = function () { tool = null; setToolBanner(); };
    $('btn-revive').onclick = revive;
    $('btn-double-coins').onclick = doubleCoins;
    $('btn-daily-retry').onclick = dailyRetry;
    $('btn-play-again').onclick = async function () {
      var run = cur(), m = mode;
      hideOverlay('game-over-overlay');
      await maybeInterstitial(run);
      restartRun(m);
    };
    $('btn-go-share').onclick = shareScore;
    $('btn-go-league').onclick = function () { if (social) social.open('league'); };
    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  }
  function shareScore() {
    if (!social) return;
    social.shareChallenge(Math.max(1, cur().eng.score), mode === 'daily' ? dropRuns.daily.dailyDate : undefined).then(function (r) {
      showToast(r && r.method === 'copied' ? 'Challenge link copied!' : r && r.method === 'failed' ? 'Could not share' : 'Challenge shared!');
    }).catch(function () {});
  }
  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'vault-2048',
      gameName: 'Vault 2048',
      callsignPrefix: 'VAULT',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league', '#btn-home-friends'],
      dailyModifiers: ['Crystal cascade', 'Golden vault', 'Obsidian rush', 'Molten chain', 'Twin gems'],
      hooks: {
        startDaily: function () { startDaily(); },
        grantReward: function (r) { if (r && r.coins) { save.coins += r.coins; updateHud(); persist(); } },
        getShareScore: function () { return Math.max(1, cur().eng.score); },
        playSound: function (name) { audio.play(name === 'rankUp' ? 'fanfare' : 'tap'); }
      }
    });
  }

  async function boot() {
    updateStreak();
    dropRuns.drop = makeDropRun('drop', save.drop);
    dropRuns.daily = makeDropRun('daily', save.daily);
    classicRun = makeClassicRun(save.classic);
    mode = save.mode === 'classic' ? 'classic' : 'drop';
    buildRail(); wireUI(); syncSettingsUI();
    resize(); updateHud();
    requestAnimationFrame(render);
    try { await ads.init(); await ads.showBanner(); } catch (e) {}
    initSocial();
    persist();
  }

  // QA / debug hooks
  window.Vault2048 = {
    view: function () { return V; },
    mode: function () { return mode; },
    run: function () { var r = cur(); return { kind: r.kind, grid: r.eng.grid, score: r.eng.score, highest: r.eng.highest, over: r.over || r.eng.over, current: r.eng.current, next: r.eng.next, minTier: r.eng.minTier, milestones: r.eng.milestones, undoLeft: r.undoLeft, revived: r.revived, moves: r.eng.moves, history: r.history.length }; },
    save: function () { return save; },
    busy: function () { return anim.busy; },
    setMode: setMode,
    drop: dropInto,
    classicMove: classicMove,
    startDaily: startDaily,
    cellScreen: function (r, c) { var p = cellCenter(r, c), b = canvas.getBoundingClientRect(); return { x: b.left + p.x, y: b.top + p.y }; },
    colScreenX: function (c) { var b = canvas.getBoundingClientRect(); return b.left + V.bx + c * V.cell + V.cell / 2; },
    loadGrid: function (grid, extra) {
      var r = cur(); extra = extra || {};
      r.eng.grid = grid.map(function (row) { return row.slice(); });
      if (extra.current) r.eng.current = extra.current;
      if (extra.next) r.eng.next = extra.next;
      if (extra.score != null) r.eng.score = extra.score;
      var hi = 0; grid.forEach(function (row) { row.forEach(function (v) { if (v > hi) hi = v; }); });
      r.eng.highest = Math.max(hi, extra.highest || 0);
      r.eng.over = false; r.over = false;
      hideOverlay('game-over-overlay');
      updateHud();
    },
    restart: restartRun,
    tool: function () { return tool; }
  };

  boot();
})();
