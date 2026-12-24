/* Chroma Pour — deterministic level generator + solver (browser + Node).
 *
 * Rules: a flask holds CAP units. A pour from A to B is legal if A is non-empty, B is not full,
 * and B is empty or top(B) == top(A). All contiguous same-colour top units of A pour together,
 * limited by free space in B.
 *
 * Generation: start from the SOLVED state and apply random REVERSE pours. Each reverse pour is the
 * exact inverse of a legal forward pour, so replaying the reversed list forward solves the level
 * (constructive guarantee). An independent BFS/DFS solver then re-verifies every board.
 */
(function (root) {
  'use strict';

  function hashStr(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function rnd(rng, n) { return Math.floor(rng() * n); }

  var COLOR_NAMES = ['Ruby', 'Sapphire', 'Emerald', 'Amber', 'Amethyst', 'Turquoise', 'Rose Quartz', 'Obsidian Gold', 'Coral', 'Mint'];

  // ---------------- basic flask helpers ----------------
  function topRun(f) { if (!f.length) return 0; var c = f[f.length - 1], n = 1; for (var i = f.length - 2; i >= 0 && f[i] === c; i--) n++; return n; }
  function isUniform(f) { for (var i = 1; i < f.length; i++) if (f[i] !== f[0]) return false; return true; }
  function isComplete(f, cap) { return f.length === cap && isUniform(f); }
  function isSolved(flasks, cap) { for (var i = 0; i < flasks.length; i++) { var f = flasks[i]; if (f.length && !isComplete(f, cap)) return false; } return true; }
  function pourAmount(flasks, a, b, cap) {
    if (a === b) return 0;
    var A = flasks[a], B = flasks[b];
    if (!A.length || B.length >= cap) return 0;
    if (B.length && B[B.length - 1] !== A[A.length - 1]) return 0;
    return Math.min(topRun(A), cap - B.length);
  }
  function legalMoves(flasks, cap) {
    var out = [];
    for (var a = 0; a < flasks.length; a++) for (var b = 0; b < flasks.length; b++) {
      var n = pourAmount(flasks, a, b, cap);
      if (n > 0) out.push([a, b, n]);
    }
    return out;
  }
  function applyPour(flasks, a, b, n) { var A = flasks[a], B = flasks[b]; for (var i = 0; i < n; i++) B.push(A.pop()); }
  function clone(flasks) { return flasks.map(function (f) { return f.slice(); }); }

  // ---------------- difficulty parameters ----------------
  function levelParams(level) {
    var colors;
    if (level <= 3) colors = 3;
    else if (level <= 8) colors = 4;
    else if (level <= 15) colors = 5;
    else if (level <= 24) colors = 6;
    else if (level <= 35) colors = 7;
    else if (level <= 48) colors = 8;
    else if (level <= 62) colors = 9;
    else colors = 10;
    if (level > 150) colors = 10; // Endless Master Alchemy
    var special = level >= 5 && level % 5 === 0;
    var tall = special && level % 10 === 0;
    var mystery = special && !tall;
    var cap = tall ? 5 : 4;
    return { level: level, colors: colors, empty: 2, cap: cap, mystery: mystery, tall: tall, special: special, endless: level > 150 };
  }
  function dailyParams(dateStr) {
    // deterministic from the UTC date; rotates mystery / tall / classic
    var h = hashStr('chroma-daily|' + dateStr);
    var mode = h % 3;
    return { level: 0, colors: 8 + (h % 3 === 0 ? 1 : 0), empty: 2, cap: mode === 2 ? 5 : 4, mystery: mode === 1, tall: mode === 2, special: mode !== 0, daily: true, date: dateStr };
  }

  // ---------------- reverse-pour generation ----------------
  function solvedState(colors, empty, cap) {
    var s = [];
    for (var c = 0; c < colors; c++) { var f = []; for (var k = 0; k < cap; k++) f.push(c); s.push(f); }
    for (var e = 0; e < empty; e++) s.push([]);
    return s;
  }

  // Reverse pours move k units of colour c from the top of X to Y, such that the forward pour Y -> X
  // (moving exactly k units) is legal and lands on the recorded state.
  function reverseCandidates(S, cap) {
    var out = [], n = S.length;
    for (var x = 0; x < n; x++) {
      var X = S[x];
      if (!X.length) continue;
      var c = X[X.length - 1];
      var rx = topRun(X);
      var whole = rx === X.length; // X becomes empty
      for (var y = 0; y < n; y++) {
        if (y === x) continue;
        var Y = S[y];
        var ry = Y.length ? topRun(Y) : 0;
        var freeY = cap - Y.length;
        for (var k = 1; k <= rx; k++) {
          if (k === rx && !whole) continue;            // would expose a different colour under X's top
          if (k > freeY) continue;                     // Y must have room for k units
          if (Y.length && Y[Y.length - 1] === c) {      // Y already topped by c: forward run would be k + ry
            if (X.length !== cap) continue;            // so X must be full for the forward pour to stop at k
            out.push([x, y, k]);
          } else {                                     // Y empty or different top colour: forward run is exactly k
            out.push([x, y, k]);
          }
        }
      }
    }
    return out;
  }
  function reverseApply(S, x, y, k) { var X = S[x], Y = S[y]; for (var i = 0; i < k; i++) Y.push(X.pop()); }

  function mixedCount(S, cap) { var m = 0; S.forEach(function (f) { if (f.length && !(f.length === cap && isUniform(f))) m++; }); return m; }
  function segments(S) { var s = 0; S.forEach(function (f) { for (var i = 0; i < f.length; i++) if (i === 0 || f[i] !== f[i - 1]) s++; }); return s; }

  function scramble(p, rng, steps) {
    var S = solvedState(p.colors, p.empty, p.cap);
    var hist = [];
    for (var i = 0; i < steps; i++) {
      var cands = reverseCandidates(S, p.cap);
      if (!cands.length) break;
      // prefer reverse moves that mix colours (avoid trivial relocations)
      var pick = cands[rnd(rng, cands.length)];
      if (rng() < 0.75) {
        var mixing = cands.filter(function (m) { var Y = S[m[1]]; return Y.length && Y[Y.length - 1] !== S[m[0]][S[m[0]].length - 1]; });
        if (mixing.length) pick = mixing[rnd(rng, mixing.length)];
      }
      reverseApply(S, pick[0], pick[1], pick[2]);
      hist.push(pick);
    }
    return { flasks: S, history: hist };
  }

  function generate(p, seedStr) {
    var best = null;
    var targetMix = p.colors; // every colour flask should be mixed
    for (var attempt = 0; attempt < 40; attempt++) {
      var rng = mulberry32(hashStr(seedStr + '|' + attempt));
      var steps = 30 + p.colors * 8 + attempt * 3;
      var r = scramble(p, rng, steps);
      var mix = mixedCount(r.flasks, p.cap);
      var seg = segments(r.flasks);
      var score = mix * 100 + seg;
      if (!best || score > best.score) best = { flasks: r.flasks, history: r.history, score: score, mix: mix, seg: seg };
      if (mix >= targetMix && seg >= p.colors * 2 && !isSolved(r.flasks, p.cap)) break;
    }
    // constructive solution: reverse the reverse-history (each forward move is Y -> X with k units)
    var solution = best.history.slice().reverse().map(function (m) { return [m[1], m[0], m[2]]; });
    return { flasks: clone(best.flasks), cap: p.cap, colors: p.colors, mystery: !!p.mystery, tall: !!p.tall, params: p, solution: solution, seed: seedStr };
  }

  function levelFor(level) { return generate(levelParams(level), 'classic|' + level); }
  function dailyFor(dateStr) { return generate(dailyParams(dateStr), 'daily|' + dateStr); }

  // ---------------- validation + solver ----------------
  function validate(board) {
    var counts = {}, errs = [];
    board.flasks.forEach(function (f, i) {
      if (f.length > board.cap) errs.push('flask ' + i + ' over capacity');
      f.forEach(function (c) { if (!(c >= 0 && c < board.colors)) errs.push('bad colour ' + c); counts[c] = (counts[c] || 0) + 1; });
    });
    for (var c = 0; c < board.colors; c++) if (counts[c] !== board.cap) errs.push('colour ' + c + ' count ' + (counts[c] || 0) + ' != ' + board.cap);
    if (board.flasks.length !== board.colors + 2) errs.push('flask count ' + board.flasks.length);
    if (isSolved(board.flasks, board.cap)) errs.push('already solved');
    return errs;
  }

  function key(flasks) { return flasks.map(function (f) { return f.join(','); }).sort().join('|'); }

  // Verify the constructive solution actually solves the board by legal pours.
  function verifyConstructive(board) {
    var S = clone(board.flasks);
    for (var i = 0; i < board.solution.length; i++) {
      var m = board.solution[i];
      var n = pourAmount(S, m[0], m[1], board.cap);
      if (n !== m[2]) return { ok: false, at: i };
      applyPour(S, m[0], m[1], n);
    }
    return { ok: isSolved(S, board.cap), moves: board.solution.length };
  }

  // Independent DFS solver with canonical-state memo + heuristic ordering. Returns a solution or null.
  function solve(flasks, cap, opts) {
    opts = opts || {};
    var maxNodes = opts.maxNodes || 400000;
    var seen = new Set();
    var nodes = 0, path = [];
    function dfs(S, depth) {
      if (isSolved(S, cap)) return true;
      if (++nodes > maxNodes || depth > 400) return false;
      var k = key(S);
      if (seen.has(k)) return false;
      seen.add(k);
      var moves = legalMoves(S, cap).filter(function (m) {
        var A = S[m[0]], B = S[m[1]];
        if (isComplete(A, cap)) return false;                    // never break a completed flask
        if (!B.length && topRun(A) === A.length) return false;    // moving a uniform stack to empty is useless
        return true;
      });
      moves.sort(function (m1, m2) { return score(S, m2) - score(S, m1); });
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i];
        var T = clone(S); applyPour(T, m[0], m[1], m[2]);
        path.push(m);
        if (dfs(T, depth + 1)) return true;
        path.pop();
        if (nodes > maxNodes) return false;
      }
      return false;
    }
    function score(S, m) {
      var B = S[m[1]], A = S[m[0]], s = 0;
      if (B.length) s += 4 + m[2];                   // merge onto same colour
      if (B.length + m[2] === cap && (isUniform(B) || !B.length) && topRun(A) === A.length && A.length === m[2] + 0) s += 2;
      if (B.length + m[2] === cap) { var allSame = true; for (var i = 1; i < B.length; i++) if (B[i] !== B[0]) allSame = false; if (allSame) s += 6; }
      if (topRun(A) === A.length) s += 1;
      return s;
    }
    var ok = dfs(clone(flasks), 0);
    return { solved: ok, solution: ok ? path.slice() : null, nodes: nodes };
  }

  // BFS shortest-ish solution (used for hints); bounded.
  function bfs(flasks, cap, maxNodes) {
    maxNodes = maxNodes || 250000;
    if (isSolved(flasks, cap)) return { solved: true, solution: [] };
    var start = clone(flasks);
    var queue = [{ s: start, prev: -1, move: null }];
    var seen = new Set([key(start)]);
    for (var qi = 0; qi < queue.length; qi++) {
      var node = queue[qi];
      var moves = legalMoves(node.s, cap);
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i];
        var A = node.s[m[0]], B = node.s[m[1]];
        if (isComplete(A, cap)) continue;
        if (!B.length && topRun(A) === A.length) continue;
        var T = clone(node.s); applyPour(T, m[0], m[1], m[2]);
        var k = key(T);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push({ s: T, prev: qi, move: m });
        if (isSolved(T, cap)) {
          var idx = queue.length - 1, sol = [];
          while (idx > 0) { sol.push(queue[idx].move); idx = queue[idx].prev; }
          return { solved: true, solution: sol.reverse(), nodes: queue.length };
        }
        if (queue.length > maxNodes) return { solved: false, solution: null, nodes: queue.length, limit: true };
      }
    }
    return { solved: false, solution: null, nodes: queue.length };
  }

  // Hint: next move from current state. Tries BFS (optimal), falls back to DFS.
  function hint(flasks, cap) {
    var r = bfs(flasks, cap, 120000);
    if (r.solved && r.solution && r.solution.length) return { move: r.solution[0], optimal: true, length: r.solution.length };
    var d = solve(flasks, cap, { maxNodes: 300000 });
    if (d.solved && d.solution.length) return { move: d.solution[0], optimal: false, length: d.solution.length };
    return null;
  }

  var api = {
    COLOR_NAMES: COLOR_NAMES, hashStr: hashStr, mulberry32: mulberry32,
    topRun: topRun, isUniform: isUniform, isComplete: isComplete, isSolved: isSolved,
    pourAmount: pourAmount, legalMoves: legalMoves, applyPour: applyPour, clone: clone,
    levelParams: levelParams, dailyParams: dailyParams, generate: generate, levelFor: levelFor, dailyFor: dailyFor,
    validate: validate, verifyConstructive: verifyConstructive, solve: solve, bfs: bfs, hint: hint, reverseCandidates: reverseCandidates
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChromaLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
