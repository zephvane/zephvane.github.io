/* Vault 2048 — pure game engines (no DOM). Works in browser (window.VaultEngine) and Node (module.exports).
 *  DropEngine: 5 columns x 7 rows drop-column chain merge with gravity cascades + milestone pruning.
 *  ClassicEngine: standard 4x4 swipe 2048.
 */
(function (root) {
  'use strict';

  var COLS = 5, ROWS = 7, N = 4;
  var MILESTONES = [{ at: 512, remove: 2 }, { at: 1024, remove: 4 }, { at: 2048, remove: 8 }, { at: 4096, remove: 16 }];

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function utcDateStr(d) { d = d || new Date(); return d.toISOString().slice(0, 10); }
  function dailySeed(dateStr) { return hashStr('vault-2048:' + (dateStr || utcDateStr())); }
  function log2(v) { return Math.round(Math.log(v) / Math.LN2); }
  function cloneGrid(g) { return g.map(function (row) { return row.slice(); }); }

  // ---------------------------------------------------------------- Drop-Column
  function DropEngine(opts) {
    opts = opts || {};
    this.rng = opts.rng || Math.random;
    this.reset();
  }
  DropEngine.prototype.reset = function () {
    this.grid = [];
    for (var r = 0; r < ROWS; r++) this.grid.push(new Array(COLS).fill(0));
    this.score = 0; this.moves = 0; this.highest = 0; this.maxChain = 0;
    this.minTier = 2; this.milestones = []; this.over = false; this.coins = 0;
    this.current = this.roll(); this.next = this.roll();
  };
  DropEngine.prototype.roll = function () {
    var base = this.minTier, x = this.rng();
    var mult = x < 0.55 ? 1 : x < 0.85 ? 2 : 4;
    return base * mult;
  };
  DropEngine.prototype.landingRow = function (col) {
    if (col < 0 || col >= COLS) return -1;
    for (var r = ROWS - 1; r >= 0; r--) if (!this.grid[r][col]) return r;
    return -1;
  };
  DropEngine.prototype.isColumnFull = function (col) { return this.landingRow(col) < 0; };
  DropEngine.prototype.canDropAny = function () {
    for (var c = 0; c < COLS; c++) if (!this.isColumnFull(c)) return true;
    return false;
  };
  DropEngine.prototype.component = function (r, c) {
    var v = this.grid[r][c], seen = {}, out = [], stack = [[r, c]];
    seen[r * COLS + c] = 1;
    while (stack.length) {
      var p = stack.pop(); out.push(p);
      var nb = [[p[0] - 1, p[1]], [p[0] + 1, p[1]], [p[0], p[1] - 1], [p[0], p[1] + 1]];
      for (var i = 0; i < 4; i++) {
        var rr = nb[i][0], cc = nb[i][1];
        if (rr < 0 || cc < 0 || rr >= ROWS || cc >= COLS) continue;
        var k = rr * COLS + cc;
        if (seen[k] || this.grid[rr][cc] !== v) continue;
        seen[k] = 1; stack.push([rr, cc]);
      }
    }
    return out;
  };
  // Merge the same-value component containing (r, c) into (r, c). n cubes -> value * 2^(n-1).
  DropEngine.prototype.mergeAt = function (r, c, chain, events) {
    var v = this.grid[r][c];
    if (!v) return null;
    var comp = this.component(r, c);
    if (comp.length < 2) return null;
    var sources = [];
    for (var i = 0; i < comp.length; i++) {
      var p = comp[i];
      if (p[0] === r && p[1] === c) continue;
      sources.push({ r: p[0], c: p[1], v: v });
      this.grid[p[0]][p[1]] = 0;
    }
    var nv = v * Math.pow(2, comp.length - 1);
    this.grid[r][c] = nv;
    var mult = Math.min(chain, 6);
    var gained = nv * mult;
    this.score += gained;
    if (nv > this.highest) this.highest = nv;
    if (chain > this.maxChain) this.maxChain = chain;
    var ev = { type: 'merge', r: r, c: c, from: v, value: nv, count: comp.length, chain: chain, mult: mult, gained: gained, sources: sources };
    events.push(ev);
    return ev;
  };
  DropEngine.prototype.gravity = function (events) {
    var moves = [], landed = [];
    for (var c = 0; c < COLS; c++) {
      var write = ROWS - 1;
      for (var r = ROWS - 1; r >= 0; r--) {
        var v = this.grid[r][c];
        if (!v) continue;
        if (write !== r) {
          this.grid[write][c] = v; this.grid[r][c] = 0;
          moves.push({ c: c, from: r, to: write, v: v });
        }
        landed.push([write, c]);
        write--;
      }
    }
    if (moves.length) events.push({ type: 'fall', moves: moves });
    return { moves: moves, landed: landed };
  };
  DropEngine.prototype.pruneMilestones = function (events) {
    var unlocked = [];
    for (var i = 0; i < MILESTONES.length; i++) {
      var m = MILESTONES[i];
      if (this.highest >= m.at && this.milestones.indexOf(m.at) < 0) {
        this.milestones.push(m.at);
        var removed = [];
        for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
          if (this.grid[r][c] && this.grid[r][c] <= m.remove) { removed.push({ r: r, c: c, v: this.grid[r][c] }); this.grid[r][c] = 0; }
        }
        if (m.remove * 2 > this.minTier) this.minTier = m.remove * 2;
        var bonus = 25 * (i + 1);
        this.coins += bonus;
        var ev = { type: 'milestone', at: m.at, removedTier: m.remove, removed: removed, newMin: this.minTier, coins: bonus };
        events.push(ev); unlocked.push(ev);
      }
    }
    return unlocked;
  };
  DropEngine.prototype.drop = function (col, value) {
    if (this.over) return { ok: false, reason: 'over' };
    var row = this.landingRow(col);
    if (row < 0) return { ok: false, reason: 'full' };
    var v = value || this.current;
    var events = [];
    this.grid[row][col] = v;
    if (v > this.highest) this.highest = v;
    events.push({ type: 'land', r: row, c: col, v: v });
    var chain = 0;
    var active = [[row, col]];
    var guard = 0;
    while (active.length && guard++ < 60) {
      var mergedAny = false;
      for (var i = 0; i < active.length; i++) {
        var p = active[i];
        if (!this.grid[p[0]][p[1]]) continue;
        var ev = this.mergeAt(p[0], p[1], chain + 1, events);
        if (ev) {
          chain++; mergedAny = true;
          // after a merge, the result may itself touch equal cubes (e.g. created value equals neighbour)
          var again = this.component(ev.r, ev.c);
          if (again.length >= 2) { i--; active[i + 1] = [ev.r, ev.c]; }
        }
      }
      var ms = this.pruneMilestones(events);
      var g = this.gravity(events);
      if (!mergedAny && !ms.length && !g.moves.length) break;
      // cubes that fell, plus any merge results, are candidates for the next cascade step
      active = g.landed.filter(function (q) { return true; });
      if (!g.moves.length && !mergedAny && !ms.length) break;
      // only continue cascading if something can merge
      var canMerge = false;
      for (var k = 0; k < active.length; k++) {
        if (this.grid[active[k][0]][active[k][1]] && this.component(active[k][0], active[k][1]).length >= 2) { canMerge = true; break; }
      }
      if (!canMerge) break;
    }
    this.moves++;
    this.coins += Math.max(1, Math.floor(this.score / 400)) > 0 ? 0 : 0;
    if (value === undefined) { this.current = this.next; this.next = this.roll(); }
    if (!this.canDropAny()) this.over = true;
    return { ok: true, row: row, col: col, value: v, events: events, chain: chain, over: this.over };
  };
  DropEngine.prototype.hammer = function (r, c) {
    if (!this.grid[r] || !this.grid[r][c]) return { ok: false };
    var events = [{ type: 'smash', r: r, c: c, v: this.grid[r][c] }];
    this.grid[r][c] = 0;
    var g = this.gravity(events);
    this.cascadeAfter(g, events);
    this.over = !this.canDropAny();
    return { ok: true, events: events };
  };
  DropEngine.prototype.swap = function (a, b) {
    if (!this.grid[a.r] || !this.grid[b.r]) return { ok: false };
    var va = this.grid[a.r][a.c], vb = this.grid[b.r][b.c];
    if (!va && !vb) return { ok: false };
    if (va === vb) return { ok: false, reason: 'same' };
    this.grid[a.r][a.c] = vb; this.grid[b.r][b.c] = va;
    var events = [{ type: 'swap', a: a, b: b }];
    var g = this.gravity(events);
    this.cascadeAfter({ landed: [[a.r, a.c], [b.r, b.c]].concat(g.landed) }, events);
    this.over = !this.canDropAny();
    return { ok: true, events: events };
  };
  DropEngine.prototype.cascadeAfter = function (g, events) {
    var chain = 0, active = g.landed, guard = 0;
    while (guard++ < 60) {
      var merged = false;
      for (var i = 0; i < active.length; i++) {
        var p = active[i];
        if (p[0] < 0 || p[0] >= ROWS || !this.grid[p[0]][p[1]]) continue;
        if (this.mergeAt(p[0], p[1], chain + 1, events)) { chain++; merged = true; }
      }
      var ms = this.pruneMilestones(events);
      var gg = this.gravity(events);
      if (!merged && !ms.length) break;
      active = gg.landed;
      var can = false;
      for (var k = 0; k < active.length; k++) if (this.grid[active[k][0]][active[k][1]] && this.component(active[k][0], active[k][1]).length >= 2) { can = true; break; }
      if (!can) break;
    }
  };
  DropEngine.prototype.revive = function () {
    // clear the top 2 rows
    var removed = [];
    for (var r = 0; r < 2; r++) for (var c = 0; c < COLS; c++) if (this.grid[r][c]) { removed.push({ r: r, c: c, v: this.grid[r][c] }); this.grid[r][c] = 0; }
    var events = [{ type: 'revive', removed: removed }];
    this.gravity(events);
    this.over = !this.canDropAny();
    return { ok: true, events: events };
  };
  DropEngine.prototype.serialize = function () {
    return { grid: cloneGrid(this.grid), score: this.score, moves: this.moves, highest: this.highest, maxChain: this.maxChain, minTier: this.minTier, milestones: this.milestones.slice(), over: this.over, current: this.current, next: this.next, coins: this.coins };
  };
  DropEngine.prototype.restore = function (s) {
    if (!s || !s.grid) return false;
    this.grid = cloneGrid(s.grid); this.score = s.score || 0; this.moves = s.moves || 0; this.highest = s.highest || 0;
    this.maxChain = s.maxChain || 0; this.minTier = s.minTier || 2; this.milestones = (s.milestones || []).slice();
    this.over = !!s.over; this.current = s.current || this.roll(); this.next = s.next || this.roll(); this.coins = s.coins || 0;
    return true;
  };

  // ---------------------------------------------------------------- Classic 4x4
  function ClassicEngine(opts) {
    opts = opts || {};
    this.rng = opts.rng || Math.random;
    this.reset();
  }
  ClassicEngine.prototype.reset = function () {
    this.grid = []; for (var r = 0; r < N; r++) this.grid.push(new Array(N).fill(0));
    this.score = 0; this.moves = 0; this.highest = 0; this.over = false; this.won = false;
    this.spawn(); this.spawn();
  };
  ClassicEngine.prototype.emptyCells = function () {
    var out = [];
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (!this.grid[r][c]) out.push([r, c]);
    return out;
  };
  ClassicEngine.prototype.spawn = function () {
    var e = this.emptyCells(); if (!e.length) return null;
    var p = e[Math.floor(this.rng() * e.length)];
    var v = this.rng() < 0.9 ? 2 : 4;
    this.grid[p[0]][p[1]] = v;
    if (v > this.highest) this.highest = v;
    return { r: p[0], c: p[1], v: v };
  };
  // slide one line toward index 0; returns {line, gained, merges:[{to, from:[..]}], moves:[{from,to,v,merged}]}
  function slideLine(line) {
    var items = [];
    for (var i = 0; i < line.length; i++) if (line[i]) items.push({ v: line[i], from: i });
    var out = [], gained = 0, moves = [], merges = [];
    for (var k = 0; k < items.length; k++) {
      if (k + 1 < items.length && items[k].v === items[k + 1].v) {
        var nv = items[k].v * 2, to = out.length;
        out.push(nv); gained += nv;
        moves.push({ from: items[k].from, to: to, v: items[k].v, merged: true });
        moves.push({ from: items[k + 1].from, to: to, v: items[k + 1].v, merged: true });
        merges.push({ to: to, value: nv });
        k++;
      } else {
        var t = out.length; out.push(items[k].v);
        moves.push({ from: items[k].from, to: t, v: items[k].v, merged: false });
      }
    }
    while (out.length < line.length) out.push(0);
    return { line: out, gained: gained, moves: moves, merges: merges };
  }
  // map line index -> board coord for each direction
  function coord(dir, lineIdx, i) {
    if (dir === 'left') return [lineIdx, i];
    if (dir === 'right') return [lineIdx, N - 1 - i];
    if (dir === 'up') return [i, lineIdx];
    return [N - 1 - i, lineIdx];
  }
  ClassicEngine.prototype.move = function (dir) {
    if (this.over) return { moved: false, reason: 'over' };
    if (['left', 'right', 'up', 'down'].indexOf(dir) < 0) return { moved: false };
    var before = cloneGrid(this.grid), gained = 0, moves = [], merges = [];
    for (var l = 0; l < N; l++) {
      var line = [];
      for (var i = 0; i < N; i++) { var p = coord(dir, l, i); line.push(this.grid[p[0]][p[1]]); }
      var res = slideLine(line);
      for (var j = 0; j < N; j++) { var q = coord(dir, l, j); this.grid[q[0]][q[1]] = res.line[j]; }
      gained += res.gained;
      res.moves.forEach(function (m) {
        if (m.from === m.to && !m.merged) return;
        var a = coord(dir, l, m.from), b = coord(dir, l, m.to);
        moves.push({ fr: a[0], fc: a[1], tr: b[0], tc: b[1], v: m.v, merged: m.merged });
      });
      res.merges.forEach(function (m) { var b = coord(dir, l, m.to); merges.push({ r: b[0], c: b[1], value: m.value }); });
    }
    var moved = JSON.stringify(before) !== JSON.stringify(this.grid);
    if (!moved) return { moved: false, moves: [], merges: [] };
    this.score += gained; this.moves++;
    merges.forEach(function (m) { if (m.value > this.highest) this.highest = m.value; if (m.value >= 2048) this.won = true; }, this);
    var spawned = this.spawn();
    if (!this.canMove()) this.over = true;
    return { moved: true, gained: gained, moves: moves, merges: merges, spawned: spawned, over: this.over };
  };
  ClassicEngine.prototype.canMove = function () {
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var v = this.grid[r][c];
      if (!v) return true;
      if (c + 1 < N && this.grid[r][c + 1] === v) return true;
      if (r + 1 < N && this.grid[r + 1][c] === v) return true;
    }
    return false;
  };
  ClassicEngine.prototype.hammer = function (r, c) {
    if (!this.grid[r] || !this.grid[r][c]) return { ok: false };
    this.grid[r][c] = 0; this.over = !this.canMove();
    return { ok: true };
  };
  ClassicEngine.prototype.swap = function (a, b) {
    var va = this.grid[a.r][a.c], vb = this.grid[b.r][b.c];
    if (!va && !vb) return { ok: false };
    this.grid[a.r][a.c] = vb; this.grid[b.r][b.c] = va;
    this.over = !this.canMove();
    return { ok: true };
  };
  ClassicEngine.prototype.revive = function () {
    // remove the lowest-valued cubes (up to 4), freeing space
    var cells = [];
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (this.grid[r][c]) cells.push({ r: r, c: c, v: this.grid[r][c] });
    cells.sort(function (a, b) { return a.v - b.v; });
    var removed = cells.slice(0, Math.min(4, Math.max(1, cells.length - 2)));
    removed.forEach(function (p) { this.grid[p.r][p.c] = 0; }, this);
    this.over = !this.canMove();
    return { ok: true, removed: removed };
  };
  ClassicEngine.prototype.serialize = function () {
    return { grid: cloneGrid(this.grid), score: this.score, moves: this.moves, highest: this.highest, over: this.over, won: this.won };
  };
  ClassicEngine.prototype.restore = function (s) {
    if (!s || !s.grid) return false;
    this.grid = cloneGrid(s.grid); this.score = s.score || 0; this.moves = s.moves || 0; this.highest = s.highest || 0;
    this.over = !!s.over; this.won = !!s.won; return true;
  };

  var api = { COLS: COLS, ROWS: ROWS, MILESTONES: MILESTONES, DropEngine: DropEngine, ClassicEngine: ClassicEngine, mulberry32: mulberry32, hashStr: hashStr, utcDateStr: utcDateStr, dailySeed: dailySeed, slideLine: slideLine, log2: log2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.VaultEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
