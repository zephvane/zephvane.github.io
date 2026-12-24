/* Ember Grid — Studio-Grade 8x8 Volcanic Jewel Block Puzzle
 * Zero external dependencies. Offline Canvas 2D renderer with pre-baked 3D faceted jewel sprites,
 * smart fair piece generator, multi-line & streak combos, Relic milestones, Daily Challenge,
 * Weekly Leagues (SocialCompetitive), and policy-compliant AdMob hooks (AdManager).
 */
(function () {
  'use strict';

  var GRID = 8;
  var SAVE_KEY = 'emberGridSave_v1';

  // ---------------- 7 Faceted 3D-Lit Jewel Palettes ----------------
  var JEWELS = [
    { id: 1, name: 'Ruby',     base: '#d91e3e', light: '#ff7088', mid: '#f03253', dark: '#7a091e', glow: 'rgba(255,60,96,0.65)',   sym: 'diamond' },
    { id: 2, name: 'Sapphire', base: '#1a62eb', light: '#75baff', mid: '#2f7bff', dark: '#0a2b78', glow: 'rgba(64,148,255,0.65)',  sym: 'hex' },
    { id: 3, name: 'Emerald',  base: '#0ea85e', light: '#6cf5b2', mid: '#1ac974', dark: '#064f2b', glow: 'rgba(42,230,136,0.65)',  sym: 'square' },
    { id: 4, name: 'Topaz',    base: '#eb7409', light: '#ffd266', mid: '#ff941a', dark: '#7d3402', glow: 'rgba(255,152,32,0.70)',  sym: 'tri' },
    { id: 5, name: 'Amethyst', base: '#8c30eb', light: '#d69eff', mid: '#a852ff', dark: '#420d7a', glow: 'rgba(176,92,255,0.65)',  sym: 'circle' },
    { id: 6, name: 'Citrine',  base: '#d9a404', light: '#fff38a', mid: '#f5c41d', dark: '#704f00', glow: 'rgba(255,214,64,0.70)',  sym: 'star' },
    { id: 7, name: 'Opal',     base: '#09b5c7', light: '#9ef9ff', mid: '#1fd6e8', dark: '#045561', glow: 'rgba(48,230,245,0.65)',  sym: 'ring' }
  ];

  // ---------------- Relic Milestones ----------------
  var RELICS = [
    { id: 'spark',   name: 'Obsidian Spark',   icon: '🔥', score: 500,   shards: 25 },
    { id: 'fang',    name: 'Ruby Fang',        icon: '♦️', score: 1500,  shards: 40 },
    { id: 'chalice', name: 'Gilded Chalice',   icon: '🏆', score: 3000,  shards: 60 },
    { id: 'prism',   name: 'Sapphire Prism',   icon: '💠', score: 5000,  shards: 85 },
    { id: 'crown',   name: 'Magma Crown',      icon: '👑', score: 8000,  shards: 120 },
    { id: 'heart',   name: 'Emerald Heart',    icon: '💚', score: 12000, shards: 160 },
    { id: 'sigil',   name: 'Solar Sigil',      icon: '☀️', score: 18000, shards: 220 },
    { id: 'core',    name: 'Ember Sovereign',  icon: '💎', score: 25000, shards: 350 }
  ];

  // ---------------- Polyomino Shapes (tier 1=easy, 2=med, 3=hard) ----------------
  var SHAPES = [
    { id: 'dot',    tier: 1, cells: [[0,0]] },
    { id: 'h2',     tier: 1, cells: [[0,0],[0,1]] },
    { id: 'v2',     tier: 1, cells: [[0,0],[1,0]] },
    { id: 'h3',     tier: 1, cells: [[0,0],[0,1],[0,2]] },
    { id: 'v3',     tier: 1, cells: [[0,0],[1,0],[2,0]] },
    { id: 'sq2',    tier: 1, cells: [[0,0],[0,1],[1,0],[1,1]] },
    { id: 'c_tl',   tier: 1, cells: [[0,0],[0,1],[1,0]] },
    { id: 'c_tr',   tier: 1, cells: [[0,0],[0,1],[1,1]] },
    { id: 'c_bl',   tier: 1, cells: [[0,0],[1,0],[1,1]] },
    { id: 'c_br',   tier: 1, cells: [[0,1],[1,0],[1,1]] },
    { id: 'h4',     tier: 2, cells: [[0,0],[0,1],[0,2],[0,3]] },
    { id: 'v4',     tier: 2, cells: [[0,0],[1,0],[2,0],[3,0]] },
    { id: 'l3_1',   tier: 2, cells: [[0,0],[1,0],[2,0],[2,1]] },
    { id: 'l3_2',   tier: 2, cells: [[0,1],[1,1],[2,1],[2,0]] },
    { id: 'l3_3',   tier: 2, cells: [[0,0],[0,1],[0,2],[1,0]] },
    { id: 'l3_4',   tier: 2, cells: [[0,0],[0,1],[0,2],[1,2]] },
    { id: 't_d',    tier: 2, cells: [[0,0],[0,1],[0,2],[1,1]] },
    { id: 't_u',    tier: 2, cells: [[1,0],[1,1],[1,2],[0,1]] },
    { id: 'z1',     tier: 2, cells: [[0,0],[0,1],[1,1],[1,2]] },
    { id: 's1',     tier: 2, cells: [[0,1],[0,2],[1,0],[1,1]] },
    { id: 'h5',     tier: 3, cells: [[0,0],[0,1],[0,2],[0,3],[0,4]] },
    { id: 'v5',     tier: 3, cells: [[0,0],[1,0],[2,0],[3,0],[4,0]] },
    { id: 'bigL1',  tier: 3, cells: [[0,0],[1,0],[2,0],[2,1],[2,2]] },
    { id: 'bigL2',  tier: 3, cells: [[0,2],[1,2],[2,0],[2,1],[2,2]] },
    { id: 'sq3',    tier: 3, cells: [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]] },
    { id: 'r23',    tier: 3, cells: [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]] },
    { id: 'r32',    tier: 3, cells: [[0,0],[0,1],[1,0],[1,1],[2,0],[2,1]] }
  ];

  // ---------------- Deterministic PRNG ----------------
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------- DOM Helpers ----------------
  function $(id) { return document.getElementById(id); }

  var ads = window.AdManager;
  var audio = window.EmberAudio;
  var social = null;

  var canvas = $('game-canvas');
  var ctx = canvas.getContext('2d');

  // ---------------- Persistent Save ----------------
  var save = {
    bestScore: 0,
    shards: 80,
    unlockedRelics: {},
    completedRuns: 0,
    settings: { sound: true, haptics: true, symbols: true },
    run: null
  };

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          save.bestScore = parsed.bestScore || 0;
          save.shards = typeof parsed.shards === 'number' ? parsed.shards : 80;
          save.unlockedRelics = parsed.unlockedRelics || {};
          save.completedRuns = parsed.completedRuns || 0;
          if (parsed.settings) {
            save.settings.sound = parsed.settings.sound !== false;
            save.settings.haptics = parsed.settings.haptics !== false;
            save.settings.symbols = parsed.settings.symbols !== false;
          }
          if (parsed.run && Array.isArray(parsed.run.board) && parsed.run.board.length === GRID) {
            save.run = parsed.run;
          }
        }
      }
    } catch (e) {}
    audio.setEnabled(save.settings.sound);
  }

  function persist() {
    try {
      if (G && !G.gameOver && G.mode === 'classic') {
        save.run = {
          mode: G.mode,
          board: G.board,
          tray: G.tray,
          score: G.score,
          linesCleared: G.linesCleared,
          combo: G.combo,
          maxCombo: G.maxCombo,
          movesSinceClear: G.movesSinceClear,
          freeBombs: G.freeBombs,
          freeRerolls: G.freeRerolls,
          revived: G.revived,
          shardsEarned: G.shardsEarned
        };
      } else if (G && G.gameOver && G.mode === 'classic') {
        save.run = null;
      }
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) {}
  }

  function haptic(pattern) {
    if (!save.settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  // ---------------- Pre-rendered High-DPI Faceted Jewel Sprites ----------------
  var jewelSprites = {};
  var SPRITE_SIZE = 128;

  function buildJewelSprites() {
    jewelSprites = {};
    for (var i = 0; i < JEWELS.length; i++) {
      var j = JEWELS[i];
      var off = document.createElement('canvas');
      off.width = SPRITE_SIZE;
      off.height = SPRITE_SIZE;
      var c = off.getContext('2d');
      drawJewelToCanvas(c, j, SPRITE_SIZE, save.settings.symbols);
      jewelSprites[j.id] = off;
    }
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function drawJewelToCanvas(c, j, S, withSymbol) {
    var pad = S * 0.055;
    var x = pad, y = pad, w = S - pad * 2, h = S - pad * 2;
    var r = S * 0.16;
    var bevel = S * 0.17;

    // Drop shadow base
    c.save();
    roundRectPath(c, x, y + S * 0.025, w, h, r);
    c.fillStyle = 'rgba(0, 0, 0, 0.55)';
    c.fill();
    c.restore();

    // Clip to outer jewel silhouette
    c.save();
    roundRectPath(c, x, y, w, h, r);
    c.clip();

    // Base fill
    c.fillStyle = j.base;
    c.fillRect(x, y, w, h);

    // 4 Directional 3D Bevel Facets
    var ix = x + bevel, iy = y + bevel, iw = w - bevel * 2, ih = h - bevel * 2;

    // Top facet (brightest specular)
    var gTop = c.createLinearGradient(x, y, x, iy);
    gTop.addColorStop(0, j.light);
    gTop.addColorStop(1, j.mid);
    c.beginPath();
    c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(ix + iw, iy); c.lineTo(ix, iy);
    c.closePath();
    c.fillStyle = gTop;
    c.fill();

    // Left facet (warm mid-light)
    var gLeft = c.createLinearGradient(x, y, ix, y);
    gLeft.addColorStop(0, j.mid);
    gLeft.addColorStop(1, j.base);
    c.beginPath();
    c.moveTo(x, y); c.lineTo(ix, iy); c.lineTo(ix, iy + ih); c.lineTo(x, y + h);
    c.closePath();
    c.fillStyle = gLeft;
    c.fill();

    // Right facet (rich shadow)
    var gRight = c.createLinearGradient(ix + iw, y, x + w, y);
    gRight.addColorStop(0, j.base);
    gRight.addColorStop(1, j.dark);
    c.beginPath();
    c.moveTo(x + w, y); c.lineTo(x + w, y + h); c.lineTo(ix + iw, iy + ih); c.lineTo(ix + iw, iy);
    c.closePath();
    c.fillStyle = gRight;
    c.fill();

    // Bottom facet (deepest shadow)
    var gBot = c.createLinearGradient(x, iy + ih, x, y + h);
    gBot.addColorStop(0, j.dark);
    gBot.addColorStop(1, '#12070c');
    c.beginPath();
    c.moveTo(x, y + h); c.lineTo(ix, iy + ih); c.lineTo(ix + iw, iy + ih); c.lineTo(x + w, y + h);
    c.closePath();
    c.fillStyle = gBot;
    c.fill();

    // Central Luminous Table (Octagonal cut)
    var cut = iw * 0.16;
    c.beginPath();
    c.moveTo(ix + cut, iy);
    c.lineTo(ix + iw - cut, iy);
    c.lineTo(ix + iw, iy + cut);
    c.lineTo(ix + iw, iy + ih - cut);
    c.lineTo(ix + iw - cut, iy + ih);
    c.lineTo(ix + cut, iy + ih);
    c.lineTo(ix, iy + ih - cut);
    c.lineTo(ix, iy + cut);
    c.closePath();

    var gCenter = c.createRadialGradient(S * 0.44, S * 0.38, S * 0.04, S * 0.5, S * 0.5, iw * 0.78);
    gCenter.addColorStop(0, j.light);
    gCenter.addColorStop(0.55, j.mid);
    gCenter.addColorStop(1, j.base);
    c.fillStyle = gCenter;
    c.fill();

    // Crisp facet edge lines
    c.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    c.lineWidth = S * 0.016;
    c.stroke();

    // Diagonal glass specular sheen
    var gSheen = c.createLinearGradient(x, y, x + w * 0.72, y + h * 0.72);
    gSheen.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
    gSheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.16)');
    gSheen.addColorStop(0.33, 'rgba(255, 255, 255, 0)');
    c.fillStyle = gSheen;
    c.fillRect(x, y, w, h);

    // Subtle color-blind friendly etched facet emblem in center
    if (withSymbol) {
      c.save();
      c.translate(S * 0.5, S * 0.5);
      c.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      c.fillStyle = 'rgba(255, 255, 255, 0.18)';
      c.lineWidth = S * 0.024;
      var sr = S * 0.135;
      c.beginPath();
      if (j.sym === 'diamond') {
        c.moveTo(0, -sr); c.lineTo(sr, 0); c.lineTo(0, sr); c.lineTo(-sr, 0); c.closePath();
      } else if (j.sym === 'hex') {
        for (var k = 0; k < 6; k++) {
          var ang = (Math.PI / 3) * k - Math.PI / 6;
          if (k === 0) c.moveTo(Math.cos(ang) * sr, Math.sin(ang) * sr);
          else c.lineTo(Math.cos(ang) * sr, Math.sin(ang) * sr);
        }
        c.closePath();
      } else if (j.sym === 'square') {
        c.rect(-sr * 0.78, -sr * 0.78, sr * 1.56, sr * 1.56);
      } else if (j.sym === 'tri') {
        c.moveTo(0, -sr); c.lineTo(sr * 0.95, sr * 0.78); c.lineTo(-sr * 0.95, sr * 0.78); c.closePath();
      } else if (j.sym === 'circle') {
        c.arc(0, 0, sr * 0.82, 0, Math.PI * 2);
      } else if (j.sym === 'star') {
        for (var p = 0; p < 8; p++) {
          var a2 = (Math.PI / 4) * p;
          var rad = (p % 2 === 0) ? sr * 1.05 : sr * 0.42;
          if (p === 0) c.moveTo(Math.cos(a2) * rad, Math.sin(a2) * rad);
          else c.lineTo(Math.cos(a2) * rad, Math.sin(a2) * rad);
        }
        c.closePath();
      } else {
        c.arc(0, 0, sr * 0.86, 0, Math.PI * 2);
      }
      if (j.sym !== 'ring') c.fill();
      c.stroke();
      c.restore();
    }

    // Tiny upper-left glint dot
    c.beginPath();
    c.arc(x + S * 0.21, y + S * 0.19, S * 0.042, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255, 255, 255, 0.78)';
    c.fill();

    c.restore();

    // Metallic rim outline
    roundRectPath(c, x + 1, y + 1, w - 2, h - 2, r);
    c.strokeStyle = 'rgba(255, 236, 185, 0.38)';
    c.lineWidth = S * 0.018;
    c.stroke();
  }

  // ---------------- Game State ----------------
  var G = null;
  var rng = Math.random;
  var activeDaily = null;

  // Visual / animation state
  var M = {
    w: 390, h: 600, dpr: 1,
    wide: false,
    boardX: 0, boardY: 0, boardSize: 320, cellSize: 40,
    traySlots: [
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 0, y: 0, w: 100, h: 100 }
    ]
  };

  var drag = null;        // { trayIdx, piece, pointerId, pointerType, px, py, offsetY, snapR, snapC, previewClear }
  var particles = [];     // jewel shatter shards & sparks
  var embers = [];        // ambient drifting temple embers
  var waves = [];         // golden line-clear sweep waves & bomb shockwaves
  var popups = [];        // floating score/combo texts
  var cellPop = {};       // "r,c" -> { t: 0..1 }
  var shake = { mag: 0, x: 0, y: 0 };
  var bombMode = false;
  var doubleClaimed = false;
  var toastTimer = null;

  function initEmbers() {
    embers = [];
    for (var i = 0; i < 24; i++) {
      embers.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.2 + Math.random() * 2.2,
        vy: 0.015 + Math.random() * 0.03,
        vx: (Math.random() - 0.5) * 0.012,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.55
      });
    }
  }

  function makeEmptyBoard() {
    var b = [];
    for (var r = 0; r < GRID; r++) {
      var row = [];
      for (var c = 0; c < GRID; c++) row.push(0);
      b.push(row);
    }
    return b;
  }

  function normalizeShape(shapeDef, colorId) {
    var maxR = 0, maxC = 0;
    for (var i = 0; i < shapeDef.cells.length; i++) {
      if (shapeDef.cells[i][0] > maxR) maxR = shapeDef.cells[i][0];
      if (shapeDef.cells[i][1] > maxC) maxC = shapeDef.cells[i][1];
    }
    return {
      shapeId: shapeDef.id,
      cells: shapeDef.cells.map(function (p) { return [p[0], p[1]]; }),
      rows: maxR + 1,
      cols: maxC + 1,
      color: colorId
    };
  }

  function canPlace(board, piece, r0, c0) {
    if (!piece) return false;
    for (var i = 0; i < piece.cells.length; i++) {
      var r = r0 + piece.cells[i][0];
      var c = c0 + piece.cells[i][1];
      if (r < 0 || r >= GRID || c < 0 || c >= GRID) return false;
      if (board[r][c] !== 0) return false;
    }
    return true;
  }

  function hasAnyValidMoveForPiece(board, piece) {
    if (!piece) return false;
    for (var r = 0; r <= GRID - piece.rows; r++) {
      for (var c = 0; c <= GRID - piece.cols; c++) {
        if (canPlace(board, piece, r, c)) return true;
      }
    }
    return false;
  }

  function hasAnyValidMove(board, tray) {
    for (var i = 0; i < tray.length; i++) {
      if (tray[i] && hasAnyValidMoveForPiece(board, tray[i])) return true;
    }
    return false;
  }

  function getClearLinesIfPlaced(board, piece, r0, c0) {
    var rows = [];
    var cols = [];
    if (!canPlace(board, piece, r0, c0)) return { rows: rows, cols: cols };
    // Mark temp occupied
    var placed = {};
    for (var i = 0; i < piece.cells.length; i++) {
      placed[(r0 + piece.cells[i][0]) + ',' + (c0 + piece.cells[i][1])] = true;
    }
    for (var r = 0; r < GRID; r++) {
      var fullR = true;
      for (var c = 0; c < GRID; c++) {
        if (board[r][c] === 0 && !placed[r + ',' + c]) { fullR = false; break; }
      }
      if (fullR) rows.push(r);
    }
    for (var c2 = 0; c2 < GRID; c2++) {
      var fullC = true;
      for (var r2 = 0; r2 < GRID; r2++) {
        if (board[r2][c2] === 0 && !placed[r2 + ',' + c2]) { fullC = false; break; }
      }
      if (fullC) cols.push(c2);
    }
    return { rows: rows, cols: cols };
  }

  // Smart Piece Generator: ramps difficulty with score, avoids unfair early deadlocks
  function pickShape(score) {
    var pool = [];
    var t3Weight = score < 400 ? 0.12 : score < 1500 ? 0.35 : score < 4000 ? 0.65 : 1.0;
    var t2Weight = score < 200 ? 0.55 : 1.0;
    for (var i = 0; i < SHAPES.length; i++) {
      var s = SHAPES[i];
      var w = s.tier === 1 ? 1.2 : s.tier === 2 ? t2Weight : t3Weight;
      pool.push({ s: s, w: w });
    }
    var total = 0;
    for (var k = 0; k < pool.length; k++) total += pool[k].w;
    var pick = rng() * total;
    for (var m = 0; m < pool.length; m++) {
      pick -= pool[m].w;
      if (pick <= 0) return pool[m].s;
    }
    return SHAPES[0];
  }

  function generateTray(board, score, guaranteeFittable) {
    var tray = [];
    var usedColors = [];
    for (var i = 0; i < 3; i++) {
      var s = pickShape(score);
      var color = 1 + Math.floor(rng() * JEWELS.length);
      if (usedColors.indexOf(color) !== -1) color = 1 + ((color + i) % JEWELS.length);
      usedColors.push(color);
      tray.push(normalizeShape(s, color));
    }

    // Guarantee at least 1 (or 2 when rerolling / early score) pieces fit on board
    var needCount = guaranteeFittable ? 2 : (score < 1200 ? 2 : 1);
    var fitCount = 0;
    for (var j = 0; j < 3; j++) {
      if (hasAnyValidMoveForPiece(board, tray[j])) fitCount++;
    }
    if (fitCount < needCount) {
      // Find fittable shapes from SHAPES (prefer medium/small)
      var fittable = [];
      for (var k = 0; k < SHAPES.length; k++) {
        var cand = normalizeShape(SHAPES[k], 1 + Math.floor(rng() * JEWELS.length));
        if (hasAnyValidMoveForPiece(board, cand)) fittable.push(SHAPES[k]);
      }
      if (fittable.length > 0) {
        for (var idx = 0; idx < 3 && fitCount < needCount; idx++) {
          if (!hasAnyValidMoveForPiece(board, tray[idx])) {
            var chosen = fittable[Math.floor(rng() * Math.min(fittable.length, 10))];
            tray[idx] = normalizeShape(chosen, 1 + Math.floor(rng() * JEWELS.length));
            fitCount++;
          }
        }
      }
    }
    return tray;
  }

  function seedDailyBoard(board) {
    // Place 10 symmetric volcanic jewels to create a unique daily puzzle opening
    var count = 0;
    var guard = 0;
    while (count < 10 && guard < 80) {
      guard++;
      var r = 1 + Math.floor(rng() * 6);
      var c = 1 + Math.floor(rng() * 3);
      if (board[r][c] === 0 && board[r][7 - c] === 0) {
        var col = 1 + Math.floor(rng() * JEWELS.length);
        board[r][c] = col;
        board[r][7 - c] = col;
        count += 2;
      }
    }
  }

  function startNewRun(mode, dailyChallenge) {
    bombMode = false;
    doubleClaimed = false;
    drag = null;
    activeDaily = mode === 'daily' ? dailyChallenge : null;
    rng = (mode === 'daily' && dailyChallenge && dailyChallenge.seed32)
      ? mulberry32(dailyChallenge.seed32)
      : Math.random;

    var board = makeEmptyBoard();
    if (mode === 'daily') seedDailyBoard(board);

    G = {
      mode: mode || 'classic',
      dailyDate: activeDaily ? activeDaily.date : null,
      board: board,
      tray: generateTray(board, 0, true),
      score: 0,
      linesCleared: 0,
      combo: 0,
      maxCombo: 1,
      movesSinceClear: 0,
      freeBombs: 1,
      freeRerolls: 1,
      revived: false,
      shardsEarned: 0,
      gameOver: false
    };
    hideAllOverlays();
    updateHud();
    persist();
  }

  function resumeOrStartClassic() {
    if (save.run && save.run.board && save.run.tray) {
      bombMode = false;
      doubleClaimed = false;
      drag = null;
      activeDaily = null;
      rng = Math.random;
      G = {
        mode: 'classic',
        dailyDate: null,
        board: save.run.board,
        tray: save.run.tray,
        score: save.run.score || 0,
        linesCleared: save.run.linesCleared || 0,
        combo: save.run.combo || 0,
        maxCombo: save.run.maxCombo || 1,
        movesSinceClear: save.run.movesSinceClear || 0,
        freeBombs: typeof save.run.freeBombs === 'number' ? save.run.freeBombs : 1,
        freeRerolls: typeof save.run.freeRerolls === 'number' ? save.run.freeRerolls : 1,
        revived: !!save.run.revived,
        shardsEarned: save.run.shardsEarned || 0,
        gameOver: false
      };
      if (!hasAnyValidMove(G.board, G.tray)) {
        startNewRun('classic');
        return;
      }
      hideAllOverlays();
      updateHud();
    } else {
      startNewRun('classic');
    }
  }

  // ---------------- Placement, Line Clears, Combos & Relics ----------------
  function placePiece(trayIdx, r0, c0) {
    if (!G || G.gameOver) return false;
    var piece = G.tray[trayIdx];
    if (!piece || !canPlace(G.board, piece, r0, c0)) return false;

    for (var i = 0; i < piece.cells.length; i++) {
      var r = r0 + piece.cells[i][0];
      var c = c0 + piece.cells[i][1];
      G.board[r][c] = piece.color;
      cellPop[r + ',' + c] = { t: 0 };
    }
    G.tray[trayIdx] = null;

    // Base placement points
    var placePts = piece.cells.length * 10;
    G.score += placePts;

    audio.play('snap');
    haptic(14);

    // Check line clears
    var fullRows = [];
    var fullCols = [];
    for (var rr = 0; rr < GRID; rr++) {
      var okR = true;
      for (var cc = 0; cc < GRID; cc++) if (G.board[rr][cc] === 0) { okR = false; break; }
      if (okR) fullRows.push(rr);
    }
    for (var c2 = 0; c2 < GRID; c2++) {
      var okC = true;
      for (var r2 = 0; r2 < GRID; r2++) if (G.board[r2][c2] === 0) { okC = false; break; }
      if (okC) fullCols.push(c2);
    }

    var totalLines = fullRows.length + fullCols.length;
    if (totalLines > 0) {
      G.combo = Math.min(5, G.combo + 1);
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      G.movesSinceClear = 0;
      G.linesCleared += totalLines;

      var mult = G.combo;
      var multiBonus = totalLines === 1 ? 100 : totalLines === 2 ? 260 : totalLines === 3 ? 480 : 750 * (totalLines - 2);
      var earnedPts = multiBonus * mult;
      G.score += earnedPts;

      var shardGain = totalLines * 2 + (G.combo >= 2 ? G.combo : 0);
      G.shardsEarned += shardGain;
      save.shards += shardGain;

      // Spawn shatter particles & sweep waves before clearing
      var clearedMap = {};
      fullRows.forEach(function (row) {
        waves.push({ type: 'row', idx: row, t: 0, dur: 0.36 });
        for (var c = 0; c < GRID; c++) clearedMap[row + ',' + c] = G.board[row][c];
      });
      fullCols.forEach(function (col) {
        waves.push({ type: 'col', idx: col, t: 0, dur: 0.36 });
        for (var r = 0; r < GRID; r++) clearedMap[r + ',' + col] = G.board[r][col];
      });

      var cxSum = 0, cySum = 0, cCount = 0;
      Object.keys(clearedMap).forEach(function (key) {
        var parts = key.split(',');
        var cr = parseInt(parts[0], 10);
        var cc = parseInt(parts[1], 10);
        var colId = clearedMap[key];
        G.board[cr][cc] = 0;
        var px = M.boardX + (cc + 0.5) * M.cellSize;
        var py = M.boardY + (cr + 0.5) * M.cellSize;
        cxSum += px; cySum += py; cCount++;
        spawnJewelShatter(px, py, colId, totalLines >= 2 ? 12 : 8);
      });

      // All Clear bonus check
      var allEmpty = true;
      for (var ar = 0; ar < GRID && allEmpty; ar++) {
        for (var ac = 0; ac < GRID; ac++) {
          if (G.board[ar][ac] !== 0) { allEmpty = false; break; }
        }
      }
      if (allEmpty) {
        G.score += 500;
        G.shardsEarned += 15;
        save.shards += 15;
        popups.push({
          x: M.boardX + M.boardSize / 2,
          y: M.boardY + M.boardSize * 0.42,
          text: 'ALL CLEAR! +500',
          color: '#ffe98a',
          scale: 1.35,
          t: 0, dur: 1.35
        });
      }

      var label = totalLines >= 4 ? 'EMBER NOVA!' : totalLines === 3 ? 'TRIPLE!' : totalLines === 2 ? 'DOUBLE!' : '';
      var comboTxt = G.combo >= 5 ? 'FEVER x5!' : G.combo >= 2 ? ('COMBO x' + G.combo) : '';
      var fx = cCount ? cxSum / cCount : M.boardX + M.boardSize / 2;
      var fy = cCount ? cySum / cCount : M.boardY + M.boardSize / 2;

      popups.push({
        x: Math.max(M.boardX + 60, Math.min(M.boardX + M.boardSize - 60, fx)),
        y: Math.max(M.boardY + 40, fy),
        text: (label ? label + ' ' : '') + '+' + earnedPts,
        sub: comboTxt,
        color: G.combo >= 4 ? '#ff8533' : '#ffe082',
        scale: totalLines >= 2 || G.combo >= 3 ? 1.25 : 1.0,
        t: 0, dur: 1.1
      });

      shake.mag = Math.min(12, 3.5 + totalLines * 2.2 + G.combo * 1.1);
      audio.play('clear', { combo: G.combo, lines: totalLines });
      haptic(totalLines >= 2 ? [18, 24, 28] : 22);
    } else {
      G.movesSinceClear++;
      if (G.movesSinceClear >= 3) {
        G.combo = 0;
      }
    }

    // Check high score & relic milestones
    if (G.score > save.bestScore) save.bestScore = G.score;
    checkRelicUnlocks();

    // Refill tray when all 3 used
    if (!G.tray[0] && !G.tray[1] && !G.tray[2]) {
      G.tray = generateTray(G.board, G.score, false);
    }

    updateHud();
    persist();

    // Check Game Over
    if (!hasAnyValidMove(G.board, G.tray)) {
      setTimeout(function () {
        if (G && !G.gameOver && !hasAnyValidMove(G.board, G.tray)) {
          triggerGameOver();
        }
      }, 360);
    }
    return true;
  }

  function checkRelicUnlocks() {
    var newly = null;
    for (var i = 0; i < RELICS.length; i++) {
      var rel = RELICS[i];
      if (G.score >= rel.score && !save.unlockedRelics[rel.id]) {
        save.unlockedRelics[rel.id] = true;
        save.shards += rel.shards;
        G.shardsEarned += rel.shards;
        newly = rel;
      }
    }
    if (newly) {
      audio.play('relic');
      haptic([20, 40, 30]);
      showToast(newly.icon + ' Relic Forged: ' + newly.name + ' (+' + newly.shards + ' Shards)', 2800);
      $('relic-dot').classList.remove('hidden');
    }
  }

  async function triggerGameOver() {
    if (!G || G.gameOver) return;
    G.gameOver = true;
    save.completedRuns = (save.completedRuns || 0) + 1;

    // Report score to SocialCompetitive weekly league & daily challenge
    var leagueNote = '';
    if (social) {
      try {
        if (G.mode === 'daily') {
          var dres = social.completeDaily(G.score);
          if (dres && dres.league) leagueNote = ' · League #' + dres.league.rankAfter;
        } else {
          var lres = social.reportScore({ score: G.score, mode: 'classic', points: Math.max(10, Math.round(G.score / 5)) });
          if (lres) leagueNote = ' · League #' + lres.rankAfter;
        }
      } catch (e) {}
    }

    audio.play('gameover');
    persist();

    // Compliant interstitial check: ONLY on Game Over, NEVER on Run 1, min 150s cooldown
    if (ads) {
      try {
        await ads.maybeShowInterstitial({ placement: 'game_over', completedRuns: save.completedRuns });
      } catch (e) {}
    }

    // Populate Game Over overlay
    $('go-mode-label').textContent = G.mode === 'daily' ? ('DAILY GRID · ' + (G.dailyDate || '')) : 'CLASSIC RUN ENDED';
    $('go-title').textContent = G.score >= save.bestScore && G.score > 0 ? 'New Best Score!' : 'No Moves Left';
    $('go-score').textContent = G.score.toLocaleString();
    $('go-sub').textContent = 'Best: ' + save.bestScore.toLocaleString() + ' · ' + G.linesCleared + ' Lines · Max x' + G.maxCombo + leagueNote;
    var earned = Math.max(5, G.shardsEarned);
    G.shardsEarned = earned;
    $('go-shards-earned').textContent = '+' + earned;
    $('btn-double-shards').classList.toggle('hidden', doubleClaimed);
    $('btn-revive').classList.toggle('hidden', G.revived);
    showOverlay('game-over-overlay');
  }

  // ---------------- Boosters (Ember Bomb, Reroll Tray, Revive) ----------------
  async function handleBombButton() {
    if (!G || G.gameOver) return;
    audio.unlock();
    if (bombMode) {
      setBombMode(false);
      return;
    }
    // Check if board has any blocks to blast
    var anyBlock = false;
    for (var r = 0; r < GRID && !anyBlock; r++) {
      for (var c = 0; c < GRID; c++) if (G.board[r][c] !== 0) { anyBlock = true; break; }
    }
    if (!anyBlock) { showToast('Board is already empty!'); return; }

    if (G.freeBombs > 0) {
      setBombMode(true);
      return;
    }
    if (save.shards >= 60) {
      save.shards -= 60;
      G.freeBombs += 1;
      updateHud();
      persist();
      setBombMode(true);
      return;
    }
    if (ads) {
      var res = await ads.showRewarded('ember_bomb', '3×3 Ember Bomb');
      if (res && res.rewarded) {
        G.freeBombs += 1;
        updateHud();
        setBombMode(true);
      } else {
        showToast('Watch full ad to earn Ember Bomb');
      }
    }
  }

  function setBombMode(on) {
    bombMode = !!on;
    $('btn-bomb').classList.toggle('active', bombMode);
    $('bomb-banner').classList.toggle('hidden', !bombMode);
  }

  function detonateBombAt(centerR, centerC) {
    if (!G || !bombMode || G.freeBombs <= 0) return;
    G.freeBombs--;
    setBombMode(false);

    var blasted = 0;
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        var r = centerR + dr;
        var c = centerC + dc;
        if (r >= 0 && r < GRID && c >= 0 && c < GRID && G.board[r][c] !== 0) {
          var colId = G.board[r][c];
          G.board[r][c] = 0;
          blasted++;
          spawnJewelShatter(M.boardX + (c + 0.5) * M.cellSize, M.boardY + (r + 0.5) * M.cellSize, colId, 12);
        }
      }
    }
    var cx = M.boardX + (centerC + 0.5) * M.cellSize;
    var cy = M.boardY + (centerR + 0.5) * M.cellSize;
    waves.push({ type: 'bomb', x: cx, y: cy, maxR: M.cellSize * 2.4, t: 0, dur: 0.42 });
    popups.push({ x: cx, y: cy, text: 'EMBER BLAST!', sub: blasted + ' tiles cleared', color: '#ff8a3d', scale: 1.2, t: 0, dur: 1.0 });
    shake.mag = 10;
    audio.play('bomb');
    haptic([25, 30, 40]);
    updateHud();
    persist();
  }

  async function handleRerollButton() {
    if (!G || G.gameOver) return;
    audio.unlock();
    setBombMode(false);

    var granted = false;
    if (G.freeRerolls > 0) {
      G.freeRerolls--;
      granted = true;
    } else if (save.shards >= 40) {
      save.shards -= 40;
      granted = true;
    } else if (ads) {
      var res = await ads.showRewarded('reroll_tray', 'Fresh Fittable Tray');
      if (res && res.rewarded) granted = true;
      else showToast('Watch full ad to reroll tray');
    }

    if (granted) {
      G.tray = generateTray(G.board, G.score, true);
      audio.play('reroll');
      haptic(18);
      showToast('Tray Rerolled!');
      updateHud();
      persist();
    }
  }

  async function handleRevive() {
    if (!G || G.revived) return;
    var res = ads ? await ads.showRewarded('revive', 'Second Chance Revive') : { rewarded: true };
    if (!res || !res.rewarded) {
      showToast('Watch full ad to revive');
      return;
    }
    G.revived = true;
    G.gameOver = false;
    // Clear 3 center rows (3,4,5) and center col (3,4)
    var rowsToClear = [3, 4, 5];
    var colsToClear = [3, 4];
    rowsToClear.forEach(function (r) {
      waves.push({ type: 'row', idx: r, t: 0, dur: 0.45 });
      for (var c = 0; c < GRID; c++) {
        if (G.board[r][c]) {
          spawnJewelShatter(M.boardX + (c + 0.5) * M.cellSize, M.boardY + (r + 0.5) * M.cellSize, G.board[r][c], 8);
          G.board[r][c] = 0;
        }
      }
    });
    colsToClear.forEach(function (c) {
      waves.push({ type: 'col', idx: c, t: 0, dur: 0.45 });
      for (var r = 0; r < GRID; r++) {
        if (G.board[r][c]) {
          spawnJewelShatter(M.boardX + (c + 0.5) * M.cellSize, M.boardY + (r + 0.5) * M.cellSize, G.board[r][c], 8);
          G.board[r][c] = 0;
        }
      }
    });
    G.tray = generateTray(G.board, G.score, true);
    hideOverlay('game-over-overlay');
    shake.mag = 10;
    audio.play('bomb');
    haptic([20, 40, 40]);
    showToast('Second Chance! Center Cleared!');
    updateHud();
    persist();
  }

  async function handleDoubleShards() {
    if (!G || doubleClaimed) return;
    var res = ads ? await ads.showRewarded('double_shards', '2× Run Ember Shards') : { rewarded: true };
    if (!res || !res.rewarded) {
      showToast('Watch full ad for 2× Shards');
      return;
    }
    doubleClaimed = true;
    save.shards += G.shardsEarned;
    $('go-shards-earned').textContent = '+' + (G.shardsEarned * 2);
    $('btn-double-shards').classList.add('hidden');
    audio.play('relic');
    showToast('+' + G.shardsEarned + ' Bonus Shards!');
    updateHud();
    persist();
  }

  // ---------------- Particles ----------------
  function spawnJewelShatter(x, y, colorId, count) {
    var j = JEWELS[(colorId - 1) % JEWELS.length] || JEWELS[0];
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 70 + Math.random() * 210;
      particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        size: 3.5 + Math.random() * 5.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        color: i % 3 === 0 ? j.light : (i % 3 === 1 ? j.mid : '#ffe08a'),
        t: 0,
        dur: 0.48 + Math.random() * 0.34
      });
    }
  }

  // ---------------- Layout & Resize (Foldable-Ready!) ----------------
  function resize() {
    var stage = $('stage');
    var rect = stage.getBoundingClientRect();
    var w = Math.max(240, Math.floor(rect.width));
    var h = Math.max(240, Math.floor(rect.height));
    var dpr = Math.min(2.5, window.devicePixelRatio || 1);

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';

    M.w = w;
    M.h = h;
    M.dpr = dpr;

    // Wide / Unfolded Foldable side-by-side layout (e.g. 717x884)
    M.wide = (w >= 580 && w / h > 0.70);

    if (M.wide) {
      var padX = 24;
      var gap = 22;
      var trayColW = Math.min(185, Math.max(148, Math.floor(w * 0.25)));
      var maxBoardW = w - padX * 2 - gap - trayColW;
      var maxBoardH = h - 32;
      var bSize = Math.floor(Math.min(maxBoardW, maxBoardH) / GRID) * GRID;
      var totalW = bSize + gap + trayColW;
      var startX = Math.floor((w - totalW) / 2);

      M.boardSize = bSize;
      M.cellSize = bSize / GRID;
      M.boardX = startX;
      M.boardY = Math.floor((h - bSize) / 2);

      var tx = M.boardX + bSize + gap;
      var slotGap = 12;
      var slotH = Math.floor((bSize - slotGap * 2) / 3);
      for (var i = 0; i < 3; i++) {
        M.traySlots[i] = {
          x: tx,
          y: M.boardY + i * (slotH + slotGap),
          w: trayColW,
          h: slotH
        };
      }
    } else {
      // Portrait layout (344x882 cover screen, 390x844 standard phone)
      var topPad = 14;
      var botPad = 10;
      var midGap = 16;
      var trayH = Math.max(106, Math.min(148, Math.floor(h * 0.23)));
      var availH = h - topPad - botPad - midGap - trayH;
      var availW = w - 24;
      var bSizeP = Math.floor(Math.min(availW, availH) / GRID) * GRID;
      var totalH = bSizeP + midGap + trayH;
      var startY = Math.max(topPad, Math.floor((h - totalH) / 2));

      M.boardSize = bSizeP;
      M.cellSize = bSizeP / GRID;
      M.boardX = Math.floor((w - bSizeP) / 2);
      M.boardY = startY;

      var trayY = M.boardY + bSizeP + midGap;
      var sGap = 10;
      var sW = Math.floor((bSizeP - sGap * 2) / 3);
      for (var j = 0; j < 3; j++) {
        M.traySlots[j] = {
          x: M.boardX + j * (sW + sGap),
          y: trayY,
          w: sW,
          h: trayH
        };
      }
    }
  }

  // ---------------- Pointer Drag & Drop ----------------
  function getCanvasPos(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function updateDragProjection() {
    if (!drag) return;
    var p = drag.piece;
    var cx = drag.px;
    var cy = drag.py - drag.offsetY;
    var pieceW = p.cols * M.cellSize;
    var pieceH = p.rows * M.cellSize;
    var left = cx - pieceW / 2;
    var top = cy - pieceH / 2;

    var approxC = Math.round((left - M.boardX) / M.cellSize);
    var approxR = Math.round((top - M.boardY) / M.cellSize);

    // Forgiving magnetic search around nearest grid cell
    var bestR = -1, bestC = -1, bestDist = 999;
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        var r = approxR + dr;
        var c = approxC + dc;
        if (canPlace(G.board, p, r, c)) {
          var targetLeft = M.boardX + c * M.cellSize;
          var targetTop = M.boardY + r * M.cellSize;
          var dist = Math.hypot(left - targetLeft, top - targetTop);
          if (dist < M.cellSize * 0.82 && dist < bestDist) {
            bestDist = dist;
            bestR = r;
            bestC = c;
          }
        }
      }
    }

    if (bestR !== -1) {
      drag.snapR = bestR;
      drag.snapC = bestC;
      drag.previewClear = getClearLinesIfPlaced(G.board, p, bestR, bestC);
    } else {
      drag.snapR = -1;
      drag.snapC = -1;
      drag.previewClear = { rows: [], cols: [] };
    }
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (!G || G.gameOver) return;
    audio.unlock();
    var pos = getCanvasPos(e);

    // Bomb targeting mode
    if (bombMode) {
      if (pos.x >= M.boardX && pos.x < M.boardX + M.boardSize &&
          pos.y >= M.boardY && pos.y < M.boardY + M.boardSize) {
        var br = Math.floor((pos.y - M.boardY) / M.cellSize);
        var bc = Math.floor((pos.x - M.boardX) / M.cellSize);
        detonateBombAt(br, bc);
      } else {
        setBombMode(false);
      }
      return;
    }

    // Check tray slot hits
    for (var i = 0; i < 3; i++) {
      var slot = M.traySlots[i];
      var piece = G.tray[i];
      if (!piece) continue;
      if (pos.x >= slot.x - 6 && pos.x <= slot.x + slot.w + 6 &&
          pos.y >= slot.y - 6 && pos.y <= slot.y + slot.h + 6) {
        drag = {
          trayIdx: i,
          piece: piece,
          pointerId: e.pointerId,
          pointerType: e.pointerType || 'mouse',
          px: pos.x,
          py: pos.y,
          offsetY: (e.pointerType === 'touch') ? 76 : 18,
          snapR: -1,
          snapC: -1,
          previewClear: { rows: [], cols: [] }
        };
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        updateDragProjection();
        audio.play('pickup');
        haptic(8);
        return;
      }
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var pos = getCanvasPos(e);
    drag.px = pos.x;
    drag.py = pos.y;
    updateDragProjection();
  });

  function finishDrag(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var d = drag;
    drag = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    if (d.snapR !== -1 && d.snapC !== -1) {
      placePiece(d.trayIdx, d.snapR, d.snapC);
    } else {
      audio.play('invalid');
    }
  }

  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);

  // ---------------- Render Loop ----------------
  var lastTime = performance.now();

  function render(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    updateAnimations(dt);

    ctx.save();
    ctx.scale(M.dpr, M.dpr);
    ctx.clearRect(0, 0, M.w, M.h);

    // Ambient drifting ember sparks
    drawAmbientEmbers(now);

    // Apply micro screen shake
    ctx.save();
    ctx.translate(shake.x, shake.y);

    // Draw 8x8 Obsidian Temple Board
    drawBoard(now);

    // Draw 3-Piece Tray Pedestals
    drawTray(now);

    // Draw Sweep Waves & Shockwaves
    drawWaves();

    // Draw Shatter Particles
    drawParticles();

    // Draw Floating Score / Combo Popups
    drawPopups();

    ctx.restore();

    // Draw Actively Dragged Piece on top
    if (drag) drawDraggedPiece(now);

    ctx.restore();
    requestAnimationFrame(render);
  }

  function updateAnimations(dt) {
    if (shake.mag > 0.1) {
      shake.mag *= Math.pow(0.001, dt);
      shake.x = (Math.random() - 0.5) * 2 * shake.mag;
      shake.y = (Math.random() - 0.5) * 2 * shake.mag;
    } else {
      shake.mag = 0; shake.x = 0; shake.y = 0;
    }

    for (var i = 0; i < embers.length; i++) {
      var em = embers[i];
      em.y -= em.vy * dt;
      em.x += em.vx * dt;
      if (em.y < -0.05) { em.y = 1.05; em.x = Math.random(); }
      if (em.x < 0) em.x = 1;
      if (em.x > 1) em.x = 0;
    }

    Object.keys(cellPop).forEach(function (k) {
      cellPop[k].t += dt * 5.2;
      if (cellPop[k].t >= 1) delete cellPop[k];
    });

    for (var p = particles.length - 1; p >= 0; p--) {
      var pt = particles[p];
      pt.t += dt;
      if (pt.t >= pt.dur) { particles.splice(p, 1); continue; }
      pt.vy += 420 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
    }

    for (var w = waves.length - 1; w >= 0; w--) {
      waves[w].t += dt;
      if (waves[w].t >= waves[w].dur) waves.splice(w, 1);
    }

    for (var u = popups.length - 1; u >= 0; u--) {
      popups[u].t += dt;
      popups[u].y -= 34 * dt;
      if (popups[u].t >= popups[u].dur) popups.splice(u, 1);
    }
  }

  function drawAmbientEmbers(now) {
    ctx.save();
    for (var i = 0; i < embers.length; i++) {
      var em = embers[i];
      var pulse = 0.65 + 0.35 * Math.sin(now * 0.003 + em.phase);
      var ex = em.x * M.w;
      var ey = em.y * M.h;
      ctx.beginPath();
      ctx.arc(ex, ey, em.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 146, 48, ' + (em.alpha * pulse * 0.55).toFixed(3) + ')';
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBoard(now) {
    var bx = M.boardX, by = M.boardY, bs = M.boardSize, cs = M.cellSize;
    var framePad = 9;
    var comboGlow = G ? Math.min(1, G.combo * 0.22) : 0;

    // Outer ambient volcanic glow behind temple frame
    ctx.save();
    ctx.shadowColor = comboGlow > 0.2 ? 'rgba(255, 102, 24, 0.72)' : 'rgba(245, 165, 42, 0.28)';
    ctx.shadowBlur = 22 + comboGlow * 18;
    roundRectPath(ctx, bx - framePad, by - framePad, bs + framePad * 2, bs + framePad * 2, 16);
    var gFrame = ctx.createLinearGradient(bx - framePad, by - framePad, bx + bs + framePad, by + bs + framePad);
    gFrame.addColorStop(0, '#3a2724');
    gFrame.addColorStop(0.5, '#191114');
    gFrame.addColorStop(1, '#2f1f1d');
    ctx.fillStyle = gFrame;
    ctx.fill();
    ctx.restore();

    // Brushed gold/brass metallic double rim
    roundRectPath(ctx, bx - framePad, by - framePad, bs + framePad * 2, bs + framePad * 2, 16);
    var gGold = ctx.createLinearGradient(bx, by - framePad, bx + bs, by + bs + framePad);
    gGold.addColorStop(0, '#ffe08a');
    gGold.addColorStop(0.35, '#c78524');
    gGold.addColorStop(0.65, '#f5c04e');
    gGold.addColorStop(1, '#8a520e');
    ctx.strokeStyle = gGold;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Corner brass studs
    var corners = [
      [bx - framePad + 7, by - framePad + 7],
      [bx + bs + framePad - 7, by - framePad + 7],
      [bx - framePad + 7, by + bs + framePad - 7],
      [bx + bs + framePad - 7, by + bs + framePad - 7]
    ];
    for (var ci = 0; ci < corners.length; ci++) {
      ctx.beginPath();
      ctx.arc(corners[ci][0], corners[ci][1], 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe08a';
      ctx.fill();
    }

    // Inner obsidian recess
    roundRectPath(ctx, bx - 2, by - 2, bs + 4, bs + 4, 10);
    ctx.fillStyle = '#0d090b';
    ctx.fill();

    // Preview clear sets
    var previewRows = {};
    var previewCols = {};
    if (drag && drag.snapR !== -1 && drag.previewClear) {
      drag.previewClear.rows.forEach(function (r) { previewRows[r] = true; });
      drag.previewClear.cols.forEach(function (c) { previewCols[c] = true; });
    }
    var pulseGold = 0.55 + 0.45 * Math.sin(now * 0.012);

    // Draw 8x8 cells & placed jewels
    for (var r = 0; r < GRID; r++) {
      for (var c = 0; c < GRID; c++) {
        var cx = bx + c * cs;
        var cy = by + r * cs;
        var inset = 2.2;

        // Recessed basalt cell
        roundRectPath(ctx, cx + inset, cy + inset, cs - inset * 2, cs - inset * 2, Math.max(4, cs * 0.14));
        var isEven = (r + c) % 2 === 0;
        ctx.fillStyle = isEven ? '#191316' : '#140f12';
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 185, 66, 0.09)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Placed jewel
        var val = G ? G.board[r][c] : 0;
        if (val > 0 && jewelSprites[val]) {
          var pop = cellPop[r + ',' + c];
          var sc = pop ? (0.78 + 0.22 * Math.sin(Math.min(1, pop.t) * Math.PI * 0.65) * 1.08) : 1;
          if (sc !== 1) {
            ctx.save();
            ctx.translate(cx + cs / 2, cy + cs / 2);
            ctx.scale(sc, sc);
            ctx.drawImage(jewelSprites[val], -cs / 2, -cs / 2, cs, cs);
            ctx.restore();
          } else {
            ctx.drawImage(jewelSprites[val], cx, cy, cs, cs);
          }
        }

        // Golden clear-preview highlight on rows/cols about to clear
        if (previewRows[r] || previewCols[c]) {
          roundRectPath(ctx, cx + 1.5, cy + 1.5, cs - 3, cs - 3, Math.max(4, cs * 0.14));
          ctx.fillStyle = 'rgba(255, 208, 72, ' + (0.28 + 0.22 * pulseGold).toFixed(3) + ')';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 232, 138, ' + (0.7 + 0.3 * pulseGold).toFixed(3) + ')';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }

    // Ghost-snap projection for dragged piece
    if (drag && drag.snapR !== -1 && drag.snapC !== -1) {
      var p = drag.piece;
      var spr = jewelSprites[p.color];
      ctx.save();
      ctx.globalAlpha = 0.52;
      for (var k = 0; k < p.cells.length; k++) {
        var gr = drag.snapR + p.cells[k][0];
        var gc = drag.snapC + p.cells[k][1];
        if (spr) ctx.drawImage(spr, bx + gc * cs, by + gr * cs, cs, cs);
      }
      ctx.restore();

      // Crisp golden outline around ghost cells
      ctx.save();
      ctx.strokeStyle = (drag.previewClear.rows.length + drag.previewClear.cols.length > 0) ? '#ffe88a' : 'rgba(255, 224, 138, 0.75)';
      ctx.lineWidth = 2;
      for (var k2 = 0; k2 < p.cells.length; k2++) {
        var gr2 = drag.snapR + p.cells[k2][0];
        var gc2 = drag.snapC + p.cells[k2][1];
        roundRectPath(ctx, bx + gc2 * cs + 2, by + gr2 * cs + 2, cs - 4, cs - 4, Math.max(4, cs * 0.14));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Bomb targeting overlay hint
    if (bombMode) {
      roundRectPath(ctx, bx - 3, by - 3, bs + 6, bs + 6, 12);
      ctx.strokeStyle = 'rgba(255, 102, 34, ' + (0.55 + 0.45 * Math.sin(now * 0.01)).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  function drawTray(now) {
    if (!G) return;
    for (var i = 0; i < 3; i++) {
      var slot = M.traySlots[i];
      // Carved obsidian pedestal
      roundRectPath(ctx, slot.x, slot.y, slot.w, slot.h, 14);
      ctx.fillStyle = 'rgba(22, 15, 18, 0.84)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.26)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      var piece = G.tray[i];
      if (!piece) continue;
      if (drag && drag.trayIdx === i) continue;

      var fits = hasAnyValidMoveForPiece(G.board, piece);
      var maxCell = Math.min(
        (slot.w - 18) / Math.max(piece.cols, 2.2),
        (slot.h - 18) / Math.max(piece.rows, 2.2),
        M.cellSize * 0.66
      );
      var pw = piece.cols * maxCell;
      var ph = piece.rows * maxCell;
      var ox = slot.x + (slot.w - pw) / 2;
      var oy = slot.y + (slot.h - ph) / 2;
      var spr = jewelSprites[piece.color];

      ctx.save();
      if (!fits) ctx.globalAlpha = 0.36;
      for (var k = 0; k < piece.cells.length; k++) {
        var px = ox + piece.cells[k][1] * maxCell;
        var py = oy + piece.cells[k][0] * maxCell;
        if (spr) ctx.drawImage(spr, px, py, maxCell, maxCell);
      }
      ctx.restore();
    }
  }

  function drawDraggedPiece() {
    var p = drag.piece;
    var cs = M.cellSize * 1.04;
    var pw = p.cols * cs;
    var ph = p.rows * cs;
    var ox = drag.px - pw / 2;
    var oy = (drag.py - drag.offsetY) - ph / 2;
    var spr = jewelSprites[p.color];

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 10;
    for (var k = 0; k < p.cells.length; k++) {
      var px = ox + p.cells[k][1] * cs;
      var py = oy + p.cells[k][0] * cs;
      if (spr) ctx.drawImage(spr, px, py, cs, cs);
    }
    ctx.restore();
  }

  function drawWaves() {
    for (var i = 0; i < waves.length; i++) {
      var w = waves[i];
      var p = w.t / w.dur;
      var alpha = Math.max(0, 1 - p);
      ctx.save();
      if (w.type === 'row') {
        var ry = M.boardY + w.idx * M.cellSize;
        var g = ctx.createLinearGradient(M.boardX, ry, M.boardX + M.boardSize, ry);
        g.addColorStop(0, 'rgba(255, 130, 30, 0)');
        g.addColorStop(0.5, 'rgba(255, 232, 130, ' + (alpha * 0.9).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255, 130, 30, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(M.boardX, ry + M.cellSize * (0.5 - 0.5 * alpha), M.boardSize, M.cellSize * alpha);
      } else if (w.type === 'col') {
        var cx = M.boardX + w.idx * M.cellSize;
        var gc = ctx.createLinearGradient(cx, M.boardY, cx, M.boardY + M.boardSize);
        gc.addColorStop(0, 'rgba(255, 130, 30, 0)');
        gc.addColorStop(0.5, 'rgba(255, 232, 130, ' + (alpha * 0.9).toFixed(3) + ')');
        gc.addColorStop(1, 'rgba(255, 130, 30, 0)');
        ctx.fillStyle = gc;
        ctx.fillRect(cx + M.cellSize * (0.5 - 0.5 * alpha), M.boardY, M.cellSize * alpha, M.boardSize);
      } else if (w.type === 'bomb') {
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.maxR * p, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 160, 50, ' + alpha.toFixed(3) + ')';
        ctx.lineWidth = 6 * alpha;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var pt = particles[i];
      var alpha = Math.max(0, 1 - pt.t / pt.dur);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      // Faceted triangular crystal shard
      ctx.beginPath();
      ctx.moveTo(0, -pt.size);
      ctx.lineTo(pt.size * 0.85, pt.size * 0.7);
      ctx.lineTo(-pt.size * 0.75, pt.size * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPopups() {
    for (var i = 0; i < popups.length; i++) {
      var pp = popups[i];
      var p = pp.t / pp.dur;
      var alpha = p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3);
      var sc = (p < 0.14 ? 0.7 + (p / 0.14) * 0.4 : 1.0) * (pp.scale || 1);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.scale(sc, sc);
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(20, 8, 6, 0.9)';
      ctx.strokeText(pp.text, 0, 0);
      ctx.fillStyle = pp.color || '#ffe082';
      ctx.fillText(pp.text, 0, 0);
      if (pp.sub) {
        ctx.font = '900 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.strokeText(pp.sub, 0, 22);
        ctx.fillStyle = '#ff9a3c';
        ctx.fillText(pp.sub, 0, 22);
      }
      ctx.restore();
    }
  }

  // ---------------- HUD & Modals ----------------
  function updateHud() {
    if (!G) return;
    $('score-value').textContent = G.score.toLocaleString();
    $('best-value').textContent = save.bestScore.toLocaleString();
    $('shard-count').textContent = save.shards.toLocaleString();

    var cb = $('combo-badge');
    if (G.combo >= 2) {
      cb.textContent = G.combo >= 5 ? 'FEVER x5' : ('COMBO x' + G.combo);
      cb.classList.remove('hidden');
      cb.classList.toggle('fever', G.combo >= 5);
    } else {
      cb.classList.add('hidden');
    }

    var mp = $('mode-pill');
    mp.textContent = G.mode === 'daily' ? 'DAILY' : 'CLASSIC';
    mp.classList.toggle('daily', G.mode === 'daily');

    var sp = $('streak-pill');
    if (G.combo >= 1) {
      sp.textContent = '🔥 x' + Math.max(1, G.combo);
      sp.classList.remove('hidden');
    } else {
      sp.classList.add('hidden');
    }

    // Relic progress bar
    var nextRelic = null;
    var prevScore = 0;
    for (var i = 0; i < RELICS.length; i++) {
      if (G.score < RELICS[i].score) { nextRelic = RELICS[i]; break; }
      prevScore = RELICS[i].score;
    }
    if (nextRelic) {
      $('relic-next-label').textContent = 'Next Relic: ' + nextRelic.name + ' (' + nextRelic.score.toLocaleString() + ')';
      var pct = Math.max(0, Math.min(100, ((G.score - prevScore) / (nextRelic.score - prevScore)) * 100));
      $('relic-progress-fill').style.width = pct.toFixed(1) + '%';
    } else {
      $('relic-next-label').textContent = 'All Temple Relics Forged!';
      $('relic-progress-fill').style.width = '100%';
    }

    // Booster labels
    $('bomb-cost').textContent = G.freeBombs > 0 ? (G.freeBombs + ' Free') : (save.shards >= 60 ? '60 Shards' : '▶ Watch Ad');
    $('reroll-cost').textContent = G.freeRerolls > 0 ? (G.freeRerolls + ' Free') : (save.shards >= 40 ? '40 Shards' : '▶ Watch Ad');

    // Home stats
    var unlockedCount = Object.keys(save.unlockedRelics).length;
    $('home-best').textContent = save.bestScore.toLocaleString();
    $('home-relics').textContent = unlockedCount + ' / ' + RELICS.length;
    $('home-shards').textContent = save.shards.toLocaleString();
    $('btn-play').textContent = (save.run && save.run.score > 0) ? 'Resume Classic (' + save.run.score.toLocaleString() + ')' : 'Play Classic';
  }

  function renderRelicsModal() {
    var grid = $('relics-grid');
    grid.innerHTML = '';
    for (var i = 0; i < RELICS.length; i++) {
      var rel = RELICS[i];
      var unlocked = !!save.unlockedRelics[rel.id];
      var div = document.createElement('div');
      div.className = 'relic-item' + (unlocked ? ' unlocked' : '');
      div.innerHTML =
        '<div class="relic-top"><span>' + rel.icon + '</span><span>' + (unlocked ? '✓' : '🔒') + '</span></div>' +
        '<div class="relic-name">' + rel.name + '</div>' +
        '<div class="relic-req">' + rel.score.toLocaleString() + ' pts · +' + rel.shards + ' Shards</div>';
      grid.appendChild(div);
    }
    $('relic-dot').classList.add('hidden');
  }

  function showOverlay(id) {
    var el = $(id);
    if (el) el.classList.remove('hidden');
  }
  function hideOverlay(id) {
    var el = $(id);
    if (el) el.classList.add('hidden');
  }
  function hideAllOverlays() {
    ['home-overlay', 'game-over-overlay', 'relics-overlay', 'settings-overlay'].forEach(hideOverlay);
  }

  function showToast(msg, ms) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 2000);
  }

  function syncSettingsUI() {
    var s = save.settings;
    function setT(id, on) {
      var b = $(id);
      b.classList.toggle('on', on);
      b.textContent = on ? 'ON' : 'OFF';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    setT('toggle-sound', s.sound);
    setT('toggle-haptics', s.haptics);
    setT('toggle-symbols', s.symbols);
  }

  // ---------------- Social & Competitive (Weekly Leagues + Daily Challenge) ----------------
  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'ember-grid',
      gameName: 'Ember Grid',
      callsignPrefix: 'EMBER',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league'],
      hooks: {
        startDaily: function (ch) {
          startNewRun('daily', ch);
          showToast('Daily Grid ' + ch.date + ' · ' + ch.modifier, 2400);
        },
        grantReward: function (r) {
          if (r && r.coins) {
            save.shards += r.coins;
            updateHud();
            persist();
          }
        },
        getShareScore: function () {
          return Math.max(save.bestScore || 0, G ? G.score : 0);
        },
        playSound: function (name) {
          audio.play(name === 'rankUp' ? 'relic' : 'tap');
        }
      }
    });
  }

  function shareCurrentScore() {
    if (!social) return;
    var sc = G && G.score ? G.score : save.bestScore;
    social.shareChallenge(sc, G && G.mode === 'daily' ? G.dailyDate : undefined).then(function (r) {
      showToast(r.method === 'copied' ? 'Challenge link copied!' : r.method === 'failed' ? 'Could not share' : 'Challenge shared!');
    });
  }

  // ---------------- Wire UI Events ----------------
  function wireEvents() {
    $('btn-home').onclick = function () { audio.play('tap'); updateHud(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () { audio.play('tap'); resumeOrStartClassic(); };
    $('btn-home-daily').onclick = function () {
      audio.play('tap');
      hideOverlay('home-overlay');
      if (social) social.open('daily');
    };
    $('btn-home-relics').onclick = function () {
      audio.play('tap');
      hideOverlay('home-overlay');
      renderRelicsModal();
      showOverlay('relics-overlay');
    };
    $('btn-relics').onclick = function () {
      audio.play('tap');
      renderRelicsModal();
      showOverlay('relics-overlay');
    };
    $('btn-relics-close').onclick = function () { audio.play('tap'); hideOverlay('relics-overlay'); };

    $('btn-settings').onclick = function () { audio.play('tap'); syncSettingsUI(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () {
      save.settings.sound = !save.settings.sound;
      audio.setEnabled(save.settings.sound);
      syncSettingsUI(); persist();
      if (save.settings.sound) audio.play('tap');
    };
    $('toggle-haptics').onclick = function () {
      save.settings.haptics = !save.settings.haptics;
      syncSettingsUI(); persist();
      if (save.settings.haptics) haptic(15);
    };
    $('toggle-symbols').onclick = function () {
      save.settings.symbols = !save.settings.symbols;
      buildJewelSprites();
      syncSettingsUI(); persist();
      audio.play('tap');
    };
    $('btn-new-run').onclick = function () {
      audio.play('tap');
      save.run = null;
      startNewRun('classic');
    };
    $('btn-privacy').onclick = function () {
      audio.play('tap');
      hideOverlay('settings-overlay');
      if (ads) ads.showPrivacyOptions();
    };

    $('btn-bomb').onclick = handleBombButton;
    $('btn-cancel-bomb').onclick = function () { setBombMode(false); };
    $('btn-reroll').onclick = handleRerollButton;

    $('btn-revive').onclick = handleRevive;
    $('btn-double-shards').onclick = handleDoubleShards;
    $('btn-play-again').onclick = function () {
      audio.play('tap');
      if (G && G.mode === 'daily' && activeDaily) {
        if (social) { hideOverlay('game-over-overlay'); social.open('daily'); }
        else startNewRun('classic');
      } else {
        startNewRun('classic');
      }
    };
    $('btn-go-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };
    $('btn-go-league').onclick = function () {
      audio.play('tap');
      hideOverlay('game-over-overlay');
      if (social) social.open('league');
    };

    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
  }

  // ---------------- Boot ----------------
  async function boot() {
    loadSave();
    buildJewelSprites();
    initEmbers();
    wireEvents();
    resize();
    resumeOrStartClassic();
    initSocial();
    requestAnimationFrame(render);

    if (ads) {
      try {
        await ads.init();
        await ads.showBanner();
      } catch (e) {}
    }
  }

  // Public inspection & verification hook
  window.EmberGrid = {
    get state() { return G; },
    get save() { return save; },
    get metrics() { return M; },
    get social() { return social; },
    placePiece: placePiece,
    canPlace: canPlace,
    startNewRun: startNewRun,
    triggerGameOver: triggerGameOver,
    detonateBombAt: detonateBombAt,
    setBombMode: setBombMode,
    resize: resize
  };

  boot();
})();
