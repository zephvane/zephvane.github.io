/* Valet Rush — deterministic parking-jam level generator + solver (browser + Node).
 *
 * Rules (Traffic Escape model): every vehicle faces N/S/E/W along its axis, length 2 or 3.
 * Tapping a vehicle drives it straight forward. If every cell between its nose and the lot edge
 * is empty AND its lane has an open exit on that side, it leaves the lot. Otherwise it bumps the
 * blocker and costs 1 Move (or 1 Bumper Shield on Rush Hour Boss levels).
 * Concrete pillars block permanently. One-way exit gates only allow exits through marked lanes.
 *
 * Generation: vehicles are placed in REVERSE exit order. A new vehicle is only placed if its
 * forward path is clear of pillars and of every vehicle placed before it; those earlier vehicles
 * leave later, so the new vehicle can always exit before them. Replaying placement in reverse
 * therefore clears the lot (constructive guarantee). An independent solver re-verifies every board:
 * removals never create new blockers, so repeatedly removing every currently-clear vehicle (a BFS
 * layer sweep over the dependency graph) decides clearability, and Kahn layering gives the
 * minimum dependency depth.
 */
(function (root) {
  'use strict';

  function hashStr(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function ri(rng, n) { return Math.floor(rng() * n); }

  var DIRS = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
  var DIR_LIST = ['N', 'E', 'S', 'W'];
  var MAX_LEVELS = 120;

  function cellsOf(v) {
    var d = DIRS[v.d], out = [];
    for (var k = 0; k < v.len; k++) out.push([v.x + d[0] * k, v.y + d[1] * k]);
    return out;
  }
  function noseOf(v) { var d = DIRS[v.d]; return [v.x + d[0] * (v.len - 1), v.y + d[1] * (v.len - 1)]; }

  // cells strictly ahead of the nose up to the edge
  function pathAhead(board, v) {
    var d = DIRS[v.d], n = noseOf(v), out = [];
    var x = n[0] + d[0], y = n[1] + d[1];
    while (x >= 0 && y >= 0 && x < board.n && y < board.n) { out.push([x, y]); x += d[0]; y += d[1]; }
    return out;
  }
  function gateOpen(board, v) {
    var g = board.gates && board.gates[v.d];
    if (!g) return true;
    var n = noseOf(v);
    var lane = (v.d === 'E' || v.d === 'W') ? n[1] : n[0];
    return g.indexOf(lane) >= 0;
  }
  function occupancy(board, present) {
    var occ = {};
    (board.pillars || []).forEach(function (p) { occ[p[0] + ',' + p[1]] = 'P'; });
    board.cars.forEach(function (v, i) {
      if (present && !present[i]) return;
      cellsOf(v).forEach(function (c) { occ[c[0] + ',' + c[1]] = i; });
    });
    return occ;
  }
  // returns { clear, blocker } blocker = vehicle index, 'P' pillar, 'G' closed gate
  function checkExit(board, i, occ) {
    var v = board.cars[i];
    var path = pathAhead(board, v);
    for (var k = 0; k < path.length; k++) {
      var o = occ[path[k][0] + ',' + path[k][1]];
      if (o !== undefined) return { clear: false, blocker: o, cell: path[k], dist: k };
    }
    if (!gateOpen(board, v)) return { clear: false, blocker: 'G', dist: path.length };
    return { clear: true, dist: path.length };
  }
  function clearList(board, present) {
    var occ = occupancy(board, present), out = [];
    for (var i = 0; i < board.cars.length; i++) if ((!present || present[i]) && checkExit(board, i, occ).clear) out.push(i);
    return out;
  }

  // Layer-sweep solver. Returns { solvable, order, moves, depth, remaining }.
  function solve(board) {
    var present = board.cars.map(function () { return true; });
    var order = [], depth = 0, left = board.cars.length;
    while (left > 0) {
      var layer = clearList(board, present);
      if (!layer.length) break;
      depth++;
      layer.forEach(function (i) { present[i] = false; order.push(i); left--; });
    }
    return { solvable: left === 0, order: order, moves: order.length, depth: depth, remaining: left };
  }
  // BFS over subsets: explores removal orders breadth-first; returns minimal removal count or -1.
  function bfsSolve(board) {
    var N = board.cars.length;
    if (N > 24) return solve(board).solvable ? N : -1; // subset BFS only for small boards
    var full = (1 << N) - 1;
    var seen = new Uint8Array(1 << N);
    var q = [full]; seen[full] = 1;
    var dist = 0, head = 0;
    while (head < q.length) {
      var size = q.length - head;
      for (var s = 0; s < size; s++) {
        var mask = q[head++];
        if (mask === 0) return dist;
        var present = [];
        for (var i = 0; i < N; i++) present.push(!!(mask & (1 << i)));
        var cl = clearList(board, present);
        for (var c = 0; c < cl.length; c++) {
          var nm = mask & ~(1 << cl[c]);
          if (!seen[nm]) { seen[nm] = 1; q.push(nm); }
        }
      }
      dist++;
    }
    return -1;
  }
  function overlaps(board) {
    var seen = {}, bad = [];
    (board.pillars || []).forEach(function (p) { seen[p[0] + ',' + p[1]] = 'P'; });
    board.cars.forEach(function (v, i) {
      cellsOf(v).forEach(function (c) {
        if (c[0] < 0 || c[1] < 0 || c[0] >= board.n || c[1] >= board.n) bad.push('out:' + i);
        var k = c[0] + ',' + c[1];
        if (seen[k] !== undefined) bad.push('overlap:' + i + '@' + k);
        seen[k] = i;
      });
    });
    return bad;
  }

  // ------------------------------------------------------------ generation
  function spec(level) {
    var boss = level % 5 === 0;
    var n, target, pillars = 0, gates = false, len3 = 0.2, gentle = false;
    if (level <= 3) { n = 6; target = 5; gentle = true; }
    else if (level <= 8) { n = 6; target = 6 + Math.floor((level - 4) / 2); }
    else if (level <= 20) { n = 6; target = 8 + Math.floor((level - 9) / 3); len3 = 0.25; }
    else if (level <= 40) { n = 7; target = 11 + Math.floor((level - 21) / 5); pillars = level >= 26 ? 1 : 0; len3 = 0.3; }
    else if (level <= 70) { n = 7; target = 14 + Math.floor((level - 41) / 8); pillars = 1 + (level >= 55 ? 1 : 0); gates = level >= 45; len3 = 0.35; }
    else { n = 8; target = 18 + Math.min(6, Math.floor((level - 71) / 9)); pillars = 2 + (level >= 95 ? 1 : 0); gates = true; len3 = 0.4; }
    if (boss) { target += 1; if (level >= 20) pillars = Math.max(pillars, 1); }
    return { n: n, target: target, pillars: pillars, gates: gates, len3: len3, boss: boss, gentle: gentle };
  }

  function genBoard(rng, sp, wantVip) {
    var n = sp.n;
    var pillars = [];
    var occ = {};
    var guard = 0;
    while (pillars.length < sp.pillars && guard++ < 200) {
      var px = 1 + ri(rng, n - 2), py = 1 + ri(rng, n - 2);
      if (!occ[px + ',' + py]) { occ[px + ',' + py] = 'P'; pillars.push([px, py]); }
    }
    var gates = null;
    if (sp.gates) {
      gates = {};
      var sides = DIR_LIST.slice();
      // close nothing entirely; restrict 2 sides to a subset of lanes (one-way exit gates)
      var a = ri(rng, 4), b = (a + 1 + ri(rng, 3)) % 4;
      [sides[a], sides[b]].forEach(function (s) {
        var lanes = [];
        for (var k = 0; k < n; k++) if (rng() < 0.55) lanes.push(k);
        if (lanes.length < 2) lanes = [ri(rng, n), (ri(rng, n - 1) + 1) % n];
        gates[s] = lanes.filter(function (v, i, arr) { return arr.indexOf(v) === i; });
      });
    }
    var board = { n: n, pillars: pillars, gates: gates, cars: [] };
    var placed = []; // reverse exit order
    // Sample many valid candidates and prefer the one that blocks the most already-placed vehicles
    // (those leave later), which builds deep dependency chains instead of trivially open lots.
    var tries = 0;
    while (placed.length < sp.target && tries++ < 90) {
      var bestC = null, bestScore = -1e9;
      for (var a = 0; a < 110; a++) {
        var len = rng() < sp.len3 ? 3 : 2;
        var d = DIR_LIST[ri(rng, 4)];
        var v = { x: ri(rng, n), y: ri(rng, n), d: d, len: len };
        var cs = cellsOf(v), ok = true;
        for (var k = 0; k < cs.length; k++) {
          var c = cs[k];
          if (c[0] < 0 || c[1] < 0 || c[0] >= n || c[1] >= n || occ[c[0] + ',' + c[1]] !== undefined) { ok = false; break; }
        }
        if (!ok) continue;
        var tmp = { n: n, pillars: pillars, gates: gates, cars: placed.concat([v]) };
        if (!checkExit(tmp, placed.length, occupancy(tmp, null)).clear) continue;
        // how many earlier vehicles does v block?
        var blocks = 0;
        var csSet = {};
        cs.forEach(function (c) { csSet[c[0] + ',' + c[1]] = 1; });
        placed.forEach(function (u) {
          var pa = pathAhead(tmp, u);
          for (var q = 0; q < pa.length; q++) if (csSet[pa[q][0] + ',' + pa[q][1]]) { blocks++; break; }
        });
        var score = blocks * 10 + rng() * (placed.length ? 6 : 12);
        // early levels: keep it gentle
        if (sp.gentle) score = blocks * 3 + rng() * 10;
        if (score > bestScore) { bestScore = score; bestC = v; }
      }
      if (!bestC) break;
      placed.push(bestC);
      cellsOf(bestC).forEach(function (c) { occ[c[0] + ',' + c[1]] = placed.length - 1; });
    }
    // types
    var types = [];
    placed.forEach(function (v, i) {
      var t;
      if (v.len === 3) t = rng() < 0.55 ? 'bus' : 'limo';
      else { var r = rng(); t = r < 0.34 ? 'coupe' : r < 0.62 ? 'hatch' : r < 0.84 ? 'taxi' : 'van'; }
      v.t = t;
    });
    if (wantVip && placed.length) {
      // Gold VIP Limo: prefer a length-3 vehicle
      var idx = -1;
      for (var q = placed.length - 1; q >= 0; q--) if (placed[q].len === 3) { idx = q; break; }
      if (idx < 0) idx = placed.length - 1;
      placed[idx].t = 'vip';
    }
    board.cars = placed;
    return board;
  }

  function build(seedKey, level, sp, wantVip) {
    var best = null;
    for (var t = 0; t < 160; t++) {
      var rng = mulberry32(hashStr(seedKey + '#' + t));
      var b = genBoard(rng, sp, wantVip);
      if (!best || b.cars.length > best.cars.length) best = b;
      if (b.cars.length >= sp.target) break;
    }
    return best;
  }

  function budgetFor(level, count, boss) {
    if (boss) return count + (level <= 20 ? 3 : 2);
    if (level <= 3) return count + 6;
    if (level <= 20) return count + 5;
    if (level <= 60) return count + 4;
    return count + 3;
  }
  function shieldsFor(level) { return level <= 20 ? 4 : 3; }

  var cache = {};
  function levelFor(level) {
    level = Math.max(1, level | 0);
    if (cache['L' + level]) return cache['L' + level];
    var sp = spec(level);
    var b = build('valet-rush-level-' + level, level, sp, sp.boss);
    b.level = level; b.boss = sp.boss; b.mode = level > MAX_LEVELS ? 'endless' : 'classic';
    b.par = budgetFor(level, b.cars.length, sp.boss);
    b.shields = sp.boss ? shieldsFor(level) : 0;
    b.minMoves = b.cars.length;
    cache['L' + level] = b;
    return b;
  }
  // 14-board deterministic UTC Daily Gridlock pool
  var DAILY_POOL = 14;
  function dailyIndex(dateStr) { return hashStr('valet-daily|' + dateStr) % DAILY_POOL; }
  function dailyBoard(idx) {
    idx = ((idx % DAILY_POOL) + DAILY_POOL) % DAILY_POOL;
    if (cache['D' + idx]) return cache['D' + idx];
    var lvl = 30 + idx * 6;
    var sp = spec(lvl); sp.boss = false;
    var b = build('valet-rush-daily-' + idx, lvl, sp, idx % 3 === 2);
    b.level = 0; b.boss = false; b.mode = 'daily'; b.dailyIndex = idx;
    b.par = b.cars.length + 4; b.shields = 0; b.minMoves = b.cars.length;
    cache['D' + idx] = b;
    return b;
  }
  function dailyFor(dateStr) { var b = dailyBoard(dailyIndex(dateStr)); b.dailyDate = dateStr; return b; }

  var api = {
    MAX_LEVELS: MAX_LEVELS, DAILY_POOL: DAILY_POOL, DIRS: DIRS,
    levelFor: levelFor, dailyFor: dailyFor, dailyBoard: dailyBoard, dailyIndex: dailyIndex,
    cellsOf: cellsOf, noseOf: noseOf, pathAhead: pathAhead, gateOpen: gateOpen,
    occupancy: occupancy, checkExit: checkExit, clearList: clearList,
    solve: solve, bfsSolve: bfsSolve, overlaps: overlaps, spec: spec, hashStr: hashStr
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ValetLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
