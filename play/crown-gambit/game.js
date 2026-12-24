/* Crown & Gambit — Complete Chess & Tactical Puzzles Controller
 * Modes: Play Chess (vs 4-level Offline AI or Pass-and-Play), Tactical Puzzles (45 verified),
 *        Puzzle Rush (3 lives + 1x Rewarded Revive), Deterministic UTC Daily Tactical Puzzle.
 */
(function () {
  'use strict';

  var CE = window.ChessEngine;
  var PUZZLES = window.CHESS_PUZZLES || [];
  var PIECES = window.ChessPieces;
  var SFX = window.SoundFX;

  // ---------------- Persistent Profile ----------------
  var STORE_KEY = 'crownGambitSaveV1';
  var profile = {
    matchElo: 1200,
    puzzleElo: 1050,
    crowns: 50,
    completedRuns: 0,
    solvedIds: [],
    rushBest: 0,
    boardTheme: 'emerald',
    opponent: 'ai',
    aiLevel: 'strategist',
    clockSec: 0,
    sidePref: 'w'
  };

  function loadProfile() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        for (var k in parsed) if (k in profile) profile[k] = parsed[k];
      }
    } catch (e) {}
  }

  function saveProfile() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(profile)); } catch (e) {}
  }

  // ---------------- Game State ----------------
  var mode = 'chess'; // 'chess' | 'puzzle' | 'rush' | 'daily'
  var state = CE.parseFEN(CE.START_FEN);
  var undoStack = [];
  var playerColor = 'w';
  var flipped = false;
  var selectedSq = -1;
  var legalFromSelected = [];
  var hintMove = null;
  var aiThinking = false;
  var gameOver = false;
  var pendingPromo = null;

  // Clocks
  var clockW = 0, clockB = 0, clockIv = null;

  // Puzzle / Rush / Daily state
  var currentPuzzle = null;
  var puzzleIndex = 0;
  var puzzlePly = 0;
  var puzzleSolved = false;
  var rushLives = 3;
  var rushStreak = 0;
  var rushRevived = false;
  var rushOrder = [];
  var lastResultCrowns = 0;
  var lastResultDoubled = false;

  // SocialCompetitive handle
  var sc = null;

  // ---------------- DOM Helpers ----------------
  function $(id) { return document.getElementById(id); }

  var els = {
    app: $('app'),
    hudModeSub: $('hud-mode-sub'),
    hudEloLbl: $('hud-elo-lbl'),
    hudElo: $('hud-elo'),
    hudCrowns: $('hud-crowns'),
    btnSound: $('btn-sound'),
    btnLeague: $('btn-league'),
    btnSettings: $('btn-settings'),
    btnOpenHome: $('btn-open-home'),
    topBar: $('top-player-bar'),
    bottomBar: $('bottom-player-bar'),
    topDot: $('top-dot'),
    bottomDot: $('bottom-dot'),
    topName: $('top-name'),
    bottomName: $('bottom-name'),
    topBadge: $('top-badge'),
    bottomBadge: $('bottom-badge'),
    topCaptured: $('top-captured'),
    bottomCaptured: $('bottom-captured'),
    topClock: $('top-clock'),
    bottomClock: $('bottom-clock'),
    boardStage: $('board-stage'),
    boardFrame: $('board-frame'),
    board: $('chessboard'),
    hintLayer: $('hint-layer'),
    animLayer: $('anim-layer'),
    toast: $('board-toast'),
    movesPanel: $('moves-panel'),
    turnStatus: $('turn-status'),
    moveList: $('move-list'),
    puzzlePanel: $('puzzle-panel'),
    pzTheme: $('pz-theme'),
    pzMeta: $('pz-meta'),
    pzTitle: $('pz-title'),
    pzLives: $('pz-lives'),
    pzStatus: $('pz-status'),
    btnHint: $('btn-hint'),
    btnUndo: $('btn-undo'),
    btnFlip: $('btn-flip'),
    btnSecondary: $('btn-secondary'),
    btnSecIco: $('btn-sec-ico'),
    btnSecTxt: $('btn-sec-txt'),
    clubSolvedCount: $('club-solved-count'),
    setupOverlay: $('setup-overlay'),
    promoOverlay: $('promo-overlay'),
    promoChoices: $('promo-choices'),
    resultOverlay: $('result-overlay'),
    resEyebrow: $('res-eyebrow'),
    resTitle: $('res-title'),
    resSub: $('res-sub'),
    resStat1Lbl: $('res-stat1-lbl'),
    resStat1Val: $('res-stat1-val'),
    resCrownsVal: $('res-crowns-val'),
    btnDoubleCrowns: $('btn-double-crowns'),
    btnRushRevive: $('btn-rush-revive'),
    btnResPrimary: $('btn-res-primary'),
    btnResShare: $('btn-res-share'),
    btnResLeague: $('btn-res-league')
  };

  var toastTimer = null;
  function showToast(msg, ms) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.add('hidden'); }, ms || 2000);
  }

  // ---------------- Responsive Square Chessboard Sizer ----------------
  function layoutBoard() {
    var rect = els.boardStage.getBoundingClientRect();
    var w = Math.floor(rect.width);
    var h = Math.floor(rect.height);
    var size = Math.max(220, Math.min(w, h, 540));
    els.boardFrame.style.width = size + 'px';
    els.boardFrame.style.height = size + 'px';
    els.topBar.style.maxWidth = size + 'px';
    els.bottomBar.style.maxWidth = size + 'px';
  }

  // ---------------- Clocks ----------------
  function stopClock() {
    if (clockIv) { clearInterval(clockIv); clockIv = null; }
  }

  function formatClock(sec) {
    if (profile.clockSec <= 0 || mode !== 'chess') return '∞';
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function renderClocks() {
    var topColor = flipped ? 'w' : 'b';
    var botColor = flipped ? 'b' : 'w';
    var tSec = topColor === 'w' ? clockW : clockB;
    var bSec = botColor === 'w' ? clockW : clockB;
    els.topClock.textContent = formatClock(tSec);
    els.bottomClock.textContent = formatClock(bSec);
    els.topClock.classList.toggle('low-time', mode === 'chess' && profile.clockSec > 0 && tSec <= 20);
    els.bottomClock.classList.toggle('low-time', mode === 'chess' && profile.clockSec > 0 && bSec <= 20);
  }

  function startClock() {
    stopClock();
    if (mode !== 'chess' || profile.clockSec <= 0) { renderClocks(); return; }
    var last = Date.now();
    clockIv = setInterval(function () {
      if (gameOver || mode !== 'chess') { stopClock(); return; }
      var now = Date.now();
      var dt = (now - last) / 1000;
      last = now;
      if (state.turn === 'w') clockW -= dt; else clockB -= dt;
      renderClocks();
      if (clockW <= 0 || clockB <= 0) {
        stopClock();
        var winner = clockW <= 0 ? 'b' : 'w';
        finishChessMatch('timeout', winner);
      }
    }, 200);
  }

  // ---------------- Board Rendering & Animations ----------------
  function sqToVisual(sq) {
    var r = sq >> 3, c = sq & 7;
    return flipped ? { r: 7 - r, c: 7 - c } : { r: r, c: c };
  }

  function renderHintArrow() {
    if (!hintMove) { els.hintLayer.innerHTML = ''; return; }
    var a = sqToVisual(hintMove.from);
    var b = sqToVisual(hintMove.to);
    var x1 = a.c * 100 + 50, y1 = a.r * 100 + 50;
    var x2 = b.c * 100 + 50, y2 = b.r * 100 + 50;
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 1;
    var ux = dx / len, uy = dy / len;
    var ex = x2 - ux * 26, ey = y2 - uy * 26;
    els.hintLayer.innerHTML =
      '<defs><marker id="cg-arr" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">' +
      '<path d="M0,0 L6,3 L0,6 Z" fill="#ffe184"/></marker></defs>' +
      '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + ex + '" y2="' + ey + '" ' +
      'stroke="#ffe184" stroke-width="18" stroke-linecap="round" opacity="0.88" marker-end="url(#cg-arr)"/>';
  }

  function animateSlide(fromSq, toSq, piece) {
    if (!piece) return;
    var boardSize = els.board.clientWidth;
    if (!boardSize) return;
    var cell = boardSize / 8;
    var v1 = sqToVisual(fromSq);
    var v2 = sqToVisual(toSq);
    var el = document.createElement('div');
    el.className = 'anim-piece';
    el.style.width = cell + 'px';
    el.style.height = cell + 'px';
    el.style.padding = Math.round(cell * 0.05) + 'px';
    el.style.transform = 'translate3d(' + (v1.c * cell) + 'px,' + (v1.r * cell) + 'px,0)';
    el.innerHTML = PIECES.getSVG(piece);
    els.animLayer.appendChild(el);
    // Force layout then slide
    el.getBoundingClientRect();
    el.style.transform = 'translate3d(' + (v2.c * cell) + 'px,' + (v2.r * cell) + 'px,0)';
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 185);
  }

  function renderBoard() {
    var last = state.history.length ? state.history[state.history.length - 1] : null;
    var status = CE.getStatus(state);
    var checkedKingSq = status.inCheck ? CE.findKing(state.board, state.turn) : -1;

    var legalMap = {};
    for (var i = 0; i < legalFromSelected.length; i++) {
      var lm = legalFromSelected[i];
      legalMap[lm.to] = lm;
    }

    var html = '';
    for (var vr = 0; vr < 8; vr++) {
      for (var vc = 0; vc < 8; vc++) {
        var r = flipped ? 7 - vr : vr;
        var c = flipped ? 7 - vc : vc;
        var sq = (r << 3) | c;
        var isLight = ((r + c) & 1) === 0;
        var cls = 'sq ' + (isLight ? 'sq-light' : 'sq-dark');
        if (last && (sq === last.from || sq === last.to)) cls += ' last-move';
        if (sq === selectedSq) cls += ' selected';
        if (sq === checkedKingSq) cls += ' in-check';
        if (legalMap[sq]) {
          cls += (state.board[sq] || legalMap[sq].ep) ? ' legal-capture' : ' legal-quiet';
        }
        var p = state.board[sq];
        html += '<div class="' + cls + '" data-sq="' + sq + '" role="gridcell">';
        if (vc === 0) html += '<span class="coord-rank">' + CE.RANKS[r] + '</span>';
        if (vr === 7) html += '<span class="coord-file">' + CE.FILES[c] + '</span>';
        if (p) html += '<div class="piece-wrap">' + PIECES.getSVG(p) + '</div>';
        html += '</div>';
      }
    }
    els.board.innerHTML = html;
    renderHintArrow();
    renderBars();
    renderMoveList();
    renderHUD();
  }

  function renderCapturedInto(el, list, adv) {
    var order = { q: 1, r: 2, b: 3, n: 4, p: 5 };
    var sorted = list.slice().sort(function (a, b) {
      return (order[a.toLowerCase()] || 9) - (order[b.toLowerCase()] || 9);
    });
    var html = '';
    for (var i = 0; i < sorted.length; i++) {
      html += '<span class="cap-piece">' + PIECES.getSVG(sorted[i]) + '</span>';
    }
    if (adv > 0) html += '<span class="cap-adv">+' + adv + '</span>';
    el.innerHTML = html;
  }

  function renderBars() {
    var topColor = flipped ? 'w' : 'b';
    var botColor = flipped ? 'b' : 'w';
    els.topDot.className = 'player-dot ' + (topColor === 'w' ? 'dot-w' : 'dot-b');
    els.bottomDot.className = 'player-dot ' + (botColor === 'w' ? 'dot-w' : 'dot-b');

    if (mode === 'chess') {
      var aiLabel = profile.aiLevel.charAt(0).toUpperCase() + profile.aiLevel.slice(1) + ' AI';
      var aiLvlBadge = { novice: 'Lv.1', club: 'Lv.2', strategist: 'Lv.3', grandmaster: 'Lv.4' }[profile.aiLevel] || 'AI';
      if (profile.opponent === 'pvp') {
        els.topName.textContent = topColor === 'w' ? 'White Player' : 'Black Player';
        els.bottomName.textContent = botColor === 'w' ? 'White Player' : 'Black Player';
        els.topBadge.textContent = 'P2';
        els.bottomBadge.textContent = 'P1';
      } else {
        var topIsPlayer = topColor === playerColor;
        els.topName.textContent = topIsPlayer ? 'You (' + (topColor === 'w' ? 'White' : 'Black') + ')' : aiLabel;
        els.bottomName.textContent = !topIsPlayer ? 'You (' + (botColor === 'w' ? 'White' : 'Black') + ')' : aiLabel;
        els.topBadge.textContent = topIsPlayer ? String(profile.matchElo) : (aiThinking ? 'Thinking…' : aiLvlBadge);
        els.bottomBadge.textContent = !topIsPlayer ? String(profile.matchElo) : (aiThinking ? 'Thinking…' : aiLvlBadge);
      }
    } else {
      els.topName.textContent = 'Tactical Opponent';
      els.bottomName.textContent = 'You (' + (botColor === 'w' ? 'White' : 'Black') + ')';
      els.topBadge.textContent = currentPuzzle ? ('★ ' + currentPuzzle.rating) : 'Puzzle';
      els.bottomBadge.textContent = String(profile.puzzleElo);
    }

    els.topBar.classList.toggle('active-turn', !gameOver && state.turn === topColor);
    els.bottomBar.classList.toggle('active-turn', !gameOver && state.turn === botColor);

    var bal = CE.materialBalance(state.board);
    var topAdv = topColor === 'w' ? Math.max(0, bal.diff) : Math.max(0, -bal.diff);
    var botAdv = botColor === 'w' ? Math.max(0, bal.diff) : Math.max(0, -bal.diff);
    renderCapturedInto(els.topCaptured, state.captured[topColor], topAdv);
    renderCapturedInto(els.bottomCaptured, state.captured[botColor], botAdv);
    renderClocks();
  }

  function renderMoveList() {
    if (mode !== 'chess') return;
    var hist = state.history;
    if (!hist.length) {
      els.moveList.innerHTML = '<span class="move-empty">Make your opening move…</span>';
    } else {
      var html = '';
      for (var i = 0; i < hist.length; i += 2) {
        var num = (i >> 1) + 1;
        var wSan = hist[i] ? hist[i].san : '';
        var bSan = hist[i + 1] ? hist[i + 1].san : '';
        html += '<div class="move-pair"><span class="move-num">' + num + '.</span>' +
          '<span class="move-san">' + wSan + '</span>' +
          '<span class="move-san">' + bSan + '</span></div>';
      }
      els.moveList.innerHTML = html;
      els.moveList.scrollLeft = els.moveList.scrollWidth;
      els.moveList.scrollTop = els.moveList.scrollHeight;
    }

    var st = CE.getStatus(state);
    if (st.over) {
      els.turnStatus.textContent = st.type === 'checkmate' ? 'Checkmate!' : 'Draw';
    } else if (aiThinking) {
      els.turnStatus.textContent = 'AI thinking…';
    } else {
      els.turnStatus.textContent = (state.turn === 'w' ? 'White' : 'Black') + (st.inCheck ? ' (Check!)' : ' to move');
    }
  }

  function renderHUD() {
    els.hudCrowns.textContent = String(profile.crowns);
    els.hudEloLbl.textContent = mode === 'chess' ? 'ELO' : 'PZ';
    els.hudElo.textContent = String(mode === 'chess' ? profile.matchElo : profile.puzzleElo);
    els.clubSolvedCount.textContent = profile.solvedIds.length + '/' + PUZZLES.length + ' Solved';
    els.btnSound.textContent = SFX.isMuted() ? '🔇' : '🔊';

    if (mode === 'chess') {
      els.hudModeSub.textContent = profile.opponent === 'pvp'
        ? 'Pass & Play'
        : ('vs ' + profile.aiLevel.charAt(0).toUpperCase() + profile.aiLevel.slice(1) + ' AI');
      els.movesPanel.classList.remove('hidden');
      els.puzzlePanel.classList.add('hidden');
      els.btnUndo.disabled = undoStack.length === 0 || aiThinking;
      els.btnSecIco.textContent = '✦';
      els.btnSecTxt.textContent = 'New';
    } else {
      els.hudModeSub.textContent = mode === 'rush' ? ('Puzzle Rush · Streak ' + rushStreak) : (mode === 'daily' ? 'UTC Daily Tactic' : 'Tactical Puzzles');
      els.movesPanel.classList.add('hidden');
      els.puzzlePanel.classList.remove('hidden');
      els.btnUndo.disabled = true;
      els.btnSecIco.textContent = mode === 'daily' ? '↻' : '→';
      els.btnSecTxt.textContent = mode === 'daily' ? 'Retry' : 'Next';
    }

    document.querySelectorAll('.mode-tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-mode') === mode);
    });
  }

  // ---------------- Chess Match Flow ----------------
  function startChessMatch() {
    mode = 'chess';
    stopClock();
    state = CE.parseFEN(CE.START_FEN);
    undoStack = [];
    selectedSq = -1;
    legalFromSelected = [];
    hintMove = null;
    aiThinking = false;
    gameOver = false;

    if (profile.opponent === 'pvp') {
      playerColor = 'w';
      flipped = false;
    } else {
      playerColor = profile.sidePref === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : profile.sidePref;
      flipped = playerColor === 'b';
    }

    clockW = profile.clockSec;
    clockB = profile.clockSec;
    els.resultOverlay.classList.add('hidden');
    els.setupOverlay.classList.add('hidden');
    renderBoard();
    layoutBoard();
    startClock();

    if (profile.opponent === 'ai' && state.turn !== playerColor) {
      scheduleAIMove();
    }
  }

  function scheduleAIMove() {
    if (gameOver || mode !== 'chess' || profile.opponent !== 'ai') return;
    aiThinking = true;
    renderBars();
    renderMoveList();
    setTimeout(function () {
      if (gameOver || mode !== 'chess') { aiThinking = false; return; }
      var move = CE.chooseAIMove(state, profile.aiLevel);
      aiThinking = false;
      if (move) executeChessMove(move);
    }, 240);
  }

  function executeChessMove(move) {
    undoStack.push(CE.cloneState(state));
    if (undoStack.length > 60) undoStack.shift();
    hintMove = null;
    selectedSq = -1;
    legalFromSelected = [];

    var movingPiece = move.promo || move.piece;
    state = CE.makeMove(state, move);
    animateSlide(move.from, move.to, movingPiece);

    var st = CE.getStatus(state);
    if (st.inCheck) SFX.play('check');
    else if (move.promo) SFX.play('promote');
    else if (move.castle) SFX.play('castle');
    else if (move.captured) SFX.play('capture');
    else SFX.play('move');

    renderBoard();

    if (st.over) {
      finishChessMatch(st.type, st.winner);
      return;
    }

    if (mode === 'chess' && profile.opponent === 'ai' && state.turn !== playerColor) {
      scheduleAIMove();
    }
  }

  function finishChessMatch(reason, winner) {
    gameOver = true;
    stopClock();
    profile.completedRuns++;

    var isWin = profile.opponent === 'ai' ? (winner === playerColor) : !!winner;
    var isDraw = !winner;
    var eloDelta = 0;
    var crownsEarned = 10;

    if (profile.opponent === 'ai') {
      var diffBonus = { novice: 8, club: 12, strategist: 18, grandmaster: 26 }[profile.aiLevel] || 14;
      if (isDraw) { eloDelta = 2; crownsEarned = 15; }
      else if (isWin) { eloDelta = diffBonus; crownsEarned = 25 + diffBonus; }
      else { eloDelta = -Math.max(6, Math.round(diffBonus * 0.6)); crownsEarned = 8; }
      profile.matchElo = Math.max(600, profile.matchElo + eloDelta);
    } else {
      crownsEarned = 20;
    }

    profile.crowns += crownsEarned;
    saveProfile();
    SFX.play(isWin ? 'win' : (isDraw ? 'move' : 'lose'));

    if (sc && isWin) {
      var pts = 180 + (profile.aiLevel === 'grandmaster' ? 140 : profile.aiLevel === 'strategist' ? 90 : 40);
      sc.reportScore({ score: profile.matchElo, mode: 'chess', points: pts });
    }

    var headline = reason === 'checkmate' ? 'Checkmate!' : (reason === 'timeout' ? 'Time Expired!' : (reason === 'resign' ? 'Match Resigned' : 'Draw'));
    var winnerTxt = winner === 'w' ? 'White wins' : (winner === 'b' ? 'Black wins' : 'Game drawn');
    showResultModal({
      eyebrow: 'CHESS MATCH COMPLETE',
      title: headline,
      sub: winnerTxt + ' · ' + state.history.length + ' ply',
      stat1Lbl: 'MATCH ELO',
      stat1Val: profile.matchElo + (eloDelta ? (' (' + (eloDelta > 0 ? '+' : '') + eloDelta + ')') : ''),
      crowns: crownsEarned,
      canRevive: false,
      primaryText: 'Play Again'
    });

    if (window.AdManager) {
      window.AdManager.maybeShowInterstitial({ placement: 'game_over', completedRuns: profile.completedRuns });
    }
  }

  // ---------------- Puzzles, Puzzle Rush & Daily Tactical Puzzle ----------------
  function loadPuzzle(puz, targetMode) {
    mode = targetMode;
    stopClock();
    currentPuzzle = puz;
    puzzlePly = 0;
    puzzleSolved = false;
    gameOver = false;
    aiThinking = false;
    selectedSq = -1;
    legalFromSelected = [];
    hintMove = null;
    undoStack = [];

    state = CE.parseFEN(puz.fen);
    playerColor = state.turn;
    flipped = playerColor === 'b';

    els.pzTheme.textContent = puz.theme;
    els.pzMeta.textContent = mode === 'rush'
      ? ('Streak ' + rushStreak + ' · ★ ' + puz.rating)
      : (mode === 'daily' ? ('UTC Daily · ★ ' + puz.rating) : ('#' + (puzzleIndex + 1) + ' · ★ ' + puz.rating));
    els.pzTitle.textContent = puz.title;
    els.pzLives.classList.toggle('hidden', mode !== 'rush');
    if (mode === 'rush') els.pzLives.textContent = '♥'.repeat(rushLives) + '♡'.repeat(Math.max(0, 3 - rushLives));
    els.pzStatus.className = 'pz-status';
    els.pzStatus.textContent = (playerColor === 'w' ? 'White' : 'Black') + ' to move — find the winning tactic!';

    els.resultOverlay.classList.add('hidden');
    els.setupOverlay.classList.add('hidden');
    renderBoard();
    layoutBoard();
  }

  function startPuzzleMode() {
    // Pick first unsolved puzzle, or cycle
    var idx = PUZZLES.findIndex(function (p) { return profile.solvedIds.indexOf(p.id) < 0; });
    puzzleIndex = idx >= 0 ? idx : 0;
    loadPuzzle(PUZZLES[puzzleIndex], 'puzzle');
  }

  function nextPuzzle() {
    puzzleIndex = (puzzleIndex + 1) % PUZZLES.length;
    loadPuzzle(PUZZLES[puzzleIndex], 'puzzle');
  }

  function startPuzzleRush() {
    rushLives = 3;
    rushStreak = 0;
    rushRevived = false;
    rushOrder = PUZZLES.slice().sort(function (a, b) { return a.rating - b.rating; });
    loadPuzzle(rushOrder[0], 'rush');
  }

  function startDailyPuzzle() {
    var seed = 1;
    if (sc && typeof sc.getDailyChallenge === 'function') {
      var ch = sc.getDailyChallenge();
      seed = ch && ch.seed ? ch.seed : 1;
    } else {
      var d = new Date();
      seed = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    }
    var idx = Math.abs(seed) % PUZZLES.length;
    loadPuzzle(PUZZLES[idx], 'daily');
  }

  function handlePuzzleMove(move) {
    if (puzzleSolved || gameOver || !currentPuzzle) return;
    var expectedUci = currentPuzzle.moves[puzzlePly];
    var playedUci = CE.moveToUci(move);

    // Also allow any immediate checkmate if puzzle expects mate on this ply
    var testNext = CE.makeMove(state, move);
    var isAltMate = (puzzlePly === currentPuzzle.moves.length - 1) &&
      currentPuzzle.expect === 'mate' &&
      CE.getStatus(testNext).type === 'checkmate';

    if (playedUci === expectedUci || isAltMate) {
      hintMove = null;
      selectedSq = -1;
      legalFromSelected = [];
      state = testNext;
      animateSlide(move.from, move.to, move.promo || move.piece);
      puzzlePly++;

      if (puzzlePly >= currentPuzzle.moves.length) {
        // Puzzle Solved!
        puzzleSolved = true;
        SFX.play('puzzleSolved');
        if (profile.solvedIds.indexOf(currentPuzzle.id) < 0) profile.solvedIds.push(currentPuzzle.id);
        profile.puzzleElo += 14;
        var rewardCrowns = mode === 'daily' ? 40 : 15;
        profile.crowns += rewardCrowns;
        saveProfile();

        els.pzStatus.className = 'pz-status good';
        els.pzStatus.textContent = '✓ Brilliant! +' + rewardCrowns + ' Crowns';
        renderBoard();
        showToast('Brilliant Tactic! +' + rewardCrowns + ' ♛', 1600);

        if (mode === 'rush') {
          rushStreak++;
          if (rushStreak > profile.rushBest) profile.rushBest = rushStreak;
          saveProfile();
          if (sc) sc.reportScore({ score: rushStreak, mode: 'rush', points: 65 });
          setTimeout(function () {
            if (mode !== 'rush' || gameOver) return;
            var nextP = rushOrder[rushStreak % rushOrder.length];
            loadPuzzle(nextP, 'rush');
          }, 850);
        } else if (mode === 'daily') {
          if (sc) sc.completeDaily(profile.puzzleElo);
          setTimeout(function () {
            showResultModal({
              eyebrow: 'UTC DAILY TACTIC SOLVED',
              title: currentPuzzle.title,
              sub: currentPuzzle.theme + ' · Rated ★ ' + currentPuzzle.rating,
              stat1Lbl: 'PUZZLE ELO',
              stat1Val: profile.puzzleElo + ' (+14)',
              crowns: rewardCrowns,
              canRevive: false,
              primaryText: 'More Puzzles'
            });
          }, 700);
        } else {
          if (sc) sc.reportScore({ score: profile.puzzleElo, mode: 'puzzle', points: 45 });
        }
      } else {
        // Play opponent's forced reply
        SFX.play(move.captured ? 'capture' : 'move');
        els.pzStatus.className = 'pz-status good';
        els.pzStatus.textContent = 'Correct! Keep calculating…';
        renderBoard();
        var replyUci = currentPuzzle.moves[puzzlePly];
        setTimeout(function () {
          if (gameOver || !currentPuzzle) return;
          var rm = CE.uciToMove(state, replyUci);
          if (rm) {
            state = CE.makeMove(state, rm);
            animateSlide(rm.from, rm.to, rm.promo || rm.piece);
            SFX.play(rm.captured ? 'capture' : 'move');
            puzzlePly++;
            renderBoard();
          }
        }, 320);
      }
    } else {
      // Wrong move!
      SFX.play('wrong');
      selectedSq = -1;
      legalFromSelected = [];
      profile.puzzleElo = Math.max(600, profile.puzzleElo - 8);
      saveProfile();

      if (mode === 'rush') {
        rushLives--;
        els.pzLives.textContent = '♥'.repeat(Math.max(0, rushLives)) + '♡'.repeat(Math.max(0, 3 - rushLives));
        if (rushLives <= 0) {
          gameOver = true;
          profile.completedRuns++;
          var rushCrowns = Math.max(10, rushStreak * 12);
          profile.crowns += rushCrowns;
          saveProfile();
          showResultModal({
            eyebrow: 'PUZZLE RUSH ENDED',
            title: rushStreak + ' Tactics Solved!',
            sub: 'Best Streak: ' + profile.rushBest + ' · Puzzle Elo ' + profile.puzzleElo,
            stat1Lbl: 'STREAK',
            stat1Val: String(rushStreak),
            crowns: rushCrowns,
            canRevive: !rushRevived,
            primaryText: 'New Rush'
          });
          if (window.AdManager) {
            window.AdManager.maybeShowInterstitial({ placement: 'game_over', completedRuns: profile.completedRuns });
          }
          renderBoard();
          return;
        }
      }

      els.pzStatus.className = 'pz-status bad';
      els.pzStatus.textContent = 'Not the best move — try again or use Grandmaster Hint!';
      showToast('Try again — look closer!', 1400);
      renderBoard();
    }
  }

  // ---------------- Board Click / Tap Handling ----------------
  function onSquareClick(sq) {
    if (gameOver || aiThinking) return;
    if (mode === 'chess' && profile.opponent === 'ai' && state.turn !== playerColor) return;
    if (mode !== 'chess' && (puzzleSolved || state.turn !== playerColor)) return;

    // If tapping a legal destination for selected piece
    if (selectedSq >= 0) {
      var matching = legalFromSelected.filter(function (m) { return m.to === sq; });
      if (matching.length > 0) {
        if (matching.length > 1 && matching[0].promo) {
          openPromotionModal(matching);
          return;
        }
        if (mode === 'chess') executeChessMove(matching[0]);
        else handlePuzzleMove(matching[0]);
        return;
      }
    }

    // Select own piece
    var p = state.board[sq];
    if (p && CE.pieceColor(p) === state.turn) {
      if (selectedSq === sq) {
        selectedSq = -1;
        legalFromSelected = [];
      } else {
        selectedSq = sq;
        legalFromSelected = CE.generateLegalMoves(state).filter(function (m) { return m.from === sq; });
        SFX.play('click');
      }
      renderBoard();
    } else if (selectedSq >= 0) {
      selectedSq = -1;
      legalFromSelected = [];
      renderBoard();
    }
  }

  function openPromotionModal(promoMoves) {
    pendingPromo = promoMoves;
    var html = '';
    promoMoves.forEach(function (m, idx) {
      html += '<button class="promo-btn" data-idx="' + idx + '">' + PIECES.getSVG(m.promo) + '</button>';
    });
    els.promoChoices.innerHTML = html;
    els.promoOverlay.classList.remove('hidden');
  }

  // ---------------- Result Modal ----------------
  function showResultModal(cfg) {
    lastResultCrowns = cfg.crowns || 0;
    lastResultDoubled = false;
    els.resEyebrow.textContent = cfg.eyebrow;
    els.resTitle.textContent = cfg.title;
    els.resSub.textContent = cfg.sub;
    els.resStat1Lbl.textContent = cfg.stat1Lbl;
    els.resStat1Val.textContent = cfg.stat1Val;
    els.resCrownsVal.textContent = '+' + lastResultCrowns + ' ♛';
    els.btnDoubleCrowns.disabled = false;
    els.btnDoubleCrowns.textContent = '▶ 2× Crowns (Ad)';
    els.btnRushRevive.classList.toggle('hidden', !cfg.canRevive);
    els.btnResPrimary.textContent = cfg.primaryText || 'Play Again';
    els.resultOverlay.classList.remove('hidden');
  }

  // ---------------- Rewarded Ad Actions ----------------
  async function handleHintAd() {
    if (gameOver || aiThinking) return;
    var res = await window.AdManager.showRewarded({ rewardText: 'Grandmaster Hint' });
    if (!res || !res.rewarded) { showToast('Ad skipped — no hint granted'); return; }
    SFX.play('hint');
    if (mode === 'chess') {
      hintMove = CE.getBestHintMove(state);
      if (hintMove) {
        renderHintArrow();
        showToast('Grandmaster Hint: ' + CE.moveToSAN(state, hintMove), 3200);
      }
    } else if (currentPuzzle && !puzzleSolved) {
      var uci = currentPuzzle.moves[puzzlePly];
      var m = CE.uciToMove(state, uci);
      if (m) {
        hintMove = m;
        renderHintArrow();
        els.pzStatus.className = 'pz-status good';
        els.pzStatus.textContent = '💡 ' + currentPuzzle.hint;
        showToast('Hint: ' + CE.moveToSAN(state, m), 3400);
      }
    }
  }

  async function handleUndoAd() {
    if (mode !== 'chess' || undoStack.length === 0 || aiThinking) return;
    var res = await window.AdManager.showRewarded({ rewardText: 'Undo Last Turn' });
    if (!res || !res.rewarded) { showToast('Ad skipped — move kept'); return; }
    var plies = (profile.opponent === 'ai' && undoStack.length >= 2 && state.turn === playerColor) ? 2 : 1;
    for (var i = 0; i < plies && undoStack.length; i++) state = undoStack.pop();
    gameOver = false;
    selectedSq = -1;
    legalFromSelected = [];
    hintMove = null;
    SFX.play('move');
    renderBoard();
    showToast('Move undone!');
  }

  // ---------------- Setup Modal Sync ----------------
  function syncSetupModal() {
    function mark(containerId, val) {
      var box = $(containerId);
      if (!box) return;
      box.querySelectorAll('.seg-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-val') === String(val));
      });
    }
    mark('seg-opponent', profile.opponent);
    mark('seg-ai', profile.aiLevel);
    mark('seg-clock', profile.clockSec);
    mark('seg-side', profile.sidePref);
    mark('seg-theme', profile.boardTheme);
    $('ai-level-group').classList.toggle('hidden', profile.opponent === 'pvp');
    $('side-group').classList.toggle('hidden', profile.opponent === 'pvp');
  }

  // ---------------- Wire Events ----------------
  function wireEvents() {
    els.board.addEventListener('click', function (e) {
      var sqEl = e.target.closest('.sq');
      if (!sqEl) return;
      onSquareClick(parseInt(sqEl.getAttribute('data-sq'), 10));
    });

    els.promoChoices.addEventListener('click', function (e) {
      var btn = e.target.closest('.promo-btn');
      if (!btn || !pendingPromo) return;
      var move = pendingPromo[parseInt(btn.getAttribute('data-idx'), 10)];
      pendingPromo = null;
      els.promoOverlay.classList.add('hidden');
      if (mode === 'chess') executeChessMove(move);
      else handlePuzzleMove(move);
    });

    document.querySelectorAll('.mode-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var m = tab.getAttribute('data-mode');
        SFX.play('click');
        if (m === 'chess') startChessMatch();
        else if (m === 'puzzle') startPuzzleMode();
        else if (m === 'rush') startPuzzleRush();
        else if (m === 'daily') startDailyPuzzle();
      });
    });

    els.btnHint.addEventListener('click', handleHintAd);
    els.btnUndo.addEventListener('click', handleUndoAd);
    els.btnFlip.addEventListener('click', function () {
      flipped = !flipped;
      SFX.play('click');
      renderBoard();
    });

    els.btnSecondary.addEventListener('click', async function () {
      SFX.play('click');
      if (mode === 'chess') {
        syncSetupModal();
        els.setupOverlay.classList.remove('hidden');
      } else if (mode === 'daily') {
        var res = await window.AdManager.showRewarded({ rewardText: 'Daily Puzzle Retry' });
        if (res && res.rewarded) startDailyPuzzle();
      } else if (mode === 'rush') {
        startPuzzleRush();
      } else {
        nextPuzzle();
      }
    });

    els.btnSound.addEventListener('click', function () {
      SFX.toggleMute();
      renderHUD();
    });

    els.btnLeague.addEventListener('click', function () { if (sc) sc.openLeague(); });
    $('btn-side-league').addEventListener('click', function () { if (sc) sc.openLeague(); });
    $('btn-side-daily').addEventListener('click', startDailyPuzzle);
    $('btn-side-setup').addEventListener('click', function () { syncSetupModal(); els.setupOverlay.classList.remove('hidden'); });

    els.btnSettings.addEventListener('click', function () { syncSetupModal(); els.setupOverlay.classList.remove('hidden'); });
    els.btnOpenHome.addEventListener('click', function () { syncSetupModal(); els.setupOverlay.classList.remove('hidden'); });
    $('btn-close-setup').addEventListener('click', function () { els.setupOverlay.classList.add('hidden'); });

    function bindSeg(id, key, isNum) {
      $(id).addEventListener('click', function (e) {
        var b = e.target.closest('.seg-btn');
        if (!b) return;
        var v = b.getAttribute('data-val');
        profile[key] = isNum ? parseInt(v, 10) : v;
        if (key === 'boardTheme') els.app.setAttribute('data-board-theme', profile.boardTheme);
        saveProfile();
        syncSetupModal();
        SFX.play('click');
      });
    }
    bindSeg('seg-opponent', 'opponent', false);
    bindSeg('seg-ai', 'aiLevel', false);
    bindSeg('seg-clock', 'clockSec', true);
    bindSeg('seg-side', 'sidePref', false);
    bindSeg('seg-theme', 'boardTheme', false);

    $('btn-start-match').addEventListener('click', startChessMatch);
    $('btn-setup-puzzles').addEventListener('click', startPuzzleMode);
    $('btn-setup-rush').addEventListener('click', startPuzzleRush);
    $('btn-setup-privacy').addEventListener('click', function () {
      els.setupOverlay.classList.add('hidden');
      if (window.AdManager) window.AdManager.showPrivacyOptions();
    });
    $('btn-setup-resign').addEventListener('click', function () {
      els.setupOverlay.classList.add('hidden');
      if (mode === 'chess' && !gameOver) {
        finishChessMatch('resign', CE.opp(state.turn));
      }
    });

    // Result Modal Buttons
    els.btnDoubleCrowns.addEventListener('click', async function () {
      if (lastResultDoubled || !lastResultCrowns) return;
      var res = await window.AdManager.showRewarded({ rewardText: '2× Crowns Bonus' });
      if (res && res.rewarded) {
        lastResultDoubled = true;
        profile.crowns += lastResultCrowns;
        saveProfile();
        els.resCrownsVal.textContent = '+' + (lastResultCrowns * 2) + ' ♛ (2×)';
        els.btnDoubleCrowns.disabled = true;
        els.btnDoubleCrowns.textContent = '✓ Crowns Doubled!';
        renderHUD();
        SFX.play('win');
      }
    });

    els.btnRushRevive.addEventListener('click', async function () {
      if (rushRevived) return;
      var res = await window.AdManager.showRewarded({ rewardText: 'Puzzle Rush Revive (+1 ♥)' });
      if (res && res.rewarded) {
        rushRevived = true;
        rushLives = 1;
        gameOver = false;
        els.resultOverlay.classList.add('hidden');
        els.pzLives.textContent = '♥♡♡';
        els.pzStatus.className = 'pz-status good';
        els.pzStatus.textContent = 'Revived! Find the tactic to extend your streak!';
        renderBoard();
        SFX.play('promote');
      }
    });

    els.btnResPrimary.addEventListener('click', function () {
      els.resultOverlay.classList.add('hidden');
      if (mode === 'chess') startChessMatch();
      else if (mode === 'rush') startPuzzleRush();
      else startPuzzleMode();
    });

    els.btnResShare.addEventListener('click', function () { if (sc) sc.openShare(); });
    els.btnResLeague.addEventListener('click', function () { if (sc) sc.openLeague(); });

    window.addEventListener('resize', layoutBoard);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(layoutBoard).observe(els.boardStage);
    }
  }

  // ---------------- Boot ----------------
  async function boot() {
    loadProfile();
    els.app.setAttribute('data-board-theme', profile.boardTheme);
    wireEvents();
    startChessMatch();

    if (window.SocialCompetitive) {
      sc = window.SocialCompetitive.init({
        gameId: 'crown-gambit',
        gameName: 'Crown & Gambit',
        callsignPrefix: 'GM',
        adManager: window.AdManager,
        hooks: {
          startDaily: function () { startDailyPuzzle(); },
          grantReward: function (r) {
            if (r && r.coins) { profile.crowns += r.coins; saveProfile(); renderHUD(); }
          },
          getShareScore: function () {
            return mode === 'rush' ? rushStreak : profile.matchElo;
          },
          playSound: function (n) { SFX.play(n); }
        }
      });
    }

    if (window.AdManager) {
      await window.AdManager.init();
      await window.AdManager.showBanner();
    }

    // Expose clean test hook for automated QA
    window.CrownGambit = {
      startChessMatch: startChessMatch,
      startPuzzleMode: startPuzzleMode,
      startPuzzleRush: startPuzzleRush,
      startDailyPuzzle: startDailyPuzzle,
      getState: function () {
        return {
          mode: mode,
          fen: CE.toFEN(state),
          turn: state.turn,
          movesCount: state.history.length,
          puzzleId: currentPuzzle ? currentPuzzle.id : null,
          puzzleSolved: puzzleSolved,
          puzzlesTotal: PUZZLES.length
        };
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
