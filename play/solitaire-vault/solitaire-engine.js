/* Solitaire Vault — pure rules engine (browser + Node).
 * Cards are ints 0..51: suit = c & 3 (0 hearts, 1 diamonds, 2 clubs, 3 spades), rank = (c >> 2) + 1 (1=A .. 13=K).
 * Klondike: winning-deal generator (reverse play from completed foundations) + independent DFS solver.
 * TriPeaks: layouts, +1/-1 clearing rules, streak scoring.
 */
(function (root) {
  'use strict';

  function suitOf(c) { return c & 3; }
  function rankOf(c) { return (c >> 2) + 1; }
  function isRed(c) { return (c & 3) < 2; }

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
    s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function shuffledDeck(rng) { var d = []; for (var i = 0; i < 52; i++) d.push(i); return shuffle(d, rng); }

  // ---------------------------------------------------------------- Klondike
  function cloneK(s) {
    return { t: s.t.map(function (p) { return p.slice(); }), up: s.up.slice(), f: s.f.slice(), stock: s.stock.slice(), waste: s.waste.slice(), draw: s.draw };
  }
  function newKlondike(deck, draw) {
    var s = { t: [[], [], [], [], [], [], []], up: [0, 0, 0, 0, 0, 0, 0], f: [1, 1, 1, 1], stock: [], waste: [], draw: draw || 1 };
    var k = 0;
    for (var row = 0; row < 7; row++) for (var col = row; col < 7; col++) s.t[col].push(deck[k++]);
    for (var c = 0; c < 7; c++) s.up[c] = 1;
    for (; k < 52; k++) s.stock.push(deck[k]);
    s.stock.reverse(); // deck[28] is drawn first
    return s;
  }
  function kWon(s) { return s.f[0] + s.f[1] + s.f[2] + s.f[3] === 56; }
  function topOf(p) { return p.length ? p[p.length - 1] : -1; }
  function canStack(c, onto) { return isRed(c) !== isRed(onto) && rankOf(c) === rankOf(onto) - 1; }
  function canFoundation(s, c) { return rankOf(c) === s.f[suitOf(c)]; }

  function kMoves(s) {
    var out = [], i, j, n;
    for (i = 0; i < 7; i++) {
      var p = s.t[i];
      if (!p.length) continue;
      var top = p[p.length - 1];
      if (canFoundation(s, top)) out.push({ k: 'tf', c: i, s: suitOf(top) });
    }
    var wt = topOf(s.waste);
    if (wt >= 0 && canFoundation(s, wt)) out.push({ k: 'wf', s: suitOf(wt) });
    for (i = 0; i < 7; i++) {
      var pi = s.t[i];
      if (!pi.length || s.up[i] === 0) continue;
      for (n = 1; n <= s.up[i]; n++) {
        var c = pi[pi.length - n];
        for (j = 0; j < 7; j++) {
          if (j === i) continue;
          var pj = s.t[j];
          if (pj.length) { if (s.up[j] > 0 && canStack(c, pj[pj.length - 1])) out.push({ k: 'tt', a: i, b: j, n: n }); }
          else if (rankOf(c) === 13 && !(n === pi.length && s.up[i] === pi.length)) out.push({ k: 'tt', a: i, b: j, n: n });
        }
      }
    }
    if (wt >= 0) for (j = 0; j < 7; j++) {
      var q = s.t[j];
      if (q.length ? canStack(wt, q[q.length - 1]) : rankOf(wt) === 13) out.push({ k: 'wt', c: j });
    }
    for (var su = 0; su < 4; su++) {
      if (s.f[su] <= 1) continue;
      var fc = ((s.f[su] - 2) << 2) | su;
      for (j = 0; j < 7; j++) {
        var r = s.t[j];
        if (r.length ? canStack(fc, r[r.length - 1]) : rankOf(fc) === 13) out.push({ k: 'ft', s: su, c: j });
      }
    }
    if (s.stock.length || s.waste.length) out.push({ k: 'd' });
    return out;
  }

  function flipIfNeeded(s, i) { if (s.t[i].length && s.up[i] === 0) { s.up[i] = 1; return true; } return false; }

  function kApply(s, m) {
    var moved;
    switch (m.k) {
      case 'd':
        if (s.stock.length) { var n = Math.min(s.draw, s.stock.length); for (var i = 0; i < n; i++) s.waste.push(s.stock.pop()); }
        else { while (s.waste.length) s.stock.push(s.waste.pop()); }
        break;
      case 'wf': moved = s.waste.pop(); s.f[suitOf(moved)]++; break;
      case 'wt': s.t[m.c].push(s.waste.pop()); s.up[m.c]++; break;
      case 'tf': moved = s.t[m.c].pop(); s.up[m.c]--; s.f[suitOf(moved)]++; flipIfNeeded(s, m.c); break;
      case 'ft': moved = ((s.f[m.s] - 2) << 2) | m.s; s.f[m.s]--; s.t[m.c].push(moved); s.up[m.c]++; break;
      case 'tt':
        moved = s.t[m.a].splice(s.t[m.a].length - m.n, m.n);
        s.up[m.a] -= m.n;
        s.t[m.b] = s.t[m.b].concat(moved);
        s.up[m.b] += m.n;
        flipIfNeeded(s, m.a);
        break;
    }
    return s;
  }

  function kKey(s) {
    var cols = s.t.map(function (p, i) { return p.join(',') + '|' + s.up[i]; });
    cols.sort();
    return cols.join(';') + '#' + s.f.join('') + '#' + s.stock.join(',') + '#' + s.waste.join(',');
  }

  function safeToFoundation(s, c) {
    var r = rankOf(c); if (r <= 2) return true;
    for (var su = 0; su < 4; su++) if (isRed(su) !== isRed(c) && s.f[su] < r - 1) return false;
    return true;
  }

  // Independent DFS solver (does not use the generator's recorded solution).
  function solveKlondike(start, opts) {
    opts = opts || {};
    var maxNodes = opts.maxNodes || 80000;
    var seen = new Set();
    var nodes = 0, path = [], exhausted = false;
    function prio(s, m) {
      switch (m.k) {
        case 'tf': case 'wf': return 0;
        case 'tt': return (m.n === s.up[m.a] && s.up[m.a] < s.t[m.a].length) ? 1 : 3;
        case 'wt': return 2;
        case 'd': return 4;
        case 'ft': return 6;
      }
      return 5;
    }
    function dfs(s) {
      if (kWon(s)) return true;
      if (nodes++ > maxNodes) { exhausted = true; return false; }
      var key = kKey(s);
      if (seen.has(key)) return false;
      seen.add(key);
      var auto = 0;
      for (;;) {
        var mv = null, wt = topOf(s.waste);
        if (wt >= 0 && canFoundation(s, wt) && safeToFoundation(s, wt)) mv = { k: 'wf', s: suitOf(wt) };
        if (!mv) for (var i = 0; i < 7; i++) { var p = s.t[i]; if (p.length) { var tp = p[p.length - 1]; if (canFoundation(s, tp) && safeToFoundation(s, tp)) { mv = { k: 'tf', c: i, s: suitOf(tp) }; break; } } }
        if (!mv) break;
        kApply(s, mv); auto++; path.push(mv);
        if (kWon(s)) return true;
      }
      var k2 = kKey(s);
      if (auto) { if (seen.has(k2)) { for (var z = 0; z < auto; z++) path.pop(); return false; } seen.add(k2); }
      var ms = kMoves(s);
      ms.sort(function (a, b) { return prio(s, a) - prio(s, b); });
      for (var j = 0; j < ms.length; j++) {
        var n = cloneK(s);
        kApply(n, ms[j]);
        path.push(ms[j]);
        if (dfs(n)) return true;
        path.pop();
        if (exhausted) return false;
      }
      for (var a = 0; a < auto; a++) path.pop();
      return false;
    }
    var ok = dfs(cloneK(start));
    return { solved: ok, moves: ok ? path.slice() : null, nodes: nodes, exhausted: exhausted };
  }

  // ---------------- Winning-deal generator (reverse play from completed foundations) ----------------
  function targetShape(s) {
    if (s.waste.length || s.stock.length !== 24) return false;
    if (s.f[0] + s.f[1] + s.f[2] + s.f[3] !== 4) return false;
    var lens = s.t.map(function (p) { return p.length; }).sort(function (a, b) { return a - b; });
    for (var i = 0; i < 7; i++) { if (lens[i] !== i + 1) return false; if (s.up[i] !== 1) return false; }
    return true;
  }

  function reverseCandidates(s) {
    var out = [], i, j;
    for (var su = 0; su < 4; su++) {
      if (s.f[su] <= 1) continue;
      var c = ((s.f[su] - 2) << 2) | su;
      for (i = 0; i < 7; i++) {
        var p = s.t[i];
        if (!p.length) { if (rankOf(c) === 13) out.push({ r: 'F2T', s: su, c: i, w: 3 }); }
        else if (s.up[i] >= 1 && canStack(c, p[p.length - 1])) out.push({ r: 'F2T', s: su, c: i, fd: s.up[i] === 1 && p.length > 0, w: s.up[i] === 1 ? 6 : 2 });
      }
      out.push({ r: 'F2W', s: su, w: 3 });
    }
    for (i = 0; i < 7; i++) if (s.t[i].length && (s.up[i] >= 2 || (s.up[i] === 1 && s.t[i].length === 1 && rankOf(s.t[i][0]) === 13))) out.push({ r: 'T2W', c: i, w: 3 });
    if (s.waste.length) out.push({ r: 'W2S', w: 2 });
    for (i = 0; i < 7; i++) {
      var pb = s.t[i];
      for (var n = 1; n <= s.up[i]; n++) {
        var card = pb[pb.length - n];
        if (n === s.up[i] && s.up[i] < pb.length) continue; // would expose a face-down card
        var emptiesSource = n === pb.length;
        for (j = 0; j < 7; j++) {
          if (j === i) continue;
          var pa = s.t[j];
          if (pa.length) {
            if (s.up[j] >= 1 && canStack(card, pa[pa.length - 1])) out.push({ r: 'TT', b: i, a: j, n: n, fd: s.up[j] === 1 && pa.length > 0, w: s.up[j] === 1 ? 5 : 1 });
          } else if (rankOf(card) === 13 && !emptiesSource) out.push({ r: 'TT', b: i, a: j, n: n, w: 1 });
        }
      }
    }
    return out;
  }

  function reverseApply(s, m) {
    var c;
    switch (m.r) {
      case 'F2T':
        c = ((s.f[m.s] - 2) << 2) | m.s; s.f[m.s]--;
        if (m.fd) s.up[m.c] = 0;
        s.t[m.c].push(c); s.up[m.c]++;
        return { k: 'tf', c: m.c, s: m.s };
      case 'F2W':
        c = ((s.f[m.s] - 2) << 2) | m.s; s.f[m.s]--; s.waste.push(c);
        return { k: 'wf', s: m.s };
      case 'T2W':
        s.waste.push(s.t[m.c].pop()); s.up[m.c]--;
        return { k: 'wt', c: m.c };
      case 'W2S':
        s.stock.push(s.waste.pop());
        return { k: 'd' };
      case 'TT':
        c = s.t[m.b].splice(s.t[m.b].length - m.n, m.n);
        s.up[m.b] -= m.n;
        if (m.fd) s.up[m.a] = 0;
        s.t[m.a] = s.t[m.a].concat(c); s.up[m.a] += m.n;
        return { k: 'tt', a: m.a, b: m.b, n: m.n };
    }
  }

  function reverseSearch(rng, budget) {
    var s = { t: [[], [], [], [], [], [], []], up: [0, 0, 0, 0, 0, 0, 0], f: [14, 14, 14, 14], stock: [], waste: [], draw: 1 };
    var fwd = [];
    var nodes = 0;
    var seen = new Set();
    function dfs(depth) {
      if (targetShape(s)) return true;
      if (nodes++ > budget || depth > 170) return false;
      var key = s.t.map(function (p, i) { return p.join(',') + '|' + s.up[i]; }).join(';') + '#' + s.f.join('') + '#' + s.stock.length + '#' + s.waste.join(',');
      if (seen.has(key)) return false;
      seen.add(key);
      var cands = reverseCandidates(s).filter(function (m) { return !(m.r === 'W2S' && s.stock.length >= 24); });
      cands.forEach(function (m) { m.score = m.w + rng() * 5; });
      cands.sort(function (a, b) { return b.score - a.score; });
      var lim = Math.min(cands.length, depth < 8 ? 6 : 4);
      for (var i = 0; i < lim; i++) {
        var snap = cloneK(s);
        var fm = reverseApply(s, cands[i]);
        fwd.push(fm);
        if (dfs(depth + 1)) return true;
        fwd.pop();
        s = snap;
      }
      return false;
    }
    var ok = dfs(0);
    return ok ? { state: s, forward: fwd.slice().reverse(), nodes: nodes } : null;
  }

  function stateToDeck(s) {
    var order = [0, 1, 2, 3, 4, 5, 6].sort(function (a, b) { return s.t[a].length - s.t[b].length || a - b; });
    var cols = order.map(function (i) { return s.t[i]; });
    var deck = [];
    for (var row = 0; row < 7; row++) for (var col = row; col < 7; col++) deck.push(cols[col][row]);
    return deck.concat(s.stock.slice().reverse());
  }

  // Winning-deal generator: reverse-deal from the completed foundations.
  // Start with all 52 cards on the foundations and peel each foundation from the top (K down to A,
  // foundations chosen in seeded random order). The peeled cards are laid, in peel order, into the
  // standard Klondike deal slots row by row, and the remainder becomes the stock. Each candidate is
  // then certified by the independent solver (which returns an explicit winning line); candidates the
  // solver cannot certify are discarded, so every returned deal is proven solvable for the given draw mode.
  function reverseDealDeck(seed) {
    var rng = mulberry32(typeof seed === 'number' ? seed : hashStr(seed));
    var f = [14, 14, 14, 14], order = [];
    while (f[0] + f[1] + f[2] + f[3] > 4) {
      var opts = [];
      for (var s = 0; s < 4; s++) if (f[s] > 1) opts.push(s);
      var su = opts[Math.floor(rng() * opts.length)];
      order.push(((f[su] - 2) << 2) | su);
      f[su]--;
    }
    return order; // 28 tableau cards in deal order, then 24 stock cards (first drawn first)
  }

  function certifyDeal(deck, draw, maxNodes) {
    var st = newKlondike(deck, draw);
    var r = solveKlondike(st, { maxNodes: maxNodes || 40000 });
    return r.solved ? r : null;
  }

  function generateWinningDeal(seed, draw) {
    draw = draw || 1;
    var base = typeof seed === 'number' ? seed : hashStr(seed);
    for (var attempt = 0; attempt < 80; attempt++) {
      var deck = reverseDealDeck((base + Math.imul(attempt, 0x9E3779B1)) >>> 0);
      var cert = certifyDeal(deck, draw, attempt < 40 ? 30000 : 120000);
      if (cert) return { deck: deck, solution: cert.moves, seed: seed, draw: draw, attempts: attempt + 1 };
    }
    return null;
  }

  function isApplicable(s, m) {
    var p, c, q;
    switch (m.k) {
      case 'wf': c = topOf(s.waste); return c >= 0 && suitOf(c) === m.s && canFoundation(s, c);
      case 'wt': c = topOf(s.waste); if (c < 0) return false; p = s.t[m.c]; return p.length ? canStack(c, p[p.length - 1]) : rankOf(c) === 13;
      case 'tf': p = s.t[m.c]; return p.length > 0 && suitOf(p[p.length - 1]) === m.s && canFoundation(s, p[p.length - 1]);
      case 'tt':
        p = s.t[m.a];
        if (m.n > s.up[m.a] || m.n > p.length || m.n < 1) return false;
        c = p[p.length - m.n];
        q = s.t[m.b];
        return q.length ? (s.up[m.b] > 0 && canStack(c, q[q.length - 1])) : rankOf(c) === 13;
      case 'ft':
        if (s.f[m.s] <= 1) return false;
        c = ((s.f[m.s] - 2) << 2) | m.s;
        q = s.t[m.c];
        return q.length ? (s.up[m.c] > 0 && canStack(c, q[q.length - 1])) : rankOf(c) === 13;
    }
    return false;
  }

  // Replays recorded forward steps, including recorded stock draws exactly as recorded. Recorded draws
  // must be honoured: a later move can already be applicable before a draw that the solution intended
  // (e.g. drawing past a card), so inferring draws from applicability can desync the replay.
  function replaySolution(g, moves) {
    var s = cloneK(g);
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      if (m.k === 'd') { if (s.stock.length || s.waste.length) kApply(s, { k: 'd' }); continue; }
      var guard = 0;
      while (!isApplicable(s, m) && guard++ < 80) {
        if (!s.stock.length && !s.waste.length) return false;
        var before = s.stock.length + '|' + s.waste.length;
        kApply(s, { k: 'd' });
        if (before === s.stock.length + '|' + s.waste.length) return false;
      }
      if (!isApplicable(s, m)) return false;
      kApply(s, m);
    }
    var guard2 = 0;
    while (!kWon(s) && guard2++ < 500) {
      var mv = null, wt = topOf(s.waste);
      if (wt >= 0 && canFoundation(s, wt)) mv = { k: 'wf', s: suitOf(wt) };
      if (!mv) for (var c = 0; c < 7; c++) { var p = s.t[c]; if (p.length && canFoundation(s, p[p.length - 1])) { mv = { k: 'tf', c: c, s: suitOf(p[p.length - 1]) }; break; } }
      if (!mv) { if (s.stock.length || s.waste.length) mv = { k: 'd' }; else break; }
      kApply(s, mv);
    }
    return kWon(s);
  }

  function randomDeal(seed) { return shuffledDeck(mulberry32(typeof seed === 'number' ? seed : hashStr(seed))); }

  // ---------------------------------------------------------------- TriPeaks
  function tpRowOf(i) { return i < 3 ? 0 : i < 9 ? 1 : i < 18 ? 2 : 3; }
  function tpChildren(i) {
    var r = tpRowOf(i);
    if (r === 3) return [];
    var start = [0, 3, 9][r];
    var pos = i - start;
    var belowStart = [3, 9, 18][r];
    if (r === 0) return [belowStart + pos * 2, belowStart + pos * 2 + 1];
    if (r === 1) { var base = Math.floor(pos / 2) * 3 + (pos % 2); return [belowStart + base, belowStart + base + 1]; }
    return [belowStart + pos, belowStart + pos + 1];
  }
  var TP_PARENTS = [];
  for (var pi = 0; pi < 28; pi++) {
    var ps = [];
    for (var pj = 0; pj < 18; pj++) if (tpChildren(pj).indexOf(pi) >= 0) ps.push(pj);
    TP_PARENTS.push(ps);
  }
  function tpExposed(board, i) {
    if (!board[i] || board[i].gone) return false;
    var p = TP_PARENTS[i];
    for (var k = 0; k < p.length; k++) if (!board[p[k]].gone) return false;
    return true;
  }
  function tpAdjacent(a, b) { var d = Math.abs(rankOf(a) - rankOf(b)); return d === 1 || d === 12; }
  function tpMultiplier(streak) { return streak >= 10 ? 5 : streak >= 7 ? 4 : streak >= 4 ? 3 : streak >= 2 ? 2 : 1; }
  function tpCardScore(streakAfter) { return 100 * tpMultiplier(streakAfter); }

  var TP_LAYOUTS = [
    [], [18, 27], [22, 23], [9, 17], [3, 8], [18, 22, 23, 27], [20, 25], [12, 14],
    [4, 7], [19, 26], [21, 24], [10, 16], [5, 6], [18, 27, 12, 14], [1], [0, 2],
    [22, 23, 4, 7], [19, 21, 24, 26], [9, 13, 17], [3, 5, 6, 8], [20, 22, 23, 25], [18, 19, 26, 27],
    [11, 15, 22, 23], [18, 27, 5, 6], [21, 24, 10, 16]
  ];

  function tpDeal(seed, level) {
    var rng = mulberry32(typeof seed === 'number' ? seed : hashStr(seed));
    var li = (level || 0) % TP_LAYOUTS.length;
    var layout = TP_LAYOUTS[li];
    var deck = shuffledDeck(rng);
    var board = [];
    for (var i = 0; i < 28; i++) board.push({ c: deck[i], gone: layout.indexOf(i) >= 0 });
    return { board: board, stock: deck.slice(29), waste: [deck[28]], layout: li };
  }

  var api = {
    suitOf: suitOf, rankOf: rankOf, isRed: isRed, mulberry32: mulberry32, hashStr: hashStr, shuffledDeck: shuffledDeck,
    newKlondike: newKlondike, cloneK: cloneK, kMoves: kMoves, kApply: kApply, kWon: kWon, solveKlondike: solveKlondike,
    generateWinningDeal: generateWinningDeal, replaySolution: replaySolution, randomDeal: randomDeal, canStack: canStack,
    tpRowOf: tpRowOf, tpChildren: tpChildren, TP_PARENTS: TP_PARENTS, tpExposed: tpExposed, tpAdjacent: tpAdjacent,
    tpMultiplier: tpMultiplier, tpCardScore: tpCardScore, TP_LAYOUTS: TP_LAYOUTS, tpDeal: tpDeal
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SolitaireEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
