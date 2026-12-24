/* Neon Vault — Arcade Pinball. Sub-stepped physics (physics.js), Web Audio (audio.js),
 * Weekly Leagues (SocialCompetitive), policy-compliant AdMob hooks (AdManager). */
(function () {
  'use strict';
  var P = window.PinballPhysics;
  var ads = window.AdManager;
  var audio = window.NeonAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var $ = function (id) { return document.getElementById(id); };

  var TABLES = [
    { id: 'cyber', name: 'Cyber Vault', cost: 0, tint: null, neon: '#00f0ff', neon2: '#ff2bd6', wall: '#9fefff', bumper: ['#00f0ff', '#7a3cff'], desc: 'Neon circuit core · balanced' },
    { id: 'dragon', name: 'Dragon Temple', cost: 150, tint: 'rgba(190, 20, 30, 0.42)', neon: '#ff4d3d', neon2: '#ffc23d', wall: '#ffd28a', bumper: ['#ff5a3c', '#ffb020'], desc: 'Crimson & gold temple art' },
    { id: 'solar', name: 'Solar Foundry', cost: 300, tint: 'rgba(255, 120, 10, 0.38)', neon: '#ffb020', neon2: '#fff06a', wall: '#ffe9a8', bumper: ['#ff9a1f', '#fff06a'], desc: 'Molten amber foundry art' }
  ];

  var SAVE_KEY = 'neonVaultSave_v1';
  var save = loadSave();
  function defaultSave() {
    return { tokens: 0, unlocked: { cyber: true }, table: 'cyber', best: { cyber: 0, dragon: 0, solar: 0 }, bestDaily: {}, completedRuns: 0, streak: 0, lastDay: '', settings: { sound: true, haptics: true } };
  }
  function loadSave() {
    var d = defaultSave();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) { var p = JSON.parse(raw); for (var k in p) d[k] = p[k]; d.settings = Object.assign({ sound: true, haptics: true }, p.settings || {}); }
    } catch (e) {}
    return d;
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function utcDay(off) { var d = new Date(Date.now() + (off || 0) * 86400000); return d.toISOString().slice(0, 10); }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function touchStreak() {
    var today = utcDay(0);
    if (save.lastDay === today) return;
    save.streak = save.lastDay === utcDay(-1) ? (save.streak || 0) + 1 : 1;
    save.lastDay = today;
    persist();
  }

  // ---------------- State ----------------
  var world = null;
  var G = null;
  var social = null;
  var trialTable = null; // table id unlocked for one run via rewarded trial
  var paused = true;

  function tableById(id) { for (var i = 0; i < TABLES.length; i++) if (TABLES[i].id === id) return TABLES[i]; return TABLES[0]; }
  function isUnlocked(id) { return !!save.unlocked[id] || trialTable === id; }

  function newGame(mode, tableId, opts) {
    opts = opts || {};
    var seed = mode === 'daily' ? hashStr('neon-vault-blitz-' + utcDay(0)) : (Date.now() & 0xffffffff);
    world = P.createWorld({ seed: seed });
    G = {
      mode: mode, tableId: tableId, score: 0, ball: 1, ballsTotal: 3, mult: 1, combo: 0, comboTimer: 0,
      saver: 0, frenzy: 0, frenzyStarted: false, revived: false, mbUsed: false, tokensDoubled: false,
      state: 'ready', stateTimer: 0, time: 0, blitz: mode === 'daily' ? 120 : 0, bumpers: 0, banks: 0, vaults: 0, spins: 0,
      lanesDone: 0, extraBallAwarded: false, shake: 0, plungerWasReady: false, multiballPending: false, ended: false
    };
    P.spawnPlungerBall(world);
    paused = false;
    hideOverlay('home-overlay'); hideOverlay('game-over-overlay');
    $('launch-hint').classList.remove('hidden');
    updateHud();
    showToast(mode === 'daily' ? 'Daily Blitz · 2:00 · seed ' + utcDay(0) : tableById(tableId).name + ' · Ball 1', 1800);
  }

  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function bestFor() { return G && G.mode === 'daily' ? (save.bestDaily[utcDay(0)] || 0) : (save.best[G ? G.tableId : save.table] || 0); }

  function addScore(base, x, y, label) {
    if (!G) return;
    var m = G.mult * (G.frenzy > 0 ? 2 : 1);
    var pts = Math.round(base * m);
    G.score += pts;
    if (x != null) popups.push({ x: x, y: y, text: (label ? label + ' ' : '') + '+' + fmt(pts), life: 1, color: G.frenzy > 0 ? '#ff8bee' : '#fff6b0' });
    updateHud();
  }

  // ---------------- Visual FX ----------------
  var popups = [], rings = [], flashes = [];
  function ring(x, y, color, max) { rings.push({ x: x, y: y, r: 6, max: max || 46, life: 1, color: color }); }
  function shake(v) { if (G) G.shake = Math.min(10, G.shake + v); }
  function haptic(ms) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }

  var toastTimer = null;
  function showToast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 1600);
  }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function anyModalOpen() {
    var ids = ['home-overlay', 'tables-overlay', 'game-over-overlay', 'settings-overlay', 'consent-modal', 'sim-ad'];
    for (var i = 0; i < ids.length; i++) if (!$(ids[i]).classList.contains('hidden')) return true;
    if (document.querySelector('.sc-overlay:not(.hidden), .sc-modal:not(.hidden)')) return true;
    return false;
  }

  // ---------------- HUD ----------------
  function updateHud() {
    if (!G) return;
    $('score-value').textContent = fmt(G.score);
    $('side-score').textContent = fmt(G.score);
    $('best-value').textContent = fmt(Math.max(bestFor(), G.score));
    $('side-best').textContent = fmt(Math.max(bestFor(), G.score));
    $('token-count').textContent = fmt(save.tokens);
    var mb = $('mult-badge'); mb.textContent = '×' + G.mult + (G.frenzy > 0 ? ' FRENZY' : '');
    var steps = $('mult-steps').children;
    for (var i = 0; i < steps.length; i++) steps[i].classList.toggle('on', G.mult >= i + 2);
    var tb = tableById(G.tableId);
    var mp = $('mode-pill');
    mp.textContent = G.mode === 'daily' ? 'DAILY BLITZ ' + fmtTime(G.blitz) : tb.name.toUpperCase();
    mp.classList.toggle('daily', G.mode === 'daily');
    var bl = $('balls-label');
    var dots = '';
    for (var b = 1; b <= G.ballsTotal; b++) dots += '<span class="ball-dot' + (b >= G.ball ? ' on' : '') + '"></span>';
    bl.innerHTML = dots + ' BALL ' + Math.min(G.ball, G.ballsTotal) + '/' + G.ballsTotal;
    $('saver-pill').classList.toggle('hidden', !(G.saver > 0));
    $('frenzy-pill').classList.toggle('hidden', !(G.frenzy > 0));
    $('streak-pill').textContent = 'STREAK ' + (save.streak || 1);
    var active = world ? world.balls.filter(function (x) { return !x.drained; }).length : 0;
    $('side-status').textContent = 'Ball ' + Math.min(G.ball, G.ballsTotal) + ' / ' + G.ballsTotal + (active > 1 ? ' · ' + active + ' balls in play' : '') + (G.saver > 0 ? ' · Saver ' + Math.ceil(G.saver) + 's' : '');
    renderMissions();
    $('btn-multiball').disabled = G.mbUsed;
    $('btn-multiball').textContent = G.mbUsed ? 'MULTI-BALL USED' : '▶ MULTI-BALL';
  }
  function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function renderMissions() {
    if (!world) return;
    var T = world.table;
    var lit = T.lanes.filter(function (l) { return l.lit; }).length;
    var d0 = T.targets.filter(function (t) { return t.bank === 0 && t.down; }).length;
    var d1 = T.targets.filter(function (t) { return t.bank === 1 && t.down; }).length;
    var items = [
      ['Top lanes N-E-O-N', lit + '/4', lit === 4],
      ['Left drop bank', d0 + '/3', d0 === 3],
      ['Right drop bank', d1 + '/3', d1 === 3],
      ['Vault Lock → Multi-Ball', G.vaults + '', G.frenzy > 0],
      ['Spinner ramp spins', G.spins + '', G.spins >= 10],
      ['Pop bumper hits', G.bumpers + '', G.bumpers >= 25]
    ];
    $('missions').innerHTML = items.map(function (it) { return '<li class="' + (it[2] ? 'done' : '') + '"><span>' + it[0] + '</span><b>' + it[1] + '</b></li>'; }).join('');
  }

  // ---------------- Game events ----------------
  function activeBalls() { return world.balls.filter(function (b) { return !b.drained; }); }

  function handleEvents() {
    var ev = world.events.splice(0);
    var T = world.table;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (G.state !== 'play' && G.state !== 'ready') { if (e.type !== 'wall') continue; }
      switch (e.type) {
        case 'bumper':
          G.bumpers++; G.combo = Math.min(10, G.combo + 1); G.comboTimer = 2.2;
          addScore(100 + G.combo * 10, e.x, e.y - 30);
          ring(e.x, e.y, tableById(G.tableId).neon, 60);
          shake(2.2); audio.play('bumper', G.combo); haptic(12);
          break;
        case 'sling':
          addScore(50, e.x, e.y - 20); ring(e.x, e.y, tableById(G.tableId).neon2, 36); shake(1.4); audio.play('sling');
          break;
        case 'target': {
          var tg = e.ref;
          if (!tg.down) {
            tg.down = true;
            P.updateTargets(world);
            var bankDown = T.targets.filter(function (t) { return t.bank === tg.bank && t.down; }).length;
            audio.play('target', bankDown);
            addScore(250, tg.x, tg.y - 16);
            ring(tg.x, tg.y, '#ffffff', 30);
            if (bankDown === 3) {
              G.banks++;
              addScore(2500, tg.x, tg.y - 40, 'BANK');
              bumpMult();
              audio.play('bank');
              tg.bankReset = true;
              setTimeout((function (bank) { return function () { resetBank(bank); }; })(tg.bank), 1400);
            }
          }
          break;
        }
        case 'lane': {
          var ln = e.ref;
          audio.play('lane');
          if (!ln.lit) {
            ln.lit = true;
            addScore(500, ln.x, ln.y + 30);
            if (T.lanes.every(function (l) { return l.lit; })) {
              G.lanesDone++;
              addScore(3000, 270, 150, 'NEON');
              bumpMult();
              setTimeout(function () { if (world) world.table.lanes.forEach(function (l) { l.lit = false; }); }, 900);
            }
          } else addScore(100, ln.x, ln.y + 30);
          break;
        }
        case 'spinner':
          G.spins++; addScore(150, e.x - 20, e.y); audio.play('spinner');
          break;
        case 'vault':
          G.vaults++;
          addScore(1500, e.x, e.y - 26, 'VAULT');
          audio.play('vault');
          startFrenzy();
          break;
        case 'fliphit':
          shake(0.8);
          break;
        case 'wall':
          break;
      }
    }
  }
  function resetBank(bank) {
    if (!world) return;
    world.table.targets.forEach(function (t) { if (t.bank === bank) { t.down = false; t.flash = 1; } });
    P.updateTargets(world);
  }
  function bumpMult() {
    if (G.mult < 8) { G.mult++; audio.play('mult'); showToast('MULTIPLIER ×' + G.mult, 1200); }
    else addScore(5000, 200, 420, 'MAX ×8');
    updateHud();
  }

  function startFrenzy() {
    if (!world || !G) return;
    var live = activeBalls().length;
    var need = Math.max(0, 3 - live);
    for (var i = 0; i < need; i++) {
      var b = P.spawnBall(world, 150 + i * 50, 470, (i - 1) * 260, -700, 'frenzy');
      b.trail = [];
    }
    G.frenzy = 20;
    G.frenzyStarted = true;
    audio.play('multiball');
    shake(6);
    showToast('3-BALL MULTI-BALL FRENZY! 2× SCORE', 2200);
    updateHud();
  }

  function serveBall() {
    // clear leftover drained balls and put a fresh ball on the plunger
    world.balls = world.balls.filter(function (b) { return !b.drained; });
    if (!world.balls.some(function (b) { return b.onPlunger; })) P.spawnPlungerBall(world);
    G.state = 'ready';
    G.saver = 0;
    $('launch-hint').classList.remove('hidden');
    updateHud();
  }

  function onDrain(b) {
    b.drained = true;
    var live = activeBalls();
    if (G.saver > 0 && live.length === 0) {
      // Ball Saver: relaunch same ball
      world.balls = [];
      var nb = P.spawnPlungerBall(world);
      G.state = 'ready';
      audio.play('saver');
      showToast('BALL SAVED!', 1400);
      $('launch-hint').classList.remove('hidden');
      updateHud();
      return;
    }
    if (live.length > 0) { audio.play('drain'); return; } // multi-ball: others still in play
    audio.play('drain');
    shake(4);
    if (G.mode === 'daily') {
      if (G.blitz > 0) { G.state = 'between'; G.stateTimer = 1.0; return; }
    }
    if (G.ball >= G.ballsTotal) { endGame(); return; }
    G.state = 'between'; G.stateTimer = 1.0;
  }

  function nextBall() {
    G.ball++;
    G.mult = 1;
    world.table.lanes.forEach(function (l) { l.lit = false; });
    serveBall();
    showToast('BALL ' + G.ball + ' / ' + G.ballsTotal, 1200);
  }

  function tokensFor(score) { return Math.max(1, Math.floor(score / 4000)); }

  function endGame() {
    if (!G || G.ended) return;
    G.ended = true;
    G.state = 'over';
    paused = true;
    audio.play('gameover');
    save.completedRuns = (save.completedRuns || 0) + 1;
    var isDaily = G.mode === 'daily';
    var prevBest = bestFor();
    if (isDaily) { if (G.score > (save.bestDaily[utcDay(0)] || 0)) save.bestDaily[utcDay(0)] = G.score; }
    else if (G.score > (save.best[G.tableId] || 0)) save.best[G.tableId] = G.score;
    var earned = tokensFor(G.score);
    G.tokensEarned = earned;
    save.tokens += earned;
    if (trialTable === G.tableId && !save.unlocked[G.tableId]) trialTable = null;
    persist();

    var note = '';
    if (social) {
      try {
        if (isDaily) { var d = social.completeDaily(G.score); if (d && d.league) note = ' · League #' + d.league.rankAfter; }
        else { var l = social.reportScore({ score: G.score, mode: 'classic', points: Math.max(10, Math.round(G.score / 250)) }); if (l) note = ' · League #' + l.rankAfter; }
      } catch (e) {}
    }
    $('go-mode-label').textContent = isDaily ? 'DAILY BLITZ COMPLETE' : tableById(G.tableId).name.toUpperCase() + ' · GAME OVER';
    $('go-title').textContent = G.score > prevBest && G.score > 0 ? 'New High Score!' : 'Ball Drained';
    $('go-score').textContent = fmt(G.score);
    $('go-sub').textContent = 'Best: ' + fmt(Math.max(prevBest, G.score)) + ' · Bumpers ' + G.bumpers + ' · Banks ' + G.banks + note;
    $('go-tokens-earned').textContent = '+' + earned;
    $('btn-double-tokens').classList.remove('hidden');
    $('btn-double-tokens').disabled = false;
    var canRevive = !isDaily && !G.revived;
    $('btn-revive').classList.toggle('hidden', !canRevive);
    var canRetry = isDaily && !G.dailyRetried;
    $('btn-daily-retry').classList.toggle('hidden', !canRetry);
    showOverlay('game-over-overlay');
    updateHud();
  }

  // ---------------- Main loop ----------------
  var last = 0, hudTick = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    if (!world || !G) { draw(); return; }
    var blocked = anyModalOpen();
    if (!paused && !blocked && !G.ended) update(dt);
    draw();
  }

  function update(dt) {
    // plunger charging
    if (plungerHeld && G.state === 'ready') {
      chargeTime += dt;
      var p = Math.min(1, chargeTime / 0.9);
      P.setPlungerCharge(world, p);
      $('power-fill').style.width = (p * 100) + '%';
    }
    G.time += dt;
    if (G.comboTimer > 0) { G.comboTimer -= dt; if (G.comboTimer <= 0) G.combo = 0; }
    if (G.mode === 'daily' && G.state !== 'ready' || G.mode === 'daily' && G.launched) {
      G.blitz -= dt;
      if (G.blitz <= 0) { G.blitz = 0; endGame(); return; }
    }
    if (G.state === 'between') {
      G.stateTimer -= dt;
      if (G.stateTimer <= 0) {
        if (G.mode === 'daily') { G.ball = Math.min(G.ball + 1, 99); serveBall(); }
        else nextBall();
      }
    }
    var sub = Math.max(1, Math.ceil(dt / (1 / 60)));
    for (var s = 0; s < sub; s++) P.step(world, dt / sub);
    handleEvents();

    var live = activeBalls();
    if (G.state === 'ready' && live.some(function (b) { return !b.onPlunger; })) {
      G.state = 'play'; G.launched = true;
      G.saver = 10;
      $('launch-hint').classList.add('hidden');
    }
    if (G.state === 'play' && G.saver > 0) G.saver -= dt;
    if (G.frenzy > 0) G.frenzy -= dt;

    if (G.state === 'play') {
      for (var i = 0; i < world.balls.length; i++) {
        var b = world.balls[i];
        if (!b.drained && b.y > 799) onDrain(b);
      }
      // ball falls back into plunger lane without leaving: re-arm
      var pl = world.balls.filter(function (b) { return !b.drained; });
      if (pl.length === 1 && !pl[0].onPlunger && pl[0].x > 354 && pl[0].y > 770 && Math.abs(pl[0].vy) < 30) {
        pl[0].onPlunger = true; G.state = 'ready'; $('launch-hint').classList.remove('hidden');
      }
    }
    // fx decay
    G.shake = Math.max(0, G.shake - dt * 22);
    for (var r = rings.length - 1; r >= 0; r--) { rings[r].life -= dt * 2.2; rings[r].r += dt * 120; if (rings[r].life <= 0) rings.splice(r, 1); }
    for (var q = popups.length - 1; q >= 0; q--) { popups[q].life -= dt * 0.9; popups[q].y -= dt * 40; if (popups[q].life <= 0) popups.splice(q, 1); }
    hudTick += dt;
    if (hudTick > 0.25) { hudTick = 0; updateHud(); }
  }

  // ---------------- Rendering ----------------
  var canvas = $('game-canvas'), ctx = canvas.getContext('2d');
  var view = { scale: 1, ox: 0, oy: 0, dpr: 1, cw: 0, ch: 0 };
  var bgImg = new Image(); var bgReady = false;
  bgImg.onload = function () { bgReady = true; };
  bgImg.src = 'assets/bg-pinball.webp';

  function resize() {
    var rect = $('stage').getBoundingClientRect();
    var dpr = Math.min(2.5, window.devicePixelRatio || 1);
    view.dpr = dpr;
    view.cw = rect.width; view.ch = rect.height;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    var s = Math.min(rect.width / P.W, rect.height / P.H);
    view.scale = s;
    view.ox = (rect.width - P.W * s) / 2;
    view.oy = (rect.height - P.H * s) / 2;
  }

  function draw() {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.cw, view.ch);
    if (!world) return;
    var tb = tableById(G ? G.tableId : save.table);
    var shx = 0, shy = 0;
    if (G && G.shake > 0.1) { shx = (Math.random() - 0.5) * G.shake; shy = (Math.random() - 0.5) * G.shake; }
    ctx.save();
    ctx.translate(view.ox + shx, view.oy + shy);
    ctx.scale(view.scale, view.scale);
    drawTable(tb);
    ctx.restore();
  }

  function neonStroke(color, width, blur) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.shadowColor = color; ctx.shadowBlur = blur || 0; ctx.lineCap = 'round';
  }

  function drawTable(tb) {
    var T = world.table;
    // playfield backdrop
    ctx.save();
    roundRect(4, 4, 392, 812, 18); ctx.clip();
    ctx.fillStyle = '#060818'; ctx.fillRect(0, 0, 400, 820);
    if (bgReady) { ctx.globalAlpha = 0.85; ctx.drawImage(bgImg, 4, 4, 392, 812); ctx.globalAlpha = 1; }
    if (tb.tint) { ctx.fillStyle = tb.tint; ctx.fillRect(0, 0, 400, 820); }
    var vg = ctx.createRadialGradient(200, 400, 80, 200, 420, 460);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, 400, 820);
    // frenzy flashing lights
    if (G && G.frenzy > 0) {
      var ph = (performance.now() / 120) % 2;
      ctx.fillStyle = ph < 1 ? 'rgba(255, 43, 214, 0.10)' : 'rgba(0, 240, 255, 0.10)';
      ctx.fillRect(0, 0, 400, 820);
    }
    // decorative inserts
    drawInserts(tb);
    ctx.restore();

    // cabinet frame
    ctx.save();
    neonStroke(tb.neon, 3, 14); roundRect(4, 4, 392, 812, 18); ctx.stroke();
    ctx.restore();

    // rails / walls
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < T.segs.length; i++) {
      var s = T.segs[i];
      if (!s.active) continue;
      if (s.kind === 'target') continue;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2);
      var col = s.kind === 'ramp' ? tb.neon2 : tb.wall;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 7; ctx.shadowBlur = 0; ctx.stroke();
      neonStroke(col, 3.2, 8); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1; ctx.shadowBlur = 0; ctx.stroke();
    }
    ctx.restore();

    // plunger lane label
    ctx.save();
    ctx.translate(373, 560); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.font = '900 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('LAUNCH', 0, 4);
    ctx.restore();

    drawLanes(tb);
    drawSpinner(tb);
    drawVault(tb);
    T.bumpers.forEach(function (b, i) { drawBumper(b, i, tb); });
    T.posts.forEach(function (p) { drawPost(p, tb); });
    T.slings.forEach(function (sl) { drawSling(sl, tb); });
    drawTargets(tb);
    drawFlippers(tb);
    drawPlunger(tb);
    world.balls.forEach(drawBall);

    // ball saver glow at drain
    if (G && G.saver > 0 && G.state === 'play') {
      ctx.save();
      var a = 0.45 + 0.3 * Math.sin(performance.now() / 120);
      neonStroke('rgba(90, 255, 170, ' + a + ')', 4, 14);
      ctx.beginPath(); ctx.moveTo(150, 806); ctx.lineTo(236, 806); ctx.stroke();
      ctx.fillStyle = 'rgba(125, 255, 184, 0.9)'; ctx.font = '900 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('BALL SAVER ' + Math.ceil(G.saver), 193, 800);
      ctx.restore();
    }

    // FX
    rings.forEach(function (r) {
      ctx.save(); ctx.globalAlpha = Math.max(0, r.life);
      neonStroke(r.color, 3, 12); ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    });
    popups.forEach(function (p) {
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5));
      ctx.font = '900 16px sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 8; ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    });
  }

  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function drawInserts(tb) {
    ctx.save();
    ctx.textAlign = 'center';
    // center emblem
    var cx = 200, cy = 470;
    ctx.globalAlpha = 0.55;
    neonStroke(tb.neon, 2, 10);
    ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = tb.neon2; ctx.shadowColor = tb.neon2; ctx.shadowBlur = 12;
    ctx.font = '900 15px sans-serif';
    ctx.fillText(tb.id === 'dragon' ? 'DRAGON' : tb.id === 'solar' ? 'SOLAR' : 'NEON', cx, cy - 2);
    ctx.fillText(tb.id === 'cyber' ? 'VAULT' : tb.id === 'dragon' ? 'TEMPLE' : 'FOUNDRY', cx, cy + 15);
    ctx.globalAlpha = 0.5;
    ctx.font = '900 10px sans-serif'; ctx.fillStyle = tb.wall;
    ctx.fillText('×' + (G ? G.mult : 1) + ' BONUS', cx, cy + 66);
    ctx.restore();
  }

  function drawLanes(tb) {
    var T = world.table;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    T.lanes.forEach(function (l) {
      ctx.beginPath();
      roundRect(l.x - 12, l.y - 13, 24, 26, 5);
      if (l.lit) { ctx.fillStyle = tb.neon; ctx.shadowColor = tb.neon; ctx.shadowBlur = 18; }
      else { ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.shadowBlur = 0; }
      ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = l.lit ? '#ffffff' : 'rgba(255,255,255,0.35)'; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = l.lit ? '#041018' : 'rgba(255,255,255,0.75)';
      ctx.font = '900 16px sans-serif';
      ctx.fillText(l.letter, l.x, l.y + 1);
    });
    ctx.restore();
  }

  function drawSpinner(tb) {
    var s = world.table.spinner;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    var sc = Math.abs(Math.cos(s.angle * 0.5)) * 0.8 + 0.2;
    ctx.scale(sc, 1);
    ctx.fillStyle = s.spin > 0 ? '#ffffff' : 'rgba(220, 235, 255, 0.8)';
    ctx.shadowColor = tb.neon; ctx.shadowBlur = 10;
    ctx.fillRect(-9, -3, 18, 6);
    ctx.restore();
  }

  function drawVault(tb) {
    var v = world.table.vault;
    ctx.save();
    var pulse = 0.6 + 0.4 * Math.sin(performance.now() / 250);
    var g = ctx.createRadialGradient(v.x, v.y, 2, v.x, v.y, v.r + 4);
    g.addColorStop(0, '#000'); g.addColorStop(0.7, '#0a0a18'); g.addColorStop(1, tb.neon2);
    ctx.fillStyle = g;
    ctx.shadowColor = tb.neon2; ctx.shadowBlur = 10 + 10 * pulse + v.flash * 20;
    ctx.beginPath(); ctx.arc(v.x, v.y, v.r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = tb.neon2; ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff'; ctx.font = '900 8px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('VAULT', v.x, v.y + 3);
    ctx.fillStyle = tb.neon2; ctx.font = '900 8px sans-serif';
    ctx.fillText('LOCK', v.x, v.y + v.r + 12);
    ctx.restore();
  }

  function drawBumper(b, i, tb) {
    ctx.save();
    var c1 = tb.bumper[0], c2 = tb.bumper[1];
    var fl = b.flash;
    // base ring
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = fl > 0 ? '#ffffff' : c1; ctx.shadowColor = c1; ctx.shadowBlur = 12 + fl * 24; ctx.stroke();
    // spring coils
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(230,240,255,0.55)'; ctx.lineWidth = 1.2;
    for (var k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(b.x, b.y + 4 + k * 3 - fl * 3, b.r - 8, 3, 0, 0, Math.PI * 2); ctx.stroke(); }
    // cap
    var g = ctx.createRadialGradient(b.x - 6, b.y - 8, 2, b.x, b.y, b.r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, fl > 0 ? '#ffffff' : c2); g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y - 2 - fl * 2, b.r - 6, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.font = '900 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('100', b.x, b.y + 2 - fl * 2);
    ctx.restore();
  }

  function drawPost(p, tb) {
    ctx.save();
    var g = ctx.createRadialGradient(p.x - 2, p.y - 2, 1, p.x, p.y, p.r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#7d8aa8');
    ctx.fillStyle = g; ctx.shadowColor = tb.neon; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawSling(sl, tb) {
    ctx.save();
    var p = sl.pts;
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[1][0], p[1][1]); ctx.lineTo(p[2][0], p[2][1]); ctx.closePath();
    var g = ctx.createLinearGradient(p[0][0], p[0][1], p[2][0], p[2][1]);
    g.addColorStop(0, sl.flash > 0 ? 'rgba(255,255,255,0.9)' : 'rgba(20, 26, 60, 0.9)');
    g.addColorStop(1, sl.flash > 0 ? tb.neon : 'rgba(10, 12, 30, 0.9)');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = tb.neon2; ctx.shadowColor = tb.neon2; ctx.shadowBlur = 8 + sl.flash * 18; ctx.stroke();
    ctx.restore();
  }

  function drawTargets(tb) {
    ctx.save();
    world.table.targets.forEach(function (t) {
      if (t.down) return;
      ctx.save();
      ctx.translate(t.x, t.y); ctx.rotate(t.ang);
      ctx.fillStyle = t.flash > 0 ? '#ffffff' : tb.neon;
      ctx.shadowColor = tb.neon; ctx.shadowBlur = 8 + t.flash * 16;
      roundRect(-t.w / 2, -4, t.w, 8, 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-t.w / 2 + 2, -3, t.w - 4, 2);
      ctx.restore();
    });
    ctx.restore();
  }

  function drawFlippers(tb) {
    world.flippers.forEach(function (f, idx) {
      ctx.save();
      ctx.translate(f.px, f.py); ctx.rotate(f.angle);
      var L = f.len, r0 = f.r + 2, r1 = f.r * 0.65 + 2;
      ctx.beginPath();
      ctx.arc(0, 0, r0, Math.PI / 2, -Math.PI / 2, false);
      ctx.lineTo(L, -r1);
      ctx.arc(L, 0, r1, -Math.PI / 2, Math.PI / 2, false);
      ctx.closePath();
      var col = idx === 0 ? tb.neon : tb.neon2;
      var g = ctx.createLinearGradient(0, -r0, 0, r0);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, col); g.addColorStop(1, '#0b1030');
      ctx.fillStyle = g;
      ctx.shadowColor = col; ctx.shadowBlur = f.pressed ? 22 : 12;
      ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fillStyle = '#dfe8f5'; ctx.fill();
      ctx.restore();
    });
  }

  function drawPlunger(tb) {
    var y = world.plunger.y;
    ctx.save();
    // spring
    ctx.strokeStyle = '#c9d4e8'; ctx.lineWidth = 2;
    ctx.beginPath();
    var top = 786 + y, bot = 814;
    var n = 6;
    for (var i = 0; i <= n * 2; i++) {
      var yy = top + (bot - top) * i / (n * 2);
      var xx = 373 + (i % 2 === 0 ? -8 : 8);
      if (i === 0) ctx.moveTo(373, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.fillStyle = '#ffcf4a'; ctx.shadowColor = '#ffcf4a'; ctx.shadowBlur = 8;
    roundRect(362, 782 + y, 22, 6, 2); ctx.fill();
    ctx.restore();
  }

  function drawBall(b) {
    if (b.drained) return;
    var r = b.r;
    // motion trail
    var tr = b.trail;
    if (tr && tr.length > 4) {
      ctx.save();
      ctx.lineCap = 'round';
      for (var i = 2; i < tr.length; i += 2) {
        var a = i / tr.length;
        ctx.strokeStyle = 'rgba(140, 230, 255, ' + (a * 0.45) + ')';
        ctx.lineWidth = r * 1.4 * a;
        ctx.beginPath(); ctx.moveTo(tr[i - 2], tr[i - 1]); ctx.lineTo(tr[i], tr[i + 1]); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(b.x + 3, b.y + 4, r, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    var g = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#e6edf7'); g.addColorStop(0.6, '#8d9bb3'); g.addColorStop(0.85, '#3a4358'); g.addColorStop(1, '#c8d3e6');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill();
    // reflected neon rim
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.ellipse(b.x - r * 0.38, b.y - r * 0.42, r * 0.26, r * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---------------- Input ----------------
  var plungerHeld = false, chargeTime = 0;
  var ptrFlip = {}; // pointerId -> side

  function setFlipper(side, on) {
    if (!world) return;
    var f = side === 'left' ? world.flippers[0] : world.flippers[1];
    if (on && !f.pressed) audio.play('flipper');
    if (!on && f.pressed) audio.play('flipperDown');
    f.pressed = on;
    $('btn-flip-' + side).classList.toggle('active', on);
  }
  function refreshFlippers() {
    var L = keys.left, R = keys.right;
    for (var k in ptrFlip) { if (ptrFlip[k] === 'left') L = true; if (ptrFlip[k] === 'right') R = true; }
    if (btnHold.left) L = true;
    if (btnHold.right) R = true;
    setFlipper('left', L); setFlipper('right', R);
  }
  var keys = { left: false, right: false };
  var btnHold = { left: false, right: false };

  function launchNow(power) {
    if (!world || !G || G.ended || anyModalOpen()) return;
    var b = P.launch(world, power == null ? 1 : power);
    $('power-fill').style.width = '0%';
    if (b) { audio.play('plunger'); haptic(20); }
  }

  function bindHold(el, onDown, onUp) {
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); audio.unlock(); try { el.setPointerCapture(e.pointerId); } catch (x) {} onDown(e); });
    el.addEventListener('pointerup', function (e) { onUp(e); });
    el.addEventListener('pointercancel', function (e) { onUp(e); });
    el.addEventListener('pointerleave', function (e) { if (e.buttons) onUp(e); });
  }

  function wireInput() {
    ['left', 'right'].forEach(function (side) {
      var el = $('btn-flip-' + side);
      bindHold(el, function () { btnHold[side] = true; refreshFlippers(); }, function () { btnHold[side] = false; refreshFlippers(); });
    });
    var pl = $('btn-plunger');
    bindHold(pl, function () { if (G && G.state === 'ready') { plungerHeld = true; chargeTime = 0; pl.classList.add('active'); } }, function () {
      if (plungerHeld) { var p = Math.max(0.35, Math.min(1, chargeTime / 0.9)); plungerHeld = false; launchNow(chargeTime < 0.18 ? 1 : p); }
      pl.classList.remove('active');
    });

    canvas.addEventListener('pointerdown', function (e) {
      audio.unlock();
      if (!G || G.ended) return;
      var rect = canvas.getBoundingClientRect();
      var x = e.clientX - rect.left;
      // plunger lane zone: right edge while ball waits
      var lx = (x - view.ox) / view.scale;
      if (G.state === 'ready' && lx > 350) { plungerHeld = true; chargeTime = 0; ptrFlip[e.pointerId] = 'plunger'; return; }
      ptrFlip[e.pointerId] = x < rect.width / 2 ? 'left' : 'right';
      refreshFlippers();
    });
    function up(e) {
      if (ptrFlip[e.pointerId] === 'plunger') {
        if (plungerHeld) { var p = Math.max(0.35, Math.min(1, chargeTime / 0.9)); plungerHeld = false; launchNow(chargeTime < 0.18 ? 1 : p); }
      }
      delete ptrFlip[e.pointerId];
      refreshFlippers();
    }
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      audio.unlock();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.left = true; refreshFlippers(); e.preventDefault(); }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.right = true; refreshFlippers(); e.preventDefault(); }
      if (e.code === 'Space') { e.preventDefault(); if (G && G.state === 'ready' && !anyModalOpen()) { plungerHeld = true; chargeTime = 0; } }
    });
    window.addEventListener('keyup', function (e) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.left = false; refreshFlippers(); }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.right = false; refreshFlippers(); }
      if (e.code === 'Space' && plungerHeld) { var p = Math.max(0.35, Math.min(1, chargeTime / 0.9)); plungerHeld = false; launchNow(chargeTime < 0.18 ? 1 : p); }
    });
    window.addEventListener('blur', function () { keys.left = keys.right = false; btnHold.left = btnHold.right = false; ptrFlip = {}; refreshFlippers(); });
  }

  // ---------------- Tables ----------------
  function renderTables() {
    var list = $('tables-list');
    list.innerHTML = TABLES.map(function (t) {
      var un = !!save.unlocked[t.id];
      var sel = save.table === t.id;
      var thumb = 'background: linear-gradient(160deg, ' + t.neon + '55, #060818 60%), url(assets/bg-pinball.webp) center/cover;';
      var actions = '';
      if (un) actions = '<button class="btn btn-sm ' + (sel ? 'btn-gold' : 'btn-neon') + '" data-play="' + t.id + '">' + (sel ? 'Selected' : 'Play') + '</button>';
      else {
        actions = '<button class="btn btn-sm btn-gold" data-buy="' + t.id + '">' + t.cost + ' Tokens</button>' +
          '<button class="btn btn-sm btn-magenta" data-trial="' + t.id + '">▶ Free Trial (Ad)</button>';
      }
      return '<div class="table-row' + (sel ? ' sel' : '') + '"><div class="table-thumb" style="' + thumb + '"></div>' +
        '<div class="table-info"><strong>' + t.name + (un ? '' : ' 🔒') + '</strong><span>' + t.desc + '</span><span>Best: ' + fmt(save.best[t.id] || 0) + '</span></div>' +
        '<div class="table-actions">' + actions + '</div></div>';
    }).join('');
    list.querySelectorAll('[data-play]').forEach(function (b) {
      b.onclick = function () { save.table = b.getAttribute('data-play'); persist(); audio.play('tap'); hideOverlay('tables-overlay'); newGame('classic', save.table); updateHome(); };
    });
    list.querySelectorAll('[data-buy]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-buy'), t = tableById(id);
        if (save.tokens >= t.cost) { save.tokens -= t.cost; save.unlocked[id] = true; save.table = id; persist(); audio.play('unlock'); renderTables(); updateHud(); }
        else showToast('Need ' + (t.cost - save.tokens) + ' more Vault Tokens', 1600);
      };
    });
    list.querySelectorAll('[data-trial]').forEach(function (b) {
      b.onclick = async function () {
        var id = b.getAttribute('data-trial');
        if (!ads) return;
        var r = await ads.showRewarded('table_trial', '1-Game Table Trial: ' + tableById(id).name);
        if (r && r.rewarded) { trialTable = id; hideOverlay('tables-overlay'); audio.play('reward'); newGame('classic', id); }
      };
    });
  }

  function updateHome() {
    $('home-best').textContent = fmt(Math.max(save.best.cyber || 0, save.best.dragon || 0, save.best.solar || 0));
    $('home-tokens').textContent = fmt(save.tokens);
    $('home-streak').textContent = String(save.streak || 1);
    $('home-table-name').textContent = tableById(save.table).name;
    $('token-count').textContent = fmt(save.tokens);
  }

  // ---------------- Rewarded placements ----------------
  async function rewardedMultiball() {
    if (!G || G.ended || G.mbUsed || !ads) return;
    var r = await ads.showRewarded('instant_multiball', 'Instant Multi-Ball Boost');
    if (r && r.rewarded) {
      G.mbUsed = true;
      if (G.state === 'ready') { launchNow(1); }
      startFrenzy();
      updateHud();
    }
  }

  function wireUI() {
    $('btn-home').onclick = function () { audio.play('tap'); updateHome(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () { audio.play('tap'); var t = isUnlocked(save.table) ? save.table : 'cyber'; newGame('classic', t); };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); };
    $('btn-home-tables').onclick = $('btn-tables').onclick = function () { audio.play('tap'); renderTables(); showOverlay('tables-overlay'); };
    $('btn-tables-close').onclick = function () { audio.play('tap'); hideOverlay('tables-overlay'); };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettings(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; audio.setEnabled(save.settings.sound); syncSettings(); persist(); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettings(); persist(); };
    $('btn-new-run').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); newGame('classic', G ? G.tableId : save.table); };
    $('btn-privacy').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (ads) ads.showPrivacyOptions(); };
    $('btn-multiball').onclick = function () { audio.play('tap'); rewardedMultiball(); };

    $('btn-double-tokens').onclick = async function () {
      if (!G || G.tokensDoubled || !ads) return;
      var r = await ads.showRewarded('double_tokens', '2× Vault Tokens');
      if (r && r.rewarded) {
        G.tokensDoubled = true;
        save.tokens += G.tokensEarned; persist();
        $('go-tokens-earned').textContent = '+' + (G.tokensEarned * 2);
        $('btn-double-tokens').classList.add('hidden');
        audio.play('reward'); updateHome();
      }
    };
    $('btn-revive').onclick = async function () {
      if (!G || G.revived || !ads) return;
      var r = await ads.showRewarded('extra_ball_revive', 'Extra Ball Revive');
      if (r && r.rewarded) {
        G.revived = true; G.ended = false; paused = false;
        G.ball = G.ballsTotal;
        hideOverlay('game-over-overlay');
        serveBall();
        G.saverPending = true;
        audio.play('reward');
        showToast('EXTRA BALL! Keep going!', 1600);
      }
    };
    $('btn-daily-retry').onclick = async function () {
      if (!G || !ads) return;
      var r = await ads.showRewarded('daily_retry', 'Daily Tournament Retry');
      if (r && r.rewarded) { hideOverlay('game-over-overlay'); newGame('daily', 'cyber'); G.dailyRetried = true; }
    };
    $('btn-play-again').onclick = function () { audio.play('tap'); var m = G && G.mode === 'daily' ? 'classic' : 'classic'; newGame(m, G && isUnlocked(G.tableId) ? G.tableId : save.table); };
    $('btn-go-home').onclick = function () { audio.play('tap'); hideOverlay('game-over-overlay'); updateHome(); showOverlay('home-overlay'); };
    $('btn-go-league').onclick = function () { if (social) social.open('league'); };
    $('btn-go-share').onclick = function () {
      if (!social) return;
      social.shareChallenge(G ? G.score : 0).then(function (r) { showToast(r && r.method === 'copied' ? 'Challenge link copied!' : 'Challenge shared!'); });
    };
    $('btn-home-league').onclick = function () { if (social) { hideOverlay('home-overlay'); social.open('league'); } };
  }
  function syncSettings() {
    [['toggle-sound', save.settings.sound], ['toggle-haptics', save.settings.haptics]].forEach(function (p) {
      var el = $(p[0]); el.classList.toggle('on', !!p[1]); el.textContent = p[1] ? 'ON' : 'OFF'; el.setAttribute('aria-pressed', String(!!p[1]));
    });
  }

  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'prism-pinball',
      gameName: 'Neon Vault',
      callsignPrefix: 'NEON',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: [],
      hooks: {
        startDaily: function () { newGame('daily', 'cyber'); },
        grantReward: function (r) { if (r && r.coins) { save.tokens += r.coins; persist(); updateHome(); if (G) updateHud(); } },
        getShareScore: function () { return Math.max(save.best.cyber || 0, G ? G.score : 0); },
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
    // idle preview world behind menu
    world = P.createWorld({ seed: 1 });
    G = { mode: 'classic', tableId: save.table, score: 0, ball: 1, ballsTotal: 3, mult: 1, combo: 0, comboTimer: 0, saver: 0, frenzy: 0, state: 'ready', bumpers: 0, banks: 0, vaults: 0, spins: 0, shake: 0, blitz: 0, ended: false };
    P.spawnPlungerBall(world);
    updateHud(); updateHome();
    requestAnimationFrame(frame);
    if (ads) {
      try { await ads.init(); await ads.showBanner(); } catch (e) {}
    }
    setTimeout(resize, 50);
  }

  // Debug / QA hooks
  window.NeonVault = {
    state: function () { return G; },
    world: function () { return world; },
    start: function (mode) { newGame(mode || 'classic', save.table); },
    launch: function (p) { launchNow(p == null ? 1 : p); },
    flip: function (side, on) { btnHold[side] = on; refreshFlippers(); },
    multiball: function () { startFrenzy(); },
    save: function () { return save; },
    fx: function () { return { popups: popups.length, rings: rings.length }; }
  };

  boot();
})();
