/* Hexa Flow — core rules engine + stage / daily generators (DOM-free, shared by browser & Node QA)
 *
 * Board cells: { q, r, stack: [colorIdx bottom..top], ice: 0|1|2 }
 * Rules:
 *  - A tray stack is placed on any empty, non-frozen socket.
 *  - Flow: if two adjacent stacks share the same top colour, the top contiguous colour group of the
 *    stack with the SMALLER group moves (arc-flips) onto the other one. Equal groups: the stack with
 *    fewer total tiles flows; full tie -> lower cell index flows. (Guarantees termination: every flow
 *    strictly increases the lexicographic potential, see QA.)
 *  - Burst: a top group of >= 10 identical tiles pops (clears), revealing the colour beneath, which may
 *    trigger more flows. Consecutive bursts in one resolution chain COMBO x2..x5.
 *  - Frozen (ice) sockets are freed when an adjacent stack bursts.
 */
(function (root) {
  'use strict';
  var DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  var BURST = 10;
  var COLOR_NAMES = ['Coral', 'Turquoise', 'Gold', 'Amethyst', 'Emerald', 'Cobalt', 'Rose', 'Obsidian-Cream'];
  var MAX_LEVELS = 120;

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function key(q, r) { return q + ',' + r; }

  // ---------------- shapes (axial coords) ----------------
  function hexDist(q, r) { return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2; }
  function shapeCells(name) {
    var out = [], q, r;
    if (name === 'ring') { // Classic 19-cell Ring (radius 2 hexagon)
      for (q = -2; q <= 2; q++) for (r = -2; r <= 2; r++) if (hexDist(q, r) <= 2) out.push([q, r]);
    } else if (name === 'diamond') { // Diamond Hive (rhombus 5x5 = 25)
      for (q = -2; q <= 2; q++) for (r = -2; r <= 2; r++) out.push([q, r]);
    } else if (name === 'twin') { // Twin Islands: two islands joined by a 3-cell bridge
      [[-3, 1], [3, -1]].forEach(function (c) {
        var sgn = c[0] < 0 ? -1 : 1;
        out.push([c[0], c[1]]);
        DIRS.forEach(function (d) { out.push([c[0] + d[0], c[1] + d[1]]); });
        out.push([c[0] + sgn, c[1] - sgn]);
        out.push([c[0] + 2 * sgn, c[1]]);
        out.push([c[0], c[1] + 2 * sgn]);
      });
      out.push([-1, 0]); out.push([1, 0]); out.push([0, 0]);
    } else if (name === 'star') { // Star Crown: radius-2 hexagon + 6 crown tips
      for (q = -3; q <= 3; q++) for (r = -3; r <= 3; r++) if (hexDist(q, r) <= 2) out.push([q, r]);
      DIRS.forEach(function (d) { out.push([d[0] * 3, d[1] * 3]); });
    } else if (name === 'grand') { // Grand Ring: radius-3 hexagon (37) for late stages
      for (q = -3; q <= 3; q++) for (r = -3; r <= 3; r++) if (hexDist(q, r) <= 3) out.push([q, r]);
    } else if (name === 'garden') { // Endless Zen: big radius-3 honeycomb (37)
      for (q = -3; q <= 3; q++) for (r = -3; r <= 3; r++) if (hexDist(q, r) <= 3) out.push([q, r]);
    }
    // de-dup
    var seen = {}, res = [];
    out.forEach(function (c) { var k = key(c[0], c[1]); if (!seen[k]) { seen[k] = 1; res.push(c); } });
    return res;
  }
  var SHAPE_NAMES = { ring: 'Classic Ring', diamond: 'Diamond Hive', twin: 'Twin Islands', star: 'Star Crown', garden: 'Zen Garden', grand: 'Grand Ring' };

  // ---------------- stages ----------------
  function stageConfig(n) {
    n = Math.max(1, Math.min(MAX_LEVELS, n | 0));
    var shapes = ['ring', 'diamond', 'twin', 'star', 'ring'];
    var shape = n <= 4 ? 'ring' : shapes[(n - 1) % 5];
    if (shape === 'ring' && n >= 55) shape = 'grand';
    var colors = n <= 4 ? 3 : n <= 14 ? 4 : n <= 40 ? 5 : n <= 100 ? 6 : n <= 115 ? 7 : 8;
    var goal = Math.round(30 + (n - 1) * (110 / (MAX_LEVELS - 1)));
    var ice = n < 9 ? 0 : Math.min(5, 1 + Math.floor((n - 9) / 25));
    return { level: n, mode: 'stage', shape: shape, shapeName: SHAPE_NAMES[shape], colors: colors, goal: goal, ice: ice, seed: hashStr('hexa-flow|stage|' + n) };
  }
  function endlessConfig(round) {
    round = round || 1;
    return { level: 0, mode: 'endless', round: round, shape: 'garden', shapeName: SHAPE_NAMES.garden, colors: Math.min(8, 5 + Math.floor(round / 3)), goal: 0, ice: round > 2 ? 2 : 0, seed: (hashStr('hexa-flow|zen|' + round) ^ (Date.now() & 0xffff)) >>> 0 };
  }
  function dailyConfig(dateStr) {
    var seed = hashStr('hexa-flow|daily|' + dateStr);
    var shapes = ['ring', 'diamond', 'twin', 'star'];
    var shape = shapes[seed % 4];
    return { level: 0, mode: 'daily', date: dateStr, shape: shape, shapeName: SHAPE_NAMES[shape], colors: 5 + (seed % 2), goal: 60 + (seed % 4) * 5, ice: seed % 3, seed: seed };
  }

  // ---------------- game state ----------------
  function createGame(cfg) {
    var rnd = mulberry32(cfg.seed);
    var cells = shapeCells(cfg.shape).map(function (c, i) { return { id: i, q: c[0], r: c[1], stack: [], ice: 0 }; });
    var index = {};
    cells.forEach(function (c) { index[key(c.q, c.r)] = c.id; });
    cells.forEach(function (c) {
      c.nb = [];
      DIRS.forEach(function (d) { var j = index[key(c.q + d[0], c.r + d[1])]; if (j !== undefined) c.nb.push(j); });
    });
    var G = {
      cfg: cfg, cells: cells, tray: [null, null, null], rnd: rnd, colors: cfg.colors,
      goal: cfg.goal, cleared: 0, score: 0, coinsEarned: 0, moves: 0, maxCombo: 1,
      revived: false, over: false, won: false, deal: 0
    };
    // frozen sockets: prefer edge cells
    var iceCount = cfg.ice || 0;
    if (iceCount) {
      var edge = cells.filter(function (c) { return c.nb.length < 6; });
      shuffle(edge, rnd);
      for (var i = 0; i < iceCount && i < edge.length; i++) edge[i].ice = (i % 3 === 2 && cfg.ice > 2) ? 2 : 1;
    }
    // pre-placed stacks (never produce an immediate flow) so early placements can cascade
    var open = cells.filter(function (c) { return !c.ice; });
    shuffle(open, rnd);
    var pre = Math.max(3, Math.round(open.length * 0.28));
    for (var p = 0; p < pre && p < open.length; p++) {
      var c = open[p];
      for (var tries = 0; tries < 12; tries++) {
        var s = makeStack(G, rnd, true);
        var ok = c.nb.every(function (j) { var o = cells[j].stack; return !o.length || o[o.length - 1] !== s[s.length - 1]; });
        if (ok) { c.stack = s; break; }
      }
    }
    dealTray(G);
    return G;
  }
  function shuffle(a, rnd) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function makeStack(G, rnd, board) {
    var len = 3 + Math.floor(rnd() * (board ? 3 : 4)); // 3-5 on board, 3-6 in tray
    var groups = len <= 3 ? 1 + (rnd() < 0.45 ? 1 : 0) : 1 + Math.floor(rnd() * (len >= 5 ? 3 : 2));
    var stack = [], prev = -1;
    var sizes = [];
    var remaining = len;
    for (var g = 0; g < groups; g++) {
      var left = groups - g - 1;
      var sz = g === groups - 1 ? remaining : Math.max(1, Math.min(remaining - left, 1 + Math.floor(rnd() * (remaining - left))));
      sizes.push(sz); remaining -= sz;
    }
    for (g = 0; g < sizes.length; g++) {
      var col;
      if (!board && g === sizes.length - 1 && G.topPool && G.topPool.length && rnd() < 0.6) col = G.topPool[Math.floor(rnd() * G.topPool.length)];
      else col = Math.floor(rnd() * G.colors);
      if (col === prev && G.colors > 1) col = (col + 1 + Math.floor(rnd() * (G.colors - 1))) % G.colors;
      prev = col;
      for (var k = 0; k < sizes[g]; k++) stack.push(col);
    }
    return stack;
  }
  function dealTray(G) {
    // bias tray top colours toward colours currently visible on the board (keeps cascades flowing)
    var pool = [];
    G.cells.forEach(function (c) { if (c.stack.length) pool.push(c.stack[c.stack.length - 1]); });
    G.topPool = pool;
    for (var i = 0; i < 3; i++) G.tray[i] = makeStack(G, G.rnd, false);
    G.deal++;
  }
  function trayEmpty(G) { return G.tray.every(function (t) { return !t; }); }

  function topGroup(stack) {
    if (!stack.length) return { color: -1, count: 0 };
    var c = stack[stack.length - 1], n = 0;
    for (var i = stack.length - 1; i >= 0 && stack[i] === c; i--) n++;
    return { color: c, count: n };
  }
  function placeable(cell) { return cell && !cell.ice && cell.stack.length === 0; }
  function emptyCount(G) { return G.cells.filter(placeable).length; }

  // find the next flow (deterministic priority)
  function findFlow(G) {
    var best = null;
    for (var i = 0; i < G.cells.length; i++) {
      var a = G.cells[i]; if (!a.stack.length) continue;
      var ga = topGroup(a.stack);
      for (var n = 0; n < a.nb.length; n++) {
        var j = a.nb[n]; if (j <= i) continue;
        var b = G.cells[j]; if (!b.stack.length) continue;
        var gb = topGroup(b.stack);
        if (gb.color !== ga.color) continue;
        var from, to, cnt;
        if (ga.count < gb.count) { from = i; to = j; cnt = ga.count; }
        else if (gb.count < ga.count) { from = j; to = i; cnt = gb.count; }
        else if (a.stack.length < b.stack.length) { from = i; to = j; cnt = ga.count; }
        else if (b.stack.length < a.stack.length) { from = j; to = i; cnt = gb.count; }
        else { from = i; to = j; cnt = ga.count; }
        var pr = Math.max(ga.count, gb.count);
        if (!best || pr > best.pr) best = { from: from, to: to, color: ga.color, count: cnt, pr: pr };
      }
    }
    return best;
  }
  function findBurst(G) {
    for (var i = 0; i < G.cells.length; i++) {
      var g = topGroup(G.cells[i].stack);
      if (g.count >= BURST) return { cell: i, color: g.color, count: g.count };
    }
    return null;
  }
  function applyBurst(G, b, chain) {
    var c = G.cells[b.cell];
    c.stack.length -= b.count;
    var mult = Math.min(5, chain);
    var pts = b.count * 10 * mult;
    G.cleared += b.count; G.score += pts; G.coinsEarned += b.count * mult;
    if (chain > G.maxCombo) G.maxCombo = chain;
    var thawed = [];
    c.nb.forEach(function (j) { var o = G.cells[j]; if (o.ice) { o.ice--; if (!o.ice) thawed.push(j); } });
    return { type: 'burst', cell: b.cell, color: b.color, count: b.count, combo: mult, points: pts, thawed: thawed, iceHit: c.nb.filter(function (j) { return G.cells[j].ice > 0; }) };
  }
  // Resolve synchronously. Returns list of events (flows / bursts). Guard against runaway loops.
  function resolve(G) {
    var events = [], chain = 0, guard = 0, limit = 5000;
    while (guard++ < limit) {
      var b = findBurst(G);
      if (b) { chain++; events.push(applyBurst(G, b, chain)); continue; }
      var f = findFlow(G);
      if (!f) break;
      var src = G.cells[f.from].stack, dst = G.cells[f.to].stack;
      var moved = src.splice(src.length - f.count, f.count);
      for (var k = 0; k < moved.length; k++) dst.push(moved[k]);
      events.push({ type: 'flow', from: f.from, to: f.to, color: f.color, count: f.count });
    }
    return { events: events, terminated: guard < limit, steps: guard, chain: chain };
  }
  function place(G, trayIdx, cellId) {
    var st = G.tray[trayIdx], cell = G.cells[cellId];
    if (!st || !placeable(cell) || G.over || G.won) return null;
    cell.stack = st.slice();
    G.tray[trayIdx] = null;
    G.moves++;
    var res = resolve(G);
    if (trayEmpty(G)) dealTray(G);
    checkEnd(G);
    res.placed = { tray: trayIdx, cell: cellId };
    return res;
  }
  function isStuck(G) {
    if (emptyCount(G) > 0) return false;
    // board full: stuck unless a pending flow/burst exists (shouldn't after resolve)
    return !findFlow(G) && !findBurst(G);
  }
  function checkEnd(G) {
    if (G.goal > 0 && G.cleared >= G.goal) { G.won = true; return; }
    if (isStuck(G)) G.over = true;
  }
  // Second Chance Revive: clears the 4 tallest stacks
  function reviveClear(G) {
    var occ = G.cells.filter(function (c) { return c.stack.length; }).sort(function (a, b) { return b.stack.length - a.stack.length; });
    var ids = occ.slice(0, 4).map(function (c) { c.stack = []; return c.id; });
    G.revived = true; G.over = false;
    return ids;
  }
  function hammer(G, cellId) {
    var c = G.cells[cellId]; if (!c || !c.stack.length) return false;
    c.stack = []; G.over = false; return true;
  }
  function swap(G, a, b) {
    var A = G.cells[a], B = G.cells[b];
    if (!A || !B || a === b || A.ice || B.ice) return null;
    if (!A.stack.length && !B.stack.length) return null;
    var t = A.stack; A.stack = B.stack; B.stack = t;
    var res = resolve(G); checkEnd(G); return res;
  }
  function refreshTray(G) { dealTray(G); G.over = false; }

  function serialize(G) {
    return { cfg: G.cfg, cells: G.cells.map(function (c) { return { s: c.stack.slice(), i: c.ice }; }), tray: G.tray.map(function (t) { return t ? t.slice() : null; }),
      cleared: G.cleared, score: G.score, coinsEarned: G.coinsEarned, moves: G.moves, maxCombo: G.maxCombo, revived: G.revived, over: G.over, won: G.won, deal: G.deal };
  }
  function deserialize(d) {
    var G = createGame(d.cfg);
    d.cells.forEach(function (c, i) { if (G.cells[i]) { G.cells[i].stack = c.s.slice(); G.cells[i].ice = c.i; } });
    G.tray = d.tray.map(function (t) { return t ? t.slice() : null; });
    ['cleared', 'score', 'coinsEarned', 'moves', 'maxCombo', 'revived', 'over', 'won', 'deal'].forEach(function (k) { if (d[k] !== undefined) G[k] = d[k]; });
    return G;
  }
  function snapshot(G) { return G.cells.map(function (c) { return c.stack.join('') + (c.ice ? 'i' + c.ice : ''); }).join('|'); }

  var api = {
    DIRS: DIRS, BURST: BURST, COLOR_NAMES: COLOR_NAMES, MAX_LEVELS: MAX_LEVELS, SHAPE_NAMES: SHAPE_NAMES,
    mulberry32: mulberry32, hashStr: hashStr, shapeCells: shapeCells,
    stageConfig: stageConfig, endlessConfig: endlessConfig, dailyConfig: dailyConfig,
    createGame: createGame, makeStack: makeStack, dealTray: dealTray, trayEmpty: trayEmpty,
    topGroup: topGroup, placeable: placeable, emptyCount: emptyCount, findFlow: findFlow, findBurst: findBurst,
    resolve: resolve, place: place, isStuck: isStuck, checkEnd: checkEnd, reviveClear: reviveClear, hammer: hammer, swap: swap, refreshTray: refreshTray,
    serialize: serialize, deserialize: deserialize, snapshot: snapshot
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HexaLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
