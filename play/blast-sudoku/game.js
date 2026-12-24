/* Blast Sudoku — Main Game Controller, Bomb Defusal Engine, FX Canvas & Social Integration */
(function () {
  'use strict';

  var SAVE_KEY = 'blastSudokuState_v1';
  var META_KEY = 'blastSudokuMeta_v1';

  var meta = {
    coins: 100,
    completedPuzzles: 0,
    bestScore: 0,
    autoNotes: true,
    highlightConflicts: true
  };

  var state = {
    mode: 'bomb',         // 'bomb' | 'blitz' | 'classic'
    difficulty: 'medium', // 'easy' | 'medium' | 'hard' | 'expert' | 'chaos'
    isDaily: false,
    dailyId: null,
    seed: 0,
    puzzle: [],
    solution: [],
    board: [],
    notes: [],            // array of 81 arrays of digits
    bombs: {},            // { cellIdx: fuseRemaining }
    shields: 3,
    score: 0,
    defusedCount: 0,
    defuseStreak: 0,
    movesMade: 0,
    freeHints: 2,
    revivedThisPuzzle: false,
    doubledWinCoins: false,
    elapsedSec: 0,
    selected: -1,
    notesMode: false,
    undoStack: [],
    status: 'playing'     // 'playing' | 'won' | 'lost'
  };

  var sc = null;
  var timerIv = null;
  var toastTimeout = null;
  var particles = [];
  var shockwaves = [];
  var fxRunning = false;
  var fxCanvas = null;
  var fxCtx = null;

  // DOM refs
  var elBoard, elNumpad, elBezel, elToast;

  function loadMeta() {
    try {
      var raw = localStorage.getItem(META_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        Object.assign(meta, parsed);
      }
    } catch (e) {}
  }

  function saveMeta() {
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {}
  }

  function saveGame() {
    try {
      var copy = Object.assign({}, state, { undoStack: state.undoStack.slice(-25) });
      localStorage.setItem(SAVE_KEY, JSON.stringify(copy));
    } catch (e) {}
  }

  function loadSavedGame() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.board) || parsed.board.length !== 81 || parsed.status !== 'playing') {
        return false;
      }
      state = parsed;
      if (!Array.isArray(state.notes) || state.notes.length !== 81) {
        state.notes = Array.from({ length: 81 }, function () { return []; });
      }
      if (!state.bombs || typeof state.bombs !== 'object') state.bombs = {};
      if (!Array.isArray(state.undoStack)) state.undoStack = [];
      return true;
    } catch (e) {
      return false;
    }
  }

  function formatTime(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function showToast(text, variant, ms) {
    if (!elToast) return;
    elToast.textContent = text;
    elToast.className = 'toast-banner' + (variant ? (' ' + variant) : '');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function () {
      elToast.classList.add('hidden');
    }, ms || 2600);
  }

  // ---------------- FX Canvas Engine ----------------
  function resizeFxCanvas() {
    if (!fxCanvas || !elBezel) return;
    var rect = fxCanvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    fxCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    fxCtx = fxCanvas.getContext('2d');
    if (fxCtx) fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function cellCenterPx(idx) {
    if (!fxCanvas) return { x: 0, y: 0 };
    var rect = fxCanvas.getBoundingClientRect();
    var r = (idx / 9) | 0;
    var c = idx % 9;
    return {
      x: ((c + 0.5) / 9) * rect.width,
      y: ((r + 0.5) / 9) * rect.height
    };
  }

  function spawnDefuseFX(idx, streak) {
    var pt = cellCenterPx(idx);
    shockwaves.push({
      x: pt.x, y: pt.y, r: 6, maxR: 72 + streak * 10,
      color: '#2cf59b', alpha: 0.95, lineWidth: 4
    });
    var count = 18 + Math.min(streak, 5) * 4;
    for (var i = 0; i < count; i++) {
      var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      var spd = 1.8 + Math.random() * 4.2;
      particles.push({
        x: pt.x, y: pt.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 3,
        color: i % 3 === 0 ? '#ffe08a' : '#2cf59b',
        life: 1
      });
    }
    startFxLoop();
  }

  function spawnDetonateFX(idx) {
    var pt = cellCenterPx(idx);
    shockwaves.push({
      x: pt.x, y: pt.y, r: 8, maxR: 115,
      color: '#ff3b5c', alpha: 1, lineWidth: 6
    });
    for (var i = 0; i < 28; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 2.2 + Math.random() * 5.2;
      particles.push({
        x: pt.x, y: pt.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.5 + Math.random() * 3.8,
        color: i % 2 === 0 ? '#ff3b5c' : '#ffaa2c',
        life: 1
      });
    }
    if (elBezel) {
      elBezel.classList.remove('shake');
      void elBezel.offsetWidth;
      elBezel.classList.add('shake');
    }
    startFxLoop();
  }

  function startFxLoop() {
    if (fxRunning) return;
    fxRunning = true;
    requestAnimationFrame(stepFx);
  }

  function stepFx() {
    if (!fxCtx || !fxCanvas) { fxRunning = false; return; }
    var rect = fxCanvas.getBoundingClientRect();
    fxCtx.clearRect(0, 0, rect.width, rect.height);

    for (var i = shockwaves.length - 1; i >= 0; i--) {
      var sw = shockwaves[i];
      sw.r += (sw.maxR - sw.r) * 0.16 + 1.5;
      sw.alpha -= 0.045;
      if (sw.alpha <= 0) { shockwaves.splice(i, 1); continue; }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, sw.alpha);
      fxCtx.strokeStyle = sw.color;
      fxCtx.lineWidth = sw.lineWidth * sw.alpha;
      fxCtx.beginPath();
      fxCtx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      fxCtx.stroke();
      fxCtx.restore();
    }

    for (var j = particles.length - 1; j >= 0; j--) {
      var p = particles[j];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= 0.032;
      if (p.life <= 0) { particles.splice(j, 1); continue; }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, p.life);
      fxCtx.fillStyle = p.color;
      fxCtx.beginPath();
      fxCtx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.restore();
    }

    if (shockwaves.length > 0 || particles.length > 0) {
      requestAnimationFrame(stepFx);
    } else {
      fxRunning = false;
    }
  }

  // ---------------- Puzzle Setup & Bomb Spawning ----------------
  function spawnBombs(count, rng) {
    if (state.mode === 'classic') return;
    var cfg = SudokuEngine.DIFFICULTIES[state.difficulty] || SudokuEngine.DIFFICULTIES.medium;
    var empties = [];
    for (var i = 0; i < 81; i++) {
      if (state.board[i] === 0 && state.bombs[i] === undefined) {
        empties.push(i);
      }
    }
    if (!empties.length) return;

    // Prefer cells with fewer candidates so early bombs feel fair and tactical
    empties.sort(function (a, b) {
      var ca = SudokuEngine.getCandidates(state.board, a).length;
      var cb = SudokuEngine.getCandidates(state.board, b).length;
      return ca - cb;
    });

    var poolSize = Math.min(empties.length, Math.max(count * 3, 10));
    var pool = empties.slice(0, poolSize);
    var rand = rng || Math.random;
    for (var k = 0; k < count && pool.length > 0; k++) {
      var pickPos = Math.floor(rand() * pool.length);
      var idx = pool.splice(pickPos, 1)[0];
      var baseFuse = state.mode === 'blitz' ? cfg.blitzFuse : cfg.bombFuse;
      state.bombs[idx] = baseFuse + (k % 2);
    }
  }

  function startNewGame(opts) {
    opts = opts || {};
    var mode = opts.mode || state.mode || 'bomb';
    var diff = opts.difficulty || state.difficulty || 'medium';
    var isDaily = !!opts.isDaily;
    var seed = opts.seed !== undefined ? opts.seed : ((Date.now() ^ (Math.random() * 0xFFFFFFFF)) >>> 0);

    var gen = SudokuEngine.generatePuzzle(diff, seed);
    var cfg = SudokuEngine.DIFFICULTIES[diff] || SudokuEngine.DIFFICULTIES.medium;

    state = {
      mode: mode,
      difficulty: diff,
      isDaily: isDaily,
      dailyId: opts.dailyId || null,
      seed: gen.seed,
      puzzle: gen.puzzle.slice(),
      solution: gen.solution.slice(),
      board: gen.puzzle.slice(),
      notes: Array.from({ length: 81 }, function () { return []; }),
      bombs: {},
      shields: 3,
      score: 0,
      defusedCount: 0,
      defuseStreak: 0,
      movesMade: 0,
      freeHints: 2,
      revivedThisPuzzle: false,
      doubledWinCoins: false,
      elapsedSec: 0,
      selected: -1,
      notesMode: false,
      undoStack: [],
      status: 'playing'
    };

    if (mode !== 'classic') {
      var bombRng = SudokuEngine.mulberry32(String(gen.seed) + '_bombs');
      spawnBombs(cfg.initialBombs, bombRng);
    }

    // Auto-select first bomb or first empty cell for immediate tactile clarity
    var bombKeys = Object.keys(state.bombs);
    if (bombKeys.length > 0) {
      state.selected = Number(bombKeys[0]);
    } else {
      state.selected = state.board.indexOf(0);
    }

    closeAllModals();
    renderAll();
    saveGame();
    startTimer();
  }

  // ---------------- Timer & Blitz Tick ----------------
  function startTimer() {
    if (timerIv) clearInterval(timerIv);
    timerIv = setInterval(function () {
      if (state.status !== 'playing') return;
      if (window.AdManager && AdManager.isBusy()) return;
      var anyModalOpen = document.querySelector('.modal-overlay:not(.hidden), .sc-overlay:not(.hidden)');
      if (anyModalOpen) return;

      state.elapsedSec++;
      var elT = document.getElementById('hud-timer');
      if (elT) elT.textContent = formatTime(state.elapsedSec);

      if (state.mode === 'blitz') {
        tickBombs(1);
      }
    }, 1000);
  }

  function tickBombs(step) {
    if (state.mode === 'classic' || state.status !== 'playing') return;
    var keys = Object.keys(state.bombs);
    if (!keys.length) return;

    var detonated = [];
    var minFuse = Infinity;

    for (var i = 0; i < keys.length; i++) {
      var idx = Number(keys[i]);
      state.bombs[idx] = Math.max(0, state.bombs[idx] - step);
      if (state.bombs[idx] <= 0) {
        detonated.push(idx);
      } else if (state.bombs[idx] < minFuse) {
        minFuse = state.bombs[idx];
      }
    }

    if (detonated.length > 0) {
      for (var d = 0; d < detonated.length; d++) {
        detonateBomb(detonated[d], 'FUSE EXPIRED');
      }
    } else if (minFuse <= 2) {
      BlastAudio.fuseTick(minFuse === 1);
    }

    renderBoard();
    renderTelemetry();
    saveGame();
  }

  function detonateBomb(idx, reason) {
    delete state.bombs[idx];
    state.defuseStreak = 0;
    state.shields = Math.max(0, state.shields - 1);
    BlastAudio.detonate();
    spawnDetonateFX(idx);
    showToast('💥 ' + reason + '! Blast Shield cracked (' + state.shields + '/3 left)', 'crimson', 2400);

    // Reveal the blown cell so player isn't stuck on an impossible loop
    if (state.board[idx] === 0 && state.shields > 0) {
      state.board[idx] = state.solution[idx];
      state.notes[idx] = [];
      clearPeerNotes(idx, state.board[idx]);
    }

    if (state.shields <= 0) {
      triggerGameOver();
    } else {
      checkCompletion();
    }
  }

  function clearPeerNotes(idx, digit) {
    if (!meta.autoNotes || !digit) return;
    var r = (idx / 9) | 0;
    var c = idx % 9;
    var br = ((r / 3) | 0) * 3;
    var bc = ((c / 3) | 0) * 3;
    for (var i = 0; i < 9; i++) {
      var peers = [
        r * 9 + i,
        i * 9 + c,
        (br + ((i / 3) | 0)) * 9 + (bc + (i % 3))
      ];
      for (var p = 0; p < 3; p++) {
        var arr = state.notes[peers[p]];
        var pos = arr.indexOf(digit);
        if (pos !== -1) arr.splice(pos, 1);
      }
    }
  }

  function checkUnitRipples(idx) {
    var r = (idx / 9) | 0;
    var c = idx % 9;
    var br = ((r / 3) | 0) * 3;
    var bc = ((c / 3) | 0) * 3;
    var completedCells = [];

    var rowOk = true, colOk = true, boxOk = true;
    for (var i = 0; i < 9; i++) {
      if (state.board[r * 9 + i] !== state.solution[r * 9 + i]) rowOk = false;
      if (state.board[i * 9 + c] !== state.solution[i * 9 + c]) colOk = false;
      if (state.board[(br + ((i / 3) | 0)) * 9 + (bc + (i % 3))] !== state.solution[(br + ((i / 3) | 0)) * 9 + (bc + (i % 3))]) boxOk = false;
    }

    if (rowOk) for (var j = 0; j < 9; j++) completedCells.push(r * 9 + j);
    if (colOk) for (var k = 0; k < 9; k++) completedCells.push(k * 9 + c);
    if (boxOk) for (var m = 0; m < 9; m++) completedCells.push((br + ((m / 3) | 0)) * 9 + (bc + (m % 3)));

    if (completedCells.length > 0) {
      BlastAudio.lineComplete();
      state.score += Math.round(150 * (SudokuEngine.DIFFICULTIES[state.difficulty].scoreMult || 1));
      setTimeout(function () {
        completedCells.forEach(function (ci) {
          var cellEl = elBoard && elBoard.children[ci];
          if (cellEl) {
            cellEl.classList.remove('ripple-win');
            void cellEl.offsetWidth;
            cellEl.classList.add('ripple-win');
          }
        });
      }, 20);
    }
  }

  // ---------------- Core Player Input ----------------
  function placeDigit(digit) {
    if (state.status !== 'playing') return;
    var idx = state.selected;
    if (idx < 0 || idx >= 81) return;
    if (state.puzzle[idx] !== 0) return; // cannot overwrite given clue

    if (state.notesMode) {
      if (state.board[idx] !== 0) return;
      state.undoStack.push({
        type: 'note', idx: idx,
        prevNotes: state.notes[idx].slice()
      });
      var pos = state.notes[idx].indexOf(digit);
      if (pos === -1) {
        state.notes[idx].push(digit);
        state.notes[idx].sort();
      } else {
        state.notes[idx].splice(pos, 1);
      }
      BlastAudio.note();
      renderBoard();
      saveGame();
      return;
    }

    // Ignore redundant same value
    if (state.board[idx] === digit) return;

    var cfg = SudokuEngine.DIFFICULTIES[state.difficulty] || SudokuEngine.DIFFICULTIES.medium;
    var isCorrect = (digit === state.solution[idx]);
    var wasBomb = state.bombs[idx] !== undefined;

    if (isCorrect) {
      state.undoStack.push({
        type: 'place', idx: idx,
        prevVal: state.board[idx],
        prevNotes: state.notes[idx].slice()
      });
      state.board[idx] = digit;
      state.notes[idx] = [];
      clearPeerNotes(idx, digit);
      state.movesMade++;

      if (wasBomb) {
        delete state.bombs[idx];
        state.defusedCount++;
        state.defuseStreak = Math.min(5, state.defuseStreak + 1);
        var bonus = Math.round(250 * state.defuseStreak * cfg.scoreMult);
        state.score += bonus;
        BlastAudio.defuse(state.defuseStreak);
        spawnDefuseFX(idx, state.defuseStreak);
        showToast('🛡️ BOMB DEFUSED! +' + bonus + ' (STREAK x' + state.defuseStreak + ')', 'emerald', 2200);
      } else {
        var pts = Math.round(40 * cfg.scoreMult);
        state.score += pts;
        BlastAudio.place(state.defuseStreak);
      }

      checkUnitRipples(idx);

      // In Bomb Defusal mode, each move ticks remaining bombs & periodically arms a new bomb
      if (state.mode === 'bomb') {
        tickBombs(1);
        var activeCount = Object.keys(state.bombs).length;
        var emptiesLeft = state.board.filter(function (v) { return v === 0; }).length;
        if (state.status === 'playing' && emptiesLeft > 4 && activeCount < cfg.maxBombs && (state.movesMade % cfg.spawnEvery === 0 || activeCount === 0)) {
          spawnBombs(1);
        }
      }

      checkCompletion();
    } else {
      // Mistake!
      BlastAudio.error();
      if (wasBomb) {
        detonateBomb(idx, 'WRONG DIGIT ON BOMB');
      } else {
        state.defuseStreak = 0;
        if (state.mode !== 'classic') {
          state.shields = Math.max(0, state.shields - 1);
          showToast('⚠️ Wrong digit! Blast Shield cracked (' + state.shields + '/3)', 'crimson', 2000);
          if (elBezel) {
            elBezel.classList.remove('shake');
            void elBezel.offsetWidth;
            elBezel.classList.add('shake');
          }
          if (state.shields <= 0) triggerGameOver();
        } else {
          // In Classic Zen mode, place digit so conflict highlight shows and let player fix it
          state.undoStack.push({
            type: 'place', idx: idx,
            prevVal: state.board[idx],
            prevNotes: state.notes[idx].slice()
          });
          state.board[idx] = digit;
          showToast('Conflict detected — try another digit', 'crimson', 1600);
        }
      }
    }

    renderAll();
    saveGame();
  }

  function eraseSelected() {
    if (state.status !== 'playing') return;
    var idx = state.selected;
    if (idx < 0 || state.puzzle[idx] !== 0) return;
    if (state.board[idx] === 0 && state.notes[idx].length === 0) return;

    state.undoStack.push({
      type: 'erase', idx: idx,
      prevVal: state.board[idx],
      prevNotes: state.notes[idx].slice()
    });
    state.board[idx] = 0;
    state.notes[idx] = [];
    BlastAudio.erase();
    renderAll();
    saveGame();
  }

  function undoMove() {
    if (state.status !== 'playing' || !state.undoStack.length) return;
    var last = state.undoStack.pop();
    if (last.type === 'note') {
      state.notes[last.idx] = last.prevNotes;
    } else {
      state.board[last.idx] = last.prevVal;
      state.notes[last.idx] = last.prevNotes;
    }
    state.selected = last.idx;
    BlastAudio.click();
    renderAll();
    saveGame();
  }

  // ---------------- Boosters & Rewarded Ads ----------------
  async function useSmartHint() {
    if (state.status !== 'playing') return;
    var hint = SudokuEngine.findLogicalHint(state.board, state.solution, state.bombs);
    if (!hint) return;

    if (state.freeHints > 0) {
      state.freeHints--;
      applyHint(hint);
      return;
    }

    var res = await AdManager.showRewarded('smart_hint', 'Smart Logical Hint');
    if (res && res.rewarded) {
      applyHint(hint);
    }
  }

  function applyHint(hint) {
    state.selected = hint.idx;
    var wasBomb = state.bombs[hint.idx] !== undefined;
    state.board[hint.idx] = hint.val;
    state.notes[hint.idx] = [];
    clearPeerNotes(hint.idx, hint.val);

    if (wasBomb) {
      delete state.bombs[hint.idx];
      state.defusedCount++;
      spawnDefuseFX(hint.idx, Math.max(1, state.defuseStreak));
    }

    BlastAudio.hint();
    showToast('💡 ' + hint.reason, 'emerald', 3800);
    renderAll();

    var cellEl = elBoard && elBoard.children[hint.idx];
    if (cellEl) {
      cellEl.classList.remove('hint-glow');
      void cellEl.offsetWidth;
      cellEl.classList.add('hint-glow');
    }

    checkCompletion();
    saveGame();
  }

  async function useDefuseBooster() {
    if (state.status !== 'playing') return;
    var keys = Object.keys(state.bombs);
    if (!keys.length) {
      showToast('No active bombs to defuse right now!', '', 1800);
      return;
    }

    var res = await AdManager.showRewarded('defuse_bomb', 'Instant Defuse Urgent Bomb');
    if (!res || !res.rewarded) return;

    // Find most urgent bomb
    var urgentIdx = Number(keys[0]);
    var minF = state.bombs[urgentIdx];
    for (var i = 1; i < keys.length; i++) {
      var k = Number(keys[i]);
      if (state.bombs[k] < minF) { minF = state.bombs[k]; urgentIdx = k; }
    }

    delete state.bombs[urgentIdx];
    state.board[urgentIdx] = state.solution[urgentIdx];
    state.notes[urgentIdx] = [];
    clearPeerNotes(urgentIdx, state.board[urgentIdx]);
    state.defusedCount++;
    state.defuseStreak = Math.min(5, state.defuseStreak + 1);
    state.selected = urgentIdx;

    BlastAudio.defuse(state.defuseStreak);
    spawnDefuseFX(urgentIdx, state.defuseStreak);
    showToast('❄️ URGENT BOMB FROZEN & DEFUSED!', 'emerald', 2400);
    checkCompletion();
    renderAll();
    saveGame();
  }

  // ---------------- Completion & Game Over ----------------
  function checkCompletion() {
    for (var i = 0; i < 81; i++) {
      if (state.board[i] !== state.solution[i]) return false;
    }
    if (state.status === 'won') return true;
    state.status = 'won';

    var cfg = SudokuEngine.DIFFICULTIES[state.difficulty] || SudokuEngine.DIFFICULTIES.medium;
    var speedBonus = Math.max(0, Math.round((600 - state.elapsedSec) * 1.5 * cfg.scoreMult));
    var shieldBonus = state.shields * 150;
    state.score += speedBonus + shieldBonus;

    var coinsEarned = cfg.coinReward + (state.isDaily ? 40 : 0);
    meta.coins += coinsEarned;
    meta.completedPuzzles++;
    if (state.score > meta.bestScore) meta.bestScore = state.score;
    saveMeta();
    saveGame();

    BlastAudio.victory();

    // Report to Weekly League / Daily Challenge
    if (sc) {
      sc.reportScore({
        score: state.score,
        mode: state.isDaily ? 'daily' : state.mode,
        points: Math.max(50, Math.round(state.score / 12))
      });
      if (state.isDaily) sc.completeDaily(state.score);
    }

    document.getElementById('vic-title').textContent = state.isDaily ? 'DAILY BOMB CLEARED!' : 'VAULT UNLOCKED!';
    document.getElementById('vic-sub').textContent = modeLabel(state.mode) + ' • ' + cfg.name;
    document.getElementById('vic-score').textContent = state.score.toLocaleString();
    document.getElementById('vic-defused').textContent = String(state.defusedCount);
    document.getElementById('vic-time').textContent = formatTime(state.elapsedSec);
    document.getElementById('vic-coins').textContent = '+' + coinsEarned;

    var btnDbl = document.getElementById('btn-double-coins');
    btnDbl.disabled = false;
    btnDbl.textContent = '🎬 WATCH AD FOR 2× COINS (+' + coinsEarned + ')';
    btnDbl.dataset.coins = String(coinsEarned);

    document.getElementById('victory-modal').classList.remove('hidden');

    // Natural interstitial on puzzle completion (AdManager enforces Puzzle 1 protection & 150s cap)
    setTimeout(function () {
      AdManager.maybeShowInterstitial({
        placement: 'puzzle_complete',
        completedRuns: meta.completedPuzzles
      });
    }, 350);

    return true;
  }

  function triggerGameOver() {
    if (state.status === 'lost') return;
    state.status = 'lost';
    meta.completedPuzzles++;
    saveMeta();
    saveGame();

    document.getElementById('go-score').textContent = state.score.toLocaleString();
    document.getElementById('go-defused').textContent = String(state.defusedCount);

    var revBtn = document.getElementById('btn-revive-ad');
    revBtn.classList.toggle('hidden', state.revivedThisPuzzle);

    document.getElementById('gameover-modal').classList.remove('hidden');

    setTimeout(function () {
      AdManager.maybeShowInterstitial({
        placement: 'game_over',
        completedRuns: meta.completedPuzzles
      });
    }, 350);
  }

  function modeLabel(m) {
    if (m === 'blitz') return 'Blitz Bomb';
    if (m === 'classic') return 'Classic Zen';
    return 'Bomb Defusal';
  }

  // ---------------- Rendering ----------------
  function buildStaticDOM() {
    elBoard = document.getElementById('sudoku-board');
    elNumpad = document.getElementById('numpad');
    elBezel = document.getElementById('board-bezel');
    elToast = document.getElementById('toast-banner');
    fxCanvas = document.getElementById('fx-canvas');

    elBoard.innerHTML = '';
    for (var i = 0; i < 81; i++) {
      var r = (i / 9) | 0;
      var c = i % 9;
      var boxAlt = ((((r / 3) | 0) + ((c / 3) | 0)) % 2) === 1;
      var cell = document.createElement('div');
      cell.className = 'cell' + (boxAlt ? ' box-alt' : '');
      cell.dataset.idx = String(i);
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.setAttribute('role', 'gridcell');
      cell.addEventListener('click', (function (idx) {
        return function () {
          state.selected = idx;
          BlastAudio.click();
          renderBoard();
        };
      })(i));
      elBoard.appendChild(cell);
    }

    elNumpad.innerHTML = '';
    for (var d = 1; d <= 9; d++) {
      var btn = document.createElement('button');
      btn.className = 'num-btn';
      btn.dataset.digit = String(d);
      btn.innerHTML = '<span class="digit">' + d + '</span><span class="rem">9</span>';
      btn.addEventListener('click', (function (dig) {
        return function () { placeDigit(dig); };
      })(d));
      elNumpad.appendChild(btn);
    }
  }

  function renderBoard() {
    if (!elBoard) return;
    var sel = state.selected;
    var selR = sel >= 0 ? ((sel / 9) | 0) : -1;
    var selC = sel >= 0 ? (sel % 9) : -1;
    var selBox = sel >= 0 ? ((((selR / 3) | 0) * 3) + ((selC / 3) | 0)) : -1;
    var selVal = sel >= 0 ? state.board[sel] : 0;

    for (var i = 0; i < 81; i++) {
      var cell = elBoard.children[i];
      var r = (i / 9) | 0;
      var c = i % 9;
      var box = (((r / 3) | 0) * 3) + ((c / 3) | 0);
      var val = state.board[i];
      var isGiven = state.puzzle[i] !== 0;
      var fuse = state.bombs[i];
      var isBomb = fuse !== undefined && val === 0;

      var cls = 'cell' + (((((r / 3) | 0) + ((c / 3) | 0)) % 2 === 1) ? ' box-alt' : '');
      if (isGiven) cls += ' given';
      if (i === sel) {
        cls += ' selected';
      } else if (sel >= 0 && (r === selR || c === selC || box === selBox)) {
        cls += ' peer';
      }
      if (selVal && val === selVal && i !== sel) {
        cls += ' same-digit';
      }
      if (meta.highlightConflicts && val !== 0 && !isGiven && (val !== state.solution[i] || SudokuEngine.hasConflict(state.board, i, val))) {
        cls += ' conflict';
      }
      if (isBomb) {
        cls += ' bomb';
        var crit = state.mode === 'blitz' ? (fuse <= 10) : (fuse <= 2);
        if (crit) cls += ' critical';
      }

      cell.className = cls;

      if (val !== 0) {
        cell.textContent = String(val);
      } else if (isBomb) {
        var fuseLabel = state.mode === 'blitz' ? (fuse + 's') : String(fuse);
        var notesArr = state.notes[i];
        if (notesArr && notesArr.length > 0) {
          cell.innerHTML = buildNotesHTML(notesArr, selVal) + '<span class="bomb-badge">' + fuseLabel + '</span>';
        } else {
          cell.innerHTML = '<span class="bomb-ico">💣</span><span class="bomb-badge">' + fuseLabel + '</span>';
        }
      } else if (state.notes[i] && state.notes[i].length > 0) {
        cell.innerHTML = buildNotesHTML(state.notes[i], selVal);
      } else {
        cell.textContent = '';
      }
    }
  }

  function buildNotesHTML(notesArr, hlDigit) {
    var html = '<div class="notes-grid">';
    for (var n = 1; n <= 9; n++) {
      var has = notesArr.indexOf(n) !== -1;
      html += '<span class="note-num' + (has && n === hlDigit ? ' hl' : '') + '">' + (has ? n : '') + '</span>';
    }
    html += '</div>';
    return html;
  }

  function renderNumpad() {
    var counts = new Array(10).fill(0);
    for (var i = 0; i < 81; i++) {
      if (state.board[i] === state.solution[i] && state.board[i] > 0) {
        counts[state.board[i]]++;
      }
    }
    for (var d = 1; d <= 9; d++) {
      var btn = elNumpad.children[d - 1];
      var rem = Math.max(0, 9 - counts[d]);
      btn.querySelector('.rem').textContent = String(rem);
      btn.classList.toggle('done', rem === 0);
    }
  }

  function renderTelemetry() {
    var cfg = SudokuEngine.DIFFICULTIES[state.difficulty] || SudokuEngine.DIFFICULTIES.medium;
    document.getElementById('hud-mode-icon').textContent = state.mode === 'classic' ? '🏛️' : (state.mode === 'blitz' ? '⏱️' : '💣');
    document.getElementById('hud-mode-label').textContent = state.isDaily ? 'DAILY BOMB' : modeLabel(state.mode).toUpperCase();
    document.getElementById('hud-diff-label').textContent = cfg.name.toUpperCase() + ' • 9×9';
    document.getElementById('hud-score').textContent = state.score.toLocaleString();
    document.getElementById('hud-coins').textContent = String(meta.coins);
    document.getElementById('hud-timer').textContent = formatTime(state.elapsedSec);

    // Shields
    var shieldsEl = document.getElementById('hud-shields');
    for (var s = 0; s < 3; s++) {
      shieldsEl.children[s].classList.toggle('cracked', s >= state.shields);
    }
    shieldsEl.classList.toggle('hidden', state.mode === 'classic');

    // Bomb status pill
    var pill = document.getElementById('bomb-status-pill');
    var txt = document.getElementById('hud-bomb-text');
    var keys = Object.keys(state.bombs);
    if (state.mode === 'classic') {
      pill.className = 'bomb-status-pill zen';
      txt.textContent = 'CLASSIC ZEN • UNIQUE';
    } else if (keys.length === 0) {
      pill.className = 'bomb-status-pill zen';
      txt.textContent = 'SECTOR CLEAR';
    } else {
      var minF = Infinity;
      for (var i = 0; i < keys.length; i++) {
        minF = Math.min(minF, state.bombs[Number(keys[i])]);
      }
      var urgent = state.mode === 'blitz' ? (minF <= 10) : (minF <= 2);
      pill.className = 'bomb-status-pill' + (urgent ? ' urgent' : '');
      var unit = state.mode === 'blitz' ? 's' : '';
      txt.textContent = keys.length + (keys.length === 1 ? ' BOMB' : ' BOMBS') + ' • FUSE ' + minF + unit;
    }

    // Streak badge
    var stPill = document.getElementById('hud-streak');
    if (state.defuseStreak >= 2) {
      stPill.textContent = 'DEFUSE x' + state.defuseStreak;
      stPill.classList.remove('hidden');
    } else {
      stPill.classList.add('hidden');
    }

    // Notes & Hint badges
    var btnNotes = document.getElementById('btn-notes');
    var badgeNotes = document.getElementById('notes-badge');
    btnNotes.classList.toggle('active', state.notesMode);
    btnNotes.setAttribute('aria-pressed', state.notesMode ? 'true' : 'false');
    badgeNotes.textContent = state.notesMode ? 'ON' : 'OFF';
    badgeNotes.className = 'tool-badge ' + (state.notesMode ? 'on' : 'off');

    var hintBadge = document.getElementById('hint-badge');
    hintBadge.textContent = state.freeHints > 0 ? String(state.freeHints) : 'AD';
    hintBadge.className = 'tool-badge' + (state.freeHints > 0 ? '' : ' ad-tag');

    // Foldable intel card
    var remCells = 0;
    for (var k = 0; k < 81; k++) if (state.board[k] === 0) remCells++;
    document.getElementById('intel-defused').textContent = String(state.defusedCount);
    document.getElementById('intel-streak').textContent = 'x' + Math.max(1, state.defuseStreak);
    document.getElementById('intel-remaining').textContent = String(remCells);
  }

  function renderAll() {
    renderBoard();
    renderNumpad();
    renderTelemetry();
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(function (m) {
      if (m.id !== 'consent-modal' && m.id !== 'sim-ad') m.classList.add('hidden');
    });
  }

  // ---------------- Wire UI Events ----------------
  function wireUI() {
    document.getElementById('btn-undo').addEventListener('click', undoMove);
    document.getElementById('btn-erase').addEventListener('click', eraseSelected);
    document.getElementById('btn-notes').addEventListener('click', function () {
      state.notesMode = !state.notesMode;
      BlastAudio.click();
      renderTelemetry();
    });
    document.getElementById('btn-hint').addEventListener('click', useSmartHint);
    document.getElementById('btn-defuse-ad').addEventListener('click', useDefuseBooster);

    // Mode Picker Modal
    var pickedMode = state.mode;
    var pickedDiff = state.difficulty;

    document.getElementById('btn-mode-picker').addEventListener('click', function () {
      BlastAudio.ui();
      pickedMode = state.mode;
      pickedDiff = state.difficulty;
      document.querySelectorAll('#mode-selector .mode-card').forEach(function (b) {
        b.classList.toggle('active', b.dataset.mode === pickedMode);
      });
      document.querySelectorAll('#diff-selector .diff-btn').forEach(function (b) {
        b.classList.toggle('active', b.dataset.diff === pickedDiff);
      });
      document.getElementById('mode-modal').classList.remove('hidden');
    });

    document.querySelectorAll('#mode-selector .mode-card').forEach(function (btn) {
      btn.addEventListener('click', function () {
        BlastAudio.click();
        pickedMode = btn.dataset.mode;
        document.querySelectorAll('#mode-selector .mode-card').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    document.querySelectorAll('#diff-selector .diff-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        BlastAudio.click();
        pickedDiff = btn.dataset.diff;
        document.querySelectorAll('#diff-selector .diff-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    document.getElementById('btn-start-mission').addEventListener('click', function () {
      BlastAudio.ui();
      startNewGame({ mode: pickedMode, difficulty: pickedDiff, isDaily: false });
    });

    document.getElementById('btn-daily-shortcut').addEventListener('click', function () {
      BlastAudio.ui();
      closeAllModals();
      if (sc) sc.open('daily');
    });

    // Settings Modal
    document.getElementById('btn-settings').addEventListener('click', function () {
      BlastAudio.ui();
      document.getElementById('opt-sound').checked = BlastAudio.isEnabled();
      document.getElementById('opt-autonotes').checked = meta.autoNotes;
      document.getElementById('opt-conflicts').checked = meta.highlightConflicts;
      document.getElementById('settings-modal').classList.remove('hidden');
    });

    document.getElementById('opt-sound').addEventListener('change', function (e) {
      BlastAudio.setEnabled(e.target.checked);
    });
    document.getElementById('opt-autonotes').addEventListener('change', function (e) {
      meta.autoNotes = e.target.checked;
      saveMeta();
    });
    document.getElementById('opt-conflicts').addEventListener('change', function (e) {
      meta.highlightConflicts = e.target.checked;
      saveMeta();
      renderBoard();
    });
    document.getElementById('btn-privacy-opts').addEventListener('click', function () {
      document.getElementById('settings-modal').classList.add('hidden');
      AdManager.showPrivacyOptions();
    });

    // Victory & Game Over buttons
    document.getElementById('btn-double-coins').addEventListener('click', async function (e) {
      if (state.doubledWinCoins) return;
      var extra = Number(e.currentTarget.dataset.coins || 40);
      var res = await AdManager.showRewarded('double_coins', '2× Vault Coins (+' + extra + ')');
      if (res && res.rewarded) {
        state.doubledWinCoins = true;
        meta.coins += extra;
        saveMeta();
        renderTelemetry();
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = '✓ DOUBLED (+' + (extra * 2) + ' COINS)';
        BlastAudio.defuse(3);
      }
    });

    document.getElementById('btn-next-vault').addEventListener('click', function () {
      BlastAudio.ui();
      startNewGame({ mode: state.mode, difficulty: state.difficulty, isDaily: false });
    });

    document.getElementById('btn-share-win').addEventListener('click', function () {
      if (sc) sc.open('challenge');
    });

    document.getElementById('btn-revive-ad').addEventListener('click', async function () {
      if (state.revivedThisPuzzle) return;
      var res = await AdManager.showRewarded('shield_revive', 'Restore 3 Blast Shields');
      if (res && res.rewarded) {
        state.revivedThisPuzzle = true;
        state.shields = 3;
        state.status = 'playing';
        // Give urgent bombs breathing room
        Object.keys(state.bombs).forEach(function (k) {
          state.bombs[Number(k)] = Math.max(state.bombs[Number(k)], state.mode === 'blitz' ? 18 : 4);
        });
        document.getElementById('gameover-modal').classList.add('hidden');
        BlastAudio.defuse(4);
        showToast('🛡️ SHIELDS RESTORED! Back in action!', 'emerald', 2400);
        renderAll();
        saveGame();
      }
    });

    document.getElementById('btn-retry-vault').addEventListener('click', function () {
      BlastAudio.ui();
      startNewGame({ mode: state.mode, difficulty: state.difficulty, isDaily: false });
    });

    document.querySelectorAll('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        BlastAudio.click();
        var id = btn.getAttribute('data-close');
        var el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      });
    });

    // Social Competitive Hub
    document.getElementById('btn-social').addEventListener('click', function () {
      BlastAudio.ui();
      if (sc) sc.open('league');
    });

    // Keyboard support for desktop / hardware keyboards
    window.addEventListener('keydown', function (e) {
      if (state.status !== 'playing') return;
      if (e.key >= '1' && e.key <= '9') {
        placeDigit(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        eraseSelected();
      } else if (e.key === 'n' || e.key === 'N') {
        state.notesMode = !state.notesMode;
        renderTelemetry();
      } else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        undoMove();
      }
    });

    window.addEventListener('resize', resizeFxCanvas);
  }

  // ---------------- Boot ----------------
  async function boot() {
    loadMeta();
    buildStaticDOM();
    wireUI();
    resizeFxCanvas();

    // Initialize SocialCompetitive (Weekly Leagues, deterministic UTC Daily Bomb, Challenge-a-Friend)
    if (window.SocialCompetitive) {
      sc = SocialCompetitive.init({
        gameId: 'blast-sudoku',
        gameName: 'Blast Sudoku',
        callsignPrefix: 'VAULT',
        adManager: window.AdManager,
        hooks: {
          startDaily: function (challenge) {
            var dailySeed = 'blast_daily_' + (challenge && challenge.dayKey ? challenge.dayKey : new Date().toISOString().slice(0, 10));
            startNewGame({
              mode: 'bomb',
              difficulty: 'hard',
              isDaily: true,
              dailyId: challenge && challenge.dayKey,
              seed: dailySeed
            });
            showToast('📅 DAILY BOMB DEPLOYED! Defuse fast for League points!', 'emerald', 2800);
          },
          grantReward: function (rw) {
            if (rw && rw.coins) {
              meta.coins += rw.coins;
              saveMeta();
              renderTelemetry();
            }
          },
          getShareScore: function () {
            return {
              score: Math.max(state.score, meta.bestScore),
              label: 'Defused ' + state.defusedCount + ' bombs in Blast Sudoku'
            };
          },
          playSound: function (name) {
            BlastAudio.play(name);
          }
        }
      });
    }

    if (!loadSavedGame()) {
      startNewGame({ mode: 'bomb', difficulty: 'medium', isDaily: false });
    } else {
      renderAll();
      startTimer();
    }

    // Initialize AdMob / UMP consent & show isolated 56px bottom banner
    await AdManager.init();
    await AdManager.showBanner();
    setTimeout(resizeFxCanvas, 120);
  }

  // Expose lightweight debug/verification handle
  window.BlastSudoku = {
    getState: function () { return state; },
    getMeta: function () { return meta; },
    startNewGame: startNewGame,
    placeDigit: placeDigit
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
